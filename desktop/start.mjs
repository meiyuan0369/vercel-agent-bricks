import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
const child = spawn(process.execPath, ['node_modules/electron/cli.js', 'desktop/main.cjs'], {
  cwd: resolve(import.meta.dirname, '..'),
  env: {
    ...process.env,
    DESKTOP_WORKSPACE: resolve(import.meta.dirname, '..'),
    DESKTOP_NODE: process.execPath,
  },
  stdio: 'inherit',
  windowsHide: true,
});
child.on('error', (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
child.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
