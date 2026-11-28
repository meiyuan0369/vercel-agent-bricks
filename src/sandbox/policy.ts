import { createHash } from 'node:crypto';
import { resolve, posix } from 'node:path';
export const SANDBOX_IMAGE = 'local-agent-code-sandbox:2';
export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const OWNER = 'local-agent.code-sandbox';
export const POLICY = 'docker-offline-v2';
export const project = createHash('sha256')
  .update(resolve(process.cwd()).toLowerCase())
  .digest('hex')
  .slice(0, 12);
export function sandboxPath(path: string) {
  if (!path || path.includes('\0') || path.includes('\\') || /^[a-z]:/i.test(path))
    throw Error('沙箱路径必须是 /workspace 内的 Linux 路径');
  const result = posix.resolve('/workspace', path);
  if (!result.startsWith('/workspace/')) throw Error('沙箱文件路径必须位于 /workspace 内');
  return result;
}
export function sandboxIdentity(scope: string) {
  if (!scope || scope.length > 200) throw Error('无效沙箱作用域');
  return {
    project,
    scope: createHash('sha256').update(scope).digest('hex'),
    name:
      'agent-sbx-' +
      project +
      '-' +
      createHash('sha256')
        .update(POLICY + '\0' + scope)
        .digest('hex')
        .slice(0, 16),
  };
}

export function validateContainer(c: any, identity: ReturnType<typeof sandboxIdentity>) {
  const h = c.HostConfig,
    labels = c.Config?.Labels;
  if (
    labels?.[OWNER] !== project ||
    labels?.['agent.scope'] !== identity.scope ||
    labels?.['agent.policy'] !== POLICY
  )
    throw Error('同名容器不属于当前应用，拒绝复用或删除');
  if (
    h.Privileged ||
    !h.ReadonlyRootfs ||
    h.NetworkMode !== 'none' ||
    c.Config.User !== '10001:10001' ||
    h.Binds?.length ||
    c.Mounts?.some((m: any) => m.Type !== 'tmpfs') ||
    h.PidMode ||
    !(h.CapDrop ?? []).includes('ALL') ||
    !(h.SecurityOpt ?? []).includes('no-new-privileges:true') ||
    h.Memory !== 512 * 1024 * 1024 ||
    h.MemorySwap !== 512 * 1024 * 1024 ||
    h.NanoCpus !== 1_000_000_000 ||
    h.PidsLimit !== 64 ||
    !h.Tmpfs?.['/workspace'] ||
    !h.Tmpfs?.['/tmp']
  )
    throw Error('已有容器不符合沙箱隔离策略，拒绝执行');
}
