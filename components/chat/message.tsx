'use client';

import { getToolName, isToolUIPart } from 'ai';
import { Message, MessageContent, MessageResponse } from '@/components/ai-elements/message';
import { normalizeMathDelimiters } from '@/lib/normalize-math.ts';
import { attachmentPreviews, readableTrace } from '../../lib/attachment-previews.ts';
import { factLabels } from './fact-memory-panel.tsx';

import type { ChatUIMessage } from '../../src/shared/chat-types.ts';

const toolLabels: Record<string, string> = {
  getLocalTime: '读取本机时间',
  readTextFile: '读取项目文件',
  webSearch: '搜索网页',
  rememberFact: '保存/更正事实记忆',
  recallFacts: '读取事实版本',
};

function Attachments({ value }: { value: unknown }) {
  return (
    <div className="attachment-previews">
      {attachmentPreviews(value).map((file) => (
        <div key={file.url}>
          {/^(image\/(png|jpeg|gif|webp))$/.test(file.mediaType) && (
            <img
              src={file.url}
              alt={file.name === '附件' ? '执行截图或图片附件' : file.name}
              loading="lazy"
            />
          )}
          <a
            className="export-link"
            href={file.url.startsWith('/api/') ? `${file.url}?download=1` : file.url}
            download
          >
            {file.name}
          </a>
        </div>
      ))}
    </div>
  );
}

function elapsedLabel(elapsedMs: number): string {
  const seconds = Math.floor(elapsedMs / 1_000);
  if (seconds < 1) return '不到 1 秒';
  if (seconds < 60) return `${seconds} 秒`;
  const minutes = Math.floor(seconds / 60);
  return seconds % 60 ? `${minutes} 分 ${seconds % 60} 秒` : `${minutes} 分钟`;
}

