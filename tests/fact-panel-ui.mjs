// Render the real app against an isolated database. No model/desktop tools are called.
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdir, mkdtemp, rm, readFile } from 'node:fs/promises';
import { resolve, dirname, basename } from 'node:path';
import assert from 'node:assert/strict';
import { RolloutStore } from '../src/storage/chat-store.ts';
import { FactMemory } from '../src/storage/fact-memory.ts';

const project = resolve(import.meta.dirname, '..'),
  root = resolve(project, 'data');
await mkdir(root, { recursive: true });
const dir = await mkdtemp(resolve(root, 'fact-panel-test-'));
const store = new RolloutStore(resolve(dir, 'db')),
  memory = new FactMemory(store);
let sequence = 0;
function say(text, fields = {}) {
  const id = 'u' + ++sequence,
    sessionId = 'panel-fixture';
  store.messages(sessionId, 'default/relay/fixture', [
    { id, role: 'user', parts: [{ type: 'text', text }] },
  ]);
  return memory.apply(
    {
      operation: 'assert',
      namespace: 'test',
      key: '决策偏好',
      scope: '蓝桥A·生活',
      value: '优先考虑逻辑原则',
      expectedVersion: null,
      evidence: text,
      reason: '用户直接陈述的虚构测试资料',
      validUntil: null,
      ...fields,
    },
    { sessionId, messageId: id, testSession: true },
  );
}
say('虚构记忆测试：蓝桥A在生活中做决定，优先考虑逻辑原则。');
say('现在蓝桥A在生活中的偏好改为先考虑人的感受。', {
  operation: 'change',
  value: '优先考虑人的感受',
  expectedVersion: 1,
});
say('更正，刚才人的感受那条说错了，应该优先考虑价值观。', {
  operation: 'correct',
  value: '优先考虑价值观',
  expectedVersion: 2,
});
say('请记住：蓝桥A工作中先考虑逻辑原则。', { scope: '蓝桥A·工作' });
say('蓝桥A在生活中优先考虑效率。', { value: '优先考虑效率', expectedVersion: 3 });
say('我确认，现在生活偏好改为优先考虑效率。', {
  operation: 'change',
  value: '优先考虑效率',
  expectedVersion: 4,
});
say('请撤回蓝桥A的生活决策偏好。', { operation: 'retract', value: null, expectedVersion: 5 });
say('蓝桥A的工作约定已经失效。', {
  operation: 'expire',
  scope: '蓝桥A·工作',
  value: null,
  expectedVersion: 1,
});
store.close();
const portServer = createServer();
await new Promise((r) => portServer.listen(0, '127.0.0.1', r));
const port = portServer.address().port;
await new Promise((r) => portServer.close(r));
const origin = 'http://127.0.0.1:' + port;
const env = {
  ...process.env,
  DESKTOP_RUNTIME: '1',
  NEXT_TELEMETRY_DISABLED: '1',
  AGENT_DATA_DIRECTORY: resolve(dir, 'db'),
  LLM_BASE_URL: 'http://127.0.0.1:1/v1',
  LLM_API_KEY: 'fixture-only',
  LLM_MODEL: 'fixture',
  HTTPS_PROXY: '',
  RELAY_HTTPS_PROXY: '',
};
const backend = spawn(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(port)],
  { cwd: project, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
);
let log = '';
backend.stdout.on('data', (b) => (log += b));
backend.stderr.on('data', (b) => (log += b));
let electron;
try {
  let ready = false;
  for (let n = 0; n < 100; n++) {
    try {
      if ((await fetch(origin)).ok) {
        ready = true;
        break;
      }
    } catch {}
    if (backend.exitCode !== null) throw Error(log);
    await new Promise((r) => setTimeout(r, 300));
  }
  assert.ok(ready, log);
  electron = spawn(
    resolve(project, 'node_modules/electron/dist/electron.exe'),
    ['tests/fact-panel-ui.cjs'],
    {
      cwd: project,
      env: {
        ...env,
        FACT_UI_ORIGIN: origin,
        FACT_UI_PROFILE: resolve(dir, 'profile'),
        FACT_UI_RESULT: resolve(dir, 'result.json'),
      },
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  electron.stdout.on('data', (b) => (log += b));
  electron.stderr.on('data', (b) => (log += b));
  const code = await new Promise((r, j) => {
    electron.on('error', j);
    electron.on('exit', r);
  });
  assert.equal(code, 0, log);
  const result = JSON.parse(await readFile(resolve(dir, 'result.json'), 'utf8'));
  assert.equal(result.passed, true, JSON.stringify(result));
  console.log(JSON.stringify(result));
} finally {
  for (const child of [electron, backend])
    if (child?.pid && child.exitCode === null)
      try {
        execFileSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], {
          stdio: 'ignore',
          windowsHide: true,
        });
      } catch {}
  if (dirname(dir) !== root || !basename(dir).startsWith('fact-panel-test-'))
    throw Error('Unsafe cleanup');
  await rm(dir, { recursive: true, force: true, maxRetries: 30, retryDelay: 100 });
}
