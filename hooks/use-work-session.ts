'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { WorkTask } from '../src/tasks/work-types.ts';
import type { RoutingRequest } from '../src/tasks/work-store.ts';

export type WorkEvent = { seq: number; event: string; at: string; body_json: string };
export type WorkView = WorkTask & {
  canControl: boolean;
  events: WorkEvent[];
  versions: { version: number; body_json: string; at: string }[];
};
export const workEnded = (state?: string) =>
  !!state && ['completed', 'cancelled', 'failed'].includes(state);
export function useWorkSession(sessionId: string) {
  const [tasks, setTasks] = useState<WorkView[]>([]),
    [error, setError] = useState(''),
    [loaded, setLoaded] = useState(false),
    [sending, setSending] = useState(false);
  const [routing, setRouting] = useState<RoutingRequest[]>([]);
  const pending = useRef(false),
    revision = useRef(0);
  const refresh = useCallback(async () => {
    const started = ++revision.current;
    try {
      const response = await fetch('/api/tasks?sessionId=' + encodeURIComponent(sessionId), {
        cache: 'no-store',
      });
      if (!response.ok) throw Error(await response.text());
      const body = await response.json();
      if (started !== revision.current) return;
      setTasks(body.tasks);
      setRouting(body.routing ?? []);
      setError(body.engineError ?? '');
      setLoaded(true);
    } catch (e) {
      if (started === revision.current) setError((e as Error).message);
    }
  }, [sessionId]);
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 1500);
    const focus = () => void refresh();
    window.addEventListener('focus', focus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', focus);
    };
  }, [refresh]);
  const task = tasks[0];
  async function request(body: Record<string, unknown>) {
    if (pending.current) return false;
    pending.current = true;
    setSending(true);
    setError('');
    try {
      const r = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const b = await r.json();
      if (!r.ok) throw Error(b.error ?? '任务请求未完成');
      await refresh();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      pending.current = false;
      setSending(false);
    }
  }
  async function send(text: string, model: string, effort?: string, targetId?: string) {
    return request({
      action: 'route',
      id: crypto.randomUUID(),
      sessionId,
      text,
      model,
      effort,
      targetId,
    });
  }
  async function control(action: string) {
    if (!task) return false;
    return request({ action, id: task.id, planVersion: task.planVersion });
  }
  return { tasks, task, routing, error, loaded, sending, send, control, refresh };
}
