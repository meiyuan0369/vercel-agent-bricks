'use client';
import { Message, MessageContent, MessageResponse } from '@/components/ai-elements/message';
import { CheckCircle2, ChevronDown, ListChecks } from 'lucide-react';
import { ChatMessage } from '../chat/message.tsx';
import type { WorkView, WorkEvent } from '../../hooks/use-work-session.ts';
import type { Criterion, WorkState } from '../../src/tasks/work-types.ts';
import type { RoutingRequest } from '../../src/tasks/work-store.ts';
import { readableTrace } from '../../lib/attachment-previews.ts';

export const workLabels: Record<WorkState, string> = {
  created: '准备开始',
  planning: '正在规划',
  awaiting_confirmation: '等待首次确认',
  running: '正在执行',
  pause_requested: '正在暂停',
  paused: '已暂停',
  blocked: '等待你补充或继续',
  completed: '验收完成',
  cancelled: '已取消',
  failed: '执行失败，可在下方重试',
};
const stepLabels = {
  pending: '待执行',
  running: '执行中／待验收',
  verified: '验收通过',
  blocked: '尚未通过',
};
const decode = (e: WorkEvent): Record<string, any> => {
  try {
    return JSON.parse(e.body_json);
  } catch {
    return {};
  }
};
const time = (at: string) => new Date(at).toLocaleTimeString('zh-CN');
function criterionText(c: Criterion) {
  return c.kind === 'file'
    ? `${c.type === 'directory' ? '目录' : '文件'} ${c.path}${c.minBytes !== undefined ? ' · 至少 ' + c.minBytes + ' 字节' : ''}${c.sha256 ? ' · SHA-256 ' + c.sha256 : ''}${c.contains ? ' · 包含「' + c.contains + '」' : ''}`
    : c.kind === 'window'
      ? `${c.focused ? '前台窗口' : '窗口'}标题包含「${c.titleIncludes}」${c.process ? ' · 进程 ' + c.process : ''}`
      : `${c.mode === 'http' ? 'HTTP 正文' : '活动标签页'} ${c.url} · 包含「${c.textIncludes}」`;
}
function reasoningText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(reasoningText).filter(Boolean).join('\n');
  if (value && typeof value === 'object' && 'text' in value) return String(value.text ?? '');
  return '';
}
const eventNames: Record<string, string> = {
  'tool-start': '开始调用',
  'tool-end': '工具返回',
  acceptance: '独立验收',
  'fresh-observation': '重新观察现场',
  'restart-preflight': '恢复前核对',
  'guard-stopped': '运行监测暂停',
  'effect-unknown': '调用结果未知',
  'model-error': '模型请求中断',
  'agent-failed': '执行中断',
  'attempt-started': '重试原任务',
  'agent-paused': '等待继续',
  'waiting-pause': '已在执行边界暂停',
  'waiting-repair': '等待处理',
  'waiting-approval': '等待首次方案确认',
  'control-consumed': '已继续任务',
};
function EventRow({
  event,
  task,
  index,
  onLegacyRetry,
}: {
  event: WorkEvent;
  task: WorkView;
  index: number;
  onLegacyRetry?: () => void;
}) {
  const b = decode(event),
    when = <time>{time(event.at)}</time>;
  if (event.event === 'task-routed')
    return (
      <details className="work-event">
        <summary>
          {when}
          <span>
            {b.intent === 'new_task' ? '开始独立新任务' : '继续已有任务'} ·{' '}
            {b.source === 'model' ? '模型判断' : '明确指令'}
          </span>
        </summary>
        <p>{b.reason}</p>
        <p>判断耗时：{Number(b.elapsedMs ?? 0) / 1000} 秒</p>
        {b.usage && <pre className="trace-json">{JSON.stringify(b.usage, null, 2)}</pre>}
      </details>
    );
  if (event.event === 'task-queued' || event.event === 'task-activated')
    return (
      <p className="work-event work-event-note">
        {when}
        {event.event === 'task-queued'
          ? '等待前一任务在执行边界暂停，之后开始本任务。'
          : '前一任务已暂停，当前任务开始执行。'}
      </p>
    );
  if (event.event === 'model-step')
    return (
      <details className="work-event">
        <summary>
          {when}
          <span>第 {index} 次模型调用</span>
        </summary>
        {reasoningText(b.reasoning) && (
          <div className="reasoning-part">
            <strong>供应商返回的推理摘要</strong>
            <MessageResponse>{reasoningText(b.reasoning)}</MessageResponse>
          </div>
        )}
        {b.text && <MessageResponse>{b.text}</MessageResponse>}
        {!b.text && !reasoningText(b.reasoning) && (
          <p>本次模型返回了工具调用，没有可显示的推理文本。</p>
        )}
        {b.toolCalls?.length > 0 && (
          <details>
            <summary>本轮工具调用与返回</summary>
            <pre className="trace-json">
              {readableTrace({ calls: b.toolCalls, results: b.toolResults })}
            </pre>
          </details>
        )}
        <details>
          <summary>用量与结束原因</summary>
          <pre className="trace-json">
            {JSON.stringify({ usage: b.usage, finishReason: b.finishReason }, null, 2)}
          </pre>
        </details>
      </details>
    );
  if (event.event === 'plan-updated')
    return (
      <div className="work-event work-event-note">
        {when}
        <p>
          <strong>计划 v{Number(b.expectedVersion ?? 0) + 1}</strong> ·{' '}
          {b.autoApproved ? '内部调整，自动继续' : '等待首次确认'}
        </p>
        <p>{b.input?.reason}</p>
        {b.preserved?.length > 0 && <p>保留已验收步骤：{b.preserved.join('、')}</p>}
      </div>
    );
  if (event.event === 'task-verified')
    return (
      <p className="work-event work-event-success">
        {when}
        <CheckCircle2 size={15} />
        全部子任务已完成最终复核。
      </p>
    );
  if (event.event === 'model-error' || event.event === 'agent-failed')
    return (
      <div className="work-event work-event-error" role="status">
        {when}
        <strong>本轮执行中断</strong>
        <p>
          {b.message ??
            task.attempts?.find((a) => a.error)?.error ??
            task.error ??
            '模型或执行过程被中断'}
        </p>
        <p>在下方输入修复情况或点击重试，继续原任务。</p>
        {onLegacyRetry && (
          <button
            type="button"
            className="task-secondary"
            data-legacy-task={task.id}
            onClick={onLegacyRetry}
          >
            重试这次任务
          </button>
        )}
      </div>
    );
  if (event.event === 'acceptance')
    return (
      <details className="work-event">
        <summary>
          {when}
          <span>
            {b.passed ? '✓ 验收通过' : '× 验收未通过'} · {b.subtaskId}
          </span>
        </summary>
        <pre className="trace-json">{JSON.stringify(b.checks, null, 2)}</pre>
      </details>
    );
  if (event.event === 'tool-end' || event.event === 'tool-start')
    return (
      <details className="work-event">
        <summary>
          {when}
          <span>
            {eventNames[event.event]} · {b.name}
          </span>
          {event.event === 'tool-end' && (
            <span>{b.outcome === 'returned' ? '待独立验收' : b.outcome}</span>
          )}
        </summary>
        <pre className="trace-json">{readableTrace({ input: b.input, output: b.output })}</pre>
      </details>
    );
  if (eventNames[event.event])
    return (
      <details className="work-event">
        <summary>
          {when}
          <span>{eventNames[event.event]}</span>
        </summary>
        <pre className="trace-json">{readableTrace(b)}</pre>
      </details>
    );
  return null;
}
export function WorkTimeline({
  tasks,
  routing = [],
  error,
  onRetry,
}: {
  tasks: WorkView[];
  routing?: RoutingRequest[];
  error?: string;
  onRetry?: (task: WorkView) => void;
}) {
  if (!tasks.length && !routing.some((r) => r.state === 'clarify' || r.state === 'error'))
    return (
      <div className="empty-chat">
        <span className="empty-mark">
          <ListChecks size={26} />
        </span>
        <h1>一起完成一个任务</h1>
        <p>直接说明目标。你可以随时补充要求、暂停，或者在中断后继续这段对话。</p>
        {error && (
          <p className="work-event-error" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  const turns = tasks
    .flatMap((task) => {
      const groups: { id: string; user: string; at: string; events: WorkEvent[] }[] = [
        { id: task.id, user: task.goal, at: task.createdAt, events: [] },
      ];
      for (const event of task.events) {
        if (event.event === 'user-message')
          groups.push({
            id: task.id + ':' + event.seq,
            user: decode(event).text,
            at: event.at,
            events: [],
          });
        else groups.at(-1)!.events.push(event);
      }
      return groups.map((group, index) => ({
        task: task as WorkView | undefined,
        group,
        lastForTask: index === groups.length - 1,
        question: undefined as string | undefined,
      }));
    })
    .concat(
      routing
        .filter((r) => r.state === 'clarify' || r.state === 'error')
        .map((r) => ({
          task: undefined,
          group: {
            id: 'routing-' + r.messageId,
            user: r.text,
            at: r.at,
            events: [] as WorkEvent[],
          },
          lastForTask: true,
          question: r.question ?? '任务归属判断未完成：' + r.error + '。请重发这条要求。',
        })),
    )
    .sort((a, b) => a.group.at.localeCompare(b.group.at));
  const modelIndexes = new Map<string, number>();
  return (
    <div className="message-list work-timeline">
      {turns.map(({ task, group, lastForTask, question }) => {
        if (!task)
          return (
            <div className="work-turn" key={group.id}>
              <ChatMessage
                message={{
                  id: group.id,
                  role: 'user',
                  parts: [{ type: 'text', text: group.user }],
                }}
                streaming={false}
              />
              <Message from="assistant" className="chat-message">
                <span className="message-label">助手</span>
                <MessageContent className="chat-message-content">
                  <MessageResponse>{question ?? ''}</MessageResponse>
                </MessageContent>
              </Message>
            </div>
          );
        const events = group.events.filter(
          (e) =>
            e.event !== 'tool-start' ||
            !group.events.some(
              (end) => end.event === 'tool-end' && decode(end).callId === decode(e).callId,
            ),
        );
        const complete = events.findLast((e) => e.event === 'task-verified'),
          lastText = events.filter((e) => e.event === 'model-step' && decode(e).text).at(-1);
        const summary = complete
          ? (decode(complete).summary ??
            task.answer ??
            task.attempts?.find((a) => a.answer)?.answer)
          : lastText
            ? decode(lastText).text
            : undefined;
        const latest = task.id === tasks[0]?.id && lastForTask;
        const calls = events.filter((e) => e.event === 'model-step').length;
        return (
          <div className="work-turn" key={group.id}>
            <ChatMessage
              message={{ id: group.id, role: 'user', parts: [{ type: 'text', text: group.user }] }}
              streaming={false}
            />
            <Message from="assistant" className="chat-message">
              <span className="message-label">助手</span>
              <MessageContent className="chat-message-content">
                <details className="agent-activity work-execution" open={latest}>
                  <summary>
                    执行过程 · {calls} 次模型调用{' '}
                    <span className="work-stage-label">
                      {latest || task.state === 'failed'
                        ? task.queuedBehind
                          ? '等待前一任务暂停'
                          : workLabels[task.state]
                        : ''}
                    </span>
                  </summary>
                  <div className="work-event-list">
                    {events.map((e) => {
                      const index =
                        (modelIndexes.get(task.id) ?? 0) + (e.event === 'model-step' ? 1 : 0);
                      modelIndexes.set(task.id, index);
                      return (
                        <EventRow
                          event={e}
                          task={task}
                          index={index}
                          key={e.seq}
                          onLegacyRetry={
                            onRetry &&
                            task.state === 'failed' &&
                            task.canControl &&
                            tasks.length > 1 &&
                            task.id !== tasks[0]?.id
                              ? () => onRetry(task)
                              : undefined
                          }
                        />
                      );
                    })}
                  </div>
                  <details className="work-technical">
                    <summary>技术详情与计划版本</summary>
                    <dl>
                      <dt>工作目录</dt>
                      <dd>{task.workspace}</dd>
                      <dt>任务 ID</dt>
                      <dd>{task.id}</dd>
                      <dt>当前 Workflow 运行 ID</dt>
                      <dd>{task.runId ?? '准备启动'}</dd>
                      <dt>历史运行次数</dt>
                      <dd>{(task.attempts?.length ?? 0) + 1}</dd>
                      <dt>请求模型</dt>
                      <dd>{task.model}</dd>
                    </dl>
                    {task.versions.map((v) => (
                      <details key={v.version}>
                        <summary>计划 v{v.version}</summary>
                        <pre className="trace-json">
                          {JSON.stringify(JSON.parse(v.body_json), null, 2)}
                        </pre>
                      </details>
                    ))}
                    <a className="export-link" href={'/api/tasks/report?id=' + task.id}>
                      导出完整计划与执行记录 JSON
                    </a>
                  </details>
                </details>
                {summary && (
                  <div className="work-response">
                    <MessageResponse>{summary}</MessageResponse>
                  </div>
                )}
                {latest && ['paused', 'blocked', 'awaiting_confirmation'].includes(task.state) && (
                  <p className="work-inline-status">
                    {task.state === 'awaiting_confirmation'
                      ? '你要求先确认方案。可展开底部进度查看计划，再在输入框旁确认；也可以直接发送修改要求。'
                      : task.state === 'paused'
                        ? '已暂停。下方发送“继续”或补充要求即可恢复，关闭应用后也能继续。'
                        : (task.error ?? '请在下方补充信息后继续。')}
                  </p>
                )}
                {latest && task.state === 'pause_requested' && (
                  <p className="work-inline-status">正在等待当前调用结束，之后暂停后续动作。</p>
                )}
                {latest && !task.canControl && (
                  <p className="work-inline-status">
                    请在创建此任务的{task.owner === 'desktop' ? '桌面' : '网页'}
                    入口继续，这里可以查看记录。
                  </p>
                )}
              </MessageContent>
            </Message>
          </div>
        );
      })}
      {error && (
        <p className="work-event-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
export function WorkProgress({
  task,
  onCancel,
  disabled,
}: {
  task?: WorkView;
  onCancel?: () => void;
  disabled?: boolean;
}) {
  if (!task) return null;
  const steps = task.plan?.steps ?? [],
    verified = steps.filter((s) => s.status === 'verified').length;
  return (
    <details className="work-progress-dock" aria-label="任务进度" data-task-id={task.id}>
      <summary>
        <ListChecks size={17} />
        <strong>{task.queuedBehind ? '等待前一任务暂停' : workLabels[task.state]}</strong>
        <span>
          {verified}/{steps.length} 已验收
        </span>
        <span className="work-progress-track">
          <i style={{ width: steps.length ? (100 * verified) / steps.length + '%' : '0%' }} />
        </span>
        <ChevronDown size={16} />
      </summary>
      <div className="work-progress-cards">
        {!steps.length && <p>模型正在整理目标和计划…</p>}
        {steps.map((s) => (
          <details className="work-step-card" key={s.id}>
            <summary>
              <span className={'work-step-dot work-step-' + s.status} />
              <strong>{s.title}</strong>
              <span>{stepLabels[s.status]}</span>
            </summary>
            <div className="work-step-evidence">
              <p>
                依赖：{s.dependsOn.join('、') || '无'} · 工具：{s.allowedTools.join('、')}
              </p>
              {s.preconditions.map((c, i) => (
                <p key={'pre' + i}>执行前提：{criterionText(c)}</p>
              ))}
              {s.acceptance.map((c, i) => (
                <p key={i}>验收：{criterionText(c)}</p>
              ))}
              {s.checks.map((c, i) => (
                <details key={'check' + i}>
                  <summary>
                    {c.status === 'passed'
                      ? '✓ 通过'
                      : c.status === 'failed'
                        ? '× 未通过'
                        : '? 尚不能确认'}{' '}
                    · {time(c.observedAt)}
                  </summary>
                  <pre className="trace-json">{JSON.stringify(c.evidence, null, 2)}</pre>
                </details>
              ))}
            </div>
          </details>
        ))}
      </div>
      {onCancel &&
        task.canControl &&
        !['completed', 'failed', 'cancelled'].includes(task.state) && (
          <div className="work-progress-footer">
            <button type="button" disabled={disabled || !!task.pendingAction} onClick={onCancel}>
              结束任务
            </button>
            <span>保留记录与已生成文件</span>
          </div>
        )}
    </details>
  );
}
