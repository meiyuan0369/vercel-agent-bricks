import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { workStore } from './work-store.ts';
import { terminal } from './work-types.ts';
import type { WorkTask } from './work-types.ts';
import type { WorkStore } from './work-store.ts';
import { canYieldDesktop, occupiesDesktop, normalizeWorkControl } from './work-intent.ts';
export const workflowOwner = () => (process.env.DESKTOP_RUNTIME === '1' ? 'desktop' : 'web');
function handoffDesktop(s: WorkStore, id: string, sessionId: string) {
  const other = s.list().find((t) => t.id !== id && occupiesDesktop(t));
  if (!other) return undefined;
  if (other.sessionId !== sessionId || other.owner !== workflowOwner())
    throw Error('另一个对话或入口正在工作，请先在原入口暂停它');
  if (s.list().some((t) => t.id !== id && t.queuedBehind && !terminal(t.state)))
    throw Error('已有任务正在等待切换，请等待切换完成');
  s.update(
    other.id,
    'pause-requested',
    (t) => {
      t.pauseRequested = true;
      t.state = 'pause_requested';
    },
    { reason: '切换到同一对话中的另一个任务', nextTaskId: id },
  );
  return other.id;
}
export function createWorkTask(input: Parameters<WorkStore['create']>[0]) {
  const s = workStore();
  return s.store.db
    .transaction(() => {
      const existing = s.list().find((t) => t.id === input.id);
      if (existing) {
        if (
          existing.sessionId !== input.sessionId ||
          existing.owner !== input.owner ||
          existing.goal !== input.goal
        )
          throw Error('任务 ID 已被使用');
        return existing;
      }
      if (s.store.history().sessions.find((t) => t.id === input.sessionId)?.running)
        throw Error('请等待当前聊天结束后再创建工作任务');
      const queuedBehind = handoffDesktop(s, input.id, input.sessionId),
        task = s.create(input);
      const created = queuedBehind
        ? s.update(
            task.id,
            'task-queued',
            (t) => {
              t.queuedBehind = queuedBehind;
            },
            { previousTaskId: queuedBehind },
          )
        : task;
      s.select(input.sessionId, task.id);
      s.store.messages(task.sessionId, task.model, [
        { id: 'work-request-' + task.id, role: 'user', parts: [{ type: 'text', text: task.goal }] },
      ]);
      return created;
    })
    .immediate();
}
function activateQueuedTask(s: WorkStore, task: WorkTask) {
  if (!task.queuedBehind) return task;
  if (
    !canYieldDesktop(s.get(task.queuedBehind)) ||
    s.list().some((t) => t.id !== task.id && occupiesDesktop(t))
  )
    return undefined;
  return s.update(
    task.id,
    'task-activated',
    (t) => {
      t.queuedBehind = undefined;
    },
    { message: '前一任务已停止后续操作，开始当前任务' },
  );
}
export async function wakeQueuedTasks(previousId: string) {
  const s = workStore();
  for (const next of s
    .list()
    .filter(
      (t) => t.queuedBehind === previousId && t.owner === workflowOwner() && !terminal(t.state),
    )) {
    try {
      await startWorkTask(next.id);
      if (s.get(next.id).pendingAction) await deliverAction(next.id);
    } catch (error) {
      s.update(next.id, 'task-start-pending', () => {}, { message: (error as Error).message });
    }
  }
}
const runtime = globalThis as typeof globalThis & {
  workWorkflowInit?: Promise<void>;
  workWorkflowDeliveries?: Map<string, Promise<void>>;
};
export async function ensureWorkflow(origin: string) {
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw Error('Workflow 仅支持本机入口');
  const s = workStore(),
    db = s.store.db,
    owner = workflowOwner();
  db.transaction(() => {
    const previous = db
      .prepare('SELECT pid FROM workflow_runtime_leases WHERE owner=?')
      .get(owner) as { pid: number } | undefined;
    if (previous && previous.pid !== process.pid) {
      let alive = true;
      try {
        process.kill(previous.pid, 0);
      } catch (e) {
        alive = (e as NodeJS.ErrnoException).code !== 'ESRCH';
      }
      if (alive) throw Error('此入口已有后台运行，请使用原窗口或退出旧后台');
    }
    db.prepare('INSERT OR REPLACE INTO workflow_runtime_leases VALUES (?,?,?)').run(
      owner,
      process.pid,
      origin,
    );
  }).immediate();
  process.env.WORKFLOW_TARGET_WORLD = 'local';
  process.env.WORKFLOW_LOCAL_BASE_URL = origin;
  process.env.WORKFLOW_LOCAL_DATA_DIR = resolve(s.store.directory, 'workflow', owner);
  runtime.workWorkflowInit ??= (async () => {
    const { getWorld } = await import('workflow/runtime');
    const world = await getWorld();
    await world.start?.();
  })().catch((e) => {
    runtime.workWorkflowInit = undefined;
    throw e;
  });
  await runtime.workWorkflowInit;
}
export async function startWorkTask(id: string) {
  const s = workStore(),
    previous = s.get(id);
  if (terminal(previous.state)) return previous;
  const task = activateQueuedTask(s, previous);
  if (!task) return previous;
  if (task.runId) return task;
  const { start } = await import('workflow/api'),
    { desktopWork } = await import('../../workflows/desktop-work.ts');
  let runId: string;
  try {
    runId = (
      await start(desktopWork, [id, task.execution ?? 0], {
        experimental_hook: { token: 'work-start:' + id + ':' + (task.execution ?? 0) },
      })
    ).runId;
  } catch (e) {
    const { HookConflictError } = await import('workflow/errors');
    if (!HookConflictError.is(e) || !e.conflictingRunId) throw e;
    runId = e.conflictingRunId;
  }
  return s.update(id, 'workflow-bound', (t) => {
    t.runId = runId;
  });
}
export async function continueWorkTask(
  id: string,
  text: string,
  messageId: string,
  model?: string,
  effort?: string,
) {
  const s = workStore();
  if (!/^[\w-]{1,100}$/.test(messageId) || !text.trim() || text.length > 12000)
    throw Error('消息无效');
  const changed = s.store.db
    .transaction(() => {
      const previous = s.get(id);
      if (previous.owner !== workflowOwner()) throw Error('请在创建任务的入口继续');
      if (s.hasMessage(id, messageId)) return previous;
      const controlText = normalizeWorkControl(text),
        simple = [
          '继续',
          '重试',
          '确认',
          '继续执行当前任务',
          '重试当前任务',
          '确认并继续',
        ].includes(controlText);
      const pause = ['暂停', '先暂停', '暂停任务'].includes(controlText),
        cancel = ['取消任务', '取消当前任务', '停止并结束任务'].includes(controlText);
      if ((pause || cancel) && terminal(previous.state)) {
        s.addMessage(id, messageId, text, false);
        return s.update(id, 'control-noop', () => {}, {
          message: '任务已经结束，未撤销已产生的结果。',
        });
      }
      if ((pause || cancel) && !terminal(previous.state)) {
        s.addMessage(id, messageId, text, false);
        return s.update(id, cancel ? 'cancel-requested' : 'pause-requested', (t) => {
          if (cancel) t.cancelRequested = true;
          else t.pauseRequested = true;
          if (cancel && t.waitingToken && !t.pendingAction)
            t.pendingAction = { id: messageId, token: t.waitingToken, action: 'cancel' };
          if (!t.waitingToken) t.state = 'pause_requested';
        });
      }
      const queuedBehind = previous.queuedBehind ?? handoffDesktop(s, id, previous.sessionId);
      if (queuedBehind && !previous.queuedBehind)
        s.update(
          id,
          'task-queued',
          (t) => {
            t.queuedBehind = queuedBehind;
          },
          { previousTaskId: queuedBehind },
        );
      s.select(previous.sessionId, id);
      s.addMessage(id, messageId, text, !simple);
      if (terminal(previous.state))
        return s.update(
          id,
          'attempt-started',
          (t) => {
            if (t.runId)
              (t.attempts ??= []).push({
                runId: t.runId,
                execution: t.execution ?? 0,
                state: t.state,
                error: t.error,
                answer: t.answer,
              });
            t.execution = (t.execution ?? 0) + 1;
            t.runId = undefined;
            t.state = 'planning';
            t.pauseRequested = false;
            t.cancelRequested = false;
            t.pendingAction = undefined;
            t.waitingToken = undefined;
            t.waitingKind = undefined;
            t.error = undefined;
            t.answer = undefined;
            t.stopReason = undefined;
            if (model) {
              t.model = model;
              t.effort = effort;
            }
          },
          { text, execution: (previous.execution ?? 0) + 1 },
        );
      if (previous.waitingToken && !previous.pendingAction)
        return s.update(
          id,
          'control-requested',
          (t) => {
            const action =
              previous.waitingKind === 'approval' &&
              simple &&
              ['确认', '确认并继续'].includes(controlText)
                ? 'approve'
                : previous.waitingKind === 'pause'
                  ? 'resume'
                  : 'retry';
            t.pendingAction = { id: messageId, token: t.waitingToken!, action };
          },
          { action: 'message', text },
        );
      return s.get(id);
    })
    .immediate();
  if (!changed.runId) return startWorkTask(id);
  if (changed.pendingAction) await deliverAction(id).catch(() => {});
  return s.get(id);
}
export function requestWorkAction(
  id: string,
  action: 'approve' | 'pause' | 'resume' | 'retry' | 'cancel',
  version?: number,
  note?: string,
) {
  const s = workStore(),
    task = s.get(id);
  if (terminal(task.state)) return task;
  if (task.owner !== workflowOwner()) throw Error('请在创建任务的入口操作');
  if (action === 'pause') {
    if (!['running', 'planning', 'created', 'pause_requested'].includes(task.state))
      throw Error('任务当前不在执行');
    return s.update(id, 'pause-requested', (t) => {
      t.pauseRequested = true;
      t.state = 'pause_requested';
    });
  }
  if (!task.waitingToken) {
    if (action === 'cancel')
      return s.update(id, 'cancel-requested', (t) => {
        t.cancelRequested = true;
        t.state = 'pause_requested';
      });
    throw Error('任务尚未停稳，请稍后继续');
  }
  if (task.pendingAction) {
    if (task.pendingAction.action !== action) throw Error('上一条控制指令尚未处理');
    return task;
  }
  if (action === 'approve' && (task.waitingKind !== 'approval' || task.planVersion !== version))
    throw Error('方案版本不匹配，请刷新');
  if (
    (action === 'resume' && task.waitingKind !== 'pause') ||
    (action === 'retry' && task.waitingKind !== 'repair')
  )
    throw Error('操作与任务状态不符');
  if (action !== 'cancel') {
    const queuedBehind = task.queuedBehind ?? handoffDesktop(s, id, task.sessionId);
    if (queuedBehind && !task.queuedBehind)
      s.update(
        id,
        'task-queued',
        (t) => {
          t.queuedBehind = queuedBehind;
        },
        { previousTaskId: queuedBehind },
      );
    s.select(task.sessionId, id);
  }
  return s.update(
    id,
    'control-requested',
    (t) => {
      t.pendingAction = { id: randomUUID(), token: t.waitingToken!, action };
      if (note?.trim()) t.userFeedback = note.trim().slice(0, 4000);
    },
    { action, version, note },
  );
}
export async function deliverAction(id: string) {
  const map = (runtime.workWorkflowDeliveries ??= new Map());
  if (map.has(id)) return map.get(id);
  const pending = (async () => {
    const s = workStore(),
      task = s.get(id);
    if (task.queuedBehind) return;
    const action = task.pendingAction;
    if (!action || action.deliveredAt) return;
    const { resumeHook } = await import('workflow/api');
    await resumeHook(action.token, { action: action.action, requestId: action.id });
    s.update(id, 'control-delivered', (t) => {
      if (t.pendingAction?.id === action.id) t.pendingAction.deliveredAt = new Date().toISOString();
    });
  })();
  map.set(id, pending);
  try {
    await pending;
  } finally {
    map.delete(id);
  }
}
export async function recoverTaskControls() {
  const s = workStore();
  for (const task of s.list().filter((t) => t.owner === workflowOwner() && !terminal(t.state))) {
    if (task.queuedBehind && !activateQueuedTask(s, task)) continue;
    if (!task.runId) await startWorkTask(task.id);
    if (task.pendingAction && !task.pendingAction.deliveredAt)
      await deliverAction(task.id).catch(() => {});
    if (task.runId) {
      const { getRun } = await import('workflow/api');
      const status = await getRun(task.runId).status;
      if (status === 'failed' || status === 'cancelled')
        s.update(task.id, 'engine-' + status, (t) => {
          if (!terminal(t.state)) {
            t.state = status === 'cancelled' ? 'cancelled' : 'failed';
            t.error = 'Workflow 引擎状态：' + status;
          }
        });
    }
  }
}
