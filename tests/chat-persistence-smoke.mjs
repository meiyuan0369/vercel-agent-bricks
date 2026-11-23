import { createServer } from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { resolve, join, dirname, basename } from 'node:path';
import assert from 'node:assert/strict';
const project = resolve(import.meta.dirname, '..');
await mkdir(join(project, 'data'), { recursive: true });
const fixture = await mkdtemp(join(project, 'data', 'integration-test-'));
let requests = 0;
const mock = createServer(async (req, res) => {
  let text = ''; for await (const chunk of req) text += chunk;
  const body = JSON.parse(text); requests++;
  const loop = body.messages.some(message => message.role === 'user' && JSON.stringify(message.content).includes('guard-loop'));
  const hasResult = body.messages.some(message => message.role === 'tool');
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  const chunk = (delta, finish_reason = null) => res.write(`data: ${JSON.stringify({ id: 'fixture', object: 'chat.completion.chunk', created: 1, model: 'fixture', choices: [{ index: 0, delta, finish_reason }] })}\n\n`);
  if (loop) {
    chunk({ role: 'assistant', tool_calls: [{ index: 0, id: `fail-${requests}`, type: 'function', function: { name: 'bash', arguments: JSON.stringify({ command: 'false' }) } }] });
    chunk({}, 'tool_calls');
  } else if (!hasResult) {
    chunk({ role: 'assistant', tool_calls: [{ index: 0, id: 'time-1', type: 'function', function: { name: 'getLocalTime', arguments: '{}' } }] });
    chunk({}, 'tool_calls');
  } else { chunk({ role: 'assistant', content: '本地持久化自检完成。' }); chunk({}, 'stop'); }
  res.end('data: [DONE]\n\n');
});
await new Promise(resolve => mock.listen(0, '127.0.0.1', resolve));
const mockPort = mock.address().port;
// The server uses an isolated working/data directory. Next still loads the real
// project by explicit directory; all model requests are overridden to localhost.
const backend = spawn(process.execPath, [join(project, 'node_modules/next/dist/bin/next'), 'start', project, '--hostname', '127.0.0.1', '--port', '3027'], {
  cwd: project,
  env: { ...process.env, DESKTOP_RUNTIME: '1', AGENT_DATA_DIRECTORY: join(fixture, 'data'), LLM_BASE_URL: `http://127.0.0.1:${mockPort}/v1`, LLM_API_KEY: 'fixture-only', LLM_MODEL: 'fixture', HTTPS_PROXY: '', RELAY_HTTPS_PROXY: '', NEXT_TELEMETRY_DISABLED: '1' },
  stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
});
let output = ''; backend.stdout.on('data', data => { output += data; }); backend.stderr.on('data', data => { output += data; });
const origin = 'http://127.0.0.1:3027';
try {
  for (let i = 0; i < 90; i++) {
    try { if ((await fetch(origin)).ok) break; } catch {}
    if (backend.exitCode !== null) throw new Error(output);
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  const denied = await fetch(`${origin}/api/history`, { headers: { Origin: 'https://example.com' } });
  assert.equal(denied.status, 403);
  const session = { id: 'persistence-smoke', model: 'default/relay/fixture', messages: [{ id: 'u1', role: 'user', parts: [{ type: 'text', text: '现在几点了？' }] }] };
  const response = await fetch(`${origin}/api/chat`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: session.id, model: session.model, messages: session.messages }) });
  const stream = await response.text();
  assert.equal(response.status, 200, `${stream}\n${output}`);
  assert.ok(stream.includes('本地持久化自检完成'), stream);
  const saved = await fetch(`${origin}/api/history`, { headers: { Origin: origin } }).then(r => r.json());
  assert.ok(saved.sessions.some(s => s.id === session.id && s.messages.some(m => m.role === 'assistant')));
  const files = await readdir(join(fixture, 'data/runs'));
  const events = (await readFile(join(fixture, 'data/runs', files[0]), 'utf8')).trim().split('\n').map(JSON.parse);
  for (const type of ['run-start', 'tool-start', 'tool-end', 'step-end', 'run-end']) assert.ok(events.some(e => e.event === type), type);
  assert.equal(requests, 2);
  const loopResponse = await fetch(`${origin}/api/chat`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'guard-smoke', model: session.model,
    messages: [{ id: 'loop-u1', role: 'user', parts: [{ type: 'text', text: 'guard-loop' }] }] }) });
  const loopStream = await loopResponse.text();
  assert.equal(loopResponse.status, 200, loopStream);
  assert.ok(loopStream.includes('repeated-failure'), loopStream);
  assert.equal(requests, 5);
  const loopSaved = await fetch(`${origin}/api/history`, { headers: { Origin: origin } }).then(r => r.json());
  assert.ok(loopSaved.sessions.find(s => s.id === 'guard-smoke').messages.some(m => m.metadata?.control?.reason === 'repeated-failure'));
  await writeFile(join(project, 'data', 'persistence-smoke-result.json'), JSON.stringify({ passed: true, model: 'local mock', modelCalls: requests, realTool: 'getLocalTime', events: events.map(e => e.event) }, null, 2));
  console.log('PASS: real Next route + local mock model + real time/Bash tools + disk history/events + origin rejection + guard pause metadata');
} finally {
  if (backend.pid && backend.exitCode === null) { try { execFileSync('taskkill.exe', ['/PID', String(backend.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {} }
  mock.closeAllConnections(); await new Promise(resolve => mock.close(resolve));
  if (dirname(fixture) !== join(project, 'data') || !basename(fixture).startsWith('integration-test-')) throw new Error('Unsafe cleanup');
  await rm(fixture, { recursive: true, force: true });
}
