import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOpenAI } from '@ai-sdk/openai';
import { createLocalAgent } from '../src/agent/local-agent.ts';

test('OpenAI history replays inline encrypted reasoning without server item references', async () => {
  let request;
  const provider = createOpenAI({
    apiKey: 'fixture',
    fetch: async (_url, init) => {
      request = JSON.parse(init.body);
      return Response.json({
        id: 'resp_fixture',
        created_at: 1,
        model: 'fixture',
        status: 'completed',
        output: [
          {
            id: 'msg_fixture',
            type: 'message',
            role: 'assistant',
            content: [{ type: 'output_text', text: 'OK', annotations: [] }],
          },
        ],
        usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 },
      });
    },
  });
  const connection = {
    profile: 'openai',
    modelId: 'fixture',
    model: provider.responses('fixture'),
  };
  const result = await createLocalAgent(connection).generate({
    prompt: [
      {
        role: 'assistant',
        content: [
          {
            type: 'reasoning',
            text: 'Public summary',
            providerOptions: {
              openai: {
                itemId: 'rs_missing_fixture',
                reasoningEncryptedContent: 'encrypted_fixture',
              },
            },
          },
          { type: 'text', text: 'Previous reply' },
        ],
      },
      { role: 'user', content: 'Continue' },
    ],
  });
  assert.equal(result.text, 'OK');
  assert.equal(request.store, false);
  assert.ok(!request.input.some((item) => item.type === 'item_reference'));
  assert.ok(
    request.input.some(
      (item) => item.type === 'reasoning' && item.encrypted_content === 'encrypted_fixture',
    ),
  );
  assert.ok(request.input.some((item) => item.role === 'assistant'));
});
