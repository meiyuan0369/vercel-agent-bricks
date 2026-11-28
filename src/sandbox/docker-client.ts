import { spawn } from 'node:child_process';
const state = globalThis as typeof globalThis & {
  dockerSandboxLocks?: Map<string, Promise<unknown>>;
};
export type DockerResult = { stdout: string; stderr: string; exitCode: number; truncated: boolean };
// Never run a host shell. Only the fixed Docker executable receives arguments;
// model commands are a bash argument INSIDE the restricted container.
export async function docker(
  args: string[],
  options: { input?: string; timeoutMs?: number; signal?: AbortSignal; maxBytes?: number } = {},
): Promise<DockerResult> {
  const max = options.maxBytes ?? 96 * 1024;
  return new Promise((res, rej) => {
    options.signal?.throwIfAborted();
    const child = spawn('docker', args, {
      shell: false,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let settled = false;
    const buffers = {
      stdout: { head: Buffer.alloc(0), tail: Buffer.alloc(0), bytes: 0 },
      stderr: { head: Buffer.alloc(0), tail: Buffer.alloc(0), bytes: 0 },
    };
    const capture = (stream: 'stdout' | 'stderr', chunk: Buffer) => {
      const b = buffers[stream];
      b.bytes += chunk.length;
      if (b.head.length < max) {
        const take = Math.min(max - b.head.length, chunk.length);
        b.head = Buffer.concat([b.head, chunk.subarray(0, take)]);
      }
      b.tail = Buffer.concat([b.tail, chunk]).subarray(-Math.min(max, 8192));
    };
    const abort = () => {
      child.kill();
      finish(options.signal?.reason ?? Error('Docker 调用已取消'));
    };
    const timer = setTimeout(() => {
      child.kill();
      finish(Error('Docker 调用超时'));
    }, options.timeoutMs ?? 15000);
    function finish(error?: unknown, exitCode?: number) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', abort);
      if (error) {
        rej(error);
        return;
      }
      const value = (b: typeof buffers.stdout) =>
        b.bytes <= max
          ? b.head.toString('utf8')
          : b.head.toString('utf8') + '\n[输出超过上限，已截断]\n' + b.tail.toString('utf8');
      res({
        stdout: value(buffers.stdout),
        stderr: value(buffers.stderr),
        exitCode: exitCode ?? 1,
        truncated: buffers.stdout.bytes > max || buffers.stderr.bytes > max,
      });
    }
    child.stdout.on('data', (chunk) => capture('stdout', chunk));
    child.stderr.on('data', (chunk) => capture('stderr', chunk));
    child.on('error', finish);
    child.on('close', (code) => finish(undefined, code ?? 1));
    child.stdin.on('error', (e) => {
      if ((e as NodeJS.ErrnoException).code !== 'EPIPE') finish(e);
    });
    options.signal?.addEventListener('abort', abort, { once: true });
    if (options.signal?.aborted) {
      abort();
      return;
    }
    child.stdin.end(options.input);
  });
}
export async function withSandboxLock<T>(name: string, run: () => Promise<T>): Promise<T> {
  const locks = (state.dockerSandboxLocks ??= new Map()),
    previous = locks.get(name) ?? Promise.resolve();
  const pending = previous.catch(() => {}).then(run);
  locks.set(name, pending);
  try {
    return await pending;
  } finally {
    if (locks.get(name) === pending) locks.delete(name);
  }
}
