import { writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { loadEnvFile } from 'node:process';
const project = resolve(import.meta.dirname, '..');
try {
  loadEnvFile(resolve(project, '.env'));
} catch {}
await writeFile(
  resolve(import.meta.dirname, 'workspace.local.json'),
  JSON.stringify({ project, node: process.execPath }, null, 2),
);
for (const args of [
  ['desktop/install-runtime.mjs'],
  ['node_modules/next/dist/bin/next', 'build', '--webpack'],
  [
    'node_modules/electron-builder/cli.js',
    '--config',
    'desktop/builder.json',
    `--config.electronDist=${resolve(project, 'node_modules/electron/dist')}`,
    '--win',
    '--dir',
  ],
]) {
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: project,
      stdio: 'inherit',
      windowsHide: true,
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', DESKTOP_RUNTIME: '1' },
    });
    child.on('error', reject);
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`打包失败，退出码 ${code}`)),
    );
  });
}
