import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, writeFile, rm } from 'node:fs/promises';
import { resolve, join, dirname, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { RolloutStore, HistoryConflict, validHistory } from '../src/storage/chat-store.ts';

const project = resolve(import.meta.dirname, '..');
const parent = join(project, 'data');
const png =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQ1sAAAAASUVORK5CYII=';
const message = (id, text, role = 'user') => ({ id, role, parts: [{ type: 'text', text }] });
async function fixture(action) {
  await mkdir(parent, { recursive: true });
  const directory = await mkdtemp(join(parent, 'storage-test-'));
  const connections = [];
  const open = () => {
    const store = new RolloutStore(directory);
    connections.push(store);
    return store;
  };
  try {
    await action({ directory, open });
  } finally {
    for (const store of connections) if (store.db.open) store.close();
    if (dirname(directory) !== parent || !basename(directory).startsWith('storage-test-'))
      throw new Error('Unsafe cleanup');
    await rm(directory, { recursive: true, force: true });
  }
}

test('legacy JSON/JSONL migration is backed up, transactional and idempotent', () =>
  fixture(async ({ directory, open }) => {
    const legacy = {
      active: 'old',
      sessions: [
        {
          id: 'old',
          model: 'fixture',
          messages: [message('u1', '原文'), message('', '旧版回复', 'assistant')],
        },
      ],
    };
    await writeFile(join(directory, 'chats.json'), JSON.stringify(legacy));
    await mkdir(join(directory, 'runs'));
    await writeFile(
      join(directory, 'runs/old-run.jsonl'),
      [
        { event: 'run-start', sessionId: 'old', model: 'fixture' },
        { event: 'run-end', outcome: { status: 'success' } },
      ]
        .map(JSON.stringify)
        .join('\n'),
    );
    const store = open();
    assert.equal(store.history().sessions[0].messages[0].parts[0].text, '原文');
    const repairedId = store.history().sessions[0].messages[1].id;
    assert.match(repairedId, /^legacy-/);
    assert.equal(store.history().sessions[0].textHistoryThrough, repairedId);
    assert.equal(open().history().sessions[0].messages[1].id, repairedId);
    assert.equal(store.db.prepare('SELECT COUNT(*) n FROM events').get().n, 2);
    assert.equal((await readdir(join(directory, 'backups/legacy'))).length, 2);
    assert.deepEqual(JSON.parse(await readFile(join(directory, 'chats.json'), 'utf8')), legacy);
    assert.equal(open().db.prepare('SELECT COUNT(*) n FROM events').get().n, 2);
    assert.match(store.capabilities().vector, /^v0\.1\./);
    assert.equal(store.db.prepare('SELECT vec_length(vec_f32(?)) n').get('[1,2,3]').n, 3);
  }));

test('malformed migration rolls back instead of silently discarding history', () =>
  fixture(async ({ directory, open }) => {
    await writeFile(join(directory, 'chats.json'), '{corrupt');
    assert.throws(open);
    assert.equal(await readFile(join(directory, 'chats.json'), 'utf8'), '{corrupt');
    await writeFile(
      join(directory, 'chats.json'),
      JSON.stringify({ active: 'fixed', sessions: [{ id: 'fixed', model: 'x', messages: [] }] }),
    );
    assert.equal(open().history().sessions.length, 1);
  }));

test('full tool records, screenshot originals, deduplication, hydration and inline JSONL export', () =>
  fixture(async ({ directory, open }) => {
    const store = open();
    const user = message('u1', '看图片');
    user.parts.push({
      type: 'file',
      mediaType: 'image/png',
      filename: '例子.png',
      url: `data:image/png;base64,${png}`,
    });
    store.beginRun('run-one', 'one', 'fixture', [user]);
    const call = {
      toolCallId: 'snap-1',
      toolName: 'windows_Snapshot',
      input: { use_vision: true },
    };
    const output = {
      content: [
        { type: 'image', mimeType: 'image/png', data: png },
        { type: 'image', mimeType: 'image/png', data: `data:image/png;base64,${png}` },
      ],
      apiKey: 'NEVER_STORE_THIS_KEY',
    };
    store.event('run-one', { event: 'tool-start', toolCall: call });
    store.event('run-one', {
      event: 'tool-end',
      toolCall: call,
      toolOutput: { type: 'tool-result', output },
      classification: 'returned',
      toolExecutionMs: 42,
    });
    const assistant = {
      id: 'a1',
      role: 'assistant',
      metadata: { runId: 'run-one' },
      parts: [
        { type: 'step-start' },
        { type: 'reasoning', text: '供应商公开摘要', state: 'done' },
        {
          type: 'tool-windows_Snapshot',
          toolCallId: call.toolCallId,
          input: call.input,
          output,
          state: 'output-available',
        },
        { type: 'text', text: '完成' },
      ],
    };
    store.messages('one', 'fixture', [user, assistant]);
    store.event('run-one', {
      event: 'step-end',
      text: '完成',
      usage: { inputTokens: 10, outputTokens: 5 },
    });
    store.event('run-one', { event: 'run-end', outcome: { status: 'success' } });
    assert.equal(store.db.prepare('SELECT COUNT(*) n FROM attachments').get().n, 1);
    const asset = store.assets.forSession('one')[0];
    assert.deepEqual(store.assets.bytes(asset.id).bytes, Buffer.from(png, 'base64'));
    const restored = open().history().sessions[0];
    assert.equal(restored.messages[0].parts[1].url, `/api/attachments/${asset.id}`);
    assert.equal(
      store.assets.hydrate(restored.messages[0]).parts[1].url,
      `data:image/png;base64,${png}`,
    );
    assert.equal(store.assets.hydrate(restored.messages[1]).parts[2].output.content[0].data, png);
    store.messages('one', 'fixture', restored.messages);
    assert.equal(
      store.assets.hydrate(store.history().sessions[0].messages[1]).parts[2].output.content[1].data,
      `data:image/png;base64,${png}`,
    );
    const exported = [...store.sessionExport('one')].join('');
    assert.ok(!exported.includes(png) && !exported.includes('NEVER_STORE_THIS_KEY'));
    assert.ok([...store.sessionExport('one', true)].join('').includes(png));
    const tool = store.db.prepare('SELECT * FROM tool_calls').get();
    assert.equal(tool.duration_ms, 42);
    assert.equal(tool.classification, 'returned');
    store.messages('one', 'other-model', [user, message('a1', '完成', 'assistant')]);
    assert.ok(
      store.history().sessions[0].messages[1].parts.some((part) => part.type === 'reasoning'),
    );
    await writeFile(join(directory, asset.relative_path), 'corrupt');
    assert.throws(() => store.assets.bytes(asset.id), /校验失败/);
    assert.throws(() => store.assets.bytes('../escape'), /不存在/);
  }));

test('two connections share records and reject stale or concurrent same-session requests', () =>
  fixture(async ({ open }) => {
    const one = open(),
      two = open();
    const user = message('u1', '第一轮');
    one.beginRun('run-a', 'session', 'fixture', [user]);
    assert.equal(two.history().sessions[0].running, true);
    assert.throws(
      () => two.beginRun('run-b', 'session', 'fixture', [user, message('u2', '并发')]),
      HistoryConflict,
    );
    one.messages('session', 'fixture', [user, message('a1', '回复', 'assistant')]);
    one.event('run-a', { event: 'run-end', control: { status: 'paused', reason: 'repeat' } });
    const snapshot = two.history().sessions[0];
    assert.equal(snapshot.running, false);
    assert.throws(
      () => two.beginRun('run-stale', 'session', 'fixture', [user, message('u2', '过时')]),
      HistoryConflict,
    );
    one.metadata({ active: 'session', sessions: [{ ...snapshot, effort: 'low' }] });
    assert.throws(
      () => two.metadata({ active: 'session', sessions: [{ ...snapshot, model: 'different' }] }),
      HistoryConflict,
    );
    assert.equal(two.history().sessions[0].messages.length, 2);
    assert.equal(one.db.prepare("SELECT status FROM runs WHERE id='run-a'").get().status, 'paused');
    one.db
      .prepare(
        "INSERT INTO runs(id,session_id,status,started_at) VALUES ('dead','session','running','9999')",
      )
      .run();
    one.db
      .prepare(
        "INSERT INTO tool_calls(run_id,call_id,tool_name,status) VALUES ('dead','call','click','started')",
      )
      .run();
    assert.equal(two.history().sessions[0].running, false);
    assert.equal(
      one.db.prepare("SELECT status FROM runs WHERE id='dead'").get().status,
      'interrupted',
    );
    assert.equal(
      one.db.prepare("SELECT status FROM tool_calls WHERE run_id='dead'").get().status,
      'unknown',
    );
    assert.equal(
      validHistory({ active: '', sessions: [{ id: '../escape', model: 'x', messages: [] }] }),
      false,
    );
  }));

test('separate Node processes can commit without lost updates', () =>
  fixture(async ({ directory, open }) => {
    const store = open();
    await Promise.all(
      ['child-a', 'child-b'].map(
        (id) =>
          new Promise((done, reject) => {
            const code = `import { RolloutStore } from ${JSON.stringify(pathToFileURL(join(project, 'src/storage/chat-store.ts')).href)}; const s=new RolloutStore(${JSON.stringify(directory)}); for(let n=0;n<10;n++) s.messages(${JSON.stringify(id)},'fixture',[{id:'m'+n,role:'user',parts:[{type:'text',text:String(n)}]}]); s.close();`;
            const child = spawn(process.execPath, ['--input-type=module', '-e', code], {
              cwd: project,
              windowsHide: true,
              stdio: ['ignore', 'ignore', 'pipe'],
            });
            let error = '';
            child.stderr.on('data', (data) => {
              error += data;
            });
            child.on('error', reject);
            child.on('exit', (status) => (status === 0 ? done() : reject(new Error(error))));
          }),
      ),
    );
    assert.equal(store.db.prepare('SELECT COUNT(*) n FROM messages').get().n, 20);
    assert.equal(store.history().sessions.length, 2);
  }));
