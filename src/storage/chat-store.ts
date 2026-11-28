import Database from 'better-sqlite3';
import * as sqliteVec from 'sqlite-vec';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, constants } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import type { ChatUIMessage } from '../shared/chat-types.ts';
import type { ReasoningEffort } from '../agent/model-routing.ts';
import { AttachmentStore } from './attachments.ts';
import { schema } from './schema.ts';
import { factSchema } from './fact-memory.ts';

export type ChatSession = {
  id: string;
  model: string;
  messages: ChatUIMessage[];
  textHistoryThrough?: string;
  effort?: ReasoningEffort;
  revision?: number;
  running?: boolean;
  lastRunId?: string;
};
export type ChatHistory = { sessions: ChatSession[]; active: string; revision?: number };
type SessionRow = {
  id: string;
  model: string;
  effort: ReasoningEffort | null;
  text_history_through: string | null;
  revision: number;
};
export class HistoryConflict extends Error {}
const validId = (id: string) => /^[\w-]{1,100}$/.test(id);
const now = () => new Date().toISOString();

export function validHistory(value: unknown): value is ChatHistory {
  if (!value || typeof value !== 'object') return false;
  const item = value as ChatHistory;
  return (
    typeof item.active === 'string' &&
    Array.isArray(item.sessions) &&
    item.sessions.length <= 1000 &&
    item.sessions.every(
      (session) =>
        typeof session?.id === 'string' &&
        validId(session.id) &&
        typeof session.model === 'string' &&
        Array.isArray(session.messages) &&
        session.messages.every(
          (message) =>
            typeof message?.id === 'string' &&
            ['user', 'assistant', 'system'].includes(message.role) &&
            Array.isArray(message.parts),
        ),
    )
  );
}

function displayAssets(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(displayAssets);
  if (!value || typeof value !== 'object') return value;
  const item = value as Record<string, unknown>;
  if (typeof item.$attachment === 'string' && item.encoding === 'data-url')
    return `/api/attachments/${item.$attachment}`;
  return Object.fromEntries(
    Object.entries(item).map(([key, entry]) => [key, displayAssets(entry)]),
  );
}

