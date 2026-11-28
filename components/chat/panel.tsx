'use client';

import { FactMemoryPanel } from './fact-memory-panel.tsx';
import { WorkTimeline, WorkProgress } from '../work/task-center.tsx';
import { useWorkSession, workEnded } from '../../hooks/use-work-session.ts';

import { useChat } from '@ai-sdk/react';
import { type FileUIPart } from 'ai';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Shimmer } from '@/components/ai-elements/shimmer';
import type { ReasoningEffort } from '../../src/agent/model-routing.ts';
import { ChatMessage } from './message.tsx';
import type { ChatModelOption } from '../../src/agent/chat-models.ts';
import type { ChatSession } from '../../src/storage/chat-store.ts';

import type { ChatUIMessage } from '../../src/shared/chat-types.ts';
import { chatTransport } from './transport.ts';
import { titleFor } from './session-title.ts';
type Session = ChatSession;
const prompts = ['现在几点了？', '你能帮我完成哪些任务？', '你能调用哪些本机工具？'];

export function ChatPanel({
  session,
  models,
  storageError,
  changeModel,
  changeEffort,
  saving,
  onBusyChange,
}: {
  session: Session;
  models: ChatModelOption[];
  storageError: string;
  changeModel: (model: string) => void;
  changeEffort: (effort: ReasoningEffort | undefined) => void;
  saving: boolean;
  onBusyChange: (busy: boolean) => void;
}) {
  const { messages, setMessages, sendMessage, status, error, stop } = useChat<ChatUIMessage>({
    id: session.id,
    messages: session.messages,
    transport: chatTransport,
  });
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<'chat' | 'work'>('chat');
  const [workError, setWorkError] = useState('');
  const work = useWorkSession(session.id);
  const modeSelected = useRef(false);
  const task = work.task;
  const working =
    !!task && ['created', 'planning', 'running', 'pause_requested'].includes(task.state);
  const latestWorkEvent = task?.events.at(-1)?.seq;
  const [files, setFiles] = useState<FileUIPart[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const appliedRevision = useRef(session.revision);
  const scrollArea = useRef<HTMLDivElement>(null);
  const followOutput = useRef(true);
  const busy = status === 'submitted' || status === 'streaming';
  const remoteRunning = session.running && !busy;
  const disabled = busy || remoteRunning || saving || uploading || work.sending;
  const selectedModelId =
    mode === 'work' && task && !workEnded(task.state) ? task.model : session.model;
  const model = models.find((model) => model.id === selectedModelId);
  const efforts = model?.efforts ?? [];
  const effort = efforts.find(
    (value) =>
      value === (mode === 'work' && task && !workEnded(task.state) ? task.effort : session.effort),
  );
  const canContinueWork =
    mode === 'work' &&
    !!task &&
    !working &&
    !input.trim() &&
    ['paused', 'blocked', 'awaiting_confirmation', 'failed'].includes(task.state);

  useEffect(() => {
    onBusyChange(busy || work.sending);
  }, [busy, work.sending, onBusyChange]);
  useEffect(() => {
    if (work.loaded && (work.tasks.length || work.routing.length) && !modeSelected.current)
      setMode('work');
  }, [work.loaded, work.tasks.length, work.routing.length]);

  useEffect(() => {
    if (!busy && appliedRevision.current !== session.revision) {
      appliedRevision.current = session.revision;
      setMessages(session.messages);
    }
  }, [session.revision, session.messages, busy, setMessages]);

  useEffect(() => {
    const area = scrollArea.current;
    if (area && followOutput.current) area.scrollTop = area.scrollHeight;
  }, [messages, busy, mode, latestWorkEvent, task?.state]);

  function send(text: string) {
    if ((!text.trim() && !files.length) || disabled || !model) return;
    if (mode === 'work') {
      if (files.length) {
        setWorkError('工作任务请写明本机文件路径；附件仍可在聊天中使用。');
        return;
      }
      if (task && !task.canControl) return;
      setWorkError('');
      followOutput.current = true;
      void work.send(text.trim(), model.id, effort).then((ok) => {
        if (ok) setInput('');
      });
      return;
    }
    followOutput.current = true;
    void sendMessage(
      { text: text.trim(), files },
      { body: { model: model.id, effort, textHistoryThrough: session.textHistoryThrough } },
    );
    setInput('');
    setFiles([]);
  }

  async function upload(selected: FileList | null) {
    if (!selected) return;
    setUploading(true);
    setUploadError('');
    try {
      for (const file of Array.from(selected)) {
        if (file.size > 25 * 1024 * 1024) throw new Error('单个附件不能超过 25 MB。');
        const form = new FormData();
        form.append('file', file);
        const response = await fetch('/api/attachments', { method: 'POST', body: form });
        if (!response.ok) throw new Error(await response.text());
        const part = (await response.json()) as FileUIPart;
        setFiles((current) => [...current, part]);
      }
    } catch (error) {
      setUploadError((error as Error).message);
    } finally {
      setUploading(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send(input);
  }
  function continueWork() {
    if (!task || !model || disabled) return;
    const text =
      task.state === 'awaiting_confirmation'
        ? '确认并继续'
        : task.state === 'failed' || task.stopReason === 'model-error'
          ? '重试当前任务'
          : '继续执行当前任务';
    followOutput.current = true;
    void work.send(text, model.id, effort);
  }

  return (
    <section className="chat-panel" aria-label="当前对话">
      <header className="chat-header">
        <span className="header-title">{titleFor({ ...session, messages })}</span>
        <FactMemoryPanel />
        <a className="export-link" href={`/api/history/export?sessionId=${session.id}`}>
          导出 JSONL
        </a>
      </header>

      <div
        className="chat-scroll"
        ref={scrollArea}
        onScroll={(event) => {
          const area = event.currentTarget;
          followOutput.current = area.scrollHeight - area.scrollTop - area.clientHeight < 80;
        }}
      >
        {mode === 'work' ? (
          <WorkTimeline
            tasks={work.tasks}
            routing={work.routing}
            error={work.error || workError}
            onRetry={(old) => {
              followOutput.current = true;
              void work.send(
                '重试当前任务',
                model?.id ?? old.model,
                model ? effort : old.effort,
                old.id,
              );
            }}
          />
        ) : !messages.length ? (
          <div className="empty-chat">
            <span className="empty-mark" aria-hidden="true">
              ✦
            </span>
            <h1>想做点什么？</h1>
            <div className="suggestions">
              {prompts.map((prompt) => (
                <button key={prompt} onClick={() => send(prompt)} disabled={!model || disabled}>
                  {prompt}
                  <span aria-hidden="true">↗</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="message-list">
            {messages.map((message) => (
              <ChatMessage
                key={message.id}
                message={message}
                streaming={busy && message.id === messages.at(-1)?.id}
              />
            ))}
            {busy && (
              <div className="chat-progress" role="status">
                <span aria-hidden="true" />
                <Shimmer>
                  {status === 'submitted' ? '正在初始化本机工具并连接模型…' : '正在处理…'}
                </Shimmer>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="composer-region">
        {mode === 'work' && (
          <WorkProgress
            task={task}
            onCancel={() => void work.control('cancel')}
            disabled={work.sending}
          />
        )}
        {storageError && (
          <p className="chat-notice" role="status">
            {storageError}
          </p>
        )}
        {remoteRunning && (
          <p className="activity-label" role="status">
            此会话正在另一个窗口执行，记录会自动同步。请在发起任务的窗口停止任务。
          </p>
        )}
        {uploadError && (
          <p className="chat-notice" role="alert">
            {uploadError}
          </p>
        )}
        {!model && (
          <p className="chat-notice" role="status">
            请在输入框下方选择可用模型，或检查项目的 .env 配置。
          </p>
        )}
        {error && (
          <p className="chat-notice" role="alert">
            {error.message}
          </p>
        )}
        <form className="composer" onSubmit={submit}>
          {!!files.length && (
            <div className="pending-files">
              {files.map((file, index) => (
                <button
                  type="button"
                  key={`${file.url}-${index}`}
                  onClick={() => setFiles((items) => items.filter((_, i) => i !== index))}
                >
                  {file.filename || '附件'} ×
                </button>
              ))}
            </div>
          )}
          <textarea
            aria-label="消息"
            placeholder={
              mode === 'work'
                ? task
                  ? '补充、重试，或描述一个新的任务…'
                  : '描述你想完成的任务…'
                : '输入消息'
            }
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                send(input);
              }
            }}
          />
          <div className="composer-actions">
            <label
              className="attachment-picker"
              title={mode === 'work' ? '工作模式可直接输入本机文件路径' : undefined}
            >
              {mode === 'work' ? '本机文件' : uploading ? '上传中…' : '＋ 附件'}
              <input
                aria-label="上传附件"
                type="file"
                multiple
                disabled={disabled || mode === 'work'}
                onChange={(event) => {
                  void upload(event.target.files);
                  event.target.value = '';
                }}
              />
            </label>
            <div className="composer-controls">
              <div className="agent-mode" role="group" aria-label="助手模式">
                <button
                  type="button"
                  aria-pressed={mode === 'chat'}
                  disabled={busy || work.sending}
                  onClick={() => {
                    modeSelected.current = true;
                    setMode('chat');
                  }}
                >
                  聊天
                </button>
                <button
                  type="button"
                  aria-pressed={mode === 'work'}
                  disabled={busy || work.sending}
                  onClick={() => {
                    modeSelected.current = true;
                    setMode('work');
                  }}
                >
                  工作
                </button>
              </div>
              <select
                className="model-select"
                aria-label="对话模型"
                title="切换后，下一条请求会把已有对话文本发给选中的模型"
                value={selectedModelId}
                disabled={
                  disabled ||
                  !models.length ||
                  (mode === 'work' && !!task && !workEnded(task.state))
                }
                onChange={(event) => changeModel(event.target.value)}
              >
                {!model && <option value={selectedModelId}>选择模型</option>}
                {models.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="推理强度"
                title={efforts.length ? '选择下一轮的推理强度' : '此模型线路没有配置可调的推理强度'}
                value={effort ?? ''}
                disabled={
                  disabled ||
                  !efforts.length ||
                  (mode === 'work' && !!task && !workEnded(task.state))
                }
                onChange={(event) =>
                  changeEffort(efforts.find((value) => value === event.target.value))
                }
              >
                <option value="">{efforts.length ? '默认强度' : '强度不可调'}</option>
                {efforts.map((value) => (
                  <option key={value} value={value}>
                    强度 · {value}
                  </option>
                ))}
              </select>
              {busy ? (
                <button type="button" className="send" onClick={() => void stop()}>
                  停止
                </button>
              ) : mode === 'work' && working && !input.trim() ? (
                <button
                  type="button"
                  className="send work-pause"
                  aria-label="暂停任务"
                  disabled={disabled || task?.state === 'pause_requested' || !task?.canControl}
                  onClick={() => void work.control('pause')}
                >
                  {task?.state === 'pause_requested' ? '正在暂停' : '■ 暂停'}
                </button>
              ) : canContinueWork ? (
                <button
                  type="button"
                  className="send"
                  disabled={
                    disabled ||
                    !model ||
                    !task?.canControl ||
                    (!task?.waitingToken && task?.state !== 'failed')
                  }
                  onClick={continueWork}
                >
                  {task?.state === 'awaiting_confirmation'
                    ? '确认并继续'
                    : task?.state === 'failed' || task?.stopReason === 'model-error'
                      ? '重试'
                      : '继续'}
                </button>
              ) : (
                <button
                  type="submit"
                  className="send"
                  disabled={
                    !model ||
                    disabled ||
                    (!input.trim() && !files.length) ||
                    (mode === 'work' && !!task && !task.canControl)
                  }
                >
                  {work.sending ? '发送中…' : '发送'} <span aria-hidden="true">↑</span>
                </button>
              )}
              {mode === 'work' && working && !!input.trim() && (
                <button
                  type="button"
                  className="task-secondary work-pause"
                  aria-label="暂停任务"
                  disabled={disabled || task?.state === 'pause_requested' || !task?.canControl}
                  onClick={() => void work.control('pause')}
                >
                  ■
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}
