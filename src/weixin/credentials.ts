import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export const projectDirectory = resolve(import.meta.dirname, '../..');
export const weixinDirectory = resolve(projectDirectory, '.weixin');
const credentialsPath = resolve(weixinDirectory, 'credentials.json');

export type WeixinCredentials = { accountId: string; token: string; baseUrl: string; ownerId: string };

export function isWeixinEndpoint(url: URL | null): url is URL {
  return url !== null && url.protocol === 'https:' && url.hostname.endsWith('.weixin.qq.com') &&
    !url.port && !url.username && !url.password;
}

export function validateCredentials(value: unknown): WeixinCredentials {
  if (!value || typeof value !== 'object' || !('accountId' in value) || !('token' in value) ||
      !('baseUrl' in value) || !('ownerId' in value) || typeof value.accountId !== 'string' || !value.accountId.trim() ||
      typeof value.token !== 'string' || !value.token.trim() || typeof value.baseUrl !== 'string' ||
      typeof value.ownerId !== 'string' || !value.ownerId.trim() || !isWeixinEndpoint(URL.parse(value.baseUrl))) {
    throw new Error('微信凭据无效，或扫码结果缺少绑定账号的用户 ID。请重新运行 npm run weixin:login。');
  }
  return { accountId: value.accountId, token: value.token, baseUrl: value.baseUrl, ownerId: value.ownerId };
}

export async function loadCredentials(): Promise<WeixinCredentials> {
  let contents;
  try {
    contents = await readFile(credentialsPath, 'utf8');
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      throw new Error('请先运行 npm run weixin:login，用微信扫码绑定。');
    }
    throw error;
  }
  return validateCredentials(JSON.parse(contents));
}

export async function saveCredentials(credentials: WeixinCredentials): Promise<void> {
  await mkdir(weixinDirectory, { recursive: true });
  const pendingPath = `${credentialsPath}.tmp`;
  await writeFile(pendingPath, `${JSON.stringify(credentials, null, 2)}\n`, { mode: 0o600 });
  await rename(pendingPath, credentialsPath);
}
