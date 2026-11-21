import { mkdir, rename, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { startWeixinLogin } from 'chat-adapter-weixin';
import { toFile } from 'qrcode';
import { saveCredentials, validateCredentials, weixinDirectory } from './credentials.ts';
import { weixinFetch } from './transport.ts';

const qrPath = resolve(weixinDirectory, 'login.png');
const nextQrPath = resolve(weixinDirectory, 'login.tmp.png');

try {
  await mkdir(weixinDirectory, { recursive: true });
  const account = await startWeixinLogin({
    fetchFn: weixinFetch,
    timeoutMs: 180_000,
    async onQRCode(url) {
      await toFile(nextQrPath, url, { width: 400, margin: 4 });
      await rename(nextQrPath, qrPath);
      console.log(`请用手机微信扫描二维码并确认：${qrPath}`);
    },
  });
  await saveCredentials(validateCredentials({ ...account, ownerId: account.userId }));
  console.log('微信已绑定，可以启动本机助手。');
} catch (error) {
  console.error(error instanceof Error ? error.message : '微信绑定失败。');
  process.exitCode = 1;
} finally {
  await rm(qrPath, { force: true });
  await rm(nextQrPath, { force: true });
}
