import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import type { Sandbox, CommandResult } from 'bash-tool';
import { docker, withSandboxLock as locked, type DockerResult } from './docker-client.ts';
import {
  SANDBOX_IMAGE,
  MAX_FILE_BYTES,
  OWNER,
  POLICY,
  project,
  sandboxPath,
  sandboxIdentity,
  validateContainer,
} from './policy.ts';
export { docker } from './docker-client.ts';
export { SANDBOX_IMAGE, MAX_FILE_BYTES, sandboxPath, sandboxIdentity } from './policy.ts';
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export class DockerCodeSandbox implements Sandbox {
  readonly identity: ReturnType<typeof sandboxIdentity>;
  readonly signal?: AbortSignal;
  readonly commandTimeoutMs: number;
  constructor(
    scope: string,
    signal?: AbortSignal,
    commandTimeoutMs = Number(process.env.SANDBOX_COMMAND_TIMEOUT_MS) || 30000,
  ) {
    this.identity = sandboxIdentity(scope);
    this.signal = signal;
    this.commandTimeoutMs = Math.min(45000, Math.max(1000, commandTimeoutMs));
  }
  private async inspect() {
    const r = await docker(['inspect', '--type', 'container', this.identity.name]);
    if (r.exitCode !== 0) {
      if (/No such (object|container)/i.test(r.stderr)) return undefined;
      throw Error('Docker 不可用，请先启动 Docker Desktop。' + r.stderr.slice(0, 350));
    }
    const c = JSON.parse(r.stdout)[0];
    validateContainer(c, this.identity);
    return c;
  }
  private async ensure() {
    this.signal?.throwIfAborted();
    const existing = await this.inspect();
    if (existing?.State.Running) return;
    if (existing) await this.removeOwned();
    const count = await docker([
      'ps',
      '--filter',
      'label=' + OWNER + '=' + project,
      '--format',
      '{{.ID}}',
    ]);
    if (count.exitCode !== 0) throw Error(count.stderr);
    if (count.stdout.trim().split('\n').filter(Boolean).length >= 4)
      throw Error('当前已有四个运行中的代码沙箱，请用 npm run sandbox:status 查看或停止旧沙箱');
    const image = await docker(['image', 'inspect', '--format', '{{.Id}}', SANDBOX_IMAGE]);
    if (image.exitCode !== 0) throw Error('沙箱镜像尚未准备，请先运行 npm run sandbox:setup');
    const id = image.stdout.trim();
    if (!/^sha256:[a-f0-9]{64}$/.test(id)) throw Error('沙箱镜像 ID 无效');
    const created = await docker(
      [
        'run',
        '--detach',
        '--pull',
        'never',
        '--name',
        this.identity.name,
        '--label',
        OWNER + '=' + project,
        '--label',
        'agent.scope=' + this.identity.scope,
        '--label',
        'agent.policy=' + POLICY,
        '--init',
        '--read-only',
        '--network',
        'none',
        '--user',
        '10001:10001',
        '--cap-drop',
        'ALL',
        '--security-opt',
        'no-new-privileges:true',
        '--memory',
        '512m',
        '--memory-swap',
        '512m',
        '--cpus',
        '1',
        '--pids-limit',
        '64',
        '--tmpfs',
        '/workspace:rw,nosuid,nodev,size=134217728,mode=1777',
        '--tmpfs',
        '/tmp:rw,nosuid,nodev,size=67108864,mode=1777',
        id,
        'sleep',
        '1800',
      ],
      { timeoutMs: 20000 },
    );
    if (created.exitCode !== 0) {
      const concurrent = await this.inspect();
      if (!concurrent?.State.Running) throw Error('沙箱启动失败：' + created.stderr.slice(0, 500));
    }
    await this.inspect();
  }
  private async removeOwned() {
    const c = await this.inspect();
    if (c) {
      const r = await docker(['rm', '--force', this.identity.name], { timeoutMs: 10000 });
      if (r.exitCode !== 0 && !/No such container/i.test(r.stderr))
        throw Error('未确认沙箱已停止：' + r.stderr);
    }
  }
  async stop() {
    return locked(this.identity.name, () => this.removeOwned());
  }
  // RPC clients are short lived. The process owner is a Python broker INSIDE
  // this container, so closing the UI/Node server does not close its stdin.
  async terminalRequest(request: Record<string, unknown>) {
    return locked(this.identity.name, async () => {
      this.signal?.throwIfAborted();
      if (request.op === 'start') await this.ensure();
      const container = await this.inspect();
      const lost = {
        status: 'lost',
        success: false,
        message: '原终端所在容器已停止或被替换；不能恢复其进程，也不会自动重放命令。',
      };
      if (!container?.State.Running) return lost;
      const payload = { ...request };
      if (request.sessionId) {
        const match = String(request.sessionId).match(/^([a-f0-9]{64}):([a-f0-9]{64})$/);
        if (!match || match[1] !== container.Id) return lost;
        payload.id = match[2];
        delete payload.sessionId;
      }
      const source = await readFile(
        resolve(process.cwd(), 'src/sandbox/terminal-broker.py'),
        'utf8',
      );
      const r = await docker(['exec', '--interactive', container.Id, 'python', '-c', source], {
        input: JSON.stringify({ ...payload, _source: source }),
        signal: this.signal,
        timeoutMs: 14000,
        maxBytes: 192 * 1024,
      });
      // An interrupted RPC is not evidence that a job stopped. Do not remove the
      // container or launch a replacement; list/read will reconcile its state.
      if (r.exitCode !== 0 || r.truncated)
        throw Error('终端状态未确认，请先查询会话，勿重放命令：' + r.stderr.slice(0, 500));
      const result = JSON.parse(r.stdout);
      const decorate = (job: Record<string, unknown>) => ({
        ...job,
        ...(job.id ? { sessionId: container.Id + ':' + job.id } : {}),
        ...(job.status === 'timed-out' ? { timedOut: true } : {}),
        managedTerminal: true,
        sandbox: this.info(),
      });
      return Array.isArray(result.sessions)
        ? { sessions: result.sessions.map(decorate), sandbox: this.info() }
        : decorate(result);
    });
  }
  info() {
    return {
      provider: 'local-docker',
      container: this.identity.name,
      os: 'Linux',
      workspace: '/workspace',
      network: 'none',
      hostMounts: false,
      memoryMB: 512,
      cpus: 1,
      pidsLimit: 64,
      commandTimeoutMs: this.commandTimeoutMs,
      lifetimeSeconds: 1800,
      ephemeral: true,
    };
  }
  async executeCommand(command: string): Promise<CommandResult> {
    if (typeof command !== 'string' || !command.trim() || command.length > 64000)
      throw Error('沙箱命令为空或超过64KB');
    return locked(this.identity.name, async () => {
      await this.ensure();
      try {
        const r = await docker(
          [
            'exec',
            '--workdir',
            '/workspace',
            this.identity.name,
            'timeout',
            '--signal=TERM',
            '--kill-after=1s',
            String(this.commandTimeoutMs / 1000) + 's',
            'bash',
            '-lc',
            command,
          ],
          { timeoutMs: this.commandTimeoutMs + 5000, signal: this.signal },
        );
        if (r.exitCode === 124) {
          await this.removeOwned();
          r.stderr += '\n沙箱命令超时；容器及其子进程已清理，未导出的临时文件已丢失。';
        }
        return { stdout: r.stdout, stderr: r.stderr, exitCode: r.exitCode };
      } catch (e) {
        try {
          await this.removeOwned();
        } catch (cleanup) {
          throw Error(errorText(e) + '；清理未确认：' + errorText(cleanup));
        }
        throw e;
      }
    });
  }
  async writeFiles(files: { path: string; content: string | Buffer }[]) {
    if (files.length > 20) throw Error('单次最多写入20个文件');
    let total = 0;
    const payload = files.map((f) => {
      const bytes = Buffer.from(f.content);
      total += bytes.length;
      if (bytes.length > MAX_FILE_BYTES || total > 4 * MAX_FILE_BYTES)
        throw Error('沙箱文件超过大小上限');
      return { path: sandboxPath(f.path), data: bytes.toString('base64') };
    });
    await this.fileCall({ op: 'write', files: payload });
  }
  async readBytes(path: string): Promise<Buffer> {
    const r = await this.fileCall({ op: 'read', path: sandboxPath(path) });
    const b = Buffer.from(r.data, 'base64');
    if (
      b.length > MAX_FILE_BYTES ||
      r.size !== b.length ||
      createHash('sha256').update(b).digest('hex') !== r.sha256
    )
      throw Error('沙箱文件传输校验失败');
    return b;
  }
  async readFile(path: string) {
    return (await this.readBytes(path)).toString('utf8');
  }
  private async fileCall(payload: unknown) {
    return locked(this.identity.name, async () => {
      await this.ensure();
      const fileHelper = await readFile(
        resolve(process.cwd(), 'src/sandbox/file-helper.py'),
        'utf8',
      );
      let r: DockerResult;
      try {
        r = await docker(
          ['exec', '--interactive', this.identity.name, 'python', '-c', fileHelper],
          {
            input: JSON.stringify({ ...(payload as object), maxFileBytes: MAX_FILE_BYTES }),
            signal: this.signal,
            timeoutMs: 10000,
            maxBytes: 3 * MAX_FILE_BYTES,
          },
        );
      } catch (error) {
        try {
          await this.removeOwned();
        } catch (cleanup) {
          throw Error(errorText(error) + '；清理未确认：' + errorText(cleanup));
        }
        throw error;
      }
      if (r.exitCode !== 0 || r.truncated)
        throw Error('沙箱文件操作失败：' + r.stderr.slice(0, 1000));
      return JSON.parse(r.stdout);
    });
  }
}

export async function listProjectSandboxes() {
  const r = await docker([
    'ps',
    '--all',
    '--filter',
    'label=' + OWNER + '=' + project,
    '--format',
    '{{json .}}',
  ]);
  if (r.exitCode !== 0) throw Error(r.stderr);
  return r.stdout.trim()
    ? r.stdout
        .trim()
        .split('\n')
        .map((s) => JSON.parse(s))
    : [];
}
export async function stopProjectSandboxes() {
  for (const c of await listProjectSandboxes()) {
    const r = await docker(['inspect', c.ID]);
    if (r.exitCode !== 0) continue;
    const info = JSON.parse(r.stdout)[0];
    if (
      info.Config?.Labels?.[OWNER] !== project ||
      !/^agent-sbx-[a-f0-9-]+$/.test(info.Name?.slice(1) ?? '')
    )
      throw Error('拒绝清理非本项目容器');
    const removed = await docker(['rm', '--force', c.ID]);
    if (removed.exitCode !== 0) throw Error(removed.stderr);
  }
}