export function ChatMessage({
  message,
  streaming,
}: {
  message: ChatUIMessage;
  streaming: boolean;
}) {
  if (message.role === 'user') {
    return (
      <Message from="user" className="chat-message">
        <span className="message-label">你</span>
        <MessageContent className="chat-message-content">
          {message.parts.map(
            (part, index) =>
              part.type === 'text' && (
                <p key={index} className="user-text">
                  {part.text}
                </p>
              ),
          )}
          <Attachments value={message.parts.filter((part) => part.type === 'file')} />
        </MessageContent>
      </Message>
    );
  }

  const steps: ChatUIMessage['parts'][] = [];
  let modelCalls = 0;
  for (const part of message.parts) {
    if (part.type === 'step-start') {
      modelCalls++;
      steps.push([]);
    } else if (steps.length) {
      steps.at(-1)?.push(part);
    } else {
      steps.push([part]);
    }
  }

  const finalParts = steps.at(-1) ?? [];
  const hasReasoning = message.parts.some((part) => part.type === 'reasoning' && part.text.trim());
  const mcpInitMs = message.metadata?.mcpInitMs;
  const hasMcpTiming =
    typeof mcpInitMs === 'number' && Number.isFinite(mcpInitMs) && mcpInitMs >= 0;
  const hasActivity = modelCalls > 0 || hasReasoning || message.parts.some(isToolUIPart);
  const source =
    message.metadata?.reasoningSource === 'summary' ? '模型推理摘要' : '供应商返回的推理文本';
  const elapsedMs = message.metadata?.elapsedMs;
  if (!hasMcpTiming && !hasActivity && !finalParts.some((part) => part.type === 'text'))
    return null;

  return (
    <Message from="assistant" className="chat-message">
      <span className="message-label">助手</span>
      <MessageContent className="chat-message-content">
        {hasMcpTiming && (
          <p
            className="activity-label"
            title={
              message.metadata?.mcpReused
                ? '复用当前后端进程中的连接。若另一条请求正在初始化，这里也包含等待时间。'
                : '包含启动 Python 服务、协议协商和发现工具。模型推理及工具执行另行耗时。'
            }
          >
            Windows-MCP {message.metadata?.mcpReused ? '复用连接' : '初始化'} ·{' '}
            {(mcpInitMs / 1_000).toFixed(2)} 秒
          </p>
        )}
        {hasActivity && (
          <details className="agent-activity">
            <summary>
              执行过程{modelCalls > 0 && ` · ${modelCalls} 次模型调用`}
              {streaming
                ? ' · 进行中'
                : typeof elapsedMs === 'number' && ` · 用时 ${elapsedLabel(elapsedMs)}`}
            </summary>
            <ol className="agent-steps">
              {message.metadata?.retrieval && (
                <li className="reasoning-part">
                  <p>
                    历史检索结果 ·{' '}
                    {message.metadata.retrieval.error
                      ? '检索失败，本轮未注入历史'
                      : message.metadata.retrieval.mode === 'rag'
                        ? '已供本轮 RAG 使用'
                        : '旧版实验记录，仅展示'}
                  </p>
                  <p className="activity-label">
                    模型：{message.metadata.retrieval.model} · 新建/更新{' '}
                    {message.metadata.retrieval.indexed} 段 · 共{' '}
                    {message.metadata.retrieval.candidates} 段 ·{' '}
                    {(message.metadata.retrieval.elapsedMs / 1000).toFixed(2)} 秒
                  </p>
                  {message.metadata.retrieval.method && (
                    <p className="activity-label">
                      {message.metadata.retrieval.method} · 向量候选{' '}
                      {message.metadata.retrieval.vectorCandidates} · 关键词候选{' '}
                      {message.metadata.retrieval.keywordCandidates}
                      <br />
                      检索词：{message.metadata.retrieval.queryTerms?.join('、')}
                    </p>
                  )}
                  {message.metadata.retrieval.factNamespace && (
                    <p className="activity-label">
                      事实空间 {message.metadata.retrieval.factNamespace} ·{' '}
                      {message.metadata.retrieval.factHistory
                        ? '含历史版本，失效值仅供追溯'
                        : '仅当前有效事实'}{' '}
                      · 以下状态为检索时快照，最新状态见顶部“事实记忆”
                    </p>
                  )}
                  {message.metadata.retrieval.error && (
                    <p className="chat-notice">检索未完成：{message.metadata.retrieval.error}</p>
                  )}
                  {!message.metadata.retrieval.error && !message.metadata.retrieval.hits.length && (
                    <p>未找到历史片段。</p>
                  )}
                  {message.metadata.retrieval.hits.map((hit) => (
                    <details key={hit.id}>
                      <summary>
                        记忆#{hit.id} · {hit.kind} · 余弦距离 {hit.distance.toFixed(4)}
                        （越小越近，不代表事实可信度）
                        {message.metadata?.retrieval?.mode === 'rag'
                          ? (hit.eligible ?? hit.distance <= 0.45)
                            ? ' · 已注入'
                            : ' · 相关性不足，未注入'
                          : ''}
                      </summary>
                      {hit.fusionScore !== undefined && (
                        <p className="activity-label">
                          向量排名 {hit.vectorRank ?? '未入围'} · 关键词排名{' '}
                          {hit.keywordRank ?? '未入围'} · RRF {hit.fusionScore.toFixed(5)}
                          <br />
                          命中词：{hit.matchedTerms?.join('、') || '无'} · 完整标识：
                          {hit.exactTerms?.join('、') || '无'} · {hit.eligibilityReason}
                        </p>
                      )}
                      {hit.factId && (
                        <p className="activity-label">
                          事实#{hit.factId} · {hit.factKey} · {hit.factScope} · v{hit.factVersion} ·{' '}
                          {hit.factStatus && factLabels[hit.factStatus]}
                          <br />
                          前一版本 {hit.previousFactId ? `事实#${hit.previousFactId}` : '无'} ·
                          有效区间 {hit.validFrom ?? '未确认'} 至 {hit.validTo ?? '未设定'}
                        </p>
                      )}
                      <p className="user-text">{hit.text}</p>
                      <p className="activity-label">
                        会话 {hit.sessionId} · 来源 {hit.sourceId} · {hit.updatedAt}
                      </p>
                      {hit.kind === 'tool' && (
                        <a className="export-link" href={`/api/runs/${hit.sourceId}`}>
                          打开来源运行记录 JSONL
                        </a>
                      )}
                      {hit.kind !== 'tool' && (
                        <a
                          className="export-link"
                          href={`/api/history/export?sessionId=${hit.sessionId}`}
                        >
                          导出来源会话原文
                        </a>
                      )}
                    </details>
                  ))}
                </li>
              )}
              {steps.map((parts, stepIndex) => (
                <li key={stepIndex}>
                  <p className="activity-label">
                    {modelCalls ? `第 ${stepIndex + 1} 次模型调用` : '本轮活动'}
                  </p>
                  {parts.map((part, index) => {
                    if (part.type === 'reasoning' && part.text.trim()) {
                      return (
                        <div className="reasoning-part" key={index}>
                          <p className="activity-label">{source}</p>
                          <MessageResponse isAnimating={streaming && part.state === 'streaming'}>
                            {normalizeMathDelimiters(part.text)}
                          </MessageResponse>
                        </div>
                      );
                    }
                    if (part.type === 'text' && parts !== finalParts) {
                      return (
                        <div className="reasoning-part" key={index}>
                          <p className="activity-label">模型进度消息</p>
                          <MessageResponse>{normalizeMathDelimiters(part.text)}</MessageResponse>
                        </div>
                      );
                    }
                    if (!isToolUIPart(part)) return null;
                    const name = getToolName(part);
                    const complete = part.state === 'output-available';
                    const failed = part.state === 'output-error' || part.state === 'output-denied';
                    return (
                      <details className="tool-record" key={part.toolCallId}>
                        <summary className="tool-progress">
                          <span aria-hidden="true">{failed ? '!' : complete ? '✓' : '↻'}</span>
                          {toolLabels[name] ?? name} ·{' '}
                          {failed
                            ? '调用失败'
                            : complete
                              ? '已返回'
                              : streaming
                                ? '等待结果'
                                : '没有收到结果'}
                        </summary>
                        <p className="activity-label">调用 ID：{part.toolCallId}</p>
                        <p className="activity-label">输入</p>
                        <pre className="trace-json">{readableTrace(part.input)}</pre>
                        {'output' in part && (
                          <>
                            <p className="activity-label">返回内容（不代表任务已验收）</p>
                            <pre className="trace-json">{readableTrace(part.output)}</pre>
                            <Attachments value={part.output} />
                          </>
                        )}
                        {'errorText' in part && <p className="chat-notice">{part.errorText}</p>}
                      </details>
                    );
                  })}
                </li>
              ))}
            </ol>
            {!hasReasoning && !streaming && (
              <p className="activity-label activity-note">本轮没有可显示的推理文本。</p>
            )}
            {message.metadata?.runId && (
              <a className="export-link" href={`/api/runs/${message.metadata.runId}`}>
                导出本轮完整执行记录
              </a>
            )}
          </details>
        )}
        {message.metadata?.control?.message && (
          <p className="chat-notice" role="status">
            {message.metadata.control.status === 'warning' ? '运行提醒：' : '本轮已停止：'}
            {message.metadata.control.message}
          </p>
        )}
        {finalParts.map(
          (part, index) =>
            part.type === 'text' && (
              <MessageResponse key={index} isAnimating={streaming}>
                {normalizeMathDelimiters(part.text)}
              </MessageResponse>
            ),
        )}
      </MessageContent>
    </Message>
  );
}
