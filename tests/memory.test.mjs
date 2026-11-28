import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, mkdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { RolloutStore } from '../src/storage/chat-store.ts';
import { MemoryIndex } from '../src/storage/memory-index.ts';
import { keywordQuery, keywordTerms } from '../src/storage/keyword-search.ts';
import { embedLocal, embeddingVersion } from '../src/storage/embedding.ts';
const message = (id, text) => ({ id, role: 'user', parts: [{ type: 'text', text }] });
test('real Chinese embedding + vec0 ranks evidence, indexes tool failures, excludes web and updates index', async () => {
  const root = resolve('data');
  await mkdir(root, { recursive: true });
  const dir = await mkdtemp(resolve(root, 'memory-test-'));
  const store = new RolloutStore(dir);
  try {
    store.messages('wechat', 'fixture', [
      message('u1', '微信 ClawBot 会话超时 errcode=-14，解决办法是重新扫码绑定，然后重启监听。'),
    ]);
    store.messages('food', 'fixture', [message('u2', '今天晚饭吃番茄炒蛋和米饭。')]);
    store.event('tool-run', { event: 'run-start', sessionId: 'wechat', model: 'fixture' });
    store.event('tool-run', {
      event: 'tool-end',
      toolCall: {
        toolCallId: 'cmd',
        toolName: 'windows_PowerShell',
        input: { command: 'npm run weixin' },
      },
      toolOutput: {
        type: 'tool-result',
        output: { exitCode: 1, text: '微信登录失效 session timeout errcode=-14，请重新扫码' },
      },
      classification: 'failed',
    });
    store.event('tool-run', {
      event: 'tool-end',
      toolCall: { toolCallId: 'web', toolName: 'webSearch', input: { query: 'secretweb' } },
      toolOutput: { output: { rawContent: 'WEB_ONLY_MARKER' } },
      classification: 'returned',
    });
    store.event('tool-run', { event: 'run-end', outcome: { status: 'completed' } });
    const index = new MemoryIndex(store);
    const first = await index.search('微信登录过期应该如何恢复？');
    assert.ok(first.hits.length);
    assert.equal(first.hits[0].sessionId, 'wechat');
    assert.ok(
      store.db
        .prepare("SELECT 1 FROM memory_chunks WHERE kind='tool' AND text LIKE '%failed%'")
        .get(),
    );
    assert.equal(
      store.db
        .prepare("SELECT COUNT(*) n FROM memory_chunks WHERE text LIKE '%WEB_ONLY_MARKER%'")
        .get().n,
      0,
    );
    const count = store.db.prepare('SELECT COUNT(*) n FROM memory_chunks').get().n;
    const again = await index.search('微信登录过期应该如何恢复？');
    assert.equal(again.indexed, 0);
    assert.equal(again.candidates, count);
    store.messages('food', 'fixture', [message('u2', '改为吃饺子，不再吃番茄炒蛋。')]);
    await index.sync();
    assert.equal(
      store.db.prepare("SELECT COUNT(*) n FROM memory_chunks WHERE text LIKE '%今天晚饭%'").get().n,
      0,
    );
    assert.equal(
      store.db.prepare('SELECT COUNT(*) n FROM memory_vec0').get().n,
      store.db.prepare('SELECT COUNT(*) n FROM memory_chunks').get().n,
    );
    assert.equal(
      store.db
        .prepare('SELECT COUNT(*) n FROM memory_fts WHERE memory_fts MATCH ?')
        .get(keywordQuery('今天晚饭').expression).n,
      0,
    );
    assert.equal(
      store.db.prepare('SELECT COUNT(*) n FROM memory_fts').get().n,
      store.db.prepare('SELECT COUNT(*) n FROM memory_chunks').get().n,
    );
    console.log(
      JSON.stringify({ model: first.model, topDistance: first.hits[0].distance, chunks: count }),
    );
  } finally {
    store.close();
    assert.equal(dirname(dir), root);
    await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

test('Chinese words, software aliases and exact signed error codes survive keyword tokenization', () => {
  const data = keywordTerms('微软浏览器配置失败，Windows-MCP 返回 errcode=-14，SDK 36.0.0。');
  assert.ok(data.terms.includes('edge'));
  assert.ok(data.identifiers.includes('windows-mcp'));
  assert.ok(data.identifiers.includes('errcode=-14'));
  assert.ok(data.identifiers.includes('36.0.0'));
  assert.notDeepEqual(keywordTerms('-14').exactTokens, keywordTerms('14').exactTokens);
  const hostile = keywordQuery('" OR NEAR(foo) -14');
  assert.ok(!hostile.expression.includes('NEAR('));
});

test('keyword route rescues a technical identifier outside vector top20; FTS backfill does not re-embed', async () => {
  const root = resolve('data');
  await mkdir(root, { recursive: true });
  const dir = await mkdtemp(resolve(root, 'memory-test-'));
  const store = new RolloutStore(dir);
  try {
    const messages = Array.from({ length: 25 }, (_, i) =>
      message(`noise-${i}`, `其他操作记录编号 ${i}，关于番茄与米饭。`),
    );
    messages.push(message('target', '处理 QW_FIX_74831 的操作记录：重启监听。'));
    store.messages('fixture', 'fixture', messages);
    const index = new MemoryIndex(store);
    await index.sync();
    // This deliberately synthetic vector ranking isolates the lexical rescue property.
    const query = await embedLocal('QW_FIX_74831', true);
    const target = store.db
      .prepare("SELECT id FROM memory_chunks WHERE source_id='target'")
      .get().id;
    store.db.transaction(() => {
      for (const row of store.db.prepare('SELECT id FROM memory_chunks').all()) {
        store.db.prepare('DELETE FROM memory_vec0 WHERE rowid=?').run(BigInt(row.id));
        const values = row.id === target ? query.map((x) => -x) : query;
        store.db
          .prepare('INSERT INTO memory_vec0(rowid,embedding) VALUES (?,?)')
          .run(BigInt(row.id), Buffer.from(new Float32Array(values).buffer));
      }
    })();
    store.db.prepare('DELETE FROM memory_fts').run();
    const result = await index.search('QW_FIX_74831');
    const hit = result.hits.find((hit) => hit.id === target);
    assert.equal(result.indexed, 0);
    assert.ok(hit);
    assert.equal(hit.vectorRank, undefined);
    assert.equal(hit.keywordRank, 1);
    assert.ok(hit.distance > 1.9);
    assert.equal(hit.eligible, true);
    assert.ok(hit.exactTerms.includes('qw_fix_74831'));
    assert.equal(result.method, 'vec0 + FTS5/BM25 + RRF(k=60)');
    assert.equal(store.db.prepare('SELECT COUNT(*) n FROM memory_fts').get().n, 26);
    const original = JSON.parse(
      store.db.prepare("SELECT body_json FROM messages WHERE id='target'").get().body_json,
    );
    assert.equal(original.parts[0].text, '处理 QW_FIX_74831 的操作记录：重启监听。');
    store.db.prepare("DELETE FROM memory_chunks WHERE source_id='target'").run();
    assert.equal(
      store.db.prepare('SELECT COUNT(*) n FROM memory_fts WHERE rowid=?').get(target).n,
      0,
    );
  } finally {
    store.close();
    assert.equal(dirname(dir), root);
    await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});
