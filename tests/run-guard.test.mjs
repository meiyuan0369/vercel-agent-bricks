import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import {
  RunGuard,
  wrapGuardedTools,
  stableValue,
  classifyOutcome,
} from '../src/agent/run-guard.ts';
import { createLocalAgent } from '../src/agent/local-agent.ts';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { jsonSchema, createAgentUIStreamResponse } from 'ai';
import { resolve } from 'node:path';
async function consume(iterator) {
  let result;
  for await (const value of iterator) result = value;
  return result;
}

test('failed retries are bounded even if error details change; success resets failure streak', () => {
  const guard = new RunGuard();
  for (let i = 0; i < 3; i++)
    guard.record('bash', { command: 'fail' }, { exitCode: 1, stderr: `request ${i}` });
  assert.equal(guard.summary().reason, 'repeated-failure');
  const recovering = new RunGuard();
  recovering.record('bash', {}, { exitCode: 1 });
  recovering.record('bash', {}, { exitCode: 0 });
  recovering.record('bash', {}, { exitCode: 1 });
  recovering.record('bash', {}, { exitCode: 1 });
  assert.equal(recovering.halted, false);
});

test('unchanged A/B cycles stop while normal alternating reads with new evidence continue', () => {
  const looping = new RunGuard();
  const working = new RunGuard();
  for (let i = 0; i < 12; i++) {
    const path = i % 2 ? 'a' : 'b';
    looping.record('readFile', { path }, { content: path });
    working.record('readFile', { path }, { content: `${path}-${i}` });
  }
  assert.equal(looping.summary().reason, 'cycle');
  assert.equal(working.halted, false);
});

test('changing click coordinates does not manufacture progress; novel observations reset stale count', () => {
  const guard = new RunGuard({ staleWarn: 3, staleStop: 6 });
  for (let i = 0; i < 6; i++) guard.record('windows_Click', { loc: [i, i] }, `Clicked ${i}`);
  assert.equal(guard.summary().reason, 'no-progress');
  const observed = new RunGuard({ staleWarn: 3, staleStop: 6 });
  for (let i = 0; i < 20; i++) {
    observed.record('windows_Click', { loc: [i, i] }, 'Clicked');
    observed.record('windows_Snapshot', {}, { content: [{ type: 'text', text: `Page ${i}` }] });
  }
  assert.equal(observed.halted, false);
  const distracted = new RunGuard({ staleWarn: 3, staleStop: 6 });
  distracted.record('windows_Click', { loc: [1, 1] }, 'Clicked');
  for (let i = 0; i < 5; i++)
    distracted.record('readFile', { path: `${i}` }, { content: `unrelated ${i}` });
  assert.equal(distracted.summary().reason, 'no-progress');
});

test('only known result fields classify failure; document text and image/cursor noise do not', () => {
  assert.equal(classifyOutcome({ content: 'error: this is a document example' }), 'returned');
  assert.equal(classifyOutcome({ isError: true }), 'failed');
  assert.equal(
    classifyOutcome({ timedOut: true, exitCode: 124 }, false, 'sandboxBash'),
    'timed-out',
  );
  const sandboxTimeout = new RunGuard();
  sandboxTimeout.record('sandboxBash', {}, { timedOut: true, exitCode: 124 });
  assert.equal(sandboxTimeout.summary().reason, 'tool-timeout');
  assert.match(sandboxTimeout.summary().message, /sandboxBash/);
  assert.equal(
    classifyOutcome('Response: error example\nStatus Code: 0', false, 'windows_PowerShell'),
    'returned',
  );
  assert.equal(
    classifyOutcome('Response: failure\nStatus Code: 1', false, 'windows_PowerShell'),
    'failed',
  );
  assert.equal(
    classifyOutcome('Response: partial\nStatus Code: timed out', false, 'windows_PowerShell'),
    'timed-out',
  );
  assert.equal(
    classifyOutcome('Response: failure\nStatus Code: 1', false, 'readTextFile'),
    'returned',
  );
  const first = {
    content: [
      { type: 'image', data: 'one' },
      { type: 'text', text: 'Cursor position: 1\nButton: Save' },
    ],
  };
  const second = {
    content: [
      { type: 'image', data: 'two' },
      { type: 'text', text: 'Cursor position: 2\nButton: Save' },
    ],
  };
  assert.deepEqual(stableValue(first, true), stableValue(second, true));
  assert.deepEqual(stableValue({ b: 2, a: 1 }), { a: 1, b: 2 });
});

