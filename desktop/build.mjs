import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

// Rebuild the shared Next backend without repackaging the unchanged Electron shell.
const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'build', '--webpack'], {
  cwd: resolve(import.meta.dirname, '..'),
  env: { ...process.env, DESKTOP_RUNTIME: '1', NEXT_TELEMETRY_DISABLED: '1' },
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
