'use client';

import { useMemo, useRef, useState } from 'react';
import { Dialog } from 'radix-ui';
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  Clock,
  History,
  Layers,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { FactVersion, FactStatus } from '../../src/storage/fact-memory.ts';

export const factLabels: Record<FactStatus, string> = {
  active: '当前有效',
  superseded: '已被替代',
  corrected: '旧陈述已被纠正',
  retracted: '已撤回',
  expired: '已失效',
  pending: '冲突待确认',
  rejected: '待确认版本已被取代',
};
type Event = { seq: number; fact_id: number; event: string; at: string; source_quote: string };
type Result = { facts: FactVersion[]; events: Event[]; truncated: boolean };
type Group = {
  id: string;
  key: string;
  scope: string;
  namespace: FactVersion['namespace'];
  versions: FactVersion[];
};
const eventLabels: Record<string, string> = {
  'version-created': '创建版本',
  'conflict-pending': '发现冲突，等待确认',
  'pending-resolved': '待确认冲突已处理',
  'time-expired': '到期失效',
  confirmed: '再次确认',
  superseded: '被新版本替代',
  corrected: '用户更正旧陈述',
  retracted: '用户撤回',
  expired: '用户声明失效',
};
const operationLabels: Record<string, string> = {
  assert: '记录事实',
  change: '偏好变化',
  correct: '纠正陈述',
  retract: '撤回记录',
  expire: '声明失效',
};
const spaceLabel = (space: string) => (space === 'profile' ? '个人记忆' : '测试空间');
const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : dateFormatter.format(date);
}
function StatusBadge({ status }: { status: FactStatus }) {
  return (
    <span className={'fact-status fact-status-' + status}>
      {status === 'active' ? (
        <Check size={11} />
      ) : status === 'pending' ? (
        <Clock size={11} />
      ) : null}
      {factLabels[status]}
    </span>
  );
}

