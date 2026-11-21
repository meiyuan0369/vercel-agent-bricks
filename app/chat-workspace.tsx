'use client';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, getToolName, isToolUIPart, type UIMessage } from 'ai';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Message, MessageContent, MessageResponse } from '@/components/ai-elements/message';
import { Shimmer } from '@/components/ai-elements/shimmer';
import { normalizeMathDelimiters } from '@/lib/normalize-math.ts';
import type { ChatModelOption } from './chat-models.ts';

type Session = { id: string; model: string; messages: UIMessage[]; textHistoryThrough?: string };
type ChatHistory = { sessions: Session[]; active: string };

const storageKey = 'windows-assistant.chats.v1';
const chatTransport = new DefaultChatTransport({
  api: '/api/chat',
  prepareSendMessagesRequest({ id, messages, body }) {
    const { model, textHistoryThrough } = body ?? {};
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
    return { body: { model, id, messages: finishedMessages } };
  },
});
const prompts = ['现在几点了？', '总结一下项目里的学习agent日志.md', '你能调用哪些本机工具？'];
const toolLabels: Record<string, string> = { getLocalTime: '读取本机时间', readTextFile: '读取项目文件' };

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

  useEffect(() => {
    try {
      const data = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as ChatHistory | null;
      if (data && Array.isArray(data.sessions) && data.sessions.length && data.sessions.every(session => (
        typeof session?.id === 'string' && typeof session.model === 'string' && Array.isArray(session.messages)
      ))) {
        const active = data.sessions.some(session => session.id === data.active) ? data.active : data.sessions[0].id;
        setHistory({ sessions: data.sessions, active });
        return;
      }
    } catch {
      setStorageError('无法读取浏览器中的聊天记录。');
    }
    const session = newSession(defaultModel);
    setHistory({ sessions: [session], active: session.id });
  }, [defaultModel]);

  useEffect(() => {
    if (!history) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(history));
    } catch {
      setStorageError('浏览器无法保存更多聊天记录。本次聊天仍可继续。');
    }
  }, [history]);

  const saveMessages = useCallback((id: string, messages: UIMessage[]) => {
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
        ? { ...item, model, textHistoryThrough: item.messages.at(-1)?.id }
        : item),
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
        <div className="sidebar-footer"><span aria-hidden="true" />本机浏览器保存</div>
      </aside>

      {session ? <ChatPanel
        key={session.id}
        session={session}
        models={models}
        storageError={storageError}
        changeModel={changeModel}
        saveMessages={saveMessages}
        onBusyChange={setBusy}
      /> : <section className="chat-panel initial-loading" aria-busy="true">正在加载对话…</section>}
    </main>
  );
}

function ChatPanel({ session, models, storageError, changeModel, saveMessages, onBusyChange }: {
  session: Session;
  models: ChatModelOption[];
  storageError: string;
  changeModel: (model: string) => void;
  saveMessages: (id: string, messages: UIMessage[]) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const { messages, sendMessage, status, error, stop } = useChat({
    id: session.id,
    messages: session.messages,
    transport: chatTransport,
  });
  const [input, setInput] = useState('');
  const scrollArea = useRef<HTMLDivElement>(null);
  const followOutput = useRef(true);
  const busy = status === 'submitted' || status === 'streaming';
  const modelAvailable = models.some(model => model.id === session.model);

  useEffect(() => {
    onBusyChange(busy);
    if (!busy) saveMessages(session.id, messages);
  }, [busy, messages, onBusyChange, saveMessages, session.id]);

  useEffect(() => {
    const area = scrollArea.current;
    if (area && followOutput.current) area.scrollTop = area.scrollHeight;
  }, [messages, busy]);

  function send(text: string) {
    if (!text.trim() || busy || !modelAvailable) return;
    followOutput.current = true;
    void sendMessage({ text: text.trim() }, { body: { model: session.model, textHistoryThrough: session.textHistoryThrough } });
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
        <select aria-label="对话模型" title="切换后，下一条请求会把已有对话文本发给选中的模型" value={session.model} disabled={busy || !models.length} onChange={event => changeModel(event.target.value)}>
          {!modelAvailable && <option value={session.model}>模型未配置或已变更</option>}
          {models.map(model => <option key={model.id} value={model.id}>{model.label}</option>)}
        </select>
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
              {prompts.map(prompt => <button key={prompt} onClick={() => send(prompt)} disabled={!modelAvailable}>{prompt}<span aria-hidden="true">↗</span></button>)}
            </div>
          </div>
        ) : (
          <div className="message-list">
            {messages.map(message => <ChatMessage key={message.id} message={message} />)}
            {busy && <div className="chat-progress" role="status"><span aria-hidden="true" /><Shimmer>{status === 'submitted' ? '正在请求模型…' : '正在处理…'}</Shimmer></div>}
          </div>
        )}
      </div>

      <div className="composer-region">
        {storageError && <p className="chat-notice" role="status">{storageError}</p>}
        {!modelAvailable && <p className="chat-notice" role="status">请从上方选择可用模型，或检查项目的 .env 配置。</p>}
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
            <span>Enter 发送 · Shift + Enter 换行</span>
            {busy ? <button type="button" className="send" onClick={() => void stop()}>停止</button> :
              <button type="submit" className="send" disabled={!modelAvailable || !input.trim()}>发送 <span aria-hidden="true">↑</span></button>}
          </div>
        </form>
      </div>
    </section>
  );
}

function ChatMessage({ message }: { message: UIMessage }) {
  if (!message.parts.some(part => part.type === 'text' || isToolUIPart(part))) return null;
  return (
    <Message from={message.role} className="chat-message">
      <span className="message-label">{message.role === 'user' ? '你' : '助手'}</span>
      <MessageContent className="chat-message-content">
        {message.parts.map((part, index) => {
          if (part.type === 'text') {
            return message.role === 'user'
              ? <p key={index} className="user-text">{part.text}</p>
              : <MessageResponse key={index}>{normalizeMathDelimiters(part.text)}</MessageResponse>;
          }
          if (!isToolUIPart(part)) return null;
          const name = getToolName(part);
          const complete = part.state === 'output-available';
          const failed = part.state === 'output-error' || part.state === 'output-denied';
          return <div className="tool-progress" key={part.toolCallId}>
            <span aria-hidden="true">{failed ? '!' : complete ? '✓' : '↻'}</span>{toolLabels[name] ?? name} · {failed ? '未完成' : complete ? '已完成' : '等待结果'}
          </div>;
        })}
      </MessageContent>
    </Message>
  );
}
