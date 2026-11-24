import { createHash, randomUUID } from 'node:crypto';
import type { RolloutStore } from './chat-store.ts';
import { embedLocal, embeddingVersion } from './embedding.ts';
export type MemoryHit = { id: number; text: string; distance: number; kind: string; sessionId: string; sourceId: string; updatedAt: string };
export type RetrievalReport = { mode: string; model: string; indexed: number; candidates: number; elapsedMs: number; hits: MemoryHit[]; error?: string };
const digest = (text: string) => createHash('sha256').update(text).digest('hex');
const vector = (values: number[]) => { if (values.length !== 512 || values.some(v => !Number.isFinite(v))) throw new Error('Embedding 必须为 512 维有限数值。'); return Buffer.from(new Float32Array(values).buffer); };
function clean(value: unknown): string {
  if (typeof value === 'string') return value.startsWith('data:') || /^[A-Za-z0-9+/=]{500,}$/.test(value) ? '' : value;
  if (Array.isArray(value)) return value.map(clean).filter(Boolean).join('\n');
  if (!value || typeof value !== 'object') return '';
  const item = value as Record<string, unknown>;
  if (item.$attachment || item.type === 'image') return '';
  return Object.entries(item).filter(([key]) => !/^(api.?key|password|authorization|access.?token|refresh.?token)$/i.test(key)).map(([key, val]) => `${key}: ${clean(val)}`).join('\n');
}
export class MemoryIndex {
  store: RolloutStore;
  constructor(store: RolloutStore) {
    this.store = store;
    store.db.exec(`CREATE TABLE IF NOT EXISTS memory_chunks(
      id INTEGER PRIMARY KEY, source_key TEXT NOT NULL UNIQUE, hash TEXT NOT NULL, version TEXT NOT NULL,
      text TEXT NOT NULL, kind TEXT NOT NULL, session_id TEXT NOT NULL, source_id TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE VIRTUAL TABLE IF NOT EXISTS memory_vec0 USING vec0(embedding float[512] distance_metric=cosine);
      CREATE INDEX IF NOT EXISTS memory_sources ON memory_chunks(session_id,source_id);`);
    store.db.exec('CREATE TABLE IF NOT EXISTS memory_index_lock(id INTEGER PRIMARY KEY CHECK(id=1),owner TEXT NOT NULL,pid INTEGER NOT NULL)');
  }
  async sync(signal?: AbortSignal) {
    const owner = randomUUID(), db = this.store.db;
    db.transaction(() => {
      const lock = db.prepare('SELECT pid FROM memory_index_lock WHERE id=1').get() as { pid: number } | undefined;
      if (lock) {
        let alive = true;
        try { process.kill(lock.pid, 0); } catch (error) { alive = (error as NodeJS.ErrnoException).code !== 'ESRCH'; }
        if (alive) throw new Error('另一条请求正在更新记忆索引，请稍后重试；本轮未使用 RAG。');
      }
      db.prepare('INSERT OR REPLACE INTO memory_index_lock VALUES (1,?,?)').run(owner,process.pid);
    }).immediate();
    try { return await this.buildIndex(signal); }
    finally { db.prepare('DELETE FROM memory_index_lock WHERE owner=?').run(owner); }
  }
  private async buildIndex(signal?: AbortSignal) {
    const db = this.store.db;
    const sources: { key: string; text: string; kind: string; sessionId: string; sourceId: string; at: string }[] = [];
    const messages = db.prepare(`SELECT m.* FROM messages m WHERE NOT EXISTS (SELECT 1 FROM runs r WHERE r.session_id=m.session_id AND r.status='running')`).all() as { session_id: string; id: string; body_json: string; updated_at: string }[];
    for (const row of messages) {
      const message = JSON.parse(row.body_json);
      // Web-derived assistant answers are not promoted into long-term knowledge.
      const webRun = message.metadata?.runId && db.prepare("SELECT 1 FROM tool_calls WHERE run_id=? AND tool_name='webSearch'").get(message.metadata.runId);
      if (webRun || message.parts.some((part: { type: string; toolName?: string }) => part.type.includes('webSearch') || part.toolName === 'webSearch')) continue;
      const text = message.parts.filter((part: { type: string }) => part.type === 'text').map((part: { text: string }) => part.text).join('\n');
      if (text.trim()) sources.push({ key: `message:${row.session_id}:${row.id}`, text, kind: message.role, sessionId: row.session_id, sourceId: row.id, at: row.updated_at });
    }
    const tools = db.prepare(`SELECT t.*,r.session_id FROM tool_calls t JOIN runs r ON r.id=t.run_id WHERE r.status!='running' AND t.status!='started' AND t.tool_name!='webSearch'`).all() as { run_id: string; call_id: string; tool_name: string; input_json: string; output_json: string; classification: string; status: string; duration_ms: number | null; session_id: string; ended_at: string }[];
    for (const row of tools) {
      if (!row.session_id) continue;
      const text = `工具 ${row.tool_name}；调用状态 ${row.status}；结果分类 ${row.classification ?? 'unknown'}；耗时 ${row.duration_ms ?? 'unknown'} 毫秒（回执不代表目标验收）。\n输入：${clean(JSON.parse(row.input_json || 'null'))}\n返回：${clean(JSON.parse(row.output_json || 'null'))}`;
      sources.push({ key: `tool:${row.run_id}:${row.call_id}`, text, kind: 'tool', sessionId: row.session_id, sourceId: row.run_id, at: row.ended_at });
    }
    const keys = new Set<string>(); let indexed = 0;
    for (const source of sources) {
      // 300 Unicode characters with 50-character overlap; raw sources stay intact.
      const chars = Array.from(source.text); const count = Math.ceil(chars.length / 250);
      for (let part = 0; part < count; part++) {
        const key = `${source.key}:${part}`; keys.add(key);
        const text = chars.slice(part * 250, part * 250 + 300).join('');
        const hash = digest(text);
        const previous = db.prepare('SELECT id,hash,version FROM memory_chunks WHERE source_key=?').get(key) as { id: number; hash: string; version: string } | undefined;
        if (previous?.hash === hash && previous.version === embeddingVersion) continue;
        signal?.throwIfAborted();
        const values = await embedLocal(text);
        signal?.throwIfAborted();
        db.transaction(() => {
          const latest = db.prepare('SELECT id FROM memory_chunks WHERE source_key=?').get(key) as { id: number } | undefined;
          if (latest) { db.prepare('DELETE FROM memory_vec0 WHERE rowid=?').run(BigInt(latest.id)); db.prepare('DELETE FROM memory_chunks WHERE id=?').run(latest.id); }
          const inserted = db.prepare('INSERT OR IGNORE INTO memory_chunks(source_key,hash,version,text,kind,session_id,source_id,updated_at) VALUES (?,?,?,?,?,?,?,?)').run(key,hash,embeddingVersion,text,source.kind,source.sessionId,source.sourceId,source.at);
          if (inserted.changes) db.prepare('INSERT INTO memory_vec0(rowid,embedding) VALUES (?,?)').run(BigInt(inserted.lastInsertRowid),vector(values));
        }).immediate(); indexed++;
      }
    }
    // Running sessions were omitted from the snapshot: keep their existing index.
    const running = new Set((db.prepare("SELECT DISTINCT session_id FROM runs WHERE status='running'").all() as { session_id: string }[]).map(r => r.session_id));
    db.transaction(() => {
      for (const row of db.prepare('SELECT id,source_key,session_id FROM memory_chunks').all() as { id: number; source_key: string; session_id: string }[]) if (!keys.has(row.source_key) && !running.has(row.session_id)) {
        db.prepare('DELETE FROM memory_vec0 WHERE rowid=?').run(BigInt(row.id)); db.prepare('DELETE FROM memory_chunks WHERE id=?').run(row.id);
      }
    }).immediate();
    return indexed;
  }
  async search(query: string, signal?: AbortSignal): Promise<RetrievalReport> {
    const start = performance.now(); const indexed = await this.sync(signal);
    const values = await embedLocal(query, true); signal?.throwIfAborted();
    // Search only the current embedding version; this index is personal local memory.
    const hits = this.store.db.prepare(`SELECT c.id,c.text,v.distance,c.kind,c.session_id sessionId,c.source_id sourceId,c.updated_at updatedAt
      FROM memory_vec0 v JOIN memory_chunks c ON c.id=v.rowid
      WHERE v.embedding MATCH ? AND k=5 AND v.rowid IN (SELECT id FROM memory_chunks WHERE version=?) ORDER BY v.distance`).all(vector(values),embeddingVersion) as MemoryHit[];
    return { mode: 'vector', model: embeddingVersion, indexed, candidates: (this.store.db.prepare('SELECT COUNT(*) n FROM memory_chunks').get() as { n: number }).n,
      elapsedMs: performance.now()-start, hits };
  }
}
