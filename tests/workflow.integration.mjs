import { createServer } from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, rm, readFile, stat, writeFile } from 'node:fs/promises';
import { resolve, dirname, basename, join } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { RolloutStore } from '../src/storage/chat-store.ts';
import { WorkStore } from '../src/tasks/work-store.ts';
import { DockerCodeSandbox } from '../src/sandbox/docker.ts';
const project = resolve(import.meta.dirname, '..'),
  root = join(project, 'data');
await mkdir(root, { recursive: true });
const dir = await mkdtemp(join(root, 'dynamic-work-test-'));
const issued = new Map(),
  networkFailures = new Map(),
  longRunChecks = new Map();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let calls = 0,
  routingCalls = 0,
  downloadCount = 0,
  child,
  origin = '',
  log = '',
  baseURL = '';
let sandboxWorkspace;
const mock = createServer(async (req, res) => {
  if (req.url === '/fixture.txt') {
    downloadCount++;
    res.end('durable download fixture\n');
    return;
  }
  let raw = '';
  for await (const chunk of req) raw += chunk;
  const body = JSON.parse(raw);
  calls++;
  const receipts = body.messages.filter((m) => m.role === 'tool').map((m) => m.tool_call_id);
  assert.equal(
    new Set(receipts).size,
    receipts.length,
    'Persisted context duplicated tool receipts',
  );
  const system = body.messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n');
  if (system.includes('你是任务意图路由器')) {
    routingCalls++;
    const p = JSON.parse(body.messages.findLast((m) => m.role === 'user').content),
      text = p.message;
    let intent = 'continue_task',
      targetTaskId = p.currentTaskId,
      question = null;
    if (text.includes('制作 route-travel-fixture')) {
      intent = 'new_task';
      targetTaskId = null;
    } else if (text.includes('我指的是旅行任务') || text.includes('把旅行预算'))
      targetTaskId = p.tasks.find((t) => t.goal.includes('route-travel-fixture')).id;
    else if (text.includes('重试之前的下载任务'))
      targetTaskId = p.tasks.find((t) => t.goal.includes('route-download-fixture')).id;
    else if (text.includes('再处理一下那个')) {
      intent = 'clarify';
      targetTaskId = null;
      question = '你要继续下载任务还是旅行任务？';
    }
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        id: 'route-' + calls,
        object: 'chat.completion',
        created: 1,
        model: 'fixture',
        choices: [
          {
            index: 0,
            message: {
              role: 'assistant',
              content: JSON.stringify({
                intent,
                targetTaskId,
                confidence: 0.98,
                reason: 'fixture task routing',
                question,
              }),
            },
            finish_reason: 'stop',
          },
        ],
        usage: { prompt_tokens: 20, completion_tokens: 10, total_tokens: 30 },
      }),
    );
    return;
  }
  const workspace = system.match(/本任务工作目录：([^\n]+)/)?.[1],
    goal = system.match(/\n任务：([^\n]+)/)?.[1] ?? '';
  assert.ok(workspace);
  if (goal.includes('请制作 route-travel-fixture'))
    assert.ok(
      !body.messages.some(
        (m) =>
          m.role === 'user' &&
          typeof m.content === 'string' &&
          m.content.includes('route-download-fixture'),
      ),
      'New task inherited old executable messages',
    );
  const state = JSON.parse(system.split('当前任务状态与恢复观测（以此为准）：').at(-1));
  if (
    goal.includes('network-retry-fixture') &&
    state.planVersion > 0 &&
    (networkFailures.get(workspace) ?? 0) < 2
  ) {
    networkFailures.set(workspace, (networkFailures.get(workspace) ?? 0) + 1);
    res.writeHead(503, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { message: 'Fixture temporary network failure' } }));
    return;
  }
  let name, input;
  if (goal.includes('sandbox-code-fixture')) {
    const hash = createHash('sha256').update('第100个素数：541\n').digest('hex'),
      path = join(workspace, 'sandbox-artifacts', 'prime-result-' + hash.slice(0, 16) + '.txt');
    const done = (toolName) =>
      body.messages.some(
        (m) =>
          m.role === 'tool' &&
          issued.get(m.tool_call_id)?.input?.toolName === toolName &&
          m.content.includes('"outcome":"returned"'),
      );
    const receipt = body.messages.findLast(
      (m) =>
        m.role === 'tool' &&
        ['sandboxStartProcess', 'sandboxReadProcessOutput'].includes(
          issued.get(m.tool_call_id)?.input?.toolName,
        ),
    );
    const parsed = receipt ? JSON.parse(receipt.content) : null,
      job = parsed?.output ?? parsed;
    if (!state.planVersion) {
      name = 'updatePlan';
      input = {
        expectedVersion: 0,
        goal: '在沙箱计算并显式导出验收',
        reason: '只在容器执行生成代码，独立核对导出文件',
        steps: [
          {
            id: 'code',
            title: '隔离计算、导出并验收',
            allowedTools: ['sandboxStartProcess', 'sandboxExportFile'],
            dependsOn: [],
            preconditions: [],
            acceptance: [
              { kind: 'file', path, type: 'file', contains: '第100个素数：541', sha256: hash },
            ],
          },
        ],
      };
    } else if (!done('sandboxStartProcess')) {
      name = 'performAction';
      input = {
        subtaskId: 'code',
        toolName: 'sandboxStartProcess',
        input: {
          timeoutSeconds: 10,
          command: `python - <<'PY'
import time
from pathlib import Path
p=[];n=2
while len(p)<100:
 if all(n%d for d in range(2,int(n**.5)+1)): p.append(n)
 n+=1
Path('prime-result.txt').write_text('第100个素数：'+str(p[-1])+'\\n',encoding='utf-8')
print(p[-1])
time.sleep(1)
PY`,
        },
      };
    } else if (job?.status === 'running' || job?.hasMore) {
      name = 'observe';
      input = {
        toolName: 'sandboxReadProcessOutput',
        input: { sessionId: job.sessionId, cursor: job.nextCursor, waitMs: 1000 },
      };
    } else if (!done('sandboxExportFile')) {
      name = 'performAction';
      input = {
        subtaskId: 'code',
        toolName: 'sandboxExportFile',
        input: { path: '/workspace/prime-result.txt' },
      };
    } else if (state.plan.steps[0].status !== 'verified') {
      name = 'verifySubtask';
      input = { subtaskId: 'code' };
    } else {
      name = 'completeTask';
      input = { summary: '真实Docker计算、导出文件及SHA-256均已独立验收' };
    }
  } else if (!state.planVersion) {
    name = 'updatePlan';
    input = {
      expectedVersion: 0,
      goal: '下载并生成说明',
      reason: '两个有依赖的子任务，文件分别验收',
      steps: [
        {
          id: 'download',
          title: '下载测试文档',
          allowedTools: ['downloadFile'],
          dependsOn: [],
          preconditions: [],
          acceptance: [
            {
              kind: 'file',
              path: join(workspace, 'download.txt'),
              type: 'file',
              minBytes: 5,
              contains: 'durable download fixture',
            },
          ],
        },
        {
          id: 'report',
          title: '写入使用说明',
          allowedTools: ['writeText'],
          dependsOn: ['download'],
          preconditions: [
            {
              kind: 'file',
              path: join(workspace, 'download.txt'),
              type: 'file',
              contains: 'durable download fixture',
            },
          ],
          acceptance: [
            {
              kind: 'file',
              path: join(workspace, 'report.md'),
              type: 'file',
              contains: '验证通过',
            },
          ],
        },
      ],
    };
  }
  // Exercise the real durable loop beyond both the SDK's 20-step default and
  // the application's former 40-step cap, without paid model requests.
  else if (
    (goal.includes('long-run-fixture') || goal.includes('route-switch-fixture')) &&
    (longRunChecks.get(workspace) ?? 0) < (goal.includes('long-run-fixture') ? 41 : 4)
  ) {
    longRunChecks.set(workspace, (longRunChecks.get(workspace) ?? 0) + 1);
    name = 'getPlan';
    input = {};
  } else if (state.userFeedback === 'change-acceptance' && state.planVersion === 1) {
    name = 'updatePlan';
    input = {
      expectedVersion: 1,
      goal: state.plan.goal,
      reason: '用户要求修订说明，生成第二版并重新确认',
      steps: state.plan.steps.map(({ status, checks, ...s }) => s),
    };
  } else if ((state.requirementsVersion ?? 0) > (state.plannedForRevision ?? 0)) {
    const steps = state.plan.steps.map(({ status, checks, ...s }) => s);
    if (state.userFeedback?.includes('extra-fixture') && !steps.some((s) => s.id === 'extra'))
      steps.push({
        id: 'extra',
        title: '按补充要求生成附加文件',
        allowedTools: ['writeText'],
        dependsOn: ['report'],
        preconditions: [],
        acceptance: [
          { kind: 'file', path: join(workspace, 'extra.txt'), type: 'file', contains: '新增成功' },
        ],
      });
    name = 'updatePlan';
    input = {
      expectedVersion: state.planVersion,
      goal: state.plan.goal,
      reason: '纳入用户的最新补充，保留未变的验收',
      steps,
    };
  } else {
    const pending = state.plan.steps.find((s) => s.status !== 'verified');
    if (!pending) {
      name = 'completeTask';
      input = { summary: '下载和说明均已通过独立文件验收。' };
    } else if (
      body.messages.some(
        (m) =>
          m.role === 'tool' &&
          issued.get(m.tool_call_id)?.name === 'performAction' &&
          issued.get(m.tool_call_id)?.input?.subtaskId === pending.id &&
          m.content.includes('"outcome":"returned"'),
      )
    ) {
      name = 'verifySubtask';
      input = { subtaskId: pending.id };
    } else {
      name = 'performAction';
      input = {
        subtaskId: pending.id,
        toolName: pending.id === 'download' ? 'downloadFile' : 'writeText',
        input:
          pending.id === 'download'
            ? { url: baseURL + '/fixture.txt', path: 'download.txt' }
            : pending.id === 'extra'
              ? { path: 'extra.txt', text: '新增成功' }
              : { path: 'report.md', text: '# 验证通过\n' },
      };
    }
  }
  await wait(name === 'performAction' && input.subtaskId === 'report' ? 3000 : 150);
  issued.set('call-' + calls, { name, input });
  res.setHeader('Content-Type', 'application/json');
  res.end(
    JSON.stringify({
      id: 'fixture-' + calls,
      object: 'chat.completion',
      created: 1,
      model: 'fixture',
      choices: [
        {
          index: 0,
          message: {
            role: 'assistant',
            content: null,
            tool_calls: [
              {
                id: 'call-' + calls,
                type: 'function',
                function: { name, arguments: JSON.stringify(input) },
              },
            ],
          },
          finish_reason: 'tool_calls',
        },
      ],
      usage: { prompt_tokens: 30, completion_tokens: 10, total_tokens: 40 },
    }),
  );
});
await new Promise((r) => mock.listen(0, '127.0.0.1', r));
baseURL = 'http://127.0.0.1:' + mock.address().port;
async function boot() {
  const probe = createServer();
  await new Promise((r) => probe.listen(0, '127.0.0.1', r));
  const port = probe.address().port;
  await new Promise((r) => probe.close(r));
  origin = 'http://127.0.0.1:' + port;
  child = spawn(
    process.execPath,
    [
      'node_modules/next/dist/bin/next',
      process.env.SMOKE_DEV === '1' ? 'dev' : 'start',
      '--hostname',
      '127.0.0.1',
      '--port',
      String(port),
    ],
    {
      cwd: project,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        DESKTOP_RUNTIME: process.env.SMOKE_DEV === '1' ? '0' : '1',
        NEXT_TEST_DIST: process.env.SMOKE_DEV === '1' ? '1' : '0',
        AGENT_DATA_DIRECTORY: dir,
        WORKFLOW_LOCAL_BASE_URL: process.env.WORKFLOW_OMIT_BASE_URL === '1' ? undefined : origin,
        NEXT_TELEMETRY_DISABLED: '1',
        LLM_BASE_URL: baseURL + '/v1',
        LLM_MODEL: 'fixture',
        LLM_API_KEY: 'fixture-not-secret',
        HTTPS_PROXY: '',
        RELAY_HTTPS_PROXY: '',
      },
    },
  );
  child.stdout.on('data', (b) => (log += b));
  child.stderr.on('data', (b) => (log += b));
  for (let i = 0; i < 160; i++) {
    try {
      if ((await fetch(origin)).ok) return;
    } catch {}
    if (child.exitCode !== null) throw Error(log);
    await wait(250);
  }
  throw Error(log);
}
async function stop() {
  if (child?.pid && child.exitCode === null) {
    const ended = new Promise((r) => child.once('exit', r));
    try {
      execFileSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } catch {}
    await ended;
  }
  await wait(200);
}
async function api(body) {
  const response = await fetch(origin + '/api/tasks', {
    method: body ? 'POST' : 'GET',
    headers: { Origin: origin, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json();
  if (result.engineError) throw Error(result.engineError);
  return { status: response.status, body: result };
}
async function until(id, predicate) {
  let last;
  for (let i = 0; i < 360; i++) {
    const r = await api();
    last = r.body.tasks.find((t) => t.id === id);
    if (last && predicate(last)) return last;
    if (last?.state === 'failed') throw Error(last.error + '\n' + log.slice(-8000));
    await wait(150);
  }
  throw Error(
    JSON.stringify({
      state: last?.state,
      error: last?.error,
      calls: last?.modelCalls,
      steps: last?.plan?.steps.map((s) => s.status),
    }) +
      '\n' +
      log.slice(-10000),
  );
}
try {
  await boot();
  const id = randomUUID(),
    sessionId = randomUUID();
  const created = await api({
    action: 'create',
    id,
    sessionId,
    model: 'default/relay/fixture',
    approvalMode: 'manual',
    goal: '下载本地测试文档，然后写入使用说明；逐步验收。',
  });
  assert.equal(created.status, 202, JSON.stringify(created));
  const planned = await until(id, (t) => t.state === 'awaiting_confirmation');
  assert.equal(planned.plan.steps.length, 2);
  assert.equal(calls, 1);
  assert.equal(downloadCount, 0);
  assert.equal((await api({ action: 'approve', id, planVersion: 99 })).status, 409);
  await stop();
  await boot();
  const restored = await until(id, (t) => t.state === 'awaiting_confirmation');
  assert.equal(restored.runId, planned.runId);
  assert.equal(calls, 1);
  await api({ action: 'approve', id, planVersion: 1 });
  await until(id, (t) => t.plan.steps[0].status === 'verified');
  await api({ action: 'pause', id });
  const paused = await until(id, (t) => t.state === 'paused');
  assert.equal(paused.plan.steps[0].status, 'verified');
  assert.equal(paused.plan.steps[1].status, 'pending');
  const path = join(paused.workspace, 'download.txt'),
    mtime = (await stat(path)).mtimeMs;
  const pausedCalls = calls;
  await stop();
  await boot();
  const pausedAgain = await until(id, (t) => t.state === 'paused');
  assert.equal(pausedAgain.runId, planned.runId);
  assert.equal(calls, pausedCalls);
  await api({ action: 'resume', id });
  const completed = await until(id, (t) => t.state === 'completed');
  assert.equal(completed.runId, planned.runId);
  assert.equal(completed.plan.steps.filter((s) => s.status === 'verified').length, 2);
  assert.equal(downloadCount, 1);
  assert.equal((await stat(path)).mtimeMs, mtime);
  assert.ok(completed.events.filter((e) => e.event === 'fresh-observation').length >= 2);
  assert.ok((await readFile(join(completed.workspace, 'report.md'), 'utf8')).includes('验证通过'));
  const report = await fetch(origin + '/api/tasks/report?id=' + id, {
    headers: { Origin: origin },
  });
  assert.equal(report.status, 200);
  const audit = await report.json();
  assert.equal(audit.versions.length, 1);
  const denied = await fetch(origin + '/api/tasks/report?id=' + id, {
    headers: { Origin: 'https://example.com' },
  });
  assert.equal(denied.status, 403);
  const revisedId = randomUUID();
  await api({
    action: 'create',
    id: revisedId,
    sessionId: randomUUID(),
    model: 'default/relay/fixture',
    approvalMode: 'manual',
    goal: '规划可修订任务',
  });
  await until(revisedId, (t) => t.state === 'awaiting_confirmation');
  const beforeRevisionDownloads = downloadCount;
  await api({ action: 'approve', id: revisedId, planVersion: 1, note: 'change-acceptance' });
  const revised = await until(
    revisedId,
    (t) => t.state === 'awaiting_confirmation' && t.planVersion === 2,
  );
  assert.equal(revised.approvedVersion, 1);
  assert.equal(revised.versions.length, 2);
  assert.equal(downloadCount, beforeRevisionDownloads);
  assert.equal((await api({ action: 'approve', id: revisedId, planVersion: 1 })).status, 409);
  await api({ action: 'approve', id: revisedId, planVersion: 2 });
  await until(revisedId, (t) => t.state === 'completed');
  const crashId = randomUUID();
  await api({
    action: 'create',
    id: crashId,
    sessionId: randomUUID(),
    model: 'default/relay/fixture',
    approvalMode: 'manual',
    goal: '模拟确认后后台突然退出',
  });
  const crash = await until(crashId, (t) => t.state === 'awaiting_confirmation');
  const approving = api({ action: 'approve', id: crashId, planVersion: 1 }).catch(() => {});
  await wait(30);
  await stop();
  await approving;
  await boot();
  // Killing the process can land either before a model step starts or while
  // it is in flight. A lost model result is a resumable repair boundary, not
  // evidence that the task/action succeeded. Exercise that real outcome too.
  const crashBoundary = await until(
    crashId,
    (t) => t.state === 'completed' || (t.state === 'blocked' && !!t.waitingToken),
  );
  if (crashBoundary.state === 'blocked') {
    assert.equal(crashBoundary.stopReason, 'model-error');
    await api({
      action: 'message',
      id: crashId,
      messageId: randomUUID(),
      text: '继续执行当前任务',
    });
  }
  const recovered = await until(crashId, (t) => t.state === 'completed');
  assert.equal(recovered.runId, crash.runId);
  assert.equal(downloadCount, 3);
  const networkId = randomUUID(),
    networkSession = randomUUID();
  await api({
    action: 'create',
    id: networkId,
    sessionId: networkSession,
    model: 'default/relay/fixture',
    goal: 'network-retry-fixture：下载并生成报告',
  });
  const interrupted = await until(networkId, (t) => t.state === 'blocked' && t.waitingToken);
  assert.equal(interrupted.stopReason, 'model-error');
  assert.equal(interrupted.approvedVersion, 1);
  const messageId = randomUUID();
  const retryBody = {
    action: 'message',
    id: networkId,
    messageId,
    text: '网络已经修复，现在重试以上任务',
  };
  assert.equal((await api(retryBody)).status, 202);
  assert.equal((await api(retryBody)).status, 202);
  await until(networkId, (t) => t.plan.steps[0].status === 'verified');
  assert.equal(
    (
      await api({
        action: 'message',
        id: networkId,
        messageId: randomUUID(),
        text: 'extra-fixture：请另外生成一个写有新增成功的文件',
      })
    ).status,
    202,
  );
  const continued = await until(networkId, (t) => t.state === 'completed');
  assert.equal(continued.runId, interrupted.runId);
  assert.equal(continued.plan.steps.length, 3);
  assert.equal(continued.plan.steps.filter((s) => s.status === 'verified').length, 3);
  assert.equal(downloadCount, 4);
  assert.equal(
    continued.events.filter(
      (e) => e.event === 'user-message' && JSON.parse(e.body_json).messageId === messageId,
    ).length,
    1,
  );
  const oldWorkspace = continued.workspace,
    oldMtime = (await stat(join(oldWorkspace, 'download.txt'))).mtimeMs;
  await api({
    action: 'message',
    id: networkId,
    messageId: randomUUID(),
    text: '完成后请再检查一次 extra-fixture',
    model: 'default/relay/fixture',
  });
  const followup = await until(networkId, (t) => t.state === 'completed' && t.execution === 1);
  assert.equal(followup.id, networkId);
  assert.equal(followup.workspace, oldWorkspace);
  assert.notEqual(followup.runId, continued.runId);
  assert.equal(downloadCount, 4);
  assert.equal((await stat(join(oldWorkspace, 'download.txt'))).mtimeMs, oldMtime);
  const scoped = await fetch(origin + '/api/tasks?sessionId=' + networkSession, {
    headers: { Origin: origin },
  }).then((r) => r.json());
  assert.equal(scoped.tasks.length, 1);
  const fixtureDB = new Database(join(dir, 'rollouts.sqlite'));
  const legacy = JSON.parse(
    fixtureDB.prepare('SELECT body_json FROM work_tasks WHERE id=?').get(networkId).body_json,
  );
  legacy.state = 'failed';
  legacy.error = 'Legacy fatal network error';
  fixtureDB
    .prepare('UPDATE work_tasks SET body_json=? WHERE id=?')
    .run(JSON.stringify(legacy), networkId);
  fixtureDB.close();
  assert.equal(
    (await api({ action: 'message', id: networkId, messageId: randomUUID(), text: '重试当前任务' }))
      .status,
    202,
  );
  const legacyRetried = await until(networkId, (t) => t.state === 'completed' && t.execution === 2);
  assert.equal(legacyRetried.workspace, oldWorkspace);
  assert.equal(legacyRetried.attempts.at(-1).state, 'failed');
  assert.equal(downloadCount, 4);
  const noop = await api({
    action: 'message',
    id: networkId,
    messageId: randomUUID(),
    text: '取消任务',
  });
  assert.equal(noop.status, 202);
  assert.equal(noop.body.state, 'completed');
  assert.equal(noop.body.execution, 2);
  const exported = await fetch(origin + '/api/history/export?sessionId=' + networkSession, {
    headers: { Origin: origin },
  }).then((r) => r.text());
  assert.ok(exported.includes('work-plan-version'));
  assert.ok(exported.includes('work-event'));
  // Genuine legacy shape: approved plan, terminal failed run, no work_context
  // and none of the new execution/requirements fields.
  const oldStore = new RolloutStore(dir),
    oldTasks = new WorkStore(oldStore),
    oldId = randomUUID(),
    oldSession = randomUUID();
  const old = oldTasks.create({
    id: oldId,
    sessionId: oldSession,
    owner: process.env.SMOKE_DEV === '1' ? 'web' : 'desktop',
    model: 'default/relay/fixture',
    goal: '先生成计划，等我确认后下载测试资料',
    approvalMode: 'initial',
  });
  oldStore.messages(oldSession, old.model, [
    { id: 'legacy-user', role: 'user', parts: [{ type: 'text', text: old.goal }] },
  ]);
  const planCopy = JSON.parse(JSON.stringify(planned.plan));
  planCopy.steps = planCopy.steps.map(({ status, checks, ...s }) =>
    JSON.parse(
      JSON.stringify(s).replaceAll(
        planned.workspace.replaceAll('\\', '\\\\'),
        old.workspace.replaceAll('\\', '\\\\'),
      ),
    ),
  );
  oldTasks.setPlan(oldId, planCopy, 0);
  oldTasks.update(oldId, 'legacy-fixture', (t) => {
    t.state = 'failed';
    t.approvedVersion = 1;
    t.runId = planned.runId;
    t.error = 'Old network failure';
    delete t.execution;
    delete t.requirementsVersion;
    delete t.plannedForRevision;
    delete t.approvalMode;
  });
  oldStore.close();
  assert.equal(
    (
      await api({
        action: 'message',
        id: oldId,
        messageId: randomUUID(),
        text: '网络已经解决，请重试原任务',
      })
    ).status,
    202,
  );
  const oldRetried = await until(oldId, (t) => t.state === 'completed');
  assert.equal(oldRetried.id, oldId);
  assert.equal(oldRetried.workspace, old.workspace);
  assert.equal(downloadCount, 5);
  const longId = randomUUID();
  await api({
    action: 'create',
    id: longId,
    sessionId: randomUUID(),
    model: 'default/relay/fixture',
    goal: 'long-run-fixture：超过40次调用后仍正常执行和验收',
  });
  const longTask = await until(longId, (t) => t.state === 'completed');
  assert.ok(longTask.modelCalls > 40);
  assert.equal(longTask.execution, 0);
  assert.equal(longTask.plan.steps.filter((s) => s.status === 'verified').length, 2);
  assert.ok(
    !longTask.events.some((e) => e.event === 'agent-paused' && e.body_json.includes('step-limit')),
  );
  const routeSession = randomUUID(),
    route = (text, targetId, id = randomUUID()) =>
      api({
        action: 'route',
        id,
        sessionId: routeSession,
        text,
        targetId,
        model: 'default/relay/fixture',
      });
  const firstRequest = randomUUID(),
    routeBefore = routingCalls;
  const first = await route(
    '新任务：route-download-fixture，下载并生成报告',
    undefined,
    firstRequest,
  );
  assert.equal(first.status, 202, JSON.stringify(first.body));
  const downloadId = first.body.taskId;
  assert.equal(routingCalls, routeBefore);
  const routeDownload = await until(downloadId, (t) => t.state === 'completed');
  assert.equal(
    (await route('新任务：route-download-fixture，下载并生成报告', undefined, firstRequest)).body
      .taskId,
    downloadId,
  );
  const second = await route('请制作 route-travel-fixture 旅行资料包');
  assert.equal(second.status, 202, JSON.stringify(second.body));
  const travelId = second.body.taskId;
  assert.notEqual(travelId, downloadId);
  const routeTravel = await until(travelId, (t) => t.state === 'completed');
  assert.notEqual(routeDownload.workspace, routeTravel.workspace);
  assert.equal(routeTravel.planVersion, 1);
  assert.equal(routeTravel.execution, 0);
  assert.equal(routeTravel.plan.steps.length, 2);
  await route('把旅行预算改成280元');
  const revisedTravel = await until(travelId, (t) => t.state === 'completed' && t.execution === 1);
  assert.equal(revisedTravel.workspace, routeTravel.workspace);
  const oldRetry = await route('重试之前的下载任务');
  assert.equal(oldRetry.body.taskId, downloadId);
  await until(downloadId, (t) => t.state === 'completed' && t.execution === 1);
  const unclear = await route('再处理一下那个');
  assert.equal(unclear.body.state, 'clarify');
  assert.ok(unclear.body.question.includes('旅行'));
  const scopedBefore = await fetch(origin + '/api/tasks?sessionId=' + routeSession, {
    headers: { Origin: origin },
  }).then((r) => r.json());
  assert.equal(scopedBefore.tasks.length, 2);
  assert.equal(scopedBefore.tasks[0].id, downloadId);
  assert.equal((await route('继续', networkId)).status, 409, 'Cannot target another conversation');
  const clarified = await route('我指的是旅行任务，把预算改成280元');
  assert.equal(clarified.body.taskId, travelId);
  await until(travelId, (t) => t.state === 'completed' && t.execution === 2);
  const switching = await route('新任务：route-switch-fixture');
  const switchingId = switching.body.taskId;
  await until(switchingId, (t) => t.modelCalls >= 2);
  const next = await route('新任务：切换后独立的文件整理');
  assert.equal(next.status, 202, JSON.stringify(next.body));
  // Do not poll the HTTP API here: it must hand off in the background even
  // when no browser tab is fetching /api/tasks.
  const queueDB = new Database(join(dir, 'rollouts.sqlite'), { readonly: true });
  try {
    let state;
    for (let i = 0; i < 360; i++) {
      state = JSON.parse(
        queueDB.prepare('SELECT body_json FROM work_tasks WHERE id=?').get(next.body.taskId)
          .body_json,
      ).state;
      if (state === 'completed') break;
      await wait(150);
    }
    assert.equal(state, 'completed', 'Queued task depends on browser polling');
  } finally {
    queueDB.close();
  }
  const nextDone = await until(next.body.taskId, (t) => t.state === 'completed');
  assert.ok(nextDone.events.some((e) => e.event === 'task-queued'));
  const previousPaused = await until(switchingId, (t) => t.state === 'paused');
  assert.ok(previousPaused.waitingToken);
  assert.equal((await route('继续', switchingId)).body.taskId, switchingId);
  await until(switchingId, (t) => t.state === 'completed');
  await stop();
  await boot();
  const restoredRouting = await fetch(origin + '/api/tasks?sessionId=' + routeSession, {
    headers: { Origin: origin },
  }).then((r) => r.json());
  assert.equal(restoredRouting.tasks[0].id, switchingId);
  assert.equal(restoredRouting.tasks.length, 4);
  assert.ok(restoredRouting.routing.find((r) => r.messageId === unclear.body.messageId).resolvedBy);
  const routeExport = await fetch(origin + '/api/history/export?sessionId=' + routeSession, {
    headers: { Origin: origin },
  }).then((r) => r.text());
  assert.ok(routeExport.includes('work-routing'));
  const sandboxId = randomUUID();
  const sbCreated = await api({
    action: 'create',
    id: sandboxId,
    sessionId: randomUUID(),
    model: 'default/relay/fixture',
    goal: 'sandbox-code-fixture：执行生成算法，导出报告并独立验收',
  });
  assert.equal(sbCreated.status, 202);
  sandboxWorkspace = sbCreated.body.workspace;
  const sbDone = await until(sandboxId, (t) => t.state === 'completed');
  assert.equal(sbDone.plan.steps[0].status, 'verified');
  assert.ok(
    sbDone.events.some(
      (e) =>
        e.event === 'tool-end' &&
        e.body_json.includes('sandboxStartProcess') &&
        e.body_json.includes('local-docker'),
    ),
  );
  assert.ok(
    sbDone.events.some(
      (e) => e.event === 'observation' && e.body_json.includes('sandboxReadProcessOutput'),
    ),
  );
  assert.ok(
    sbDone.events.some((e) => e.event === 'tool-end' && e.body_json.includes('sandboxExportFile')),
  );
  console.log(
    'PASS: durable Workflow -> real Docker generated code -> explicit artifact export -> independent file/hash acceptance',
  );
  console.log(
    JSON.stringify({
      passed: true,
      checks: [
        'durable WorkflowAgent',
        'explicit initial/manual approval',
        'pause and full restart',
        'no duplicate download',
        'version/acceptance guards',
        'model API failure resumes same run through message',
        'live requirement update auto-replans',
        'completed task follow-up keeps task/workspace',
        'legacy failed task retried in same conversation',
        'deduplicated user messages and model receipts',
        'complete work JSONL export',
        'over 40 model calls in one durable execution',
      ],
      longRunModelCalls: longTask.modelCalls,
      modelCalls: calls,
      downloadCount,
    }),
  );
  if (process.env.WORKFLOW_UI === '1') {
    await wait(500);
    const seed = new RolloutStore(dir),
      seedTasks = new WorkStore(seed);
    seedTasks.update(
      oldId,
      'agent-failed',
      (t) => {
        t.state = 'failed';
        t.error = 'Legacy UI retry fixture';
      },
      { message: 'Legacy UI retry fixture' },
    );
    await wait(25);
    const sibling = seedTasks.create({
      id: randomUUID(),
      sessionId: oldSession,
      owner: process.env.SMOKE_DEV === '1' ? 'web' : 'desktop',
      model: 'default/relay/fixture',
      goal: '同一旧对话中后来完成的另一条任务',
    });
    seedTasks.update(
      sibling.id,
      'task-verified',
      (t) => {
        t.state = 'completed';
        t.answer = '历史任务已完成';
      },
      { summary: '历史任务已完成' },
    );
    seedTasks.select(oldSession, sibling.id);
    seed.messages(oldSession, sibling.model, [
      { id: 'legacy-sibling-user', role: 'user', parts: [{ type: 'text', text: sibling.goal }] },
    ]);
    seed.close();
    const ui = spawn(
      join(project, 'node_modules/electron/dist/electron.exe'),
      ['tests/workflow-ui.cjs'],
      {
        cwd: project,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          ...process.env,
          WORK_UI_ORIGIN: origin,
          WORK_UI_PROFILE: join(dir, 'electron'),
          WORK_UI_RESULT: join(dir, 'ui.json'),
          WORK_UI_LEGACY_TASK: oldId,
        },
      },
    );
    let out = '';
    ui.stdout.on('data', (b) => (out += b));
    ui.stderr.on('data', (b) => (out += b));
    const code = await new Promise((r) => ui.on('exit', r));
    assert.equal(code, 0, out);
    console.log(await readFile(join(dir, 'ui.json'), 'utf8'));
  }
} catch (error) {
  await writeFile(join(project, 'data', 'dynamic-work-test-error.log'), log);
  throw error;
} finally {
  if (sandboxWorkspace) await new DockerCodeSandbox('work:' + sandboxWorkspace).stop();
  await stop();
  await new Promise((r) => mock.close(r));
  if (dirname(dir) !== root || !basename(dir).startsWith('dynamic-work-test-'))
    throw Error('Unsafe cleanup');
  await rm(dir, { recursive: true, force: true, maxRetries: 40, retryDelay: 150 });
}
