import { parentPort } from 'node:worker_threads';
import { Bash } from 'just-bash';

const bash = new Bash({ cwd: '/workspace' });
let pending = Promise.resolve();

parentPort.on('message', message => {
  pending = pending.then(async () => {
    try {
      let result;
      switch (message.method) {
        case 'executeCommand': {
          const output = await bash.exec(message.input);
          result = { stdout: output.stdout, stderr: output.stderr, exitCode: output.exitCode };
          break;
        }
        case 'readFile':
          result = await bash.fs.readFile(message.input);
          break;
        case 'writeFiles':
          for (const file of message.input) {
            await bash.fs.mkdir(file.path.slice(0, file.path.lastIndexOf('/')), { recursive: true });
            await bash.fs.writeFile(file.path, file.content);
          }
          break;
        default:
          throw new Error('未知的工作区操作。');
      }
      parentPort.postMessage({ id: message.id, result });
    } catch (error) {
      parentPort.postMessage({ id: message.id, error: error instanceof Error ? error.message : '工作区操作失败。' });
    }
  });
});