test('MCP control gate blocks the next executor; hanging tool receives abort and times out', async () => {
  const takeover = new RunGuard();
  let calls = 0;
  const tools = wrapGuardedTools(
    {
      action: {
        execute: async () => {
          calls++;
          return { content: [{ type: 'text', text: '{"code":"USER_CONTROL"}' }] };
        },
      },
    },
    takeover,
  );
  const options = { toolCallId: 'x', messages: [], context: undefined };
  await consume(tools.action.execute({}, options));
  await assert.rejects(consume(tools.action.execute({}, options)));
  assert.equal(calls, 1);
  assert.equal(takeover.summary().reason, 'user-control');
  const guard = new RunGuard({ toolTimeoutMs: 15 });
  let signalled = false;
  const hung = wrapGuardedTools(
    {
      action: {
        execute: async (_input, { abortSignal }) =>
          new Promise((_, reject) => {
            abortSignal.addEventListener(
              'abort',
              () => {
                signalled = true;
                reject(abortSignal.reason);
              },
              { once: true },
            );
          }),
      },
    },
    guard,
  );
  await assert.rejects(consume(hung.action.execute({}, options)));
  assert.equal(guard.summary().reason, 'tool-timeout');
  assert.equal(signalled, true);
});

test('tool wrappers preserve preliminary outputs of async generators', async () => {
  const guarded = wrapGuardedTools(
    {
      stream: {
        execute: async function* () {
          yield 'partial';
          yield 'final';
        },
      },
    },
    new RunGuard(),
  );
  const outputs = [];
  for await (const output of guarded.stream.execute(
    {},
    { toolCallId: 'stream', messages: [], context: undefined },
  ))
    outputs.push(output);
  assert.deepEqual(outputs, ['partial', 'final']);
});

