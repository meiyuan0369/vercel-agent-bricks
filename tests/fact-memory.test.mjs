import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { dirname, resolve, basename } from 'node:path';
import { RolloutStore } from '../src/storage/chat-store.ts';
import { FactMemory } from '../src/storage/fact-memory.ts';
import { MemoryIndex } from '../src/storage/memory-index.ts';
import { createFactTools } from '../src/agent/fact-tools.ts';

const root = resolve('data');
async function fixture(action) {
  await mkdir(root, { recursive: true });
  const dir = await mkdtemp(resolve(root, 'facts-test-'));
  const store = new RolloutStore(dir),
    facts = new FactMemory(store);
  let counter = 0;
  const say = (text, input = {}) => {
    const id = `u${++counter}`,
      sessionId = `s${counter}`;
    store.messages(sessionId, 'fixture', [{ id, role: 'user', parts: [{ type: 'text', text }] }]);
    const source = { sessionId, messageId: id };
    return {
      source,
      result: () =>
        facts.apply(
          {
            operation: 'assert',
            namespace: 'profile',
            key: '决策偏好',
            scope: '生活',
            value: '逻辑原则',
            expectedVersion: null,
            evidence: text,
            reason: '用户直接陈述',
            validUntil: null,
            ...input,
          },
          source,
        ),
    };
  };
  try {
    await action({ store, facts, say, dir });
  } finally {
    store.close();
    assert.equal(dirname(dir), root);
    assert.ok(basename(dir).startsWith('facts-test-'));
    await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

test('changes, corrections and withdrawals append versions and preserve exact original messages', () =>
  fixture(async ({ store, facts, say }) => {
    const initial = say('我生活中做决定，优先考虑逻辑原则。');
    const a = initial.result().fact;
    const original = store.db
      .prepare('SELECT body_json FROM messages WHERE id=?')
      .get(initial.source.messageId).body_json;
    const b = say('现在我生活中做决定改为优先考虑人的感受。', {
      operation: 'change',
      value: '人的感受',
      expectedVersion: 1,
    }).result().fact;
    assert.equal(b.previous_id, a.id);
    assert.equal(b.version, 2);
    assert.equal(
      facts.list({ includeHistory: true }).find((f) => f.id === a.id).status,
      'superseded',
    );
    const c = say('更正，刚才说错了，我实际一直优先考虑价值观。', {
      operation: 'correct',
      value: '价值观',
      expectedVersion: 2,
    }).result().fact;
    assert.equal(c.previous_id, b.id);
    assert.equal(
      facts.list({ includeHistory: true }).find((f) => f.id === b.id).status,
      'corrected',
    );
    assert.equal(facts.list()[0].value, '价值观');
    const d = say('请撤回我在生活中的决策偏好记录，不要再作为当前偏好。', {
      operation: 'retract',
      value: null,
      expectedVersion: 3,
    }).result().fact;
    assert.equal(d.value, null);
    assert.equal(d.status, 'retracted');
    assert.equal(d.version, 4);
    assert.equal(facts.list().length, 0);
    assert.deepEqual(
      facts.list({ includeHistory: true }).map((f) => f.version),
      [4, 3, 2, 1],
    );
    assert.equal(
      store.db.prepare('SELECT body_json FROM messages WHERE id=?').get(initial.source.messageId)
        .body_json,
      original,
    );
    assert.ok(facts.events(a.id).some((e) => e.event === 'superseded'));
    assert.ok(facts.events(b.id).some((e) => e.event === 'corrected'));
    assert.throws(
      () => store.db.prepare('UPDATE fact_versions SET value=? WHERE id=?').run('被覆盖的值', a.id),
      /不可覆盖/,
    );
  }));

test('ordinary contradictions remain pending; explicit confirmation resolves them without cross-scope overwrite', () =>
  fixture(async ({ facts, say }) => {
    say('我在生活中做决定先考虑逻辑原则。').result();
    assert.equal(
      say('我生活中优先考虑逻辑原则。', { expectedVersion: 1 }).result().status,
      'unchanged',
    );
    const pending = say('我在生活中做决定先考虑人的感受。', {
      expectedVersion: 1,
      value: '人的感受',
    }).result();
    assert.equal(pending.status, 'needs-clarification');
    assert.equal(pending.fact.status, 'pending');
    assert.equal(facts.list().find((f) => f.status === 'active').value, '逻辑原则');
    say('我在工作中做决定先考虑逻辑原则。', { scope: '工作' }).result();
    const confirmed = say('我确认现在生活中改为先考虑人的感受。', {
      operation: 'change',
      expectedVersion: 2,
      value: '人的感受',
    }).result();
    assert.equal(confirmed.fact.version, 3);
    assert.equal(
      facts.list({ includeHistory: true }).find((f) => f.id === pending.fact.id).status,
      'rejected',
    );
    assert.deepEqual(
      facts
        .list()
        .map((f) => [f.scope, f.value])
        .sort(),
      [
        ['工作', '逻辑原则'],
        ['生活', '人的感受'],
      ],
    );
  }));

test('current-turn source binding, exact quotes, explicit intent, namespaces and concurrent versions are enforced', () =>
  fixture(async ({ facts, say, store, dir }) => {
    const first = say('我生活中先考虑逻辑原则。');
    first.result();
    assert.throws(
      () =>
        say('我没有说明具体偏好。', {
          expectedVersion: 1,
          evidence: '伪造用户曾经说过的话',
        }).result(),
      /原文/,
    );
    assert.throws(
      () =>
        say('这是一条普通陈述。', {
          operation: 'correct',
          expectedVersion: 1,
          value: '感受',
        }).result(),
      /明确/,
    );
    assert.throws(() => say('假设我做决定先考虑价值观。', { key: '假设偏好' }).result(), /test/);
    const fictional = say('虚构记忆测试：蓝桥人物在生活中先考虑价值观。', {
      namespace: 'test',
      value: '价值观',
    }).result();
    assert.equal(fictional.fact.namespace, 'test');
    const other = new RolloutStore(dir);
    try {
      const incoming = say('现在我生活中改为先考虑价值观。', {
        operation: 'change',
        value: '价值观',
        expectedVersion: 1,
      });
      incoming.result();
      const stale = new FactMemory(other).apply(
        {
          operation: 'change',
          namespace: 'profile',
          key: '决策偏好',
          scope: '生活',
          value: '人的感受',
          expectedVersion: 1,
          evidence: '现在我生活中改为先考虑价值观。',
          reason: '并发旧版本',
          validUntil: null,
        },
        incoming.source,
      );
      assert.equal(stale.status, 'version-conflict');
      assert.equal(
        facts.list({ namespace: 'profile' }).find((f) => f.status === 'active').value,
        '价值观',
      );
    } finally {
      other.close();
    }
    const bound = createFactTools(store, first.source);
    const rejected = await bound.rememberFact.execute(
      {
        operation: 'assert',
        namespace: 'profile',
        key: '回答语言',
        scope: '通用',
        value: '英语',
        expectedVersion: null,
        evidence: '我希望用英语回答。',
        reason: '伪造引文',
        validUntil: null,
      },
      {},
    );
    assert.equal(rejected.status, 'rejected');
  }));

test('explicit invalidation and time expiry preserve audit events and never use message updated_at as effective time', () =>
  fixture(async ({ facts, say, store }) => {
    const future = new Date(Date.now() + 60_000).toISOString();
    const created = say(`我生活中先考虑逻辑原则，这条记录到 ${future} 失效。`, {
      validUntil: future,
    }).result().fact;
    store.db.prepare("UPDATE messages SET updated_at='2099-01-01T00:00:00.000Z'").run();
    facts.expireDue(new Date(Date.now() + 120_000).toISOString());
    assert.equal(facts.list().length, 0);
    assert.equal(facts.list({ includeHistory: true })[0].status, 'expired');
    assert.equal(facts.list({ includeHistory: true })[0].valid_from, created.recorded_at);
    assert.ok(facts.events(created.id).some((e) => e.event === 'time-expired'));
    say('我生活中做决定优先考虑价值观。', { expectedVersion: 1, value: '价值观' }).result();
    const expired = say('我之前的生活决策约定现在已经失效。', {
      operation: 'expire',
      expectedVersion: 2,
      value: null,
    }).result();
    assert.equal(expired.status, 'expired');
    assert.equal(facts.list().length, 0);
  }));

test('real hybrid retrieval filters invalid versions before top-k, suppresses old echoes, preserves archives and separates test space', () =>
  fixture(async ({ facts, say, store }) => {
    const a = say('我在生活中做决定优先考虑逻辑原则。');
    const old = a.result().fact;
    const repeated = [];
    for (let i = 0; i < 10; i++)
      repeated.push(say('我在生活中做决定优先考虑逻辑原则。', { expectedVersion: 1 }));
    for (const repeat of repeated) assert.equal(repeat.result().status, 'unchanged');
    assert.equal(store.db.prepare('SELECT COUNT(*) n FROM fact_evidence').get().n, 11);
    const index = new MemoryIndex(store);
    const initial = await index.search('生活决策偏好是什么？');
    assert.ok(initial.hits.some((h) => h.factId === old.id));
    const chunk = store.db
      .prepare("SELECT id FROM memory_chunks WHERE source_id=? AND kind='user'")
      .get(a.source.messageId).id;
    store.messages('old-echo', 'fixture', [
      {
        id: 'echo',
        role: 'assistant',
        parts: [{ type: 'text', text: `你的生活决策偏好是逻辑原则。[记忆#${chunk}]` }],
        metadata: {
          retrieval: {
            hits: [
              {
                id: chunk,
                kind: 'user',
                sessionId: a.source.sessionId,
                sourceId: a.source.messageId,
              },
            ],
          },
        },
      },
    ]);
    const current = say('现在生活中我的决策偏好改为人的感受。', {
      operation: 'change',
      value: '人的感受',
      expectedVersion: 1,
    }).result().fact;
    say('虚构记忆测试中生活决策偏好是金钱。', { namespace: 'test', value: '金钱' }).result();
    const report = await index.search('生活决策偏好是什么？', undefined, { history: false });
    assert.ok(report.hits.some((h) => h.factId === current.id && h.factStatus === 'active'));
    assert.ok(
      report.hits.every(
        (h) => h.kind !== 'fact' || (h.factStatus === 'active' && h.factNamespace === 'profile'),
      ),
    );
    assert.ok(
      !report.hits.some(
        (h) => h.factId === old.id || h.sourceId === a.source.messageId || h.sourceId === 'echo',
      ),
    );
    assert.ok(!report.hits.some((h) => repeated.some((r) => r.source.messageId === h.sourceId)));
    const history = await index.search('以前的生活决策偏好有哪些版本？', undefined, {
      history: true,
    });
    assert.ok(history.hits.some((h) => h.factId === old.id && h.factStatus === 'superseded'));
    const testReport = await index.search('生活决策偏好是什么？', undefined, { namespace: 'test' });
    assert.ok(testReport.hits.some((h) => h.factNamespace === 'test' && h.text.includes('金钱')));
    assert.ok(!testReport.hits.some((h) => h.kind === 'fact' && h.factNamespace === 'profile'));
    assert.equal(
      store.db.prepare('SELECT COUNT(*) n FROM memory_chunks').get().n,
      store.db.prepare('SELECT COUNT(*) n FROM memory_vec0').get().n,
    );
    assert.equal(
      store.db.prepare('SELECT COUNT(*) n FROM memory_chunks').get().n,
      store.db.prepare('SELECT COUNT(*) n FROM memory_fts').get().n,
    );
    assert.ok([...store.sessionExport(a.source.sessionId)].join('').includes('优先考虑逻辑原则'));
    const withdrawn = say('请撤回我的生活决策偏好。', {
      operation: 'retract',
      value: null,
      expectedVersion: 2,
    }).result();
    assert.equal(withdrawn.status, 'retracted');
    const after = await index.search('生活决策偏好是什么？', undefined, { history: false });
    assert.ok(after.hits.every((h) => h.kind !== 'fact'));
  }));
