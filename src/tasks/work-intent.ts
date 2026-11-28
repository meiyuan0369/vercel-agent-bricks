import { z } from 'zod';
import type { WorkTask } from './work-types.ts';

export const intentSchema = z.object({
  intent: z.enum(['new_task', 'continue_task', 'clarify']),
  targetTaskId: z.string().nullable(),
  confidence: z.number().min(0).max(1),
  reason: z.string().max(500),
  question: z.string().nullable(),
});
export type WorkIntent = z.infer<typeof intentSchema>;
export const normalizeWorkControl = (text: string) => text.trim().replace(/[。！!\s]+$/u, '');
export function explicitWorkIntent(
  text: string,
  tasks: WorkTask[],
  focusId?: string,
  targetId?: string,
): WorkIntent | undefined {
  const selected = tasks.find((t) => t.id === (targetId ?? focusId)) ?? tasks[0],
    value = text.trim();
  const result = (
    intent: WorkIntent['intent'],
    target: WorkTask | undefined,
    reason: string,
  ): WorkIntent => ({
    intent,
    targetTaskId: target?.id ?? null,
    confidence: 1,
    reason,
    question: null,
  });
  if (targetId) {
    const target = tasks.find((t) => t.id === targetId);
    if (!target) throw Error('指定任务不属于此对话');
    return result('continue_task', target, '用户明确选择了任务');
  }
  if (
    /^(?:(?:请|帮我|请帮我)\s*)?(?:(?:开始|创建|新建|开启|另开)(?:一个|一项|个|项)?(?:新(?:的)?)?(?:工作)?任务|(?:这是|下面是|接下来是|现在是)(?:一个|一项)?新任务|新任务)(?:[：:，,。\s]|$)/u.test(
      value,
    )
  )
    return result('new_task', undefined, '用户明确开始新任务');
  if (
    /^(?:继续|重试|确认|继续执行当前任务|重试当前任务|确认并继续|暂停|先暂停|暂停任务|取消任务|取消当前任务|停止并结束任务)[。！!\s]*$/u.test(
      value,
    )
  )
    return selected
      ? result('continue_task', selected, '用户明确控制当前任务')
      : {
          ...result('clarify', undefined, '没有可继续的工作任务'),
          question: '当前没有工作任务，请告诉我需要完成什么目标。',
        };
  if (!tasks.length) return result('new_task', undefined, '此对话尚无工作任务');
}
export function validateWorkIntent(value: unknown, tasks: WorkTask[]): WorkIntent {
  const parsed = intentSchema.parse(value);
  if (parsed.intent === 'continue_task' && !tasks.some((t) => t.id === parsed.targetTaskId))
    throw Error('模型选择了不属于此对话的任务');
  if (parsed.intent === 'new_task' && parsed.targetTaskId !== null)
    throw Error('新任务不应绑定旧任务');
  if (parsed.intent === 'clarify' || parsed.confidence < 0.75)
    return {
      ...parsed,
      intent: 'clarify',
      targetTaskId: null,
      question:
        parsed.question?.trim() ||
        '这是一个独立的新任务，还是对前面某个任务的补充？请说明要继续的任务。',
    };
  return parsed;
}

// A Hook waiting for input has released desktop control. An in-flight model or
// native action must reach that boundary before another task can take over.
export const canYieldDesktop = (t: WorkTask) =>
  ['completed', 'cancelled', 'failed'].includes(t.state) ||
  (!!t.waitingToken &&
    !t.pendingAction &&
    ['paused', 'blocked', 'awaiting_confirmation'].includes(t.state));
export const occupiesDesktop = (t: WorkTask) => !t.queuedBehind && !canYieldDesktop(t);
