'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatSession, ChatHistory } from '../src/storage/chat-store.ts';
import type { ReasoningEffort } from '../src/agent/model-routing.ts';
type Session = ChatSession;
const storageKey = 'windows-assistant.chats.v1';
function newSession(model: string): Session {
  return { id: crypto.randomUUID(), model, messages: [] };
}

// SQLite remains authoritative. Browser state is a synchronized view.
export function useChatHistory(defaultModel: string) {
  const [history, setHistory] = useState<ChatHistory>();
  const [storageError, setStorageError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const historyRef = useRef(history);
  historyRef.current = history;
  const busyRef = useRef(false);
  const savingRef = useRef(false);
  const etag = useRef('');

  const refresh = useCallback(async (force = false) => {
    if (busyRef.current || savingRef.current) return;
    const response = await fetch('/api/history', {
      cache: 'no-store',
      headers: !force && etag.current ? { 'If-None-Match': etag.current } : {},
    });
    if (response.status === 304) return;
    if (!response.ok) throw new Error(await response.text());
    const data = (await response.json()) as ChatHistory;
    if (busyRef.current || savingRef.current) return;
    if ((data.revision ?? 0) < (historyRef.current?.revision ?? 0)) return;
    etag.current = response.headers.get('etag') ?? '';
    const active = historyRef.current?.active;
    setHistory({
      ...data,
      active: data.sessions.some((item) => item.id === active)
        ? active!
        : data.active || data.sessions[0]?.id || '',
    });
    setStorageError('');
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const response = await fetch('/api/history', { cache: 'no-store' });
      if (!response.ok) throw new Error(await response.text());
      let data = (await response.json()) as ChatHistory;
      let imported: Session[] = [];
      // One-time import only. SQLite is authoritative after a successful import.
      try {
        const legacy = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as ChatHistory | null;
        if (legacy && Array.isArray(legacy.sessions)) {
          const ids = new Set(data.sessions.map((session) => session.id));
          for (const session of legacy.sessions) {
            if (
              typeof session?.id === 'string' &&
              typeof session.model === 'string' &&
              Array.isArray(session.messages) &&
              session.messages.length &&
              !ids.has(session.id)
            )
              imported.push({ ...session, textHistoryThrough: session.messages.at(-1)?.id });
          }
        }
      } catch {
        /* Existing disk data remains authoritative. */
      }
      if (imported.length || !data.sessions.length) {
        if (!imported.length) imported = [newSession(defaultModel)];
        const saved = await fetch('/api/history', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ active: data.active || imported[0].id, sessions: imported }),
        });
        if (!saved.ok) throw new Error(await saved.text());
        data = await fetch('/api/history', { cache: 'no-store' }).then((r) => {
          if (!r.ok) throw new Error('无法读取迁移结果');
          return r.json();
        });
      }
      try {
        localStorage.removeItem(storageKey);
      } catch {
        /* Browser storage may be disabled. */
      }
      if (!cancelled)
        setHistory({
          ...data,
          active: data.sessions.some((s) => s.id === data.active)
            ? data.active
            : data.sessions[0]?.id || '',
        });
    })().catch((error) => {
      if (!cancelled) setStorageError(`无法加载本地历史：${error.message}`);
    });
    return () => {
      cancelled = true;
    };
  }, [defaultModel]);

  useEffect(() => {
    const sync = () => {
      if (document.visibilityState === 'visible')
        void refresh().catch((error) => setStorageError(`历史同步失败：${error.message}`));
    };
    const timer = setInterval(sync, 2000);
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [refresh]);

  const onBusyChange = useCallback(
    (value: boolean) => {
      const wasBusy = busyRef.current;
      busyRef.current = value;
      setBusy(value);
      if (wasBusy && !value)
        void refresh(true).catch((error) => setStorageError(`历史同步失败：${error.message}`));
    },
    [refresh],
  );

  async function persist(session: Session, active = historyRef.current?.active || session.id) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const response = await fetch('/api/history', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active, sessions: [session] }),
      });
      if (!response.ok) throw new Error(await response.text());
      setHistory((current) => (current ? { ...current, active } : current));
    } catch (error) {
      setStorageError(`保存失败：${(error as Error).message}`);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
    await refresh(true).catch((error) => setStorageError(`历史同步失败：${error.message}`));
  }

  const session = history?.sessions.find((item) => item.id === history.active);

  function startChat() {
    const next = newSession(defaultModel);
    void persist(next, next.id);
  }

  function changeModel(model: string) {
    if (session && session.model !== model)
      void persist({
        ...session,
        model,
        effort: undefined,
        textHistoryThrough: session.messages.at(-1)?.id,
      });
  }

  function changeEffort(effort: ReasoningEffort | undefined) {
    if (session) void persist({ ...session, effort });
  }

  return {
    history,
    session,
    storageError,
    busy,
    saving,
    onBusyChange,
    startChat,
    changeModel,
    changeEffort,
    selectSession: (id: string) =>
      setHistory((current) => (current ? { ...current, active: id } : current)),
  };
}
