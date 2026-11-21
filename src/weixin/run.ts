import type { ModelMessage } from 'ai';
import { createLocalAgent } from '../agent/local-agent.ts';
import { connectModel } from '../agent/model-routing.ts';
import { fetchForProxy } from '../agent/model-transport.ts';
import { createWeixinChannel } from './channel.ts';
import { loadCredentials, projectDirectory } from './credentials.ts';

try {
  const credentials = await loadCredentials();
  const connection = connectModel(undefined, undefined, fetchForProxy);
  const agent = createLocalAgent(connection, projectDirectory);
  const history: ModelMessage[] = [];
  const bot = createWeixinChannel(credentials, async text => {
    const userMessage: ModelMessage = { role: 'user', content: text };
    const result = await agent.generate({
      messages: [...history, userMessage],
      abortSignal: AbortSignal.timeout(55_000),
    });
    history.push(userMessage, ...result.response.messages);
    return result.text.trim() || '模型本轮没有返回文字。';
  });

  await bot.initialize();
  console.log(`微信监听已启动。可在 ClawBot 会话里发 /ping 或问题。模型 ${connection.modelId}。`);
  const stop = () => { void bot.shutdown(); };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
} catch (error) {
  console.error(error instanceof Error ? error.message : '微信入口启动失败。');
  process.exitCode = 1;
}
