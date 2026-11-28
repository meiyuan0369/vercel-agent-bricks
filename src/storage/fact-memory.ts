import { createHash } from 'node:crypto';
import type { RolloutStore } from './chat-store.ts';

export const factSchema = `
CREATE TABLE IF NOT EXISTS fact_versions (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 namespace TEXT NOT NULL CHECK(namespace IN ('profile','test')),
 fact_key TEXT NOT NULL, scope TEXT NOT NULL, version INTEGER NOT NULL,
 value TEXT, status TEXT NOT NULL CHECK(status IN ('active','superseded','corrected','retracted','expired','pending','rejected')),
 operation TEXT NOT NULL, previous_id INTEGER REFERENCES fact_versions(id),
 source_session_id TEXT NOT NULL, source_message_id TEXT NOT NULL, source_quote TEXT NOT NULL, source_hash TEXT NOT NULL,
 reason TEXT NOT NULL, recorded_at TEXT NOT NULL, valid_from TEXT, valid_to TEXT,
 UNIQUE(namespace,fact_key,scope,version),
 FOREIGN KEY(source_session_id,source_message_id) REFERENCES messages(session_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS fact_one_active ON fact_versions(namespace,fact_key,scope) WHERE status='active';
CREATE TABLE IF NOT EXISTS fact_events (
 seq INTEGER PRIMARY KEY AUTOINCREMENT, fact_id INTEGER NOT NULL REFERENCES fact_versions(id),
 event TEXT NOT NULL, at TEXT NOT NULL, before_json TEXT, after_json TEXT NOT NULL,
 source_session_id TEXT NOT NULL, source_message_id TEXT NOT NULL, source_quote TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS fact_evidence (
 id INTEGER PRIMARY KEY AUTOINCREMENT, fact_id INTEGER NOT NULL REFERENCES fact_versions(id),
 source_session_id TEXT NOT NULL, source_message_id TEXT NOT NULL, source_quote TEXT NOT NULL, source_hash TEXT NOT NULL, recorded_at TEXT NOT NULL,
 UNIQUE(fact_id,source_session_id,source_message_id,source_quote),
 FOREIGN KEY(source_session_id,source_message_id) REFERENCES messages(session_id,id)
);
CREATE TRIGGER IF NOT EXISTS fact_value_immutable BEFORE UPDATE OF namespace,fact_key,scope,version,value,operation,previous_id,
 source_session_id,source_message_id,source_quote,source_hash,reason,recorded_at,valid_from ON fact_versions
 BEGIN SELECT RAISE(ABORT,'事实内容版本不可覆盖，请追加新版本'); END;
CREATE TABLE IF NOT EXISTS fact_covered_sources (
 session_id TEXT NOT NULL, message_id TEXT NOT NULL, reason TEXT NOT NULL,
 PRIMARY KEY(session_id,message_id)
);
INSERT OR IGNORE INTO meta(key,value) VALUES ('fact_schema_version','1');
`;

export type FactStatus =
  | 'active'
  | 'superseded'
  | 'corrected'
  | 'retracted'
  | 'expired'
  | 'pending'
  | 'rejected';
export type FactVersion = {
  id: number;
  namespace: 'profile' | 'test';
  fact_key: string;
  scope: string;
  version: number;
  value: string | null;
  status: FactStatus;
  operation: string;
  previous_id: number | null;
  source_session_id: string;
  source_message_id: string;
  source_quote: string;
  source_hash: string;
  reason: string;
  recorded_at: string;
  valid_from: string | null;
  valid_to: string | null;
};
export type FactInput = {
  operation: 'assert' | 'change' | 'correct' | 'retract' | 'expire';
  namespace: 'profile' | 'test';
  key: string;
  scope: string;
  value: string | null;
  expectedVersion: number | null;
  evidence: string;
  reason: string;
  validUntil: string | null;
};
export type FactSource = { sessionId: string; messageId: string; testSession?: boolean };
const textOf = (message: { parts: { type: string; text?: string }[] }) =>
  message.parts
    .filter((p) => p.type === 'text')
    .map((p) => p.text ?? '')
    .join('\n');
