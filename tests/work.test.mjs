import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, readFile, writeFile, lstat } from 'node:fs/promises';
import { resolve, join, dirname, basename } from 'node:path';
import { randomUUID } from 'node:crypto';
import { getStore } from '../src/storage/chat-store.ts';
import { WorkStore } from '../src/tasks/work-store.ts';
import { planSchema } from '../src/tasks/work-types.ts';
import { performWorkStep, verifyWorkStep, finishWorkStep } from '../src/tasks/work-steps.ts';
import { checkCriterion } from '../src/tasks/verification.ts';
import { writeNew, workspacePath } from '../src/files/workspace.ts';
import { readonlyWindowsTools } from '../src/agent/readonly-tools.ts';
const root = resolve('data');
await mkdir(root, { recursive: true });
const dir = await mkdtemp(join(root, 'work-unit-test-'));
process.env.AGENT_DATA_DIRECTORY = dir;
const db = getStore(),
  store = new WorkStore(db);
function task() {
  return store.create({
    id: randomUUID(),
    owner: 'web',
    sessionId: randomUUID(),
    model: 'fixture',
    goal: '写入中文报告',
    approvalMode: 'manual',
  });
}
function plan(t) {
  return planSchema.parse({
    goal: t.goal,
    reason: '根据用户要求',
    steps: [
      {
        id: 'a',
        title: '写报告',
        allowedTools: ['writeText'],
        dependsOn: [],
        preconditions: [],
        acceptance: [{ kind: 'file', path: join(t.workspace, 'report.md'), contains: '完成' }],
      },
    ],
  });
}
test('计划验证依赖环、版本冲突；保留条件未变的验收，改变条件则失效', () => {
  const t = task(),
    p = plan(t);
  p.steps[0].dependsOn = ['a'];
  assert.throws(() => store.setPlan(t.id, p, 0), /依赖环/);
  p.steps[0].dependsOn = [];
  store.setPlan(t.id, p, 0);
  assert.throws(() => store.setPlan(t.id, p, 0), /版本冲突/);
  store.update(t.id, 'fixture', (t) => {
    t.plan.steps[0].status = 'verified';
    t.approvedVersion = 1;
  });
  const newer = store.setPlan(t.id, { ...p, reason: '只调整说明' }, 1);
  assert.equal(newer.plan.steps[0].status, 'verified');
  assert.equal(newer.approvedVersion, 1);
  assert.equal(newer.planVersion, 2);
  p.steps[0].acceptance[0].contains = '新的标准';
  assert.equal(store.setPlan(t.id, p, 2).plan.steps[0].status, 'pending');
  assert.equal(store.versions(t.id).length, 3);
});
test('批准、允许工具、验收门禁与最终复核由程序执行', async () => {
  const t = task();
  store.setPlan(t.id, plan(t), 0);
  assert.ok(
    (await performWorkStep(t.id, 'a', 'writeText', { path: 'report.md', text: '完成' }, 'one'))
      .error,
  );
  store.update(t.id, 'approve', (t) => {
    t.approvedVersion = 1;
    t.state = 'running';
  });
  assert.ok(
    (await performWorkStep(t.id, 'a', 'windows_PowerShell', { command: 'bad' }, 'denied')).error,
  );
  assert.ok((await finishWorkStep(t.id, '不能冒充完成')).error);
  const result = await performWorkStep(
    t.id,
    'a',
    'writeText',
    { path: 'report.md', text: '完成' },
    'one',
  );
  assert.equal(result.outcome, 'returned');
  assert.equal(store.get(t.id).plan.steps[0].status, 'running');
  assert.equal((await verifyWorkStep(t.id, 'a')).passed, true);
  await writeFile(join(t.workspace, 'report.md'), '被外部改变');
  assert.ok((await finishWorkStep(t.id, '完成')).error);
  assert.equal(store.get(t.id).state, 'running');
  await writeFile(join(t.workspace, 'report.md'), '完成');
  await verifyWorkStep(t.id, 'a');
  assert.equal((await finishWorkStep(t.id, '完成')).state, 'completed');
});
test('中断留下 started 意图时不重放写入，而是标成未知并阻塞', async () => {
  const t = task();
  store.setPlan(t.id, plan(t), 0);
  store.update(t.id, 'approve', (t) => {
    t.approvedVersion = 1;
    t.state = 'running';
  });
  db.db
    .prepare('INSERT INTO work_effects VALUES (?,?,?,?,?,NULL)')
    .run(t.id, 'uncertain', 'writeText', '{}', 'started');
  assert.equal(
    (
      await performWorkStep(
        t.id,
        'a',
        'writeText',
        { path: 'report.md', text: '完成' },
        'uncertain',
      )
    ).status,
    'unknown',
  );
  assert.equal(store.get(t.id).state, 'blocked');
  await assert.rejects(lstat(join(t.workspace, 'report.md')), /ENOENT/);
});
test('前提不满足阻止动作；unknown 不视为通过', async () => {
  const t = task(),
    p = plan(t);
  p.steps[0].preconditions = [
    { kind: 'file', path: join(t.workspace, 'required.txt'), type: 'file' },
  ];
  store.setPlan(t.id, p, 0);
  store.update(t.id, 'approve', (t) => {
    t.approvedVersion = 1;
    t.state = 'running';
  });
  assert.equal(
    (
      await performWorkStep(
        t.id,
        'a',
        'writeText',
        { path: 'report.md', text: '完成' },
        'precondition',
      )
    ).status,
    'blocked',
  );
  const unknown = await checkCriterion({
    kind: 'web',
    mode: 'http',
    url: 'http://127.0.0.1:1',
    textIncludes: 'example',
  });
  assert.equal(unknown.status, 'unknown');
});
test('持久化工作区拒绝路径逃逸和不同内容覆盖，可核对并复用相同文件', async () => {
  const t = task();
  await assert.rejects(workspacePath(t.workspace, '../outside.txt'), /工作目录/);
  await writeNew(t.workspace, 'same.txt', Buffer.from('hello'));
  assert.equal((await writeNew(t.workspace, 'same.txt', Buffer.from('hello'))).reused, true);
  await assert.rejects(writeNew(t.workspace, 'same.txt', Buffer.from('changed')), /拒绝覆盖/);
  assert.equal(await readFile(join(t.workspace, 'same.txt'), 'utf8'), 'hello');
});
test('聊天模式只注册读工具，并去掉 Snapshot 的保存截图参数', async () => {
  let received;
  const tools = readonlyWindowsTools({
    windows_PowerShell: {},
    windows_Click: {},
    windows_Snapshot: {
      execute: async (input) => {
        received = input;
        return 'ok';
      },
    },
  });
  assert.deepEqual(Object.keys(tools), ['windows_Snapshot']);
  await tools.windows_Snapshot.execute({ save_path: 'D:/bad.png', use_dom: true }, {});
  assert.equal(received.save_path, undefined);
  assert.equal(received.use_dom, true);
});
test('连续验收失败会持久化停止原因，不能靠反复自报完成消除失败', async () => {
  const t = task();
  store.setPlan(t.id, plan(t), 0);
  store.update(t.id, 'approve', (t) => {
    t.approvedVersion = 1;
    t.state = 'running';
  });
  for (let i = 0; i < 3; i++) assert.equal((await verifyWorkStep(t.id, 'a')).passed, false);
  assert.equal(store.get(t.id).state, 'blocked');
  assert.equal(store.get(t.id).stopReason, 'repeated-failure');
});
test('默认自动批准内部计划，明确要求确认时只在首次等待', () => {
  const t = store.create({
    id: randomUUID(),
    owner: 'web',
    sessionId: randomUUID(),
    model: 'fixture',
    goal: '写入报告',
  });
  assert.equal(store.setPlan(t.id, plan(t), 0).approvedVersion, 1);
  assert.equal(store.setPlan(t.id, plan(t), 1).approvedVersion, 2);
  const initial = store.create({
    id: randomUUID(),
    owner: 'web',
    sessionId: randomUUID(),
    model: 'fixture',
    goal: '先生成计划，等我确认后执行',
  });
  assert.equal(store.setPlan(initial.id, plan(initial), 0).approvedVersion, 0);
  store.update(initial.id, 'user-approved', (t) => {
    t.approvedVersion = 1;
    t.initialConfirmed = true;
  });
  assert.equal(store.setPlan(initial.id, plan(initial), 1).approvedVersion, 2);
});
test('新要求阻止旧动作与旧验收宣告完成；收件箱重试不重复追加', async () => {
  const t = task();
  store.setPlan(t.id, plan(t), 0);
  store.update(t.id, 'approve', (t) => {
    t.approvedVersion = 1;
    t.state = 'running';
  });
  const mid = randomUUID();
  store.addMessage(t.id, mid, '报告还要包含作者');
  store.addMessage(t.id, mid, '报告还要包含作者');
  assert.equal(store.get(t.id).requirementsVersion, 1);
  assert.equal(store.events(t.id).filter((e) => e.event === 'user-message').length, 1);
  assert.match(
    (await performWorkStep(t.id, 'a', 'writeText', { path: 'report.md', text: '完成' }, 'stale'))
      .error,
    /新增了要求/,
  );
  assert.ok((await finishWorkStep(t.id, '忽略新要求')).error);
  const exported = [...db.sessionExport(t.sessionId)].map((line) => JSON.parse(line));
  assert.equal(exported.filter((r) => r.record === 'work-task').length, 1);
  assert.equal(exported.filter((r) => r.record === 'work-plan-version').length, 1);
  assert.ok(exported.some((r) => r.record === 'work-event' && r.event === 'user-message'));
});
after(async () => {
  db.close();
  if (dirname(dir) !== root || !basename(dir).startsWith('work-unit-test-'))
    throw Error('Unsafe cleanup');
  await rm(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
});
