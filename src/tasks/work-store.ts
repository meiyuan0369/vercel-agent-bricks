import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import { getStore, type RolloutStore } from '../storage/chat-store.ts';
import type { WorkTask, PlanInput, WorkStep } from './work-types.ts';
import { getStepMetadata } from 'workflow';
import { initialApprovalMode, requiresPlanApproval } from './plan-policy.ts';
import type { ModelMessage } from 'ai';

export class WorkStore {
  readonly store: RolloutStore;
  constructor(store: RolloutStore) {
    this.store = store;
    store.db.exec(`
    CREATE TABLE IF NOT EXISTS work_tasks(id TEXT PRIMARY KEY,owner TEXT NOT NULL,session_id TEXT NOT NULL,body_json TEXT NOT NULL,updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS work_events(seq INTEGER PRIMARY KEY AUTOINCREMENT,task_id TEXT NOT NULL REFERENCES work_tasks(id),event TEXT NOT NULL,at TEXT NOT NULL,body_json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS work_plan_versions(task_id TEXT NOT NULL REFERENCES work_tasks(id),version INTEGER NOT NULL,body_json TEXT NOT NULL,at TEXT NOT NULL,PRIMARY KEY(task_id,version));
    CREATE TABLE IF NOT EXISTS work_effects(task_id TEXT NOT NULL REFERENCES work_tasks(id),call_id TEXT NOT NULL,tool TEXT NOT NULL,input_json TEXT NOT NULL,status TEXT NOT NULL,output_json TEXT,PRIMARY KEY(task_id,call_id));
    CREATE TABLE IF NOT EXISTS work_step_commits(task_id TEXT NOT NULL,step_key TEXT NOT NULL,body_json TEXT NOT NULL,PRIMARY KEY(task_id,step_key));
    CREATE TABLE IF NOT EXISTS work_context(task_id TEXT PRIMARY KEY REFERENCES work_tasks(id),execution INTEGER NOT NULL,messages_json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS work_inbox(task_id TEXT NOT NULL REFERENCES work_tasks(id),message_id TEXT NOT NULL,text TEXT NOT NULL,at TEXT NOT NULL,PRIMARY KEY(task_id,message_id));
    CREATE TABLE IF NOT EXISTS workflow_runtime_leases(owner TEXT PRIMARY KEY,pid INTEGER NOT NULL,origin TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS work_session_focus(session_id TEXT PRIMARY KEY,task_id TEXT NOT NULL REFERENCES work_tasks(id));
    CREATE TABLE IF NOT EXISTS work_routing_requests(session_id TEXT NOT NULL,message_id TEXT NOT NULL,body_json TEXT NOT NULL,PRIMARY KEY(session_id,message_id));
  `);
  }
  get(id: string): WorkTask {
    const row = this.store.db.prepare('SELECT body_json FROM work_tasks WHERE id=?').get(id) as
      | { body_json: string }
      | undefined;
    if (!row) throw Error('任务不存在');
    return JSON.parse(row.body_json);
  }
  list(): WorkTask[] {
    return (
      this.store.db.prepare('SELECT body_json FROM work_tasks ORDER BY updated_at DESC').all() as {
        body_json: string;
      }[]
    ).map((r) => JSON.parse(r.body_json));
  }
  focus(sessionId: string) {
    return (
      this.store.db
        .prepare('SELECT task_id FROM work_session_focus WHERE session_id=?')
        .get(sessionId) as { task_id: string } | undefined
    )?.task_id;
  }
  select(sessionId: string, id: string) {
    if (this.get(id).sessionId !== sessionId) throw Error('任务不属于此对话');
    this.store.db
      .prepare(
        'INSERT INTO work_session_focus VALUES (?,?) ON CONFLICT(session_id) DO UPDATE SET task_id=excluded.task_id',
      )
      .run(sessionId, id);
  }
  routing(sessionId: string): RoutingRequest[] {
    return (
      this.store.db
        .prepare('SELECT body_json FROM work_routing_requests WHERE session_id=? ORDER BY rowid')
        .all(sessionId) as { body_json: string }[]
    ).map((r) => JSON.parse(r.body_json));
  }
  saveRouting(request: RoutingRequest) {
    this.store.db
      .prepare(
        'INSERT INTO work_routing_requests VALUES (?,?,?) ON CONFLICT(session_id,message_id) DO UPDATE SET body_json=excluded.body_json',
      )
      .run(request.sessionId, request.messageId, JSON.stringify(request));
  }
  create(input: {
    id: string;
    owner: string;
    sessionId: string;
    model: string;
    effort?: string;
    goal: string;
    approvalMode?: WorkTask['approvalMode'];
  }) {
    if (!/^[a-f0-9-]{36}$/.test(input.id) || !/^[\w-]{1,100}$/.test(input.sessionId))
      throw Error('无效任务或会话 ID');
    const existing = this.list().find((t) => t.id === input.id);
    if (existing) {
      if (
        existing.owner !== input.owner ||
        existing.goal !== input.goal ||
        existing.sessionId !== input.sessionId
      )
        throw Error('任务 ID 已被使用');
      return existing;
    }
    const workspace = resolve(this.store.directory, 'workspaces', input.id);
    mkdirSync(workspace, { recursive: true });
    const at = new Date().toISOString();
    const task: WorkTask = {
      ...input,
      approvalMode: input.approvalMode ?? initialApprovalMode(input.goal),
      execution: 0,
      requirementsVersion: 0,
      plannedForRevision: 0,
      workspace,
      state: 'created',
      createdAt: at,
      updatedAt: at,
      planVersion: 0,
      approvedVersion: 0,
      pauseRequested: false,
      cancelRequested: false,
      resumeGeneration: 0,
      modelCalls: 0,
    };
    this.store.db
      .prepare('INSERT INTO work_tasks VALUES (?,?,?,?,?)')
      .run(task.id, task.owner, task.sessionId, JSON.stringify(task), at);
    return task;
  }
  update(id: string, event: string, mutate: (t: WorkTask) => void, details: unknown = {}) {
    return this.store.db
      .transaction(() => {
        let key: string | undefined;
        try {
          key =
            getStepMetadata().stepId +
            ':' +
            event +
            ':' +
            String((details as { subtaskId?: string })?.subtaskId ?? '');
        } catch {
          /* API controls run outside Workflow steps. */
        }
        if (key) {
          const previous = this.store.db
            .prepare('SELECT body_json FROM work_step_commits WHERE task_id=? AND step_key=?')
            .get(id, key) as { body_json: string } | undefined;
          if (previous) return JSON.parse(previous.body_json) as WorkTask;
        }
        const t = this.get(id);
        mutate(t);
        t.updatedAt = new Date().toISOString();
        const owner = { type: 'work-task', id, sessionId: t.sessionId };
        this.store.db
          .prepare('UPDATE work_tasks SET body_json=?,updated_at=? WHERE id=?')
          .run(JSON.stringify(this.store.assets.archive(t, owner)), t.updatedAt, id);
        this.store.db
          .prepare('INSERT INTO work_events(task_id,event,at,body_json) VALUES(?,?,?,?)')
          .run(id, event, t.updatedAt, JSON.stringify(this.store.assets.archive(details, owner)));
        if (key)
          this.store.db
            .prepare('INSERT INTO work_step_commits VALUES(?,?,?)')
            .run(id, key, JSON.stringify(t));
        return t;
      })
      .immediate();
  }
  events(id: string, limit = 300) {
    return this.store.db
      .prepare(
        'SELECT seq,event,at,body_json FROM work_events WHERE task_id=? ORDER BY seq DESC' +
          (limit > 0 ? ' LIMIT ' + Math.floor(limit) : ''),
      )
      .all(id)
      .reverse();
  }
  versions(id: string) {
    return this.store.db
      .prepare(
        'SELECT version,body_json,at FROM work_plan_versions WHERE task_id=? ORDER BY version',
      )
      .all(id);
  }
  context(id: string): ModelMessage[] {
    const row = this.store.db
      .prepare('SELECT messages_json FROM work_context WHERE task_id=?')
      .get(id) as { messages_json: string } | undefined;
    return row ? (this.store.assets.hydrate(JSON.parse(row.messages_json)) as ModelMessage[]) : [];
  }
  saveContext(id: string, execution: number, messages: ModelMessage[]) {
    if ((this.get(id).execution ?? 0) !== execution) return;
    this.store.db
      .prepare(
        'INSERT INTO work_context VALUES (?,?,?) ON CONFLICT(task_id) DO UPDATE SET execution=excluded.execution,messages_json=excluded.messages_json',
      )
      .run(
        id,
        execution,
        JSON.stringify(
          this.store.assets.archive(messages, {
            type: 'work-context',
            id,
            sessionId: this.get(id).sessionId,
          }),
        ),
      );
  }
  hasMessage(id: string, messageId: string) {
    return !!this.store.db
      .prepare('SELECT 1 FROM work_inbox WHERE task_id=? AND message_id=?')
      .get(id, messageId);
  }
  addMessage(id: string, messageId: string, text: string, revises = true) {
    return this.store.db
      .transaction(() => {
        if (this.hasMessage(id, messageId)) return this.get(id);
        const at = new Date().toISOString();
        this.store.db
          .prepare('INSERT INTO work_inbox VALUES (?,?,?,?)')
          .run(id, messageId, text, at);
        const t = this.update(
          id,
          'user-message',
          (t) => {
            t.userFeedback = [t.userFeedback, text].filter(Boolean).join('\n');
            if (revises) t.requirementsVersion = (t.requirementsVersion ?? 0) + 1;
          },
          { text, messageId },
        );
        this.store.messages(t.sessionId, t.model, [
          { id: 'work-message-' + messageId, role: 'user', parts: [{ type: 'text', text }] },
        ]);
        return t;
      })
      .immediate();
  }
  setPlan(id: string, input: PlanInput, expectedVersion: number) {
    const ids = new Set(input.steps.map((s) => s.id));
    if (ids.size !== input.steps.length) throw Error('子任务 ID 重复');
    const visited = new Set<string>();
    const visit = (id: string, path = new Set<string>()) => {
      if (path.has(id)) throw Error('计划存在依赖环');
      if (visited.has(id)) return;
      const s = input.steps.find((s) => s.id === id)!;
      for (const dep of s.dependsOn) {
        if (!ids.has(dep)) throw Error('依赖子任务不存在');
        visit(dep, new Set([...path, id]));
      }
      visited.add(id);
    };
    input.steps.forEach((s) => visit(s.id));
    const details = { expectedVersion, input, autoApproved: false, preserved: [] as string[] };
    return this.store.db
      .transaction(() =>
        this.update(
          id,
          'plan-updated',
          (t) => {
            if (t.planVersion !== expectedVersion) throw Error('计划版本冲突，请读取最新计划');
            const signature = (s: PlanInput['steps'][number]) =>
              JSON.stringify({
                dependsOn: s.dependsOn,
                preconditions: s.preconditions,
                acceptance: s.acceptance,
              });
            const steps: WorkStep[] = input.steps.map((s) => {
              const old = t.plan?.steps.find((p) => p.id === s.id);
              return {
                ...s,
                status:
                  old?.status === 'verified' && signature(old) === signature(s)
                    ? 'verified'
                    : 'pending',
                checks:
                  old?.status === 'verified' && signature(old) === signature(s) ? old.checks : [],
              };
            });
            for (let pass = 0; pass < steps.length; pass++)
              for (const s of steps)
                if (
                  s.status === 'verified' &&
                  s.dependsOn.some((d) => steps.find((p) => p.id === d)?.status !== 'verified')
                ) {
                  s.status = 'pending';
                  s.checks = [];
                }
            details.preserved = steps.filter((s) => s.status === 'verified').map((s) => s.id);
            t.plan = { goal: input.goal, reason: input.reason, steps };
            t.planVersion++;
            t.plannedForRevision = t.requirementsVersion ?? 0;
            t.error = undefined;
            if (!requiresPlanApproval(t)) {
              t.approvedVersion = t.planVersion;
              details.autoApproved = true;
              if (!t.pauseRequested && !t.cancelRequested) t.state = 'running';
            }
            this.store.db
              .prepare('INSERT INTO work_plan_versions VALUES (?,?,?,?)')
              .run(id, t.planVersion, JSON.stringify(t.plan), new Date().toISOString());
          },
          details,
        ),
      )
      .immediate();
  }
}
export type RoutingRequest = {
  sessionId: string;
  messageId: string;
  text: string;
  at: string;
  state: 'routing' | 'clarify' | 'done' | 'error';
  model: string;
  effort?: string;
  targetId?: string;
  taskId?: string;
  intent?: string;
  source?: 'explicit' | 'model';
  reason?: string;
  question?: string;
  error?: string;
  resolvedBy?: string;
  elapsedMs?: number;
  usage?: unknown;
  goalText?: string;
};
export const workStore = () => new WorkStore(getStore());
