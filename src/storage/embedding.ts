import { Worker } from 'node:worker_threads';
import { resolve } from 'node:path';
export const embeddingVersion =
  'BAAI/bge-small-zh-v1.5:Xenova:75c43b0:q8:cls:normalized:query-prefix:v1';
type Client = {
  worker: Worker;
  pending: Map<number, { resolve: (vector: number[]) => void; reject: (error: Error) => void }>;
  next: number;
};
const runtime = globalThis as typeof globalThis & { embeddingClient?: Client };
export function embedLocal(text: string, query = false): Promise<number[]> {
  let client = runtime.embeddingClient;
  if (!client) {
    const worker = new Worker(resolve(process.cwd(), 'src/storage/embedding-worker.mjs'), {
      execArgv: [],
    });
    client = { worker, pending: new Map(), next: 0 };
    runtime.embeddingClient = client;
    const current = client;
    worker.on('message', ({ id, vector, error }) => {
      const task = current.pending.get(id);
      current.pending.delete(id);
      if (error) task?.reject(new Error(error));
      else task?.resolve(vector);
      if (!current.pending.size) worker.unref();
    });
    const fail = (error: Error) => {
      for (const task of current.pending.values()) task.reject(error);
      current.pending.clear();
      if (runtime.embeddingClient === current) delete runtime.embeddingClient;
    };
    worker.on('error', fail);
    worker.on('exit', () => fail(new Error('Embedding worker 已退出。')));
    worker.unref();
  }
  client.worker.ref();
  return new Promise((resolve, reject) => {
    const id = ++client.next;
    client.pending.set(id, { resolve, reject });
    client.worker.postMessage({ id, text, query });
  });
}
