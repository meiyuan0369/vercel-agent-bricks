import { workStore } from './work-store.ts';
import { planSchema, terminal, type WorkTask, type PlanInput, type Check } from './work-types.ts';
import { checkAll } from './verification.ts';
import { freshDesktop, releaseDesktop, textOf } from './native-tools.ts';
import { toolCatalog, executeAction, executeObservation } from './work-tools.ts';
import { RunGuard, guardPolicyFromEnv, classifyOutcome } from '../agent/run-guard.ts';
import { nativeTools } from './native-tools.ts';
import type { ToolResultOutput } from '@ai-sdk/provider-utils';
import { requiresPlanApproval } from './plan-policy.ts';
import type { ModelMessage } from 'ai';

const snapshot = (t: WorkTask) => ({
  id: t.id,
  state: t.state,
  workspace: t.workspace,
  planVersion: t.planVersion,
  approvedVersion: t.approvedVersion,
  plan: t.plan,
  resumeGeneration: t.resumeGeneration,
  observation: t.observation,
  error: t.error,
  userFeedback: t.userFeedback,
  requirementsVersion: t.requirementsVersion,
  plannedForRevision: t.plannedForRevision,
});
async function wakeTaskQueue(id: string) {
  if (
    !workStore()
      .list()
      .some((t) => t.queuedBehind === id && !terminal(t.state))
  )
    return;
  const { wakeQueuedTasks } = await import('./workflow-runtime.ts');
  await wakeQueuedTasks(id);
}
function evaluateWorkGuard(id: string, generation: number) {
  const store = workStore(),
    guard = new RunGuard(guardPolicyFromEnv()),
    events = store.events(id) as { event: string; body_json: string }[];
  // A program-verified subtask is an actual progress boundary. A model's text
  // claiming progress never resets these counters.
  const latestProgress = events.findLastIndex(
    (e) => e.event === 'acceptance' && JSON.parse(e.body_json).passed === true,
  );
  for (const event of events.slice(latestProgress + 1)) {
    const e = JSON.parse(event.body_json);
    if (e.generation !== generation) continue;
    if (event.event === 'tool-end' || event.event === 'observation')
      guard.record(
        e.name,
        e.input,
        e.name === 'windows_Snapshot' ? { text: textOf(e.output) } : e.output,
        e.failed,
      );
    if (event.event === 'acceptance' && !e.passed)
      guard.record('verifySubtask', { subtaskId: e.subtaskId }, { success: false }, false);
  }
  if (guard.halted)
    store.update(
      id,
      'guard-stopped',
      (t) => {
        t.state = 'blocked';
        t.stopReason = guard.summary().reason;
        t.error = guard.summary().message;
      },
      { control: guard.summary() },
    );
}
export async function initializeWorkStep(id: string) {
  'use step';
  const store = workStore(),
    task = store.update(id, 'agent-started', (t) => {
      if (t.state === 'created') t.state = 'planning';
    });
  // A conversation can contain unrelated tasks. Only this task's original
  // goal and own persisted continuation are executable context; other tasks
  // remain searchable reference material, never inherited obligations.
  const history = [{ role: 'user', content: task.goal }];
  // RAG remains local; retrieval failures do not prevent task recovery.
  let memory: unknown;
  try {
    const { MemoryIndex } = await import('../storage/memory-index.ts');
    memory = (await new MemoryIndex(store.store).search(task.goal)).hits.filter(
      (h) => h.eligible ?? h.distance <= 0.45,
    );
  } catch {
    memory = [];
  }
  return {
    task,
    history,
    memory,
    continuation: store.context(id),
    tools: await toolCatalog(task.workspace),
  };
}
export async function gateWorkStep(id: string) {
  'use step';
  const s = workStore(),
    task = s.get(id);
  if (task.cancelRequested || task.state === 'cancelled') {
    await releaseDesktop();
    const cancelled = s.update(id, 'cancelled', (t) => {
      t.state = 'cancelled';
    });
    await wakeTaskQueue(id);
    return { kind: 'cancel' as const, task: cancelled };
  }
  const needsReplan = (task.requirementsVersion ?? 0) > (task.plannedForRevision ?? 0);
  if (task.planVersion > task.approvedVersion && !needsReplan) {
    if (requiresPlanApproval(task)) return { kind: 'approval' as const, task };
    return {
      kind: 'ready' as const,
      task: s.update(id, 'plan-auto-approved', (t) => {
        t.approvedVersion = t.planVersion;
      }),
    };
  }
  if (task.state === 'blocked') return { kind: 'repair' as const, task };
  if (task.pauseRequested || task.state === 'paused') return { kind: 'pause' as const, task };
  return { kind: 'ready' as const, task };
}
export async function publishWorkWaitStep(
  id: string,
  kind: 'approval' | 'pause' | 'repair',
  token: string,
) {
  'use step';
  await releaseDesktop();
  const waiting = workStore().update(id, 'waiting-' + kind, (t) => {
    t.state =
      kind === 'approval' ? 'awaiting_confirmation' : kind === 'pause' ? 'paused' : 'blocked';
    t.waitingKind = kind;
    t.waitingToken = token;
  });
  await wakeTaskQueue(id);
  return waiting;
}
export async function consumeWorkControlStep(id: string, token: string) {
  'use step';
  return workStore().update(id, 'control-consumed', (t) => {
    const action = t.pendingAction;
    if (!action || action.token !== token) throw Error('控制指令不匹配');
    if (action.action === 'cancel') {
      t.state = 'cancelled';
      t.cancelRequested = true;
    } else {
      if (action.action === 'approve') {
        t.approvedVersion = t.planVersion;
        t.initialConfirmed = true;
      }
      t.state = 'running';
      t.pauseRequested = false;
      t.error = undefined;
      t.resumeGeneration++;
    }
    t.pendingAction = undefined;
    t.waitingToken = undefined;
    t.waitingKind = undefined;
  });
}
export async function observeRecoveryStep(id: string) {
  'use step';
  const store = workStore(),
    task = store.get(id);
  let content: unknown;
  try {
    content = await freshDesktop();
  } catch (error) {
    content = { unavailable: true, error: (error as Error).message };
  }
  const checks: { id: string; checks: Check[] }[] = [];
  for (const step of task.plan?.steps ?? []) {
    if (step.status === 'verified')
      checks.push({ id: step.id, checks: await checkAll(step.acceptance) });
  }
  return store.update(
    id,
    'fresh-observation',
    (t) => {
      t.observation = {
        generation: t.resumeGeneration,
        at: new Date().toISOString(),
        content,
        pid: process.pid,
      };
      for (const row of checks) {
        const step = t.plan?.steps.find((s) => s.id === row.id);
        if (step) {
          step.checks = row.checks;
          if (row.checks.some((c) => c.status !== 'passed')) step.status = 'blocked';
        }
      }
    },
    { generation: task.resumeGeneration, checks, content },
  );
}
export async function readWorkStep(id: string) {
  'use step';
  return snapshot(workStore().get(id));
}
export async function planWorkStep(id: string, input: PlanInput & { expectedVersion: number }) {
  'use step';
  try {
    const plan = planSchema.parse(input);
    return snapshot(workStore().setPlan(id, plan, input.expectedVersion));
  } catch (error) {
    return { error: (error as Error).message };
  }
}
export async function observeWorkStep(id: string, name: string, input: Record<string, unknown>) {
  'use step';
  const s = workStore(),
    generation = s.get(id).resumeGeneration;
  try {
    const output = await executeObservation(name, input, s.get(id).workspace);
    s.update(id, 'observation', () => {}, { name, input, output, generation });
    evaluateWorkGuard(id, generation);
    return output;
  } catch (error) {
    const output = { error: (error as Error).message };
    s.update(id, 'observation', () => {}, { name, input, output, failed: true, generation });
    evaluateWorkGuard(id, generation);
    return output;
  }
}
export async function performWorkStep(
  id: string,
  subtaskId: string,
  name: string,
  input: Record<string, unknown>,
  callId: string,
) {
  'use step';
  const store = workStore(),
    task = store.get(id),
    step = task.plan?.steps.find((s) => s.id === subtaskId);
  if (
    terminal(task.state) ||
    task.pauseRequested ||
    task.cancelRequested ||
    task.approvedVersion !== task.planVersion ||
    !step
  )
    return { error: '任务未批准、已暂停，或子任务不存在；没有执行动作' };
  if ((task.requirementsVersion ?? 0) > (task.plannedForRevision ?? 0))
    return { error: '用户新增了要求，请先更新计划；旧动作没有执行' };
  if (step.status === 'verified') return { error: '此子任务已验收，不重复执行' };
  if (!step.allowedTools.includes(name))
    return { error: '工具不在此子任务批准的 allowedTools 中，需要修订计划后重新确认' };
  if (
    step.dependsOn.some((dep) => task.plan!.steps.find((s) => s.id === dep)?.status !== 'verified')
  )
    return { error: '依赖子任务尚未验收' };
  if (name.startsWith('windows_')) {
    const previousPid = (task.observation as { pid?: number } | undefined)?.pid;
    if (previousPid !== process.pid) {
      let content: unknown;
      try {
        content = await freshDesktop();
      } catch (e) {
        content = { error: (e as Error).message };
      }
      store.update(id, 'restart-preflight', (t) => {
        t.state = 'blocked';
        t.error =
          '后台进程已更换；已重新观察，但旧原生动作不会直接执行。继续后模型需根据新现场重新决定。';
        t.observation = {
          generation: t.resumeGeneration,
          at: new Date().toISOString(),
          content,
          pid: process.pid,
        };
      });
      return { status: 'blocked', needsFreshDecision: true, content };
    }
    if (
      /^windows_(Click|Type|Scroll|Drag|Move|Shortcut|Key)/i.test(name) &&
      !step.preconditions.some(
        (c) => (c.kind === 'window' && c.focused) || (c.kind === 'web' && c.mode === 'active-tab'),
      )
    )
      return {
        error: '鼠标/键盘动作需要 focused=true 的窗口前提或 active-tab 页面前提，请修订计划',
      };
  }
  const preconditions = await checkAll(step.preconditions);
  if (preconditions.some((c) => c.status !== 'passed')) {
    store.update(
      id,
      'precondition-failed',
      (t) => {
        t.state = 'blocked';
        t.error = '执行前提不满足，需要重新观察或修订计划';
      },
      { subtaskId, preconditions },
    );
    return { status: 'blocked', preconditions };
  }
  const latest = store.get(id);
  if (
    latest.pauseRequested ||
    latest.cancelRequested ||
    latest.approvedVersion !== task.planVersion ||
    (latest.requirementsVersion ?? 0) > (latest.plannedForRevision ?? 0)
  )
    return { status: 'paused', message: '检查前提期间收到暂停/取消或需求变更，动作未执行' };
  const row = store.store.db
    .prepare('SELECT status,output_json FROM work_effects WHERE task_id=? AND call_id=?')
    .get(id, callId) as { status: string; output_json?: string } | undefined;
  if (row && ['returned', 'failed'].includes(row.status))
    return {
      outcome: row.status,
      output: store.store.assets.hydrate(JSON.parse(row.output_json!)),
      acceptance: '尚未验收，请调用 verifySubtask',
    };
  if (row) {
    store.update(
      id,
      'effect-unknown',
      (t) => {
        t.state = 'blocked';
        t.error = '上次操作的结果未知。恢复后先回查，不能自动重放此调用。';
      },
      { callId, name, input },
    );
    return { status: 'unknown', message: '结果未知，未重放；请观察状态再决定后续方案' };
  }
  // Commit the intent BEFORE the external side effect. A crash after this
  // point never authorizes blind re-execution of the same call ID.
  store.store.db
    .prepare('INSERT INTO work_effects VALUES (?,?,?,?,?,NULL)')
    .run(id, callId, name, JSON.stringify(input), 'started');
  store.update(
    id,
    'tool-start',
    (t) => {
      const s = t.plan!.steps.find((s) => s.id === subtaskId)!;
      s.status = 'running';
      t.state = 'running';
    },
    { subtaskId, callId, name, input },
  );
  let output: unknown,
    failed = false;
  try {
    output = await executeAction(task.workspace, name, input, callId);
  } catch (error) {
    failed = true;
    output = { error: (error as Error).message };
  }
  const outcome = classifyOutcome(output, failed, name);
  const unknown =
    outcome === 'timed-out' ||
    outcome === 'blocked' ||
    (failed &&
      (name.startsWith('windows_') ||
        /^sandbox(?:StartProcess|SendInput|StopProcess)$/.test(name)));
  const archived = store.store.assets.archive(output ?? null, {
    type: 'work-effect',
    id: id + ':' + callId,
    sessionId: task.sessionId,
  });
  store.store.db
    .prepare('UPDATE work_effects SET status=?,output_json=? WHERE task_id=? AND call_id=?')
    .run(
      unknown ? 'unknown' : outcome === 'failed' ? 'failed' : 'returned',
      JSON.stringify(archived),
      id,
      callId,
    );
  store.update(
    id,
    'tool-end',
    (t) => {
      if (outcome === 'blocked' || unknown) {
        t.state = 'blocked';
        t.error = '系统接管、超时或原生调用结果未知，请核实真实状态再继续';
      }
    },
    { subtaskId, callId, name, input, output, failed, outcome, generation: task.resumeGeneration },
  );
  evaluateWorkGuard(id, task.resumeGeneration);
  return { outcome, output, acceptance: '尚未验收，请调用 verifySubtask' };
}
performWorkStep.maxRetries = 0;
export async function verifyWorkStep(id: string, subtaskId: string) {
  'use step';
  const store = workStore(),
    task = store.get(id),
    step = task.plan?.steps.find((s) => s.id === subtaskId);
  if (!step || task.approvedVersion !== task.planVersion)
    return { error: '子任务不存在或计划未确认' };
  if (
    step.dependsOn.some((dep) => task.plan!.steps.find((s) => s.id === dep)?.status !== 'verified')
  )
    return { error: '依赖尚未验收' };
  const checks = await checkAll(step.acceptance),
    passed = checks.every((c) => c.status === 'passed');
  store.update(
    id,
    'acceptance',
    (t) => {
      const s = t.plan!.steps.find((s) => s.id === subtaskId)!;
      s.checks = checks;
      s.status = passed ? 'verified' : 'blocked';
    },
    { subtaskId, checks, passed, generation: task.resumeGeneration },
  );
  evaluateWorkGuard(id, task.resumeGeneration);
  return { subtaskId, passed, checks };
}
export async function finishWorkStep(id: string, summary: string) {
  'use step';
  const store = workStore(),
    task = store.get(id);
  if (
    !task.plan ||
    task.approvedVersion !== task.planVersion ||
    task.plan.steps.some((s) => s.status !== 'verified') ||
    (task.requirementsVersion ?? 0) > (task.plannedForRevision ?? 0)
  )
    return { error: '存在未验收子任务或尚未纳入计划的新要求，不能完成任务' };
  for (const step of task.plan.steps) {
    const result = await verifyWorkStep(id, step.id);
    if (!('passed' in result) || !result.passed) return { error: '最终复核未通过', result };
  }
  return snapshot(
    store.update(
      id,
      'task-verified',
      (t) => {
        t.state = 'completed';
        t.answer = summary;
      },
      { summary },
    ),
  );
}
export async function recordModelStep(
  id: string,
  step: {
    text: string;
    reasoning: unknown;
    usage: unknown;
    finishReason: string;
    toolCalls?: unknown;
    toolResults?: unknown;
  },
  messages: ModelMessage[] = [],
  execution = 0,
) {
  'use step';
  const store = workStore();
  return store.store.db
    .transaction(() => {
      const result = store.update(
        id,
        'model-step',
        (t) => {
          t.modelCalls++;
        },
        { ...step },
      );
      if (messages.length) store.saveContext(id, execution, messages);
      return result;
    })
    .immediate();
}
export async function pauseModelFailureStep(id: string, message: string) {
  'use step';
  await releaseDesktop();
  return workStore().update(
    id,
    'model-error',
    (t) => {
      t.state = 'blocked';
      t.error = message.slice(0, 1000);
      t.stopReason = 'model-error';
    },
    { message: message.slice(0, 1000), resumable: true },
  );
}
export async function pauseIncompleteStep(id: string, answer: string, reason: string) {
  'use step';
  return workStore().update(
    id,
    'agent-paused',
    (t) => {
      if (!terminal(t.state)) {
        t.state = 'blocked';
        t.stopReason = reason;
        t.error =
          reason === 'step-limit'
            ? '达到本段模型调用上限，尚未全部验收。可检查进展后继续。'
            : '模型本轮停止，但任务尚未全部验收。可补充要求后继续。';
      }
      t.answer = answer;
    },
    { reason, answer },
  );
}
export async function failWorkStep(id: string, message: string) {
  'use step';
  await releaseDesktop();
  const failed = workStore().update(
    id,
    'agent-failed',
    (t) => {
      if (!terminal(t.state)) {
        t.state = 'failed';
        t.error = message.slice(0, 1000);
      }
    },
    { message: message.slice(0, 1000) },
  );
  await wakeTaskQueue(id);
  return failed;
}
export async function settleWorkStep(id: string) {
  'use step';
  await releaseDesktop();
  const store = workStore(),
    task = store.get(id),
    session = store.store.history().sessions.find((s) => s.id === task.sessionId);
  if (task.state === 'completed')
    store.store.messages(task.sessionId, session?.model ?? task.model, [
      {
        id: 'work-' + id,
        role: 'assistant',
        parts: [
          {
            type: 'text',
            text:
              (task.answer ?? '任务验收完成') +
              '\n\n工作任务：' +
              id +
              '（详细计划与证据见任务中心）',
          },
        ],
      },
    ]);
  await wakeTaskQueue(id);
  return { state: task.state };
}
export async function workModelOutputStep(
  name: string,
  output: unknown,
): Promise<ToolResultOutput> {
  'use step';
  if (name.startsWith('windows_')) {
    const definition = (await nativeTools())[name],
      wrapped = output as { outcome?: string; output?: unknown };
    if (definition?.toModelOutput) {
      const converted = await definition.toModelOutput({
        toolCallId: 'work-model-output',
        input: {},
        output: wrapped?.outcome ? wrapped.output : output,
      });
      if (converted.type === 'content' && wrapped?.outcome)
        return {
          ...converted,
          value: [
            { type: 'text', text: '调用分类：' + wrapped.outcome + '。任务仍需独立验收。' },
            ...converted.value,
          ],
        };
      return converted;
    }
  }
  return { type: 'json', value: JSON.parse(JSON.stringify(output ?? null)) };
}
