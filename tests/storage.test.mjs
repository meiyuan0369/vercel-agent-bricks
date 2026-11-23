import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { resolve, join, dirname, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';

test('disk history, concurrent writes, redaction and corruption protection', async () => {
  const project = resolve(import.meta.dirname, '..');
  const parent = join(project, 'data');
  await mkdir(parent, { recursive: true });
  const temporary = await mkdtemp(join(parent, 'storage-test-'));
  const previous = process.cwd();
  process.chdir(temporary);
  try {
    const store = await import(pathToFileURL(join(project, 'src/storage/chat-store.ts')));
    assert.equal((await store.readHistory()).sessions.length, 0);
    const message = text => ({ id: 'm1', role: 'assistant', parts: [{ type: 'text', text }] });
    await Promise.all([
      store.saveSessionMessages('one', 'test-model', [message('第一轮')]),
      store.saveSessionMessages('two', 'test-model', [message('第二轮')]),
    ]);
    assert.equal((await store.readHistory()).sessions.length, 2);
    await Promise.all(['child-a', 'child-b'].map(id => new Promise((resolve, reject) => {
      const code = `const { saveSessionMessages } = await import(${JSON.stringify(pathToFileURL(join(project, 'src/storage/chat-store.ts')).href)}); await saveSessionMessages(${JSON.stringify(id)}, 'fixture', []);`;
      const child = spawn(process.execPath, ['--input-type=module', '-e', code], { cwd: temporary, stdio: 'ignore', windowsHide: true });
      child.on('error', reject); child.on('exit', status => status === 0 ? resolve() : reject(new Error(`child: ${status}`)));
    })));
    assert.equal((await store.readHistory()).sessions.length, 4);
    await store.saveHistoryMetadata({ active: 'one', sessions: [{ id: 'one', model: 'new-model', messages: [message('旧浏览器快照')] }] });
    const history = await store.readHistory();
    assert.equal(history.sessions.find(s => s.id === 'one').messages[0].parts[0].text, '第一轮');
    await store.appendRunEvent('test-run', { event: 'tool-end', image: { type: 'image', data: 'IMAGE_PAYLOAD', mimeType: 'image/png' }, apiKey: 'SECRET', text: 'data:image/png;base64,AAAA' });
    const log = await readFile('data/runs/test-run.jsonl', 'utf8');
    assert.ok(!log.includes('IMAGE_PAYLOAD') && !log.includes('SECRET') && !log.includes('base64,AAAA'));
    assert.equal(JSON.parse(log).event, 'tool-end');
    assert.equal(store.validHistory({ active: '', sessions: [{ id: '../escape', model: 'x', messages: [] }] }), false);
    await writeFile('data/chats.json', '{corrupt');
    await assert.rejects(store.saveHistoryMetadata({ active: '', sessions: [] }));
    assert.equal(await readFile('data/chats.json', 'utf8'), '{corrupt');
  } finally {
    process.chdir(previous);
    if (dirname(temporary) !== parent || !basename(temporary).startsWith('storage-test-')) throw new Error('Unsafe test cleanup');
    await rm(temporary, { recursive: true, force: true });
  }
});