export const factDigest = (text: string) => createHash('sha256').update(text).digest('hex');
const normalize = (text: string) => text.normalize('NFKC').trim().toLowerCase();
export const factStatusLabels: Record<FactStatus, string> = {
  active: '当前有效',
  superseded: '曾经有效，已被替代',
  corrected: '旧陈述已被纠正，不能当作过去真实事实',
  retracted: '已撤回，不再作为事实使用',
  expired: '已失效',
  pending: '冲突待确认',
  rejected: '待确认说法已被后续确认取代',
};

/** Append values and evidence; only validity metadata changes on older versions. Raw messages are never edited here. */
export class FactMemory {
  readonly store: RolloutStore;
  constructor(store: RolloutStore) {
    this.store = store;
    store.db.exec(factSchema);
  }
  private get(id: number) {
    return this.store.db.prepare('SELECT * FROM fact_versions WHERE id=?').get(id) as FactVersion;
  }
  private evidence(fact: FactVersion, source: FactSource, quote: string, hash: string, at: string) {
    const result = this.store.db
      .prepare(
        `INSERT OR IGNORE INTO fact_evidence(fact_id,source_session_id,source_message_id,source_quote,source_hash,recorded_at)
      VALUES (?,?,?,?,?,?)`,
      )
      .run(fact.id, source.sessionId, source.messageId, quote, hash, at);
    this.store.db
      .prepare('INSERT OR IGNORE INTO fact_covered_sources VALUES (?,?,?)')
      .run(source.sessionId, source.messageId, '已拆出受管理事实的原始依据');
    return result.changes > 0;
  }
  private event(
    fact: FactVersion,
    event: string,
    before: FactVersion | null,
    source: FactSource,
    quote: string,
    at: string,
  ) {
    this.store.db
      .prepare(
        `INSERT INTO fact_events(fact_id,event,at,before_json,after_json,source_session_id,source_message_id,source_quote)
      VALUES (?,?,?,?,?,?,?,?)`,
      )
      .run(
        fact.id,
        event,
        at,
        before ? JSON.stringify(before) : null,
        JSON.stringify(fact),
        source.sessionId,
        source.messageId,
        quote,
      );
  }
  expireDue(at = new Date().toISOString()) {
    this.store.db
      .transaction(() => {
        for (const old of this.store.db
          .prepare(
            "SELECT * FROM fact_versions WHERE status='active' AND valid_to IS NOT NULL AND valid_to<=?",
          )
          .all(at) as FactVersion[]) {
          this.store.db.prepare("UPDATE fact_versions SET status='expired' WHERE id=?").run(old.id);
          this.event(
            this.get(old.id),
            'time-expired',
            old,
            { sessionId: old.source_session_id, messageId: old.source_message_id },
            old.source_quote,
            at,
          );
        }
      })
      .immediate();
  }
  list(
    options: {
      namespace?: 'profile' | 'test';
      key?: string | null;
      scope?: string | null;
      includeHistory?: boolean;
    } = {},
  ) {
    this.expireDue();
    const rows = this.store.db
      .prepare(
        `SELECT * FROM fact_versions WHERE (? IS NULL OR namespace=?)
      AND (? IS NULL OR fact_key=?) AND (? IS NULL OR scope=?) ORDER BY id DESC`,
      )
      .all(
        options.namespace ?? null,
        options.namespace ?? null,
        options.key ? normalize(options.key) : null,
        options.key ? normalize(options.key) : null,
        options.scope ? normalize(options.scope) : null,
        options.scope ? normalize(options.scope) : null,
      ) as FactVersion[];
    return options.includeHistory
      ? rows
      : rows.filter((row) => row.status === 'active' || row.status === 'pending');
  }
  apply(input: FactInput, source: FactSource) {
    const key = normalize(input.key),
      scope = normalize(input.scope);
    if (!key || key.length > 100 || !scope || scope.length > 100)
      throw new Error('事实属性和适用范围必须为 1–100 字符。');
    if (
      !['profile', 'test'].includes(input.namespace) ||
      !['assert', 'change', 'correct', 'retract', 'expire'].includes(input.operation)
    )
      throw new Error('不支持的记忆操作。');
    if (
      input.expectedVersion !== null &&
      (!Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 1)
    )
      throw new Error('版本编号无效。');
    if (
      typeof input.evidence !== 'string' ||
      input.evidence.trim().length < 4 ||
      input.evidence.length > 2000
    )
      throw new Error('必须提供当前用户消息中至少四字的直接引文。');
    if (typeof input.reason !== 'string' || !input.reason.trim() || input.reason.length > 500)
      throw new Error('必须提供简短的变更原因。');
    if (
      ['assert', 'change', 'correct'].includes(input.operation) &&
      (!input.value?.trim() || input.value.length > 600)
    )
      throw new Error('事实值必须为 1–600 字符。');
    const until = input.validUntil === null ? null : new Date(input.validUntil).toISOString();
    return this.store.db
      .transaction(() => {
        this.expireDue();
        const row = this.store.db
          .prepare("SELECT body_json FROM messages WHERE session_id=? AND id=? AND role='user'")
          .get(source.sessionId, source.messageId) as { body_json: string } | undefined;
        if (!row) throw new Error('找不到当前用户消息，拒绝写入记忆。');
        const userText = textOf(JSON.parse(row.body_json));
        if (!userText.includes(input.evidence))
          throw new Error('引文不是当前用户原文，拒绝写入记忆。');
        if (
          input.namespace === 'profile' &&
          (source.testSession ||
            /虚构|假设|假如|演示人物|如果我|测试资料|记忆测试|记忆实验/.test(userText))
        )
          throw new Error('假设或测试内容只能进入 test 空间，不能成为真实用户画像。');
        const explicit = {
          change:
            /现在|改为|改成|变成|变了|变化|搬到|搬去|不再|换成|开始|以后|从今天|从现在|改用|更新/,
          correct: /说错|更正|纠正|口误|记错|不准确|写错|其实|一直|正确|弄错/,
          retract: /撤回|忘记|忘掉|删除|别记|不要再|不再保存/,
          expire: /失效|过期|到期|作废|不再有效|结束/,
        };
        if (input.operation !== 'assert' && !explicit[input.operation].test(userText))
          throw new Error('未找到用户明确的变更依据，请询问用户，不要自行覆盖。');
        const versions = this.list({
          namespace: input.namespace,
          key,
          scope,
          includeHistory: true,
        });
        const latest = versions[0],
          active = versions.find((f) => f.status === 'active');
        if ((latest?.version ?? null) !== input.expectedVersion)
          return {
            status: 'version-conflict',
            message: '事实已更新，请先 recallFacts 查看最新版本，再重新判断；本次没有写入。',
            latestVersion: latest?.version ?? null,
          };
        if (active && active.value === input.value?.trim() && input.operation === 'assert') {
          const at = new Date().toISOString();
          if (this.evidence(active, source, input.evidence, factDigest(userText), at))
            this.event(active, 'confirmed', active, source, input.evidence, at);
          return {
            status: 'unchanged',
            fact: active,
            message: '重复陈述，没有新建版本；新的原文依据已关联到同一事实。',
          };
        }
        if (!active && ['change', 'correct', 'retract', 'expire'].includes(input.operation))
          return {
            status: 'not-found',
            message: '该范围没有当前有效事实，请查看历史；如是首次明确陈述，请用 assert。',
          };
        const at = new Date().toISOString();
        const pending = input.operation === 'assert' && !!active;
        if (active && !pending) {
          const status =
            input.operation === 'change'
              ? 'superseded'
              : input.operation === 'correct'
                ? 'corrected'
                : input.operation === 'expire'
                  ? 'expired'
                  : 'retracted';
          this.store.db
            .prepare('UPDATE fact_versions SET status=?,valid_to=? WHERE id=?')
            .run(status, at, active.id);
          this.event(this.get(active.id), status, active, source, input.evidence, at);
        }
        if (!pending)
          for (const old of versions.filter((f) => f.status === 'pending')) {
            this.store.db
              .prepare("UPDATE fact_versions SET status='rejected' WHERE id=?")
              .run(old.id);
            this.event(this.get(old.id), 'pending-resolved', old, source, input.evidence, at);
          }
        const tombstone = input.operation === 'retract' || input.operation === 'expire';
        const status: FactStatus = pending
          ? 'pending'
          : tombstone
            ? input.operation === 'expire'
              ? 'expired'
              : 'retracted'
            : until && until <= at
              ? 'expired'
              : 'active';
        const inserted = this.store.db
          .prepare(
            `INSERT INTO fact_versions(namespace,fact_key,scope,version,value,status,operation,previous_id,
        source_session_id,source_message_id,source_quote,source_hash,reason,recorded_at,valid_from,valid_to) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          )
          .run(
            input.namespace,
            key,
            scope,
            (latest?.version ?? 0) + 1,
            tombstone ? null : input.value!.trim(),
            status,
            input.operation,
            latest?.id ?? null,
            source.sessionId,
            source.messageId,
            input.evidence,
            factDigest(userText),
            input.reason,
            at,
            pending || tombstone || (until && until <= at) ? null : at,
            tombstone ? at : until,
          );
        const fact = this.get(Number(inserted.lastInsertRowid));
        this.evidence(fact, source, input.evidence, factDigest(userText), at);
        this.event(
          fact,
          pending ? 'conflict-pending' : 'version-created',
          null,
          source,
          input.evidence,
          at,
        );
        this.store.db
          .prepare('INSERT OR REPLACE INTO fact_covered_sources VALUES (?,?,?)')
          .run(source.sessionId, source.messageId, '用户原文已拆出受管理事实；原文仍供历史追溯');
        return {
          status: pending ? 'needs-clarification' : status,
          fact,
          citation: `[事实#${fact.id}]`,
          message: pending
            ? '发现冲突，旧版本继续有效，新说法待确认；请询问是更正、变化还是不同范围。'
            : '已保存版本及原始依据。',
        };
      })
      .immediate();
  }
  events(id?: number) {
    return this.store.db
      .prepare('SELECT * FROM fact_events WHERE (? IS NULL OR fact_id=?) ORDER BY seq')
      .all(id ?? null, id ?? null);
  }
  /** Old transcripts remain intact, but managed raw statements and their echoes are not current factual evidence. */
  refreshCoveredSources() {
    const db = this.store.db;
    db.transaction(() => {
      db.prepare('DELETE FROM fact_covered_sources').run();
      db.prepare(
        `INSERT OR IGNORE INTO fact_covered_sources SELECT source_session_id,source_message_id,'受管理事实的原始来源' FROM fact_versions`,
      ).run();
      db.prepare(
        `INSERT OR IGNORE INTO fact_covered_sources SELECT source_session_id,source_message_id,'受管理事实的重复确认来源' FROM fact_evidence`,
      ).run();
      const rows = db
        .prepare(
          'SELECT session_id,id,position,role,body_json FROM messages ORDER BY session_id,position',
        )
        .all() as {
        session_id: string;
        id: string;
        position: number;
        role: string;
        body_json: string;
      }[];
      const covered = new Set(
        (
          db.prepare('SELECT * FROM fact_covered_sources').all() as {
            session_id: string;
            message_id: string;
          }[]
        ).map((r) => `${r.session_id}:${r.message_id}`),
      );
      // A few passes also catch older answers citing an answer which cited a managed source.
      for (let pass = 0; pass < 3; pass++)
        for (const row of rows) {
          if (row.role !== 'assistant' || covered.has(`${row.session_id}:${row.id}`)) continue;
          const m = JSON.parse(row.body_json),
            text = textOf(m);
          const previous = rows.findLast(
            (r) =>
              r.session_id === row.session_id && r.position < row.position && r.role === 'user',
          );
          const citations = new Set(
            [...text.matchAll(/\[记忆#(\d+)\]/g)].map((match) => Number(match[1])),
          );
          const echoed = (m.metadata?.retrieval?.hits ?? []).some(
            (h: { id: number; kind: string; sessionId: string; sourceId: string }) =>
              citations.has(h.id) &&
              (h.kind === 'fact' || covered.has(`${h.sessionId}:${h.sourceId}`)),
          );
          const direct =
            /\[事实#\d+\]/.test(text) ||
            m.parts.some(
              (p: { type: string; toolName?: string }) =>
                p.type === 'tool-rememberFact' || p.toolName === 'rememberFact',
            );
          if (
            direct ||
            echoed ||
            (previous && covered.has(`${previous.session_id}:${previous.id}`))
          ) {
            covered.add(`${row.session_id}:${row.id}`);
            db.prepare('INSERT OR IGNORE INTO fact_covered_sources VALUES (?,?,?)').run(
              row.session_id,
              row.id,
              '受管理事实的助手回声，防止过期说法重新进入当前记忆',
            );
          }
        }
    }).immediate();
  }
}
