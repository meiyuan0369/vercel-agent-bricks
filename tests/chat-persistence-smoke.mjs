import { createServer } from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile, readFile } from 'node:fs/promises';
import { resolve, join, dirname, basename } from 'node:path';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DockerCodeSandbox } from '../src/sandbox/docker.ts';
const project = resolve(import.meta.dirname, '..');
await mkdir(join(project, 'data'), { recursive: true });
const fixture = await mkdtemp(join(project, 'data', 'integration-test-'));
let requests = 0;
const sandboxSession = 'sandbox-smoke-' + randomUUID();
let receivedImage = false;
let ragInjected = false,
  experimentInjected = false;
const png =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQ1sAAAAASUVORK5CYII=';
const mock = createServer(async (req, res) => {
  let text = '';
  for await (const chunk of req) text += chunk;
  const body = JSON.parse(text);
  requests++;
  if (
    JSON.stringify(body.messages.findLast((m) => m.role === 'user')?.content).includes(
      'simulate-http-404',
    )
  ) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({ error: { message: 'Fixture model unavailable', code: 'model_not_found' } }),
    );
    return;
  }
  const memoryInstruction = body.messages.some(
    (m) => m.role === 'system' && JSON.stringify(m.content).includes('以下为历史检索资料'),
  );
  const lastUser = JSON.stringify(body.messages.findLast((m) => m.role === 'user')?.content);
  if (lastUser.includes('search-rag')) ragInjected = memoryInstruction;
  if (lastUser.includes('search-experiment')) experimentInjected = memoryInstruction;
  if (JSON.stringify(body.messages).includes(png)) receivedImage = true;
  const loop = body.messages.some(
    (message) => message.role === 'user' && JSON.stringify(message.content).includes('guard-loop'),
  );
  const sync = body.messages.some(
    (message) => message.role === 'user' && JSON.stringify(message.content).includes('sync-next'),
  );
  const hasResult = body.messages.some((message) => message.role === 'tool');
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  const chunk = (delta, finish_reason = null) =>
    res.write(
      `data: ${JSON.stringify({ id: 'fixture', object: 'chat.completion.chunk', created: 1, model: 'fixture', choices: [{ index: 0, delta, finish_reason }] })}\n\n`,
    );
  if (lastUser.includes('sandbox-code-smoke')) {
    assert.ok(body.tools.some((t) => t.function.name === 'sandboxStartProcess'));
    const results = body.messages
        .filter((m) => m.role === 'tool')
        .map((m) => JSON.parse(m.content)),
      last = results.at(-1);
    if (!last || last.status === 'running' || last.hasMore) {
      const name = last ? 'sandboxReadProcessOutput' : 'sandboxStartProcess',
        args = last
          ? { sessionId: last.sessionId, cursor: last.nextCursor, waitMs: 1000 }
          : {
              command: 'python -c "import time; print(100+23,flush=True); time.sleep(1)"',
              timeoutSeconds: 10,
            };
      chunk({
        role: 'assistant',
        tool_calls: [
          {
            index: 0,
            id: 'sandbox-' + requests,
            type: 'function',
            function: { name, arguments: JSON.stringify(args) },
          },
        ],
      });
      chunk({}, 'tool_calls');
    } else {
      assert.equal(last.status, 'exited');
      assert.equal(last.exitCode, 0);
      assert.ok(
        results.some((r) => r.output?.includes('123') && r.sandbox.provider === 'local-docker'),
      );
      chunk({ role: 'assistant', content: '沙箱计算验证：123' });
      chunk({}, 'stop');
    }
  } else if (lastUser.includes('facts-write:') || lastUser.includes('facts-correct:')) {
    assert.ok(body.tools.some((t) => t.function.name === 'rememberFact'));
    assert.ok(body.tools.some((t) => t.function.name === 'recallFacts'));
    const tools = body.messages.filter((m) => m.role === 'tool');
    if (tools.length >= 2) {
      chunk({ role: 'assistant', content: '事实版本工具循环验证完成。' });
      chunk({}, 'stop');
    } else {
      const correcting = lastUser.includes('facts-correct:');
      const name = tools.length ? 'rememberFact' : 'recallFacts';
      const args = tools.length
        ? {
            operation: correcting ? 'correct' : 'assert',
            namespace: 'profile',
            key: '回答语言',
            scope: '通用',
            value: correcting ? '英文' : '中文',
            expectedVersion: correcting ? 1 : null,
            evidence: correcting
              ? '更正，刚才说错了，我希望用英文回答。'
              : '请长期记住：我喜欢用中文回答。',
            reason: '用户直接陈述',
            validUntil: null,
          }
        : { namespace: 'profile', key: '回答语言', scope: '通用', includeHistory: true };
      chunk({
        role: 'assistant',
        tool_calls: [
          {
            index: 0,
            id: `fact-${requests}`,
            type: 'function',
            function: { name, arguments: JSON.stringify(args) },
          },
        ],
      });
      chunk({}, 'tool_calls');
    }
  } else if (loop) {
    chunk({
      role: 'assistant',
      tool_calls: [
        {
          index: 0,
          id: `fail-${requests}`,
          type: 'function',
          function: {
            name: 'readTextFile',
            arguments: JSON.stringify({ filePath: '__missing_read_only_test__.txt' }),
          },
        },
      ],
    });
    chunk({}, 'tool_calls');
  } else if (sync) {
    chunk({ role: 'assistant', content: '跨端同步回复' });
    chunk({}, 'stop');
  } else if (!hasResult) {
    chunk({
      role: 'assistant',
      tool_calls: [
        {
          index: 0,
          id: 'time-1',
          type: 'function',
          function: { name: 'getLocalTime', arguments: '{}' },
        },
      ],
    });
    chunk({}, 'tool_calls');
  } else {
    chunk({ role: 'assistant', content: '本地持久化自检完成。' });
    chunk({}, 'stop');
  }
  res.end('data: [DONE]\n\n');
});
await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
const mockPort = mock.address().port;
// The server uses an isolated working/data directory. Next still loads the real
// project by explicit directory; all model requests are overridden to localhost.
const backendEnv = {
  ...process.env,
  DESKTOP_RUNTIME: '1',
  AGENT_DATA_DIRECTORY: join(fixture, 'data'),
  LLM_BASE_URL: `http://127.0.0.1:${mockPort}/v1`,
  LLM_API_KEY: 'fixture-only',
  LLM_MODEL: 'fixture',
  HTTPS_PROXY: '',
  RELAY_HTTPS_PROXY: '',
  NEXT_TELEMETRY_DISABLED: '1',
};
const backend = spawn(
  process.execPath,
  [
    join(project, 'node_modules/next/dist/bin/next'),
    process.env.SMOKE_DEV === '1' ? 'dev' : 'start',
    project,
    '--hostname',
    '127.0.0.1',
    '--port',
    '3027',
  ],
  {
    cwd: project,
    env: {
      ...backendEnv,
      DESKTOP_RUNTIME: process.env.SMOKE_DEV === '1' ? '0' : '1',
      NEXT_TEST_DIST: process.env.SMOKE_DEV === '1' ? '1' : '0',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  },
);
let output = '';
backend.stdout.on('data', (data) => {
  output += data;
});
backend.stderr.on('data', (data) => {
  output += data;
});
const origin = 'http://127.0.0.1:3027';
const backends = [backend];
try {
  for (let i = 0; i < 90; i++) {
    try {
      if ((await fetch(origin)).ok) break;
    } catch {}
    if (backend.exitCode !== null) throw new Error(output);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const denied = await fetch(`${origin}/api/history`, {
    headers: { Origin: 'https://example.com' },
  });
  assert.equal(denied.status, 403);
  const form = new FormData();
  form.append('file', new File([Buffer.from(png, 'base64')], 'fixture.png', { type: 'image/png' }));
  const upload = await fetch(`${origin}/api/attachments`, {
    method: 'POST',
    headers: { Origin: origin },
    body: form,
  });
  assert.equal(upload.status, 200, await upload.clone().text());
  const file = await upload.json();
  const image = await fetch(`${origin}${file.url}`, { headers: { Origin: origin } });
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), Buffer.from(png, 'base64'));
  const session = {
    id: 'persistence-smoke',
    model: 'default/relay/fixture',
    messages: [{ id: 'u1', role: 'user', parts: [{ type: 'text', text: '现在几点了？' }] }],
  };
  session.messages[0].parts.push(file);
  const response = await fetch(`${origin}/api/chat`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: session.id, model: session.model, messages: session.messages }),
  });
  const stream = await response.text();
  assert.equal(response.status, 200, `${stream}\n${output}`);
  assert.ok(stream.includes('本地持久化自检完成'), stream);
  const saved = await fetch(`${origin}/api/history`, { headers: { Origin: origin } }).then((r) =>
    r.json(),
  );
  assert.ok(
    saved.sessions.some(
      (s) => s.id === session.id && s.messages.some((m) => m.role === 'assistant'),
    ),
  );
  const restored = saved.sessions.find((s) => s.id === session.id);
  assert.deepEqual(
    restored.messages.map((m) => m.role),
    ['user', 'assistant'],
  );
  assert.ok(restored.messages.every((m) => m.id.length > 0));
  const eventsResponse = await fetch(`${origin}/api/runs/${restored.lastRunId}`, {
    headers: { Origin: origin },
  });
  assert.equal(eventsResponse.status, 200);
  const records = (await eventsResponse.text()).trim().split('\n').map(JSON.parse);
  const events = records.filter((record) => record.record === 'event');
  for (const type of ['run-start', 'tool-start', 'tool-end', 'step-end', 'ui-chunk', 'run-end'])
    assert.ok(
      events.some((e) => e.event === type),
      type,
    );
  assert.equal(records[0].status, 'completed');
  assert.equal(restored.running, false);
  assert.equal(restored.messages[0].parts[1].url, file.url);
  assert.equal(receivedImage, true, 'attachment reference must be hydrated for the model');
  const exportResponse = await fetch(
    `${origin}/api/history/export?sessionId=${session.id}&inline=1`,
    { headers: { Origin: origin } },
  );
  assert.equal(exportResponse.status, 200);
  const exported = await exportResponse.text();
  assert.ok(exported.includes(png) && exported.includes('"record":"attachment"'));
  const metadata = await fetch(`${origin}/api/history`, { headers: { Origin: origin } });
  const cached = await fetch(`${origin}/api/history`, {
    headers: { Origin: origin, 'If-None-Match': metadata.headers.get('etag') },
  });
  assert.equal(cached.status, 304);
  const stale = await fetch(`${origin}/api/chat`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: session.id,
      model: session.model,
      messages: [
        ...session.messages,
        { id: 'stale', role: 'user', parts: [{ type: 'text', text: 'stale' }] },
      ],
    }),
  });
  assert.equal(stale.status, 409);
  assert.equal(requests, 2);
  const loopResponse = await fetch(`${origin}/api/chat`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: 'guard-smoke',
      model: session.model,
      messages: [{ id: 'loop-u1', role: 'user', parts: [{ type: 'text', text: 'guard-loop' }] }],
    }),
  });
  const loopStream = await loopResponse.text();
  assert.equal(loopResponse.status, 200, loopStream);
  assert.ok(loopStream.includes('repeated-failure'), loopStream);
  assert.equal(requests, 5);
  const loopSaved = await fetch(`${origin}/api/history`, { headers: { Origin: origin } }).then(
    (r) => r.json(),
  );
  assert.ok(
    loopSaved.sessions
      .find((s) => s.id === 'guard-smoke')
      .messages.some((m) => m.metadata?.control?.reason === 'repeated-failure'),
  );
  const second = spawn(
    process.execPath,
    [
      join(project, 'node_modules/next/dist/bin/next'),
      'start',
      project,
      '--hostname',
      '127.0.0.1',
      '--port',
      '3028',
    ],
    { cwd: project, env: backendEnv, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  backends.push(second);
  second.stdout.on('data', (data) => {
    output += data;
  });
  second.stderr.on('data', (data) => {
    output += data;
  });
  for (let n = 0; n < 90; n++) {
    try {
      if ((await fetch('http://127.0.0.1:3028')).ok) break;
    } catch {}
    if (second.exitCode !== null) throw new Error(output);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const otherHistory = await fetch('http://127.0.0.1:3028/api/history', {
    headers: { Origin: 'http://127.0.0.1:3028' },
  }).then((r) => r.json());
  assert.equal(otherHistory.revision, loopSaved.revision);
  assert.deepEqual(otherHistory.sessions, loopSaved.sessions);
  // Optional interactive render check: launch the Electron test from the Windows
  // shell, outside a headless Node job. It writes its result in the fixture.
  if (process.env.UI_SMOKE_EXTERNAL === '1') {
    const profile = join(fixture, 'electron-profile');
    await mkdir(profile);
    await writeFile(
      join(project, 'data/sqlite-ui-ready.json'),
      JSON.stringify({ profile, origins: [origin, 'http://127.0.0.1:3028'] }),
    );
    console.log('READY: external Electron UI test');
    let result;
    for (let n = 0; n < 900; n++) {
      result = await readFile(join(profile, 'result.json'), 'utf8')
        .then(JSON.parse)
        .catch(() => undefined);
      if (result) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.equal(result?.passed, true, result?.error || 'External UI test did not finish');
    assert.equal(requests, 7);
    const synced = await fetch(`${origin}/api/history`, { headers: { Origin: origin } }).then((r) =>
      r.json(),
    );
    const conversation = synced.sessions.find((s) => s.id === session.id).messages;
    assert.deepEqual(
      conversation.map((m) => m.role),
      ['user', 'assistant', 'user', 'assistant'],
    );
    assert.equal(new Set(conversation.map((m) => m.id)).size, 4);
    assert.ok(conversation[1].parts.some((part) => part.text?.includes('本地持久化自检完成')));
    assert.ok(conversation[3].parts.some((part) => part.text?.includes('跨端同步回复')));
    console.log(
      'PASS: two real UI windows at different origins auto-sync SQLite, restore images and do not write localStorage',
    );
  }
  for (const mode of ['experiment', 'rag']) {
    const r = await fetch(`${origin}/api/chat`, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: `search-${mode}`,
        model: session.model,
        memoryMode: mode,
        messages: [
          ...restored.messages,
          {
            id: `search-${mode}-u`,
            role: 'user',
            parts: [{ type: 'text', text: `search-${mode} 现在几点了，历史时间工具如何调用？` }],
          },
        ],
      }),
    });
    const text = await r.text();
    assert.equal(r.status, 200, text);
    assert.ok(text.includes('retrieval'), text);
    assert.ok(!text.includes('检索未完成'), text);
  }
  assert.equal(ragInjected, true);
  assert.equal(experimentInjected, true); // Legacy experiment mode can no longer disable RAG.
  const memorySaved = await fetch(`${origin}/api/history`, { headers: { Origin: origin } }).then(
    (r) => r.json(),
  );
  assert.ok(
    memorySaved.sessions.find((s) => s.id === 'search-rag').messages.at(-1).metadata.retrieval.hits
      .length,
  );
  for (const mode of ['experiment', 'rag'])
    assert.equal(
      memorySaved.sessions.find((s) => s.id === `search-${mode}`).messages.at(-1).metadata.retrieval
        .error,
      undefined,
    );
  const hybridReport = memorySaved.sessions.find((s) => s.id === 'search-rag').messages.at(-1)
    .metadata.retrieval;
  assert.equal(hybridReport.method, 'vec0 + FTS5/BM25 + RRF(k=60)');
  assert.ok(hybridReport.keywordCandidates > 0);
  assert.ok(
    hybridReport.hits.every(
      (hit) => Number.isFinite(hit.fusionScore) && typeof hit.eligible === 'boolean',
    ),
  );
  assert.equal(restored.messages.at(-1).metadata.retrieval.mode, 'rag'); // Omitted mode defaults to RAG too.
  const failedResponse = await fetch(`${origin}/api/chat`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: 'upstream-error-smoke',
      model: session.model,
      messages: [
        { id: 'error-u', role: 'user', parts: [{ type: 'text', text: 'simulate-http-404' }] },
      ],
    }),
  });
  assert.equal(failedResponse.status, 200);
  const failedStream = await failedResponse.text(); // Must finish, not throw a network error.
  assert.ok(failedStream.includes('HTTP 404'), failedStream);
  assert.ok(failedStream.includes('"type":"error"'), failedStream);
  const failedHistory = await fetch(`${origin}/api/history`, { headers: { Origin: origin } }).then(
    (r) => r.json(),
  );
  const failedSession = failedHistory.sessions.find((s) => s.id === 'upstream-error-smoke');
  assert.equal(failedSession.running, false);
  const failedRun = await fetch(`${origin}/api/runs/${failedSession.lastRunId}`, {
    headers: { Origin: origin },
  }).then((r) => r.text());
  assert.ok(failedRun.includes('"status":"failed"'), failedRun);
  assert.ok(!output.includes('failed to pipe response'), output);
  // New fact tools run inside the real streaming agent, with mock model choices and isolated local storage.
  const initialFacts = await fetch(`${origin}/api/facts`, { headers: { Origin: origin } }).then(
    (r) => r.json(),
  );
  assert.equal(initialFacts.facts.length, 0);
  assert.equal(
    (await fetch(`${origin}/api/facts`, { headers: { Origin: 'https://example.com' } })).status,
    403,
  );
  for (const [id, text] of [
    ['facts-first', 'facts-write:请长期记住：我喜欢用中文回答。'],
    ['facts-second', 'facts-correct:更正，刚才说错了，我希望用英文回答。'],
  ]) {
    const response = await fetch(`${origin}/api/chat`, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id,
        model: session.model,
        messages: [{ id: `${id}-u`, role: 'user', parts: [{ type: 'text', text }] }],
      }),
    });
    const stream = await response.text();
    assert.equal(response.status, 200, stream);
    assert.ok(stream.includes('事实版本工具循环验证完成'), stream);
  }
  const factResult = await fetch(`${origin}/api/facts`, { headers: { Origin: origin } }).then((r) =>
    r.json(),
  );
  assert.equal(factResult.facts.length, 2);
  assert.deepEqual(
    factResult.facts.map((f) => [f.version, f.status, f.value]),
    [
      [2, 'active', '英文'],
      [1, 'corrected', '中文'],
    ],
  );
  assert.ok(factResult.events.some((e) => e.event === 'corrected'));
  const verify = await fetch(`${origin}/api/chat`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: 'facts-query',
      model: session.model,
      messages: [
        {
          id: 'fact-query-u',
          role: 'user',
          parts: [{ type: 'text', text: '我的回答语言是什么？' }],
        },
      ],
    }),
  });
  assert.equal(verify.status, 200);
  await verify.text();
  const factHistory = await fetch(`${origin}/api/history`, { headers: { Origin: origin } }).then(
    (r) => r.json(),
  );
  const report = factHistory.sessions.find((s) => s.id === 'facts-query').messages.at(-1)
    .metadata.retrieval;
  assert.ok(
    report.hits.some(
      (h) => h.kind === 'fact' && h.factStatus === 'active' && h.text.includes('英文'),
    ),
  );
  assert.ok(report.hits.every((h) => h.kind !== 'fact' || h.factStatus === 'active'));
  const factExport = await fetch(`${origin}/api/history/export?sessionId=facts-first`, {
    headers: { Origin: origin },
  }).then((r) => r.text());
  assert.ok(
    factExport.includes('"record":"fact-version"') && factExport.includes('"record":"fact-event"'),
  );
  assert.ok(factExport.includes('请长期记住：我喜欢用中文回答。'));
  console.log(
    'PASS: real Next streaming recallFacts -> rememberFact -> reply, correction lineage, facts API access checks, JSONL evidence and active-only hybrid RAG',
  );

  const sb = await fetch(`${origin}/api/chat`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: sandboxSession,
      model: session.model,
      messages: [
        {
          id: 'sb-user',
          role: 'user',
          parts: [{ type: 'text', text: 'sandbox-code-smoke：在隔离环境计算100+23' }],
        },
      ],
    }),
  });
  const sbStream = await sb.text();
  assert.equal(sb.status, 200, sbStream);
  assert.ok(sbStream.includes('沙箱计算验证'), sbStream);
  const sbHistory = await fetch(`${origin}/api/history`, { headers: { Origin: origin } }).then(
      (r) => r.json(),
    ),
    sbSaved = sbHistory.sessions.find((s) => s.id === sandboxSession);
  const sbLog = await fetch(`${origin}/api/runs/${sbSaved.lastRunId}`, {
    headers: { Origin: origin },
  }).then((r) => r.text());
  assert.ok(
    sbLog.includes('sandboxStartProcess') &&
      sbLog.includes('sandboxReadProcessOutput') &&
      sbLog.includes('local-docker'),
  );
  console.log(
    'PASS: real Next chat stream -> managed Docker terminal start/read/exit -> SQLite tool results',
  );
  await writeFile(
    join(project, 'data', 'persistence-smoke-result.json'),
    JSON.stringify(
      {
        passed: true,
        model: 'local mock',
        modelCalls: requests,
        realTool: 'getLocalTime',
        ragInjected,
        experimentInjected,
        events: events.map((e) => e.event),
      },
      null,
      2,
    ),
  );
  console.log(
    'PASS: Next route + mock model + real read-only time/file tools + SQLite history/events + attachments/model hydration + JSONL export + ETag + stale request rejection + guard metadata',
  );
} finally {
  await new DockerCodeSandbox('chat:' + sandboxSession).stop();
  for (const child of backends)
    if (child.pid && child.exitCode === null) {
      try {
        execFileSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      } catch {}
    }
  mock.closeAllConnections();
  await new Promise((resolve) => mock.close(resolve));
  if (
    dirname(fixture) !== join(project, 'data') ||
    !basename(fixture).startsWith('integration-test-')
  )
    throw new Error('Unsafe cleanup');
  await rm(fixture, { recursive: true, force: true, maxRetries: 30, retryDelay: 100 });
}