export class RolloutStore {
  readonly db: Database.Database;
  readonly assets: AttachmentStore;
  readonly directory: string;
  constructor(directory: string) {
    this.directory = resolve(directory);
    mkdirSync(this.directory, { recursive: true });
    this.db = new Database(resolve(this.directory, 'rollouts.sqlite'), { timeout: 10_000 });
    this.assets = new AttachmentStore(this.db, this.directory);
    try {
      this.db.pragma('foreign_keys = ON');
      this.db.pragma('journal_mode = WAL');
      this.db.pragma('synchronous = FULL');
      sqliteVec.load(this.db);
      if (Number(this.db.pragma('user_version', { simple: true })) > 1)
        throw new Error('数据库版本高于当前程序，请勿降级覆盖。');
      this.db
        .transaction(() => {
          this.db.exec(schema);
          this.db.exec(factSchema);
          this.migrateLegacy();
          this.db.pragma('user_version = 1');
        })
        .immediate();
    } catch (error) {
      this.db.close();
      throw error;
    }
  }
  private meta(key: string) {
    return (
      this.db.prepare('SELECT value FROM meta WHERE key=?').get(key) as
        | { value: string }
        | undefined
    )?.value;
  }
  private setMeta(key: string, value: string) {
    this.db
      .prepare('INSERT INTO meta VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
      .run(key, value);
  }
  private bump() {
    this.db.prepare("UPDATE meta SET value=CAST(value AS INTEGER)+1 WHERE key='revision'").run();
  }
  private ensureSession(id: string, model: string) {
    if (!validId(id)) throw new Error('无效会话 ID。');
    this.db
      .prepare('INSERT OR IGNORE INTO sessions(id,model,created_at,updated_at) VALUES (?,?,?,?)')
      .run(id, model, now(), now());
  }
  private saveMessages(id: string, model: string, messages: ChatUIMessage[]) {
    this.ensureSession(id, model);
    let position = (
      this.db
        .prepare('SELECT COALESCE(MAX(position),-1)+1 next FROM messages WHERE session_id=?')
        .get(id) as { next: number }
    ).next;
    for (const [index, incoming] of messages.entries()) {
      // Earlier non-persistence streams could store an empty assistant id.
      const message = incoming.id
        ? incoming
        : {
            ...incoming,
            id: `legacy-${createHash('sha256').update(`${id}:${index}:${incoming.role}`).digest('hex').slice(0, 24)}`,
          };
      const previous = this.db
        .prepare('SELECT body_json,position FROM messages WHERE session_id=? AND id=?')
        .get(id, message.id) as { body_json: string; position: number } | undefined;
      if (previous) {
        const original = JSON.parse(previous.body_json) as ChatUIMessage;
        // Model switches send portable text; preserve the richer audit record.
        if (
          original.parts.some((part) => part.type !== 'text') &&
          message.parts.every((part) => part.type === 'text')
        )
          continue;
      }
      const body = JSON.stringify(
        this.assets.archive(message, { type: 'message', id: `${id}:${message.id}`, sessionId: id }),
      );
      this.db
        .prepare(
          `INSERT INTO messages VALUES (?,?,?,?,?,?) ON CONFLICT(session_id,id)
        DO UPDATE SET body_json=excluded.body_json,updated_at=excluded.updated_at`,
        )
        .run(id, message.id, previous?.position ?? position++, message.role, body, now());
    }
    this.db
      .prepare('UPDATE sessions SET model=?,revision=revision+1,updated_at=? WHERE id=?')
      .run(model, now(), id);
    this.setMeta('active', id);
    this.bump();
  }
  private backup(path: string) {
    const bytes = readFileSync(path);
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
    const directory = resolve(this.directory, 'backups', 'legacy');
    mkdirSync(directory, { recursive: true });
    const target = resolve(directory, `${hash}-${path.split(/[\\/]/).at(-1)!}`);
    if (!existsSync(target)) copyFileSync(path, target, constants.COPYFILE_EXCL);
    return bytes.toString('utf8');
  }
  private migrateLegacy() {
    if (this.meta('legacy_migrated')) return;
    const historyPath = resolve(this.directory, 'chats.json');
    if (existsSync(historyPath)) {
      const history: unknown = JSON.parse(this.backup(historyPath));
      if (!validHistory(history)) throw new Error('旧 chats.json 格式无效。已保留备份，拒绝覆盖。');
      for (const session of history.sessions) {
        this.saveMessages(session.id, session.model, session.messages);
        const last = this.db
          .prepare('SELECT id FROM messages WHERE session_id=? ORDER BY position DESC LIMIT 1')
          .get(session.id) as { id: string } | undefined;
        this.db
          .prepare('UPDATE sessions SET effort=?,text_history_through=? WHERE id=?')
          .run(session.effort ?? null, session.textHistoryThrough || last?.id || null, session.id);
      }
      this.setMeta('active', history.active);
    }
    const logs = resolve(this.directory, 'runs');
    if (existsSync(logs))
      for (const name of readdirSync(logs)
        .filter((name) => /^[\w-]{1,100}\.jsonl$/.test(name))
        .sort()) {
        for (const line of this.backup(resolve(logs, name))
          .split(/\r?\n/)
          .filter((line) => line.trim())) {
          const event: unknown = JSON.parse(line);
          if (!event || typeof event !== 'object' || Array.isArray(event))
            throw new Error(`旧日志 ${name} 格式无效。`);
          this.addEvent(name.slice(0, -6), event as Record<string, unknown>, false);
        }
      }
    this.db
      .prepare("UPDATE runs SET status='interrupted',ended_at=? WHERE status='running'")
      .run(now());
    this.setMeta('legacy_migrated', now());
  }
  private recoverInterrupted() {
    const active = this.db
      .prepare("SELECT id,owner_pid FROM runs WHERE status='running'")
      .all() as { id: string; owner_pid: number | null }[];
    for (const run of active) {
      let alive = false;
      if (run.owner_pid)
        try {
          process.kill(run.owner_pid, 0);
          alive = true;
        } catch (error) {
          alive = (error as NodeJS.ErrnoException).code !== 'ESRCH';
        }
      if (!alive) {
        this.db
          .prepare(
            "UPDATE runs SET status='interrupted',ended_at=?,stop_reason='process-exited' WHERE id=? AND status='running'",
          )
          .run(now(), run.id);
        this.db
          .prepare("UPDATE tool_calls SET status='unknown' WHERE run_id=? AND status='started'")
          .run(run.id);
        this.bump();
      }
    }
  }
  history(): ChatHistory {
    return this.db
      .transaction(() => {
        this.recoverInterrupted();
        const rows = this.db
          .prepare('SELECT * FROM sessions ORDER BY updated_at DESC,id')
          .all() as SessionRow[];
        return {
          active: this.meta('active') ?? '',
          revision: Number(this.meta('revision') ?? 0),
          sessions: rows.map((row) => {
            const lastRun = this.db
              .prepare(
                'SELECT id,status FROM runs WHERE session_id=? ORDER BY started_at DESC,rowid DESC LIMIT 1',
              )
              .get(row.id) as { id: string; status: string } | undefined;
            return {
              id: row.id,
              model: row.model,
              effort: row.effort ?? undefined,
              textHistoryThrough: row.text_history_through ?? undefined,
              revision: row.revision,
              running: lastRun?.status === 'running',
              lastRunId: lastRun?.id,
              messages: this.db
                .prepare('SELECT body_json FROM messages WHERE session_id=? ORDER BY position')
                .all(row.id)
                .map(
                  (value) =>
                    displayAssets(
                      JSON.parse((value as { body_json: string }).body_json),
                    ) as ChatUIMessage,
                ),
            };
          }),
        };
      })
      .immediate();
  }
  metadata(incoming: ChatHistory) {
    this.db
      .transaction(() => {
        for (const session of incoming.sessions) {
          const previous = this.db.prepare('SELECT * FROM sessions WHERE id=?').get(session.id) as
            | SessionRow
            | undefined;
          if (!previous) this.saveMessages(session.id, session.model, session.messages);
          else if (
            (previous.model !== session.model ||
              previous.effort !== (session.effort ?? null) ||
              previous.text_history_through !== (session.textHistoryThrough ?? null)) &&
            session.revision !== undefined &&
            session.revision !== previous.revision
          )
            throw new HistoryConflict('会话已在其他窗口更新，请刷新后再修改模型。');
          const changed =
            !previous ||
            previous.model !== session.model ||
            previous.effort !== (session.effort ?? null) ||
            previous.text_history_through !== (session.textHistoryThrough ?? null);
          if (changed) {
            this.db
              .prepare(
                'UPDATE sessions SET model=?,effort=?,text_history_through=?,revision=revision+1,updated_at=? WHERE id=?',
              )
              .run(
                session.model,
                session.effort ?? null,
                session.textHistoryThrough ?? null,
                now(),
                session.id,
              );
            this.bump();
          }
        }
        if (incoming.active && this.meta('active') !== incoming.active) {
          this.setMeta('active', incoming.active);
          this.bump();
        }
      })
      .immediate();
  }
  messages(id: string, model: string, messages: ChatUIMessage[]) {
    this.db.transaction(() => this.saveMessages(id, model, messages)).immediate();
  }
  beginRun(
    runId: string,
    sessionId: string,
    model: string,
    messages: ChatUIMessage[],
    effort?: string,
    historyHead = messages.at(-2)?.id,
  ) {
    this.db
      .transaction(() => {
        this.recoverInterrupted();
        if (
          this.db
            .prepare("SELECT 1 FROM runs WHERE session_id=? AND status='running'")
            .get(sessionId)
        )
          throw new HistoryConflict('另一个窗口正在执行此会话，请等待该轮结束。');
        const last = this.db
          .prepare('SELECT id FROM messages WHERE session_id=? ORDER BY position DESC LIMIT 1')
          .get(sessionId) as { id: string } | undefined;
        if (last && last.id !== historyHead)
          throw new HistoryConflict('此会话已有较新消息，请等待同步或刷新后再发送。');
        this.saveMessages(sessionId, model, messages);
        this.addEvent(runId, { event: 'run-start', sessionId, model, effort }, true);
      })
      .immediate();
  }
  addEvent(runId: string, event: Record<string, unknown>, owned = true) {
    if (!validId(runId)) throw new Error('无效运行 ID。');
    const kind = String(event.event ?? 'unknown');
    const at = typeof event.at === 'string' ? event.at : now();
    let sessionId =
      typeof event.sessionId === 'string' && validId(event.sessionId) ? event.sessionId : null;
    if (sessionId) this.ensureSession(sessionId, String(event.model ?? 'unknown'));
    this.db
      .prepare(
        'INSERT OR IGNORE INTO runs(id,session_id,model,status,owner_pid,started_at) VALUES (?,?,?,?,?,?)',
      )
      .run(runId, sessionId, String(event.model ?? ''), 'running', owned ? process.pid : null, at);
    sessionId = (
      this.db.prepare('SELECT session_id FROM runs WHERE id=?').get(runId) as {
        session_id: string | null;
      }
    ).session_id;
    const archived = this.assets.archive(
      { ...event, at },
      { type: 'run', id: runId, sessionId: sessionId ?? undefined },
    );
    this.db
      .prepare('INSERT INTO events(run_id,kind,at,body_json) VALUES (?,?,?,?)')
      .run(runId, kind, at, JSON.stringify(archived));
    const details = archived as Record<string, unknown>;
    const call = details.toolCall as
      | { toolCallId?: string; toolName?: string; input?: unknown }
      | undefined;
    if (call?.toolCallId && (kind === 'tool-start' || kind === 'tool-end')) {
      this.db
        .prepare(
          `INSERT INTO tool_calls(run_id,call_id,tool_name,input_json,status,started_at) VALUES (?,?,?,?,?,?)
        ON CONFLICT(run_id,call_id) DO NOTHING`,
        )
        .run(
          runId,
          call.toolCallId,
          call.toolName ?? '',
          JSON.stringify(call.input ?? null),
          'started',
          at,
        );
      if (kind === 'tool-end')
        this.db
          .prepare(
            'UPDATE tool_calls SET output_json=?,classification=?,status=?,ended_at=?,duration_ms=? WHERE run_id=? AND call_id=?',
          )
          .run(
            JSON.stringify(details.toolOutput ?? null),
            String(details.classification ?? 'unknown'),
            'returned',
            at,
            Number(details.toolExecutionMs ?? 0),
            runId,
            call.toolCallId,
          );
    }
    if (kind === 'guard-update') {
      const control = details.control as { reason?: string } | undefined;
      if (control?.reason)
        this.db.prepare('UPDATE runs SET stop_reason=? WHERE id=?').run(control.reason, runId);
    }
    if (kind === 'run-end' || kind === 'initialization-error') {
      const control = event.control as { status?: string; reason?: string } | undefined;
      const outcome = (event.outcome as { status?: string } | undefined)?.status;
      const status =
        kind === 'initialization-error' || outcome === 'failed'
          ? 'failed'
          : control?.status === 'paused'
            ? 'paused'
            : event.isAborted || event.isCancelled || outcome === 'aborted'
              ? 'cancelled'
              : outcome === 'unknown'
                ? 'interrupted'
                : 'completed';
      this.db
        .prepare(
          'UPDATE runs SET status=?,ended_at=?,stop_reason=COALESCE(?,stop_reason) WHERE id=?',
        )
        .run(status, at, control?.reason ?? null, runId);
      this.bump();
    } else if (kind === 'run-start') this.bump();
  }
  event(runId: string, event: Record<string, unknown>) {
    this.db.transaction(() => this.addEvent(runId, event)).immediate();
  }
  *runExport(runId: string, inline = false): Generator<string> {
    const run = this.db.prepare('SELECT * FROM runs WHERE id=?').get(runId);
    if (!run) throw new Error('运行不存在。');
    yield JSON.stringify({ record: 'run', ...(run as object) }) + '\n';
    for (const event of this.db
      .prepare('SELECT seq,body_json FROM events WHERE run_id=? ORDER BY seq')
      .all(runId)) {
      const row = event as { seq: number; body_json: string };
      const body = JSON.parse(row.body_json);
      yield JSON.stringify({
        record: 'event',
        seq: row.seq,
        ...(inline ? (this.assets.hydrate(body) as object) : body),
      }) + '\n';
    }
  }
  *sessionExport(sessionId: string, inline = false): Generator<string> {
    const session = this.db.prepare('SELECT * FROM sessions WHERE id=?').get(sessionId);
    if (!session) throw new Error('会话不存在。');
    yield JSON.stringify({ record: 'session', ...(session as object) }) + '\n';
    for (const row of this.db
      .prepare('SELECT body_json FROM messages WHERE session_id=? ORDER BY position')
      .all(sessionId)) {
      const body = JSON.parse((row as { body_json: string }).body_json);
      yield JSON.stringify({
        record: 'message',
        message: inline ? this.assets.hydrate(body) : displayAssets(body),
      }) + '\n';
    }
    for (const fact of this.db
      .prepare('SELECT * FROM fact_versions WHERE source_session_id=? ORDER BY id')
      .all(sessionId)) {
      yield JSON.stringify({ record: 'fact-version', ...(fact as object) }) + '\n';
    }
    for (const evidence of this.db
      .prepare('SELECT * FROM fact_evidence WHERE source_session_id=? ORDER BY id')
      .all(sessionId)) {
      yield JSON.stringify({ record: 'fact-evidence', ...(evidence as object) }) + '\n';
    }
    for (const event of this.db
      .prepare(
        'SELECT * FROM fact_events WHERE source_session_id=? OR fact_id IN (SELECT id FROM fact_versions WHERE source_session_id=?) ORDER BY seq',
      )
      .all(sessionId, sessionId)) {
      yield JSON.stringify({ record: 'fact-event', ...(event as object) }) + '\n';
    }
    if (
      this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='work_tasks'").get()
    ) {
      for (const row of this.db
        .prepare('SELECT id,body_json FROM work_tasks WHERE session_id=? ORDER BY updated_at,id')
        .all(sessionId) as { id: string; body_json: string }[]) {
        const present = (value: unknown) =>
          inline ? this.assets.hydrate(value) : displayAssets(value);
        yield JSON.stringify({ record: 'work-task', task: present(JSON.parse(row.body_json)) }) +
          '\n';
        for (const plan of this.db
          .prepare(
            'SELECT version,body_json,at FROM work_plan_versions WHERE task_id=? ORDER BY version',
          )
          .all(row.id) as { version: number; body_json: string; at: string }[])
          yield JSON.stringify({
            record: 'work-plan-version',
            taskId: row.id,
            version: plan.version,
            at: plan.at,
            plan: present(JSON.parse(plan.body_json)),
          }) + '\n';
        for (const e of this.db
          .prepare('SELECT seq,event,at,body_json FROM work_events WHERE task_id=? ORDER BY seq')
          .all(row.id) as { seq: number; event: string; at: string; body_json: string }[])
          yield JSON.stringify({
            record: 'work-event',
            taskId: row.id,
            seq: e.seq,
            event: e.event,
            at: e.at,
            details: present(JSON.parse(e.body_json)),
          }) + '\n';
      }
    }
    if (
      this.db
        .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='work_routing_requests'")
        .get()
    )
      for (const row of this.db
        .prepare('SELECT body_json FROM work_routing_requests WHERE session_id=? ORDER BY rowid')
        .all(sessionId) as { body_json: string }[])
        yield JSON.stringify({ record: 'work-routing', request: JSON.parse(row.body_json) }) + '\n';
    for (const run of this.db
      .prepare('SELECT id FROM runs WHERE session_id=? ORDER BY started_at,rowid')
      .all(sessionId))
      yield* this.runExport((run as { id: string }).id, inline);
    for (const attachment of this.assets.forSession(sessionId))
      yield JSON.stringify({
        record: 'attachment',
        ...attachment,
        url: `/api/attachments/${attachment.id}`,
      }) + '\n';
  }
  capabilities() {
    return this.db.prepare('SELECT sqlite_version() sqlite,vec_version() vector').get();
  }
  close() {
    this.db.close();
  }
}

const runtime = globalThis as typeof globalThis & { rolloutStores?: Map<string, RolloutStore> };
export function getStore() {
  const directory = resolve(process.env.AGENT_DATA_DIRECTORY || resolve(process.cwd(), 'data'));
  const stores = (runtime.rolloutStores ??= new Map());
  let store = stores.get(directory);
  if (!store) {
    store = new RolloutStore(directory);
    stores.set(directory, store);
  }
  return store;
}
export async function readHistory() {
  return getStore().history();
}
export async function saveHistoryMetadata(history: ChatHistory) {
  getStore().metadata(history);
}
export async function saveSessionMessages(id: string, model: string, messages: ChatUIMessage[]) {
  getStore().messages(id, model, messages);
}
export async function appendRunEvent(runId: string, event: Record<string, unknown>) {
  getStore().event(runId, event);
}
export async function beginRun(
  runId: string,
  sessionId: string,
  model: string,
  messages: ChatUIMessage[],
  effort?: string,
  historyHead?: string,
) {
  getStore().beginRun(runId, sessionId, model, messages, effort, historyHead);
}
