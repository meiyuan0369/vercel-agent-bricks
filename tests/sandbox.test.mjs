import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { resolve, join, dirname, basename } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { DockerCodeSandbox, docker, sandboxPath, sandboxIdentity } from '../src/sandbox/docker.ts';
import { createDockerSandboxTools } from '../src/sandbox/tools.ts';

test('sandbox paths and container identities cannot select host paths or arbitrary containers', () => {
  assert.equal(sandboxPath('报告.txt'), '/workspace/报告.txt');
  assert.equal(sandboxPath('/workspace/dir/file'), '/workspace/dir/file');
  for (const path of [
    '../secret',
    '/etc/passwd',
    'D:\\document\\job\\.env',
    '/workspace/../tmp/a',
    'a\0b',
  ])
    assert.throws(() => sandboxPath(path));
  assert.equal(sandboxIdentity('a').name, sandboxIdentity('a').name);
  assert.notEqual(sandboxIdentity('a').name, sandboxIdentity('b').name);
  assert.ok(/^agent-sbx-[a-f0-9-]+$/.test(sandboxIdentity('text; never a host command').name));
});
test('official bash-tool registration is lazy and exposes an explicit import/export boundary', async () => {
  const tools = await createDockerSandboxTools('lazy-unit', resolve('data/sandbox-lazy'));
  assert.deepEqual(Object.keys(tools), [
    'sandboxBash',
    'sandboxReadFile',
    'sandboxWriteFile',
    'sandboxStartProcess',
    'sandboxReadProcessOutput',
    'sandboxSendInput',
    'sandboxProcessStatus',
    'sandboxListProcesses',
    'sandboxStopProcess',
    'sandboxImportFile',
    'sandboxExportFile',
  ]);
  assert.ok(tools.sandboxBash.description.includes('WORKING DIRECTORY: /workspace'));
});
test(
  'real Docker isolation, official tools, exports, scopes, timeout cleanup and noninteractive baseline',
  { skip: process.env.RUN_DOCKER_TESTS !== '1' },
  async () => {
    const root = resolve('data'),
      dir = await mkdtemp(join(root, 'sandbox-test-')),
      scope = 'sandbox-test-' + randomUUID(),
      box = new DockerCodeSandbox(scope),
      other = new DockerCodeSandbox(scope + '-other'),
      limited = new DockerCodeSandbox(scope + '-timeout', undefined, 1200);
    const options = { toolCallId: 'sandbox-test', messages: [], context: undefined };
    let report;
    try {
      process.env.SANDBOX_TEST_SECRET = 'fixture-must-not-enter-container';
      const r = await box.executeCommand(
        'python -c "print(541)"; node -e "console.log(6*7)"; id -u',
      );
      assert.equal(r.exitCode, 0);
      assert.match(r.stdout, /541\n42\n10001/);
      const raw = await docker(['inspect', box.identity.name]),
        info = JSON.parse(raw.stdout)[0];
      assert.equal(info.HostConfig.NetworkMode, 'none');
      assert.equal(info.HostConfig.ReadonlyRootfs, true);
      assert.equal(info.HostConfig.Memory, 512 * 1024 * 1024);
      assert.equal(info.HostConfig.NanoCpus, 1e9);
      assert.equal(info.HostConfig.PidsLimit, 64);
      assert.ok(info.Mounts.every((m) => m.Type === 'tmpfs'));
      const isolation = await box.executeCommand(`python - <<'PY'
import os,socket,pathlib
print('NO_SECRET', 'SANDBOX_TEST_SECRET' not in os.environ)
print('NO_HOST_ENV', not pathlib.Path('/workspace/.env').exists())
print('NO_DOCKER_SOCKET', not pathlib.Path('/var/run/docker.sock').exists())
print('NO_RUNTIME_FIXTURES', not pathlib.Path('/opt/agent-examples').exists() and not list(pathlib.Path('/workspace').iterdir()))
try: socket.create_connection(('1.1.1.1',443),timeout=1); print('NETWORK_UNEXPECTED')
except OSError: print('NETWORK_BLOCKED')
PY`);
      assert.equal(isolation.exitCode, 0);
      assert.match(isolation.stdout, /NO_SECRET True/);
      assert.match(isolation.stdout, /NO_HOST_ENV True/);
      assert.match(isolation.stdout, /NO_DOCKER_SOCKET True/);
      assert.match(isolation.stdout, /NO_RUNTIME_FIXTURES True/);
      assert.match(isolation.stdout, /NETWORK_BLOCKED/);
      assert.notEqual((await box.executeCommand('echo blocked > /etc/agent-test')).exitCode, 0);
      await box.writeFiles([{ path: 'private.txt', content: 'scope A' }]);
      await assert.rejects(other.readFile('private.txt'));
      await other.stop();
      const tools = await createDockerSandboxTools('work:' + dir, dir);
      await writeFile(join(dir, 'input.csv'), '项目,金额\n交通,240\n住宿,280\n应急,100\n');
      await tools.sandboxImportFile.execute(
        { path: 'input.csv', destination: 'input.csv' },
        options,
      );
      const computed = await tools.sandboxBash.execute(
        {
          command: `python - <<'PY'
import csv,pathlib
total=sum(int(r['金额']) for r in csv.DictReader(open('input.csv',encoding='utf-8')))
pathlib.Path('报告.txt').write_text('总预算：'+str(total)+' 元',encoding='utf-8')
print(total)
PY`,
        },
        options,
      );
      assert.equal(computed.exitCode, 0);
      assert.match(computed.stdout, /620/);
      const exported = await tools.sandboxExportFile.execute({ path: '报告.txt' }, options);
      const bytes = await readFile(exported.path);
      assert.equal(bytes.toString(), '总预算：620 元');
      assert.equal(createHash('sha256').update(bytes).digest('hex'), exported.sha256);
      assert.ok(exported.path.startsWith(join(dir, 'sandbox-artifacts')));
      await assert.rejects(
        tools.sandboxImportFile.execute({ path: '../outside.env', destination: 'bad' }, options),
      );
      await tools.sandboxBash.execute({ command: 'ln -s /etc/passwd /workspace/escape' }, options);
      await assert.rejects(tools.sandboxReadFile.execute({ path: 'escape' }, options));
      await new DockerCodeSandbox('work:' + dir).stop();
      const fixtures = await Promise.all(
        ['long_task.py', 'interactive_task.py'].map(async (name) => ({
          path: 'fixtures/' + name,
          content: await readFile(resolve('tests/fixtures/sandbox', name), 'utf8'),
        })),
      );
      await box.writeFiles(fixtures);
      const interactive = await box.executeCommand(
        'python /workspace/fixtures/interactive_task.py',
      );
      assert.equal(interactive.exitCode, 3);
      assert.match(interactive.stderr, /STDIN_CLOSED/);
      await box.stop();
      await limited.writeFiles(fixtures);
      const timed = await limited.executeCommand(
        'python /workspace/fixtures/long_task.py --seconds 5 --interval 0.2',
      );
      assert.equal(timed.exitCode, 124);
      assert.match(timed.stdout, /progress/);
      assert.notEqual((await docker(['inspect', limited.identity.name])).exitCode, 0);
      report = {
        passed: true,
        checks: [
          'real Python and Node execution',
          'non-root/read-only/no-host-mounts/no-network/no-secret',
          'CPU/RAM/process limits',
          'scope separation',
          'official bash-tool import/compute/export and SHA-256',
          'host path and symlink rejection',
          'stdin EOF baseline',
          'timeout removes container and descendants',
        ],
        interactiveExitCode: interactive.exitCode,
        timeoutExitCode: timed.exitCode,
      };
      console.log(JSON.stringify(report));
    } finally {
      await Promise.allSettled([
        box.stop(),
        other.stop(),
        limited.stop(),
        new DockerCodeSandbox('work:' + dir).stop(),
      ]);
      delete process.env.SANDBOX_TEST_SECRET;
      if (dirname(dir) !== root || !basename(dir).startsWith('sandbox-test-'))
        throw Error('Unsafe cleanup');
      await rm(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
    }
  },
);
