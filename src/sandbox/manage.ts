import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { listProjectSandboxes, stopProjectSandboxes, SANDBOX_IMAGE } from './docker.ts';

const action = process.argv[2];
if (action === 'setup') {
  const child = spawn(
    'docker',
    ['build', '--tag', SANDBOX_IMAGE, resolve(import.meta.dirname, 'image')],
    { shell: false, windowsHide: true, stdio: 'inherit' },
  );
  child.on('error', (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
  child.on('exit', (code) => {
    process.exitCode = code ?? 1;
  });
} else if (action === 'status') console.table(await listProjectSandboxes());
else if (action === 'stop') {
  await stopProjectSandboxes();
  console.log('已停止本项目的代码沙箱，其他容器保持原样。');
} else throw Error('使用 sandbox:setup / sandbox:status / sandbox:stop');
