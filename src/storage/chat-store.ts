import { appendFile, mkdir, readFile, rename, writeFile, open, rm, stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import type { ChatUIMessage } from '../../app/chat-message.tsx';
import type { ReasoningEffort } from '../agent/model-routing.ts';
import { withoutImages } from '../../lib/storage-sanitize.ts';

export type ChatSession = { id: string; model: string; messages: ChatUIMessage[]; textHistoryThrough?: string; effort?: ReasoningEffort };
export type ChatHistory = { sessions: ChatSession[]; active: string };
const directory = resolve(process.env.AGENT_DATA_DIRECTORY || resolve(process.cwd(), 'data'));
const historyPath = resolve(directory, 'chats.json');
const state = globalThis as typeof globalThis & { chatDiskQueue?: Promise<unknown> };

// All writes in this local backend are serialized, including during Next.js HMR.
function serialized<T>(operation: () => Promise<T>): Promise<T> {
  const run = () => withDiskLock(operation);
  const pending = (state.chatDiskQueue ?? Promise.resolve()).then(run, run);
  state.chatDiskQueue = pending.catch(() => {});
  return pending;
}

// The web entry and desktop entry can be separate Node processes sharing data.
async function withDiskLock<T>(operation: () => Promise<T>): Promise<T> {
  await mkdir(directory, { recursive: true });
  const lockPath = resolve(directory, '.chat-store.lock');
  const deadline = Date.now() + 35_000;
  while (true) {
    let lock;
    try { lock = await open(lockPath, 'wx'); } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      try {
        const owner = Number(await readFile(lockPath, 'utf8'));
        if (Number.isInteger(owner) && owner > 0) {
          try { process.kill(owner, 0); } catch (check) {
            if ((check as NodeJS.ErrnoException).code === 'ESRCH') await rm(lockPath, { force: true });
          }
        } else if (Date.now() - (await stat(lockPath)).mtimeMs > 30_000) await rm(lockPath, { force: true });
      } catch { /* Another process may have just released its lock. */ }
      if (Date.now() >= deadline) throw new Error('本地历史正被其他进程使用，请稍后重试。');
      await new Promise(resolve => setTimeout(resolve, 50));
      continue;
    }
    try { await lock.writeFile(String(process.pid)); return await operation(); }
    finally { await lock.close(); await rm(lockPath, { force: true }); }
  }
}

export function validHistory(value: unknown): value is ChatHistory {
  if (!value || typeof value !== 'object') return false;
  const item = value as ChatHistory;
  return typeof item.active === 'string' && Array.isArray(item.sessions) && item.sessions.length <= 1000 &&
    item.sessions.every(session => typeof session?.id === 'string' && /^[\w-]{1,100}$/.test(session.id) &&
      typeof session.model === 'string' && Array.isArray(session.messages) && session.messages.every(message =>
        typeof message?.id === 'string' && ['user', 'assistant', 'system'].includes(message.role) && Array.isArray(message.parts)));
}

async function load(): Promise<ChatHistory> {
  try {
    const value: unknown = JSON.parse(await readFile(historyPath, 'utf8'));
    if (!validHistory(value)) throw new Error('本地历史格式无效，请先备份 data/chats.json 再修复。');
    return value;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { sessions: [], active: '' };
    throw error;
  }
}

async function save(history: ChatHistory) {
  await mkdir(directory, { recursive: true });
  const temporary = `${historyPath}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(withoutImages(history), null, 2), 'utf8');
  await rename(temporary, historyPath);
}

export function readHistory() { return serialized(load); }

// UI updates metadata. Existing message bodies are owned by the server stream;
// stale browser snapshots cannot replace a newer, partially completed run.
export function saveHistoryMetadata(incoming: ChatHistory) {
  return serialized(async () => {
    const current = await load();
    const sessions = new Map(current.sessions.map(session => [session.id, session]));
    for (const session of incoming.sessions) {
      const previous = sessions.get(session.id);
      sessions.set(session.id, { ...session, messages: previous?.messages ?? session.messages });
    }
    await save({ sessions: [...sessions.values()], active: incoming.active });
  });
}

export function saveSessionMessages(id: string, model: string, messages: ChatUIMessage[]) {
  return serialized(async () => {
    const history = await load();
    const previous = history.sessions.find(session => session.id === id);
    const session: ChatSession = { ...previous, id, model, messages };
    history.sessions = [session, ...history.sessions.filter(item => item.id !== id)];
    history.active = id;
    await save(history);
  });
}

export function appendRunEvent(runId: string, event: Record<string, unknown>) {
  if (!/^[\w-]{1,100}$/.test(runId)) throw new Error('无效运行 ID');
  return serialized(async () => {
    const logs = resolve(directory, 'runs');
    await mkdir(logs, { recursive: true });
    await appendFile(resolve(logs, `${runId}.jsonl`), JSON.stringify(withoutImages({ at: new Date().toISOString(), ...event })) + '\n', 'utf8');
  });
}