export function FactMemoryPanel() {
  const [open, setOpen] = useState(false),
    [data, setData] = useState<Result>(),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(false);
  const [space, setSpace] = useState('all'),
    [query, setQuery] = useState(''),
    [status, setStatus] = useState('all'),
    [selectedId, setSelectedId] = useState('');
  const requestId = useRef(0),
    controller = useRef<AbortController | null>(null);
  async function refresh() {
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    const id = ++requestId.current;
    setError('');
    setLoading(true);
    try {
      const response = await fetch('/api/facts', { cache: 'no-store', signal: abort.signal });
      if (!response.ok) throw new Error(await response.text());
      const result = (await response.json()) as Result;
      if (id === requestId.current) setData(result);
    } catch (e) {
      if (!abort.signal.aborted && id === requestId.current) setError((e as Error).message);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }
  function changeOpen(value: boolean) {
    setOpen(value);
    if (value) void refresh();
    else {
      controller.current?.abort();
      requestId.current++;
      setLoading(false);
    }
  }
  const groups = useMemo(() => {
    const map = new Map<string, Group>();
    for (const fact of data?.facts ?? []) {
      const id = JSON.stringify([fact.namespace, fact.fact_key, fact.scope]);
      const group = map.get(id) ?? {
        id,
        key: fact.fact_key,
        scope: fact.scope,
        namespace: fact.namespace,
        versions: [],
      };
      group.versions.push(fact);
      map.set(id, group);
    }
    for (const group of map.values()) group.versions.sort((a, b) => b.version - a.version);
    return [...map.values()].sort((a, b) => b.versions[0].id - a.versions[0].id);
  }, [data]);
  const visible = groups.filter((group) => {
    if (space !== 'all' && group.namespace !== space) return false;
    const active = group.versions.some((v) => v.status === 'active'),
      pending = group.versions.some((v) => v.status === 'pending');
    if (
      (status === 'active' && !active) ||
      (status === 'pending' && !pending) ||
      (status === 'ended' && (active || pending))
    )
      return false;
    const needle = query.trim().toLowerCase();
    return (
      !needle ||
      [group.key, group.scope, ...group.versions.flatMap((v) => [v.value ?? '', v.source_quote])]
        .join('\n')
        .toLowerCase()
        .includes(needle)
    );
  });
  const selected = visible.find((group) => group.id === selectedId) ?? visible[0];
  const activeCount = groups.filter((g) => g.versions.some((v) => v.status === 'active')).length;
  const pendingCount = groups.filter((g) => g.versions.some((v) => v.status === 'pending')).length;
  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <Dialog.Trigger asChild>
        <button type="button" className="fact-trigger">
          <BookOpen size={14} />
          事实记忆
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fact-overlay" />
        <Dialog.Content className="fact-dialog">
          <header className="fact-dialog-header">
            <div className="fact-title-icon">
              <BookOpen size={23} strokeWidth={1.6} />
            </div>
            <div className="fact-dialog-heading">
              <span className="fact-eyebrow">MEMORY LIBRARY</span>
              <Dialog.Title>事实记忆</Dialog.Title>
              <Dialog.Description>记住当前，也保留每一次改变的依据。</Dialog.Description>
            </div>
            <div className="fact-header-actions">
              <button
                type="button"
                className="fact-icon-button"
                aria-label="刷新事实记忆"
                title="刷新"
                onClick={() => void refresh()}
                disabled={loading}
              >
                <RefreshCw size={17} className={loading ? 'fact-spinning' : ''} />
              </button>
              <Dialog.Close className="fact-icon-button" aria-label="关闭事实记忆">
                <X size={19} />
              </Dialog.Close>
            </div>
          </header>
          <div className="fact-summary-strip" aria-label="记忆统计">
            <span>
              <Layers size={15} />
              <strong>{groups.length}</strong>项事实
            </span>
            <span>
              <History size={15} />
              <strong>{data?.facts.length ?? 0}</strong>条版本
            </span>
            <span className="fact-stat-active">
              <span className="fact-live-dot" />
              <strong>{activeCount}</strong>项当前有效
            </span>
            <span className="fact-summary-note">
              {pendingCount ? pendingCount + ' 项待确认' : '原始对话始终保留'}
            </span>
          </div>
          <div className="fact-toolbar">
            <div className="fact-space-tabs" role="group" aria-label="记忆空间">
              {[
                ['all', '全部'],
                ['profile', '个人记忆'],
                ['test', '测试空间'],
              ].map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={space === value}
                  onClick={() => setSpace(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="fact-search">
              <Search size={15} />
              <input
                aria-label="搜索事实记忆"
                placeholder="搜索属性、场景或记忆内容"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
          </div>
          {error && (
            <p className="fact-error" role="alert">
              {error}
              <button type="button" onClick={() => void refresh()}>
                重试
              </button>
            </p>
          )}
          {data?.truncated && (
            <p className="fact-truncated">当前展示最近 500 个版本，统计仅针对已加载记录。</p>
          )}
          <div className="fact-browser" aria-busy={loading}>
            <nav className="fact-group-pane" aria-label="事实列表">
              <div className="fact-list-heading">
                <span>
                  事实档案 <small>{visible.length}</small>
                </span>
                <select
                  aria-label="筛选事实状态"
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                >
                  <option value="all">全部状态</option>
                  <option value="active">当前有效</option>
                  <option value="pending">待确认</option>
                  <option value="ended">已结束</option>
                </select>
              </div>
              <div className="fact-group-list">
                {visible.map((group) => {
                  const latest = group.versions[0],
                    active = group.versions.find((v) => v.status === 'active');
                  return (
                    <button
                      type="button"
                      className="fact-group-card"
                      key={group.id}
                      aria-current={selected?.id === group.id ? 'true' : undefined}
                      onClick={() => setSelectedId(group.id)}
                    >
                      <span className="fact-group-card-title">
                        {group.key}
                        <span className={'fact-space-label fact-space-' + group.namespace}>
                          {spaceLabel(group.namespace)}
                        </span>
                      </span>
                      <span className="fact-group-scope">{group.scope}</span>
                      <span className="fact-group-value">
                        {active?.value ??
                          (latest.status === 'retracted'
                            ? '已撤回，不再作为当前事实'
                            : latest.status === 'expired'
                              ? '约定已失效，历史仍可追溯'
                              : (latest.value ?? '暂无当前有效值'))}
                      </span>
                      <span className="fact-group-card-footer">
                        <StatusBadge status={latest.status} />
                        <span>{group.versions.length} 个版本</span>
                      </span>
                    </button>
                  );
                })}
                {!visible.length && (
                  <div className="fact-list-empty">
                    {loading && !data ? '正在读取记忆…' : '没有符合条件的事实'}
                  </div>
                )}
              </div>
              <div className="fact-pane-note">
                <ShieldCheck size={15} />
                <p>
                  测试资料与个人偏好分开保存。
                  <br />
                  如需更正，请直接在聊天中说明。
                </p>
              </div>
            </nav>
            <section className="fact-detail-pane" aria-label="事实版本详情">
              {selected ? (
                <>
                  <div className="fact-detail-heading">
                    <div>
                      <span className="fact-eyebrow">VERSION HISTORY</span>
                      <h3>{selected.key}</h3>
                      <p>
                        {selected.scope}
                        <span>·</span>
                        {spaceLabel(selected.namespace)}
                      </p>
                    </div>
                    <span className="fact-version-count">
                      <History size={14} />
                      {selected.versions.length} 个版本
                    </span>
                  </div>
                  <p className="fact-timeline-caption">
                    按新到旧排列。旧版本保留用于追溯，不会因此重新生效。
                  </p>
                  <ol className="fact-timeline">
                    {selected.versions.map((fact, index) => {
                      const events =
                        data?.events.filter((event) => event.fact_id === fact.id) ?? [];
                      return (
                        <li
                          key={fact.id}
                          className={'fact-timeline-item fact-timeline-' + fact.status}
                        >
                          <span className="fact-timeline-dot" />
                          <details
                            className="fact-version-card"
                            open={index === 0}
                            data-fact-id={fact.id}
                          >
                            <summary>
                              <span className="fact-version-title">
                                <strong>v{fact.version}</strong>
                                <StatusBadge status={fact.status} />
                                {index === 0 && <span className="fact-latest-label">最新记录</span>}
                              </span>
                              <span className="fact-version-meta">
                                <time dateTime={fact.recorded_at} title={fact.recorded_at}>
                                  {dateLabel(fact.recorded_at)}
                                </time>
                                <ChevronDown size={15} />
                              </span>
                            </summary>
                            <div className="fact-version-body">
                              <p
                                className={
                                  'fact-value ' + (fact.value === null ? 'fact-value-empty' : '')
                                }
                              >
                                {fact.value ??
                                  (fact.status === 'retracted'
                                    ? '已撤回这项偏好，没有新增有效值。'
                                    : '这项约定已失效，没有新增有效值。')}
                              </p>
                              <div className="fact-version-tags">
                                <span>事实 #{fact.id}</span>
                                <span>{operationLabels[fact.operation] ?? fact.operation}</span>
                                {fact.previous_id !== null && (
                                  <span>前一版本 #{fact.previous_id}</span>
                                )}
                              </div>
                              {fact.status === 'corrected' && (
                                <p className="fact-state-explanation">
                                  这是一条被纠正的旧陈述，不能据此判断过去确实如此。
                                </p>
                              )}
                              {fact.status === 'rejected' && (
                                <p className="fact-state-explanation">
                                  这个待确认版本已由后续确认版本接替，不代表其内容一定被否定。
                                </p>
                              )}
                              <div className="fact-evidence">
                                <span className="fact-field-label">用户原文依据</span>
                                <blockquote>{fact.source_quote}</blockquote>
                              </div>
                              <p className="fact-reason">
                                <span className="fact-field-label">记录原因</span>
                                {fact.reason}
                              </p>
                              <details className="fact-source-details">
                                <summary>
                                  来源与变更事件 <ChevronDown size={13} />
                                </summary>
                                <dl>
                                  <div>
                                    <dt>开始采用</dt>
                                    <dd>
                                      {fact.valid_from
                                        ? dateLabel(fact.valid_from)
                                        : '未确认 / 不适用'}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt>有效终点</dt>
                                    <dd>{fact.valid_to ? dateLabel(fact.valid_to) : '未设定'}</dd>
                                  </div>
                                  <div>
                                    <dt>来源会话</dt>
                                    <dd>{fact.source_session_id}</dd>
                                  </div>
                                  <div>
                                    <dt>来源消息</dt>
                                    <dd>{fact.source_message_id}</dd>
                                  </div>
                                </dl>
                                <ul className="fact-events">
                                  {events.map((event) => (
                                    <li key={event.seq}>
                                      <time dateTime={event.at}>{dateLabel(event.at)}</time>
                                      <span>{eventLabels[event.event] ?? event.event}</span>
                                      <p>{event.source_quote}</p>
                                    </li>
                                  ))}
                                </ul>
                                <a
                                  className="fact-source-link"
                                  href={
                                    '/api/history/export?sessionId=' +
                                    encodeURIComponent(fact.source_session_id)
                                  }
                                >
                                  导出来源原文 <ArrowUpRight size={13} />
                                </a>
                              </details>
                            </div>
                          </details>
                        </li>
                      );
                    })}
                  </ol>
                </>
              ) : (
                <div className="fact-detail-empty">
                  <span>
                    <BookOpen size={30} strokeWidth={1.4} />
                  </span>
                  <h3>
                    {!data && loading
                      ? '正在整理记忆档案…'
                      : data?.facts.length
                        ? '没有找到匹配的记忆'
                        : '从一条值得记住的偏好开始'}
                  </h3>
                  <p>
                    {data?.facts.length
                      ? '试试其他关键词、空间或状态。'
                      : '在聊天中明确告诉助手一条偏好，保存后就可以在这里查看它的来源与版本。'}
                  </p>
                  {!!data?.facts.length && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        setSpace('all');
                        setStatus('all');
                      }}
                    >
                      清除筛选
                    </button>
                  )}
                </div>
              )}
            </section>
          </div>
          <footer className="fact-dialog-footer">
            <span>
              <ShieldCheck size={13} />
              只读档案 · 原文可追溯
            </span>
            <span>
              点击版本查看详情<span className="fact-escape-hint">Esc 关闭</span>
            </span>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
