import { mkdir, open, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { loadWeixinHistory } from './history.ts';

export const projectDirectory = resolve(import.meta.dirname, '../..');
const weixinDirectory = resolve(projectDirectory, '.weixin');

export type WeixinCredentials = {
  accountId: string;
  token: string;
  baseUrl: string;
  ownerId: string;
};
type WeixinProfile = { alias: string | undefined; directory: string; storageDirectory: string };

export function getWeixinProfile(
  args: string[],
  storageDirectory = weixinDirectory,
): WeixinProfile {
  const [alias] = args;
  if (
    args.length > 1 ||
    (alias !== undefined && (alias.trim() !== alias || !/^[a-z][a-z0-9-]{0,31}$/.test(alias)))
  ) {
    throw new Error(
      '好友别名须以小写字母开头，最多 32 个字符，仅使用小写字母、数字和短横线，例如 friend-1。',
    );
  }
  const directory = alias
    ? resolve(storageDirectory, 'accounts', `account-${alias}`)
    : storageDirectory;
  return { alias, directory, storageDirectory };
}

export function isWeixinEndpoint(url: URL | null): url is URL {
  return (
    url !== null &&
    url.protocol === 'https:' &&
    url.hostname.endsWith('.weixin.qq.com') &&
    !url.port &&
    !url.username &&
    !url.password
  );
}

export function validateCredentials(value: unknown): WeixinCredentials {
  if (
    !value ||
    typeof value !== 'object' ||
    !('accountId' in value) ||
    !('token' in value) ||
    !('baseUrl' in value) ||
    !('ownerId' in value) ||
    typeof value.accountId !== 'string' ||
    !value.accountId.trim() ||
    typeof value.token !== 'string' ||
    !value.token.trim() ||
    typeof value.baseUrl !== 'string' ||
    typeof value.ownerId !== 'string' ||
    !value.ownerId.trim() ||
    !isWeixinEndpoint(URL.parse(value.baseUrl))
  ) {
    throw new Error(
      '微信凭据无效，或扫码结果缺少绑定账号的用户 ID。请重新运行 npm run weixin:login。',
    );
  }
  return {
    accountId: value.accountId,
    token: value.token,
    baseUrl: value.baseUrl,
    ownerId: value.ownerId,
  };
}

function isFileError(error: unknown, code: string): boolean {
  return error !== null && typeof error === 'object' && 'code' in error && error.code === code;
}

async function readCredentials(directory: string): Promise<WeixinCredentials | undefined> {
  let contents: string;
  try {
    contents = await readFile(resolve(directory, 'credentials.json'), 'utf8');
  } catch (error) {
    if (isFileError(error, 'ENOENT')) return undefined;
    throw error;
  }

  let saved: unknown;
  try {
    saved = JSON.parse(contents);
  } catch {
    throw new Error(`无法解析微信凭据文件 ${resolve(directory, 'credentials.json')}。`);
  }
  return validateCredentials(saved);
}

export async function loadCredentials(profile: WeixinProfile): Promise<WeixinCredentials> {
  const credentials = await readCredentials(profile.directory);
  if (!credentials) {
    const aliasArg = profile.alias ? ` -- ${profile.alias}` : '';
    throw new Error(`请先运行 npm run weixin:login${aliasArg}，用微信扫码绑定。`);
  }
  return credentials;
}

async function accountDirectories(storageDirectory: string): Promise<string[]> {
  const guestDirectory = resolve(storageDirectory, 'accounts');
  try {
    const entries = await readdir(guestDirectory, { withFileTypes: true });
    return [
      storageDirectory,
      ...entries
        .filter((entry) => entry.isDirectory() && entry.name.startsWith('account-'))
        .map((entry) => resolve(guestDirectory, entry.name)),
    ];
  } catch (error) {
    if (isFileError(error, 'ENOENT')) return [storageDirectory];
    throw error;
  }
}

async function acquireCredentialsLock(path: string) {
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      return await open(path, 'wx');
    } catch (error) {
      if (!isFileError(error, 'EEXIST')) throw error;
    }
    await setTimeout(50);
  }
  throw new Error(`微信凭据正在被另一个扫码进程写入。若所有扫码进程都已关闭，请检查 ${path}。`);
}

export async function saveCredentials(
  profile: WeixinProfile,
  credentials: WeixinCredentials,
): Promise<void> {
  await mkdir(profile.directory, { recursive: true });
  const lockPath = resolve(profile.storageDirectory, 'credentials.lock');
  const lock = await acquireCredentialsLock(lockPath);
  try {
    const previous = await readCredentials(profile.directory);
    if (previous && previous.ownerId !== credentials.ownerId) {
      throw new Error('此入口已经绑定另一位微信用户。请为新用户选择新的好友别名。');
    }
    if (!previous) {
      await loadWeixinHistory(resolve(profile.directory, 'history.json'), credentials.ownerId);
    }

    for (const directory of await accountDirectories(profile.storageDirectory)) {
      if (directory === profile.directory) continue;
      const other = await readCredentials(directory);
      if (
        other &&
        (other.ownerId === credentials.ownerId || other.accountId === credentials.accountId)
      ) {
        throw new Error(
          '这个微信账号已经绑定了本项目的另一个入口。请使用原入口，或改用另一个微信扫码。',
        );
      }
    }

    const credentialsPath = resolve(profile.directory, 'credentials.json');
    const pendingPath = `${credentialsPath}.tmp`;
    await writeFile(pendingPath, `${JSON.stringify(credentials, null, 2)}\n`, { mode: 0o600 });
    await rename(pendingPath, credentialsPath);
  } finally {
    await lock.close();
    await rm(lockPath, { force: true });
  }
}
