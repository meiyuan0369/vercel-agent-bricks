import type { WorkTask } from './work-types.ts';

export function initialApprovalMode(goal: string): 'auto' | 'initial' {
  if (/无需(?:我)?确认|不(?:需要|用)(?:我)?(?:再次)?确认/.test(goal)) return 'auto';
  return /(?:等(?:待)?我|经我|让我|需要我).{0,12}确认|先.{0,40}(?:计划|规划|方案).{0,20}(?:确认|同意)|先不要执行/s.test(
    goal,
  )
    ? 'initial'
    : 'auto';
}
export function requiresPlanApproval(task: WorkTask) {
  if (task.planVersion <= task.approvedVersion) return false;
  const mode = task.approvalMode ?? initialApprovalMode(task.goal);
  return (
    mode === 'manual' ||
    (mode === 'initial' && !task.initialConfirmed && task.approvedVersion === 0)
  );
}