async function fixture(run, handler) {
  let requests = 0;
  const inputs = [];
  const server = createServer(async (request, response) => {
    let text = '';
    for await (const chunk of request) text += chunk;
    const input = JSON.parse(text);
    inputs.push(input);
    requests++;
    const tools = handler?.(requests) ?? [{ name: 'bash', arguments: { command: 'same' } }];
    if (!input.stream) {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(
        JSON.stringify({
          id: 'fixture',
          object: 'chat.completion',
          created: 1,
          model: 'fixture',
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: tools.length ? null : 'done',
                tool_calls: tools.length
                  ? tools.map((tool, index) => ({
                      id: `call-${requests}-${index}`,
                      type: 'function',
                      function: { name: tool.name, arguments: JSON.stringify(tool.arguments) },
                    }))
                  : undefined,
              },
              finish_reason: tools.length ? 'tool_calls' : 'stop',
            },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
      );
      return;
    }
    response.writeHead(200, { 'Content-Type': 'text/event-stream' });
    const send = (delta, finish_reason = null) =>
      response.write(
        `data: ${JSON.stringify({ id: 'fixture', object: 'chat.completion.chunk', created: 1, model: 'fixture', choices: [{ index: 0, delta, finish_reason }] })}\n\n`,
      );
    send(
      tools.length
        ? {
            role: 'assistant',
            tool_calls: tools.map((tool, index) => ({
              index,
              id: `call-${requests}-${index}`,
              type: 'function',
              function: { name: tool.name, arguments: JSON.stringify(tool.arguments) },
            })),
          }
        : { role: 'assistant', content: 'done' },
    );
    send({}, tools.length ? 'tool_calls' : 'stop');
    response.end('data: [DONE]\n\n');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const model = createOpenAICompatible({
    name: 'fixture',
    baseURL: `http://127.0.0.1:${server.address().port}/v1`,
    apiKey: 'fixture-only',
  }).chatModel('fixture');
  try {
    await run(
      { model, profile: 'relay', modelId: 'fixture', proxy: undefined },
      () => requests,
      inputs,
    );
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}
const commandTool = (execute) => ({
  description: 'fixture',
  inputSchema: jsonSchema({
    type: 'object',
    properties: { command: { type: 'string' } },
    required: ['command'],
    additionalProperties: false,
  }),
  execute,
});

test('real SDK generate stops, blocks queued writes and resets guard between invocations', async () => {
  await fixture(
    async (connection, count) => {
      let calls = 0;
      const controls = [];
      const agent = createLocalAgent(
        connection,
        resolve('.'),
        undefined,
        undefined,
        {
          bash: commandTool(async () => {
            calls++;
            return { exitCode: 1, stderr: 'failed' };
          }),
        },
        undefined,
        async (event, details) => {
          if (event === 'guard-update') controls.push(details.control);
        },
      );
      for (let i = 0; i < 2; i++) await agent.generate({ prompt: '测试重试' });
      assert.equal(count(), 4); // 2 calls per response: third actual execution halts each run
      assert.equal(calls, 6);
      assert.equal(controls.filter((c) => c.reason === 'repeated-failure').length, 2);
    },
    () => [
      { name: 'bash', arguments: { command: 'same' } },
      { name: 'bash', arguments: { command: 'same' } },
    ],
  );
});

test('real SDK streaming emits a warning, then stops without an extra LLM call', async () => {
  await fixture(async (connection, count, inputs) => {
    const controls = [];
    const agent = createLocalAgent(
      connection,
      resolve('.'),
      undefined,
      undefined,
      { bash: commandTool(async () => ({ exitCode: 0, stdout: 'unchanged' })) },
      undefined,
      async (event, details) => {
        if (event === 'guard-update') controls.push(details.control);
      },
    );
    const result = await agent.stream({ prompt: '测试重复' });
    const parts = [];
    for await (const part of result.stream) parts.push(part);
    assert.equal(count(), 5);
    assert.ok(
      inputs[3].messages.some(
        (m) => typeof m.content === 'string' && m.content.includes('运行监测提示'),
      ),
    );
    assert.equal(controls.at(-1).reason, 'repeat');
    assert.ok(parts.some((part) => part.type === 'finish'));
  });
});

test('takeover notification cancels an active tool and releases control', async () => {
  let listener;
  let released = 0;
  const controls = [];
  await fixture(
    async (connection, count) => {
      const action = commandTool(async (_input, { abortSignal }) => {
        setTimeout(() => listener?.(), 10);
        return new Promise((_, reject) =>
          abortSignal.addEventListener('abort', () => reject(abortSignal.reason), { once: true }),
        );
      });
      const release = commandTool(async () => {
        released++;
        return {};
      });
      const agent = createLocalAgent(
        connection,
        resolve('.'),
        undefined,
        undefined,
        undefined,
        { windows_Click: action, windows_ControlStatus: release },
        async (event, details) => {
          if (event === 'guard-update') controls.push(details.control);
        },
        (callback) => {
          listener = callback;
          return () => {
            listener = undefined;
          };
        },
      );
      const result = await agent.stream({ prompt: '测试接管' });
      for await (const _part of result.stream) {
      }
      assert.equal(count(), 1);
      assert.equal(released, 1);
      assert.equal(controls.at(-1).reason, 'user-control');
      assert.equal(listener, undefined);
    },
    () => [{ name: 'windows_Click', arguments: { command: 'test' } }],
  );
});

test('user cancellation reaches the tool and stops following calls', async () => {
  const controller = new AbortController();
  const controls = [];
  await fixture(async (connection, count) => {
    const agent = createLocalAgent(
      connection,
      resolve('.'),
      undefined,
      undefined,
      {
        bash: commandTool(async (_input, { abortSignal }) => {
          setTimeout(() => controller.abort(), 10);
          return new Promise((_, reject) =>
            abortSignal.addEventListener('abort', () => reject(abortSignal.reason), { once: true }),
          );
        }),
      },
      undefined,
      async (event, details) => {
        if (event === 'guard-update') controls.push(details.control);
      },
    );
    const result = await agent.stream({ prompt: 'cancel', abortSignal: controller.signal });
    for await (const _part of result.stream) {
    }
    assert.equal(count(), 1);
    assert.equal(controls.at(-1).reason, 'cancelled');
  });
});

test('generate can exceed 40 model calls and finish naturally with new evidence', async () => {
  await fixture(
    async (connection, count) => {
      let reads = 0;
      const controls = [];
      const agent = createLocalAgent(
        connection,
        resolve('.'),
        undefined,
        undefined,
        {
          readFile: commandTool(async () => ({ content: `new evidence ${++reads}` })),
        },
        undefined,
        async (event, details) => {
          if (event === 'guard-update') controls.push(details.control);
        },
      );
      const result = await agent.generate({ prompt: 'steps' });
      assert.equal(count(), 46);
      assert.equal(reads, 45);
      assert.equal(result.text, 'done');
      assert.ok(controls.every((c) => c.reason !== 'step-limit'));
    },
    (n) => (n <= 45 ? [{ name: 'readFile', arguments: { command: 'next' } }] : []),
  );
});

test('failing observers cannot bypass the execution guard', async () => {
  await fixture(async (connection, count) => {
    const agent = createLocalAgent(
      connection,
      resolve('.'),
      undefined,
      undefined,
      { bash: commandTool(async () => ({ exitCode: 1 })) },
      undefined,
      async () => {
        throw new Error('log unavailable');
      },
    );
    await agent.generate({ prompt: 'fail' });
    assert.equal(count(), 3);
  });
});

test('UI streaming can exceed 40 model calls without a step-limit warning', async () => {
  await fixture(
    async (connection, count) => {
      let reads = 0;
      let control;
      const agent = createLocalAgent(
        connection,
        resolve('.'),
        undefined,
        undefined,
        {
          readFile: commandTool(async () => ({ content: `state ${++reads}` })),
        },
        undefined,
        async (event, details) => {
          if (event === 'guard-update') control = details.control;
        },
      );
      const response = await createAgentUIStreamResponse({
        agent,
        uiMessages: [{ id: 'u1', role: 'user', parts: [{ type: 'text', text: 'steps' }] }],
        messageMetadata: ({ part }) => (part.type === 'finish' ? { control } : undefined),
      });
      const text = await response.text();
      assert.equal(count(), 46);
      assert.equal(reads, 45);
      assert.ok(text.includes('done'), text);
      assert.ok(!text.includes('step-limit'), text);
    },
    (n) => (n <= 45 ? [{ name: 'readFile', arguments: { command: 'next' } }] : []),
  );
});

test('an entry timeout is distinguished from a user cancellation', async () => {
  const controller = new AbortController();
  const controls = [];
  await fixture(async (connection) => {
    const agent = createLocalAgent(
      connection,
      resolve('.'),
      undefined,
      undefined,
      {
        bash: commandTool(async (_input, { abortSignal }) => {
          setTimeout(() => controller.abort(new DOMException('deadline', 'TimeoutError')), 10);
          return new Promise((_, reject) =>
            abortSignal.addEventListener('abort', () => reject(abortSignal.reason), { once: true }),
          );
        }),
      },
      undefined,
      async (event, details) => {
        if (event === 'guard-update') controls.push(details.control);
      },
    );
    const result = await agent.stream({ prompt: 'deadline', abortSignal: controller.signal });
    for await (const _part of result.stream) {
    }
    assert.equal(controls.at(-1).reason, 'run-timeout');
  });
});
