import { resolve } from 'node:path';
import { Worker } from 'node:worker_threads';
import { createBashTool, type Sandbox } from 'bash-tool';

export async function createWorkerBashWorkspace(signal: AbortSignal) {
  signal.throwIfAborted();
  const worker = new Worker(resolve(process.cwd(), 'src/agent/bash-worker.mjs'), { env: {}, execArgv: [] });
  const requests = new Map<number, {
    resolve: (value: unknown) => void;
    reject: (error: Error) => void;
    timeout: ReturnType<typeof setTimeout>;
  }>();
  let nextId = 0;
  let stopped = false;

  const dispose = () => {
    if (stopped) return;
    stopped = true;
    signal.removeEventListener('abort', dispose);
    for (const request of requests.values()) {
      clearTimeout(request.timeout);
      request.reject(new Error('虚拟工作区已关闭。'));
    }
    requests.clear();
    void worker.terminate();
  };
  worker.on('error', dispose);
  worker.on('exit', dispose);
  signal.addEventListener('abort', dispose, { once: true });
  worker.on('message', (message: { id: number; result?: unknown; error?: string }) => {
    const request = requests.get(message.id);
    if (!request) return;
    clearTimeout(request.timeout);
    requests.delete(message.id);
    if (message.error !== undefined) request.reject(new Error(message.error));
    else request.resolve(message.result);
  });

  function call<T>(method: string, input: unknown): Promise<T> {
    if (stopped) return Promise.reject(new Error('虚拟工作区已关闭。'));
    return new Promise((resolveResult, reject) => {
      const id = ++nextId;
      const timeout = setTimeout(() => {
        requests.delete(id);
        reject(new Error('虚拟工作区操作超时。'));
        dispose();
      }, 30_000);
      requests.set(id, { resolve: value => resolveResult(value as T), reject, timeout });
      worker.postMessage({ id, method, input });
    });
  }

  const sandbox: Sandbox = {
    executeCommand: command => call('executeCommand', command),
    readFile: path => call('readFile', path),
    writeFiles: files => call('writeFiles', files),
  };
  try {
    const { tools } = await createBashTool({
      sandbox,
      destination: '/workspace',
      files: { 'demo.txt': 'apple\npear\napple\n' },
    });
    return { tools, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
