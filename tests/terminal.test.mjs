import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve } from 'node:path';
import { asSchema } from 'ai';
import { createTerminalTools } from '../src/sandbox/terminal-tools.ts';
import { DockerCodeSandbox, docker } from '../src/sandbox/docker.ts';
import { RunGuard, classifyOutcome } from '../src/agent/run-guard.ts';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const exec = promisify(execFile);

test('terminal schemas are lazy and constrain sessions, deadlines and poll time', async () => {
  const tools = createTerminalTools('schema-only');
  for (const [name, input] of [
    ['sandboxStartProcess', { command: 'echo hi', timeoutSeconds: 601 }],
    ['sandboxReadProcessOutput', { sessionId: 'host-pid', cursor: 0 }],
    [
      'sandboxReadProcessOutput',
      { sessionId: 'a'.repeat(64) + ':' + 'b'.repeat(64), waitMs: 60000 },
    ],
  ])
    assert.equal((await asSchema(tools[name].inputSchema).validate(input)).success, false);
  assert.equal(Object.keys(tools).length, 6);
});

test('bounded running polls are pending, not repeated failure; terminal failures remain guarded', () => {
  const guard = new RunGuard();
  const result = {
    managedTerminal: true,
    status: 'running',
    pending: true,
    success: null,
    createdAt: 1,
    deadlineAt: 301,
    exitCode: null,
  };
  assert.equal(classifyOutcome(result, false, 'sandboxReadProcessOutput'), 'returned');
  for (let i = 0; i < 30; i++)
    guard.record('sandboxReadProcessOutput', { sessionId: 'same', cursor: 0 }, result);
  assert.equal(guard.halted, false);
  assert.equal(guard.summary().calls, 30);
  for (let i = 0; i < 3; i++)
    guard.record(
      'sandboxReadProcessOutput',
      { sessionId: 'same' },
      { ...result, status: 'lost', success: false, pending: false },
    );
  assert.equal(guard.summary().reason, 'repeated-failure');
  const bad = new RunGuard();
  for (let i = 0; i < 5; i++) bad.record('sandboxReadProcessOutput', {}, 'unchanged');
  assert.equal(bad.halted, true);
});

test(
  'real terminal output: UTF-8 pages preserve text, output flood stops its group',
  { skip: process.env.RUN_DOCKER_TESTS !== '1', timeout: 30000 },
  async () => {
    const scope = 'terminal-output-' + randomUUID(),
      tools = createTerminalTools(scope),
      box = new DockerCodeSandbox(scope);
    let n = 0;
    const invoke = (name, input) =>
      tools[name].execute(input, { toolCallId: 'out-' + ++n, messages: [], context: undefined });
    try {
      let j = await invoke('sandboxStartProcess', {
          command: 'python -c "print(\'你好测试\'*12000)"',
          timeoutSeconds: 10,
        }),
        output = j.output;
      for (
        let i = 0;
        i < 30 && (j.status === 'running' || !j.terminationConfirmed || j.hasMore);
        i++
      ) {
        j = await invoke('sandboxReadProcessOutput', {
          sessionId: j.sessionId,
          cursor: j.nextCursor,
          waitMs: 1000,
        });
        output += j.output;
      }
      assert.equal(j.exitCode, 0);
      assert.equal(output, '你好测试'.repeat(12000) + '\n');
      j = await invoke('sandboxStartProcess', {
        command: 'python -c "import os; b=b\'x\'*8192\nwhile True: os.write(1,b)"',
        timeoutSeconds: 10,
      });
      for (let i = 0; i < 30 && !j.terminationConfirmed; i++) {
        await sleep(100);
        j = await invoke('sandboxProcessStatus', { sessionId: j.sessionId });
      }
      assert.equal(j.status, 'output-limit');
      assert.equal(j.terminationConfirmed, true);
      assert.ok(j.totalBytes > 8 * 1024 * 1024);
      assert.equal((await box.executeCommand('printf workspace-alive')).stdout, 'workspace-alive');
    } finally {
      await box.stop();
    }
  },
);

