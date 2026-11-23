'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, isToolUIPart } from 'ai';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Shimmer } from '@/components/ai-elements/shimmer';
import type { ReasoningEffort } from '../src/agent/model-routing.ts';
import { ChatMessage, type ChatUIMessage } from './chat-message.tsx';
import type { ChatModelOption } from './chat-models.ts';
import type { ChatSession, ChatHistory } from '../src/storage/chat-store.ts';
import { withoutImages } from '../lib/storage-sanitize.ts';

type Session = ChatSession;

const storageKey = 'windows-assistant.chats.v1';
const chatTransport = new DefaultChatTransport<ChatUIMessage>({
  api: '/api/chat',
  prepareSendMessagesRequest({ id, messages, body }) {
    const { model, effort, textHistoryThrough } = body ?? {};
    const switchIndex = messages.findIndex(message => message.id === textHistoryThrough);
    const finishedMessages = messages.map((message, index) => {
      // Older turns carry only portable conversation text when replayed to a new model.
      if (index <= switchIndex) {
        return {
          id: message.id,
          role: message.role,
          parts: message.parts.filter(part => part.type === 'text').map(({ text }) => ({ type: 'text' as const, text })),
        };
      }

      // A stopped stream may end before a tool has returned a result.
      return {
        ...message,
        parts: message.parts.filter(part => !isToolUIPart(part) ||
          part.state === 'output-available' || part.state === 'output-error'),
      };
    }).filter(message => message.parts.some(part => part.type !== 'step-start'));
    return { body: { model, effort, id, messages: finishedMessages } };
  },
});
const prompts = ['现在几点了？', '总结一下项目里的学习agent日志.md', '你能调用哪些本机工具？'];

function newSession(model: string): Session {
  return { id: crypto.randomUUID(), model, messages: [] };
}

function titleFor(session: Session) {
  return session.messages.find(message => message.role === 'user')?.parts
    .find(part => part.type === 'text')?.text.trim() || '新对话';
}

export function ChatWorkspace({ models }: { models: ChatModelOption[] }) {
  const [history, setHistory] = useState<ChatHistory>();
  const [storageError, setStorageError] = useState('');
  const [busy, setBusy] = useState(false);
  const defaultModel = models[0]?.id ?? '';
  const saveQueue = useRef(Promise.resolve());

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const response = await fetch('/api/history', { cache: 'no-store' });
      if (!response.ok) throw new Error(await response.text());
      let data = await response.json() as ChatHistory | null;
      // Import browser-only sessions by id, retaining existing server versions.
      // Leave the old browser copy untouched as a migration backup.
      try {
        const legacy = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as ChatHistory | null;
        if (legacy && Array.isArray(legacy.sessions)) {
          const sessions = new Map((data?.sessions ?? []).map(session => [session.id, session]));
          for (const session of legacy.sessions) {
            if (typeof session?.id === 'string' && typeof session.model === 'string' && Array.isArray(session.messages) &&
                session.messages.length && !sessions.has(session.id)) sessions.set(session.id, session);
          }
          data = { sessions: [...sessions.values()], active: data?.active || legacy.active };
        }
      } catch { /* Existing disk data remains authoritative. */ }
      if (data && Array.isArray(data.sessions) && data.sessions.length && data.sessions.every(session => (
        typeof session?.id === 'string' && typeof session.model === 'string' && Array.isArray(session.messages)
      ))) {
        const active = data.sessions.some(session => session.id === data.active) ? data.active : data.sessions[0].id;
        // Persisted screenshots are intentionally omitted. Replay restored
        // turns as portable text; fresh turns retain full tool context in RAM.
        if (!cancelled) setHistory({ sessions: data.sessions.map(session => ({
          ...session, textHistoryThrough: session.messages.at(-1)?.id,
        })), active });
        return;
      }
      const session = newSession(defaultModel);
      if (!cancelled) setHistory({ sessions: [session], active: session.id });
    })().catch(error => { if (!cancelled) setStorageError(`无法加载本地历史：${error.message}`); });
    return () => { cancelled = true; };
  }, [defaultModel]);

  useEffect(() => {
    if (!history) return;
    const timer = setTimeout(() => {
      saveQueue.current = saveQueue.current.catch(() => {}).then(async () => {
        const response = await fetch('/api/history', {
          method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(withoutImages(history)),
        });
        if (!response.ok) throw new Error(await response.text());
        setStorageError('');
      }).catch(error => setStorageError(`本地保存失败：${error.message}`));
    }, 300);
    return () => clearTimeout(timer);
  }, [history]);

  const saveMessages = useCallback((id: string, messages: ChatUIMessage[]) => {
    setHistory(current => {
      const session = current?.sessions.find(item => item.id === id);
      if (!current || !session || session.messages === messages || (!session.messages.length && !messages.length)) return current;
      return { ...current, sessions: current.sessions.map(item => item.id === id ? { ...item, messages } : item) };
    });
  }, []);

  const session = history?.sessions.find(item => item.id === history.active);

  function startChat() {
    const next = newSession(defaultModel);
    setHistory(current => ({
      active: next.id,
      sessions: [next, ...(current?.sessions.filter(item => item.messages.length) ?? [])],
    }));
  }

  function changeModel(model: string) {
    setHistory(current => current && {
      ...current,
      sessions: current.sessions.map(item => item.id === current.active && item.model !== model
        ? { ...item, model, effort: undefined, textHistoryThrough: item.messages.at(-1)?.id }
        : item),
    });
  }

  function changeEffort(effort: ReasoningEffort | undefined) {
    setHistory(current => current && {
      ...current,
      sessions: current.sessions.map(item => item.id === current.active ? { ...item, effort } : item),
    });
  }

  return (
    <main className="workspace">
      <aside className="sidebar" aria-label="会话列表">
        <div className="brand"><span className="brand-icon" aria-hidden="true">↗</span><span>本机助手</span></div>
        <button className="new-chat" disabled={busy} onClick={startChat}><span aria-hidden="true">＋</span> 新建对话</button>
        <h2 className="sidebar-label">聊天记录</h2>
        <nav className="threads" aria-label="聊天记录">
          {history?.sessions.map(item => (
            <button
              key={item.id}
              className="thread"
              disabled={busy}
              aria-current={item.id === history.active ? 'page' : undefined}
              title={titleFor(item)}
              onClick={() => setHistory({ ...history, active: item.id })}
            >{titleFor(item)}</button>
          ))}
        </nav>
        <div className="sidebar-footer"><span aria-hidden="true" />本机文件保存 · data/chats.json</div>
      </aside>

      {session ? <ChatPanel
        key={session.id}
        session={session}
        models={models}
        storageError={storageError}
        changeModel={changeModel}
        changeEffort={changeEffort}
        saveMessages={saveMessages}
        onBusyChange={setBusy}
      /> : <section className="chat-panel initial-loading" aria-busy={!storageError}>{storageError || '正在加载对话…'}</section>}
    </main>
  );
}

