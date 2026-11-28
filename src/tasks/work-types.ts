import { z } from 'zod';

export const criterionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('file'),
    path: z.string().min(1),
    type: z.enum(['file', 'directory']).default('file'),
    minBytes: z.number().int().nonnegative().optional(),
    sha256: z
      .string()
      .regex(/^[a-f0-9]{64}$/i)
      .optional(),
    contains: z.string().min(1).optional(),
  }),
  z.object({
    kind: z.literal('window'),
    titleIncludes: z.string().min(1),
    process: z.string().optional(),
    focused: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal('web'),
    url: z.url(),
    textIncludes: z.string().min(1),
    mode: z.enum(['http', 'active-tab']).default('http'),
  }),
]);
export const planSchema = z.object({
  goal: z.string().min(1).max(2000),
  reason: z.string().min(1).max(1000),
  steps: z
    .array(
      z.object({
        id: z.string().regex(/^[\w-]{1,50}$/),
        title: z.string().min(1).max(300),
        allowedTools: z.array(z.string().min(1)).min(1).max(12),
        dependsOn: z.array(z.string()).max(20),
        preconditions: z.array(criterionSchema).max(10),
        acceptance: z.array(criterionSchema).min(1).max(10),
      }),
    )
    .min(1)
    .max(30),
});
export type Criterion = z.infer<typeof criterionSchema>;
export type PlanInput = z.infer<typeof planSchema>;
export type Check = {
  criterion: Criterion;
  status: 'passed' | 'failed' | 'unknown';
  observedAt: string;
  evidence: unknown;
};
export type WorkStep = PlanInput['steps'][number] & {
  status: 'pending' | 'running' | 'verified' | 'blocked';
  checks: Check[];
};
export type WorkState =
  | 'created'
  | 'planning'
  | 'awaiting_confirmation'
  | 'running'
  | 'pause_requested'
  | 'paused'
  | 'blocked'
  | 'completed'
  | 'cancelled'
  | 'failed';
export type WorkTask = {
  id: string;
  owner: string;
  sessionId: string;
  model: string;
  effort?: string;
  goal: string;
  runId?: string;
  state: WorkState;
  createdAt: string;
  updatedAt: string;
  workspace: string;
  planVersion: number;
  approvedVersion: number;
  plan?: { goal: string; reason: string; steps: WorkStep[] };
  pauseRequested: boolean;
  cancelRequested: boolean;
  waitingToken?: string;
  waitingKind?: 'approval' | 'pause' | 'repair';
  pendingAction?: {
    id: string;
    token: string;
    action: 'approve' | 'resume' | 'retry' | 'cancel';
    deliveredAt?: string;
  };
  userFeedback?: string;
  resumeGeneration: number;
  observation?: { generation: number; at: string; content: unknown; pid?: number };
  error?: string;
  answer?: string;
  modelCalls: number;
  stopReason?: string;
  execution?: number;
  approvalMode?: 'auto' | 'initial' | 'manual';
  requirementsVersion?: number;
  plannedForRevision?: number;
  initialConfirmed?: boolean;
  attempts?: {
    runId: string;
    execution: number;
    state: WorkState;
    error?: string;
    answer?: string;
  }[];
  queuedBehind?: string;
};
export const terminal = (state: string) => ['completed', 'cancelled', 'failed'].includes(state);
