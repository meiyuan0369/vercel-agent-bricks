import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { startWeixinLogin } from 'chat-adapter-weixin';
import { toFile } from 'qrcode';
import { getWeixinProfile, saveCredentials, validateCredentials } from './credentials.ts';
import { weixinFetch } from './transport.ts';

let qrPath: string | undefined;
let nextQrPath: string | undefined;
try {
  const profile = getWeixinProfile(process.argv.slice(2));
  const label = profile.alias ?? '个人账号';
  const qrFile = resolve(profile.directory, `login-${randomUUID()}`);
  const imagePath = `${qrFile}.png`;
  const pendingImagePath = `${qrFile}.tmp.png`;
  qrPath = imagePath;
  nextQrPath = pendingImagePath;
  await mkdir(profile.directory, { recursive: true });
  const account = await startWeixinLogin({
    fetchFn: weixinFetch,
    timeoutMs: 180_000,
    async onQRCode(url) {
      await toFile(pendingImagePath, url, { width: 400, margin: 4 });
      await rename(pendingImagePath, imagePath);
      console.log(`[${label}] 请用指定账号的微信扫描二维码并确认：${imagePath}`);
    },
  });
  await saveCredentials(profile, validateCredentials({ ...account, ownerId: account.userId }));
  console.log(
    `[${label}] 微信已绑定。运行 npm run weixin${profile.alias ? ` -- ${profile.alias}` : ''} 开始监听。`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : '微信绑定失败。');
  process.exitCode = 1;
} finally {
  if (qrPath) await rm(qrPath, { force: true });
  if (nextQrPath) await rm(nextQrPath, { force: true });
}
