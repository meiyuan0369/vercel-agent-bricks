import { readFile, lstat, realpath, mkdir, link, unlink, open } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { resolve, relative, isAbsolute, dirname, join } from 'node:path';
export const digest = (value: Buffer | string) => createHash('sha256').update(value).digest('hex');
export async function workspacePath(root: string, path: string) {
  const target = resolve(root, path),
    rel = relative(root, target);
  if (!rel || rel.startsWith('..') || isAbsolute(rel))
    throw Error('写入路径必须位于本任务工作目录内');
  let current = root;
  for (const segment of rel.split(/[\\/]/)) {
    current = join(current, segment);
    try {
      if ((await lstat(current)).isSymbolicLink()) throw Error('工作目录不允许链接');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    }
  }
  const actual = await realpath(root);
  if (actual !== resolve(root)) throw Error('工作目录不能是链接');
  return target;
}
export async function writeNew(root: string, path: string, bytes: Buffer) {
  const target = await workspacePath(root, path);
  await mkdir(dirname(target), { recursive: true });
  try {
    const previous = await readFile(target);
    if (digest(previous) === digest(bytes))
      return { path: target, sha256: digest(bytes), bytes: bytes.length, reused: true };
    throw Error('目标已有不同内容，拒绝覆盖');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
  const temp = join(root, '.' + randomUUID() + '.tmp');
  const handle = await open(temp, 'wx');
  try {
    await handle.writeFile(bytes);
    await handle.sync();
  } finally {
    await handle.close();
  }
  try {
    await link(temp, target);
  } catch (error) {
    if (
      (error as NodeJS.ErrnoException).code !== 'EEXIST' ||
      digest(await readFile(target)) !== digest(bytes)
    )
      throw error;
  } finally {
    await unlink(temp);
  }
  return { path: target, sha256: digest(bytes), bytes: bytes.length, reused: false };
}
