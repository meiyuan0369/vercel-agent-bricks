'use client';
import { useChatHistory } from '../../hooks/use-chat-history.ts';
import type { ChatModelOption } from '../../src/agent/chat-models.ts';
import { ChatPanel } from './panel.tsx';
import { titleFor } from './session-title.ts';

export function ChatWorkspace({ models }: { models: ChatModelOption[] }) {
  const {
    history,
    session,
    storageError,
    busy,
    saving,
    onBusyChange,
    startChat,
    changeModel,
    changeEffort,
    selectSession,
  } = useChatHistory(models[0]?.id ?? '');
  return (
    <main className="workspace">
      <aside className="sidebar" aria-label="会话列表">
        <div className="brand">
          <span className="brand-icon" aria-hidden="true">
            ↗
          </span>
          <span>本机助手</span>
        </div>
        <button className="new-chat" disabled={busy || saving} onClick={startChat}>
          <span aria-hidden="true">＋</span> 新建对话
        </button>
        <h2 className="sidebar-label">对话</h2>
        <nav className="threads" aria-label="对话记录">
          {history?.sessions.map((item) => (
            <button
              key={item.id}
              className="thread"
              disabled={busy || saving}
              aria-current={item.id === history.active ? 'page' : undefined}
              title={titleFor(item)}
              onClick={() => selectSession(item.id)}
            >
              {item.running ? '◌ ' : ''}
              {titleFor(item)}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <span aria-hidden="true" />
          SQLite 本机保存 · 网页与桌面共享
        </div>
      </aside>

      {session ? (
        <ChatPanel
          key={session.id}
          session={session}
          models={models}
          storageError={storageError}
          changeModel={changeModel}
          changeEffort={changeEffort}
          saving={saving}
          onBusyChange={onBusyChange}
        />
      ) : (
        <section className="chat-panel initial-loading" aria-busy={!storageError}>
          {storageError || '正在加载对话…'}
        </section>
      )}
    </main>
  );
}