test(
  'real terminal: 120s fixed script, challenge stdin, reconnect, stop, deadline, output bounds and lost handles',
  { skip: process.env.RUN_DOCKER_TESTS !== '1', timeout: 190000 },
  async () => {
    const scope = 'terminal-test-' + randomUUID(),
      tools = createTerminalTools(scope),
      box = new DockerCodeSandbox(scope);
    let call = 0;
    const invoke = (name, input, id) =>
      tools[name].execute(input, {
        toolCallId: id ?? 'test-' + ++call,
        messages: [],
        context: undefined,
      });
    const read = async (job, waitMs = 300) =>
      invoke('sandboxReadProcessOutput', {
        sessionId: job.sessionId,
        cursor: job.nextCursor ?? 0,
        waitMs,
      });
    const finish = async (job) => {
      for (let i = 0; i < 80; i++) {
        job = await read(job, 100);
        if (job.status !== 'running' && job.terminationConfirmed && !job.hasMore) return job;
        await sleep(100);
      }
      throw Error('terminal did not finish: ' + JSON.stringify(job));
    };
    try {
      const fixtures = await Promise.all(
        ['long_task.py', 'interactive_task.py'].map(async (name) => ({
          path: 'fixtures/' + name,
          content: await readFile(resolve('tests/fixtures/sandbox', name), 'utf8'),
        })),
      );
      await box.writeFiles(fixtures);
      const long = await invoke(
        'sandboxStartProcess',
        { command: 'python /workspace/fixtures/long_task.py', timeoutSeconds: 180 },
        'fixed-long',
      );
      assert.equal(long.status, 'running');
      assert.equal(long.exitCode, null);
      assert.ok(long.sessionId);
      assert.equal(
        (
          await invoke(
            'sandboxStartProcess',
            { command: 'python /workspace/fixtures/long_task.py', timeoutSeconds: 180 },
            'fixed-long',
          )
        ).sessionId,
        long.sessionId,
        'start retry launched duplicate',
      );
      const challenge = await invoke('sandboxStartProcess', {
        command: 'python /workspace/fixtures/interactive_task.py',
        timeoutSeconds: 30,
      });
      let first = challenge,
        challengeOutput = challenge.output ?? '';
      for (let i = 0; i < 10 && !challengeOutput.includes('challenge'); i++) {
        first = await read(first);
        challengeOutput += first.output;
      }
      const event = JSON.parse(
        challengeOutput.split('\n').find((s) => s.includes('waiting_for_input')),
      );
      assert.ok(event.challenge);
      assert.equal(first.status, 'running');
      // A brand new Node process rediscovers the same broker. No host-held pipe.
      const reconnect = await exec(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          "import {createTerminalTools} from './src/sandbox/terminal-tools.ts'; const t=createTerminalTools(process.argv[1]); console.log(JSON.stringify(await t.sandboxListProcesses.execute({}, {toolCallId:'reconnect',messages:[],context:undefined})));",
          scope,
        ],
        { cwd: resolve('.'), windowsHide: true, timeout: 15000 },
      );
      assert.ok(
        JSON.parse(reconnect.stdout).sessions.some(
          (j) => j.sessionId === challenge.sessionId && j.pid === challenge.pid,
        ),
      );
      const answer = 'CONFIRM ' + event.challenge + '\n';
      await invoke(
        'sandboxSendInput',
        { sessionId: challenge.sessionId, text: answer, closeStdin: false },
        'answer-once',
      );
      // Same call identity must not write twice, including after process exit.
      await invoke(
        'sandboxSendInput',
        { sessionId: challenge.sessionId, text: answer, closeStdin: false },
        'answer-once',
      );
      const answered = await finish(first);
      assert.equal(answered.exitCode, 0);
      assert.equal(answered.sessionId, challenge.sessionId);
      const artifact = JSON.parse(await box.readFile('interactive-result.json'));
      assert.equal(artifact.runId, event.runId);
      const waiting = await invoke('sandboxStartProcess', {
        command: 'python /workspace/fixtures/interactive_task.py',
        timeoutSeconds: 10,
      });
      await invoke('sandboxSendInput', {
        sessionId: waiting.sessionId,
        text: '',
        closeStdin: true,
      });
      assert.equal((await finish(waiting)).exitCode, 3, 'EOF should be explicit');
      const cancel = await invoke('sandboxStartProcess', {
        command: 'python -c "import time; time.sleep(100)"',
        timeoutSeconds: 120,
      });
      await invoke('sandboxStopProcess', { sessionId: cancel.sessionId });
      const stopped = await finish(cancel);
      assert.equal(stopped.status, 'cancelled');
      assert.notEqual(stopped.exitCode, 0);
      const timed = await invoke('sandboxStartProcess', {
        command: 'python -c "import time; time.sleep(100)"',
        timeoutSeconds: 1,
      });
      const ended = await finish(timed);
      assert.equal(ended.status, 'timed-out');
      assert.equal(ended.timedOut, true);
      assert.equal(ended.terminationConfirmed, true);
      assert.equal(
        JSON.parse(await box.readFile('interactive-result.json')).runId,
        event.runId,
        'stop/timeout must preserve workspace',
      );
      const noise = await invoke('sandboxStartProcess', {
        command: 'python -c "print(\'x\'*1200000)"',
        timeoutSeconds: 10,
      });
      let tail = await finish(noise);
      assert.ok(tail.totalBytes > 1000000);
      assert.ok(
        (
          await invoke('sandboxReadProcessOutput', {
            sessionId: noise.sessionId,
            cursor: 0,
            waitMs: 0,
          })
        ).droppedBytes > 0,
      );
      // Drain the real fixed 120-second experiment while reporting progress.
      let job = long,
        output = long.output ?? '',
        lastNote = 0;
      while (true) {
        job = await read(job, 2000);
        output += job.output ?? '';
        if (job.status !== 'running' && job.terminationConfirmed && !job.hasMore) break;
        if (Date.now() - lastNote > 20000) {
          console.log(
            '120-second experiment still running; same session/PID',
            job.sessionId.slice(-12),
            job.pid,
          );
          lastNote = Date.now();
        }
        await sleep(2000);
      }
      assert.equal(job.status, 'exited');
      assert.equal(job.exitCode, 0);
      assert.equal(job.pid, long.pid);
      assert.match(output, /progress/);
      const started = JSON.parse(output.split('\n').find((l) => l.includes('"started"'))),
        done = JSON.parse(await box.readFile('long-result.json'));
      assert.equal(started.runId, done.runId);
      assert.equal(done.pid, long.pid);
      const other = createTerminalTools(scope + '-other');
      const foreign = await other.sandboxProcessStatus.execute(
        { sessionId: long.sessionId },
        { toolCallId: 'other', messages: [], context: undefined },
      );
      assert.equal(foreign.status, 'lost');
      await box.stop();
      const lost = await invoke('sandboxReadProcessOutput', {
        sessionId: long.sessionId,
        cursor: 0,
        waitMs: 0,
      });
      assert.equal(lost.status, 'lost');
      assert.equal(lost.success, false);
      assert.notEqual(
        (await docker(['inspect', box.identity.name])).exitCode,
        0,
        'reading lost session recreated container',
      );
      console.log(
        JSON.stringify({
          passed: true,
          long: {
            exitCode: job.exitCode,
            seconds: job.finishedAt - job.createdAt,
            runId: done.runId,
          },
          interactive: { exitCode: answered.exitCode, runId: artifact.runId },
          reconnect: true,
          cancel: true,
          deadline: true,
          boundedOutput: true,
          staleHandle: 'lost',
        }),
      );
    } finally {
      await box.stop();
    }
  },
);
