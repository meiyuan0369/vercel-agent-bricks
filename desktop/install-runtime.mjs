import { loadEnvFile } from 'node:process';
import { ProxyAgent, fetch } from 'undici';
import { createWriteStream } from 'node:fs';
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
const project = resolve(import.meta.dirname, '..');
try {
  loadEnvFile(resolve(project, '.env'));
} catch {}
const target = resolve(project, 'node_modules/electron/dist');
try {
  await access(resolve(target, 'electron.exe'));
  console.log('Electron runtime already installed.');
  process.exit();
} catch {}
const manifest = JSON.parse(
  await readFile(resolve(project, 'node_modules/electron/package.json'), 'utf8'),
);
const version = manifest.version;
const name = `electron-v${version}-win32-x64.zip`;
const checksums = JSON.parse(
  await readFile(resolve(project, 'node_modules/electron/checksums.json'), 'utf8'),
);
const cache = resolve(project, 'data/electron-cache');
await mkdir(cache, { recursive: true });
const zip = resolve(cache, name);
const dispatcher = process.env.HTTPS_PROXY ? new ProxyAgent(process.env.HTTPS_PROXY) : undefined;
console.log(`Downloading official Electron ${version}; configured proxy: ${Boolean(dispatcher)}`);
try {
  let cached = false;
  try {
    cached =
      createHash('sha256')
        .update(await readFile(zip))
        .digest('hex') === checksums[name];
  } catch {}
  if (!cached) {
    const response = await fetch(
      `https://github.com/electron/electron/releases/download/v${version}/${name}`,
      {
        dispatcher,
        signal: AbortSignal.timeout(300_000),
      },
    );
    if (!response.ok || !response.body) throw new Error(`Download failed: HTTP ${response.status}`);
    await pipeline(response.body, createWriteStream(zip));
  }
  const checksum = createHash('sha256')
    .update(await readFile(zip))
    .digest('hex');
  if (checksums[name] !== checksum) throw new Error('Electron SHA-256 checksum mismatch');
  const require = createRequire(import.meta.url);
  const { extract } = require('@electron-internal/extract-zip');
  await extract(zip, { dir: target });
  await writeFile(resolve(project, 'node_modules/electron/path.txt'), 'electron.exe');
  console.log('Electron runtime installed; SHA-256 verified.');
} finally {
  await dispatcher?.close();
}