function ChatPanel({ session, models, storageError, changeModel, changeEffort, saveMessages, onBusyChange }: {
  session: Session;
  models: ChatModelOption[];
  storageError: string;
  changeModel: (model: string) => void;
  changeEffort: (effort: ReasoningEffort | undefined) => void;
  saveMessages: (id: string, messages: ChatUIMessage[]) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const { messages, sendMessage, status, error, stop } = useChat<ChatUIMessage>({
    id: session.id,
    messages: session.messages,
    transport: chatTransport,
  });
  const [input, setInput] = useState('');
  const scrollArea = useRef<HTMLDivElement>(null);
  const followOutput = useRef(true);
  const busy = status === 'submitted' || status === 'streaming';
  const model = models.find(model => model.id === session.model);
  const efforts = model?.efforts ?? [];
  const effort = efforts.find(value => value === session.effort);

  useEffect(() => {
    onBusyChange(busy);
    if (!busy) saveMessages(session.id, messages);
  }, [busy, messages, onBusyChange, saveMessages, session.id]);

  useEffect(() => {
    const area = scrollArea.current;
    if (area && followOutput.current) area.scrollTop = area.scrollHeight;
  }, [messages, busy]);

  function send(text: string) {
    if (!text.trim() || busy || !model) return;
    followOutput.current = true;
    void sendMessage({ text: text.trim() }, { body: { model: model.id, effort, textHistoryThrough: session.textHistoryThrough } });
    setInput('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send(input);
  }

  return (
    <section className="chat-panel" aria-label="当前对话">
      <header className="chat-header">
        <span className="header-title">{titleFor({ ...session, messages })}</span>
      </header>

      <div
        className="chat-scroll"
        ref={scrollArea}
        onScroll={event => {
          const area = event.currentTarget;
          followOutput.current = area.scrollHeight - area.scrollTop - area.clientHeight < 80;
        }}
      >
        {!messages.length ? (
          <div className="empty-chat">
            <span className="empty-mark" aria-hidden="true">✦</span>
            <h1>想做点什么？</h1>
            <div className="suggestions">
              {prompts.map(prompt => <button key={prompt} onClick={() => send(prompt)} disabled={!model}>{prompt}<span aria-hidden="true">↗</span></button>)}
            </div>
          </div>
        ) : (
          <div className="message-list">
            {messages.map(message => <ChatMessage key={message.id} message={message} streaming={busy && message.id === messages.at(-1)?.id} />)}
            {busy && <div className="chat-progress" role="status"><span aria-hidden="true" /><Shimmer>{status === 'submitted' ? '正在初始化本机工具并连接模型…' : '正在处理…'}</Shimmer></div>}
          </div>
        )}
      </div>

      <div className="composer-region">
        {storageError && <p className="chat-notice" role="status">{storageError}</p>}
        {!model && <p className="chat-notice" role="status">请在输入框下方选择可用模型，或检查项目的 .env 配置。</p>}
        {error && <p className="chat-notice" role="alert">{error.message}</p>}
        <form className="composer" onSubmit={submit}>
          <textarea
            aria-label="消息"
            placeholder="输入消息"
            value={input}
            onChange={event => setInput(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                send(input);
              }
            }}
          />
          <div className="composer-actions">
            <span className="composer-shortcut">Enter 发送 · Shift + Enter 换行</span>
            <div className="composer-controls">
              <select
                className="model-select"
                aria-label="对话模型"
                title="切换后，下一条请求会把已有对话文本发给选中的模型"
                value={session.model}
                disabled={busy || !models.length}
                onChange={event => changeModel(event.target.value)}
              >
                {!model && <option value={session.model}>选择模型</option>}
                {models.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
              </select>
              <select
                aria-label="推理强度"
                title={efforts.length ? '选择下一轮的推理强度' : '此模型线路没有配置可调的推理强度'}
                value={effort ?? ''}
                disabled={busy || !efforts.length}
                onChange={event => changeEffort(efforts.find(value => value === event.target.value))}
              >
                <option value="">{efforts.length ? '默认强度' : '强度不可调'}</option>
                {efforts.map(value => <option key={value} value={value}>强度 · {value}</option>)}
              </select>
              {busy ? <button type="button" className="send" onClick={() => void stop()}>停止</button> :
                <button type="submit" className="send" disabled={!model || !input.trim()}>发送 <span aria-hidden="true">↑</span></button>}
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}
