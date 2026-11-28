import type { ModelMessage } from 'ai';
import { resolve } from 'node:path';
import { createBashWorkspace } from '../agent/bash-workspace.ts';
import { createLocalAgent } from '../agent/local-agent.ts';
import { connectModel } from '../agent/model-routing.ts';
import { fetchForProxy } from '../agent/model-transport.ts';
import { connectWindowsMCP } from '../agent/windows-mcp.ts';
import { createWeixinChannel } from './channel.ts';
import { getWeixinProfile, loadCredentials, projectDirectory } from './credentials.ts';
import { loadWeixinHistory, saveWeixinHistory } from './history.ts';

let windows: Awaited<ReturnType<typeof connectWindowsMCP>> | undefined;
try {
  const profile = getWeixinProfile(process.argv.slice(2));
  const label = profile.alias ?? '个人账号';
  const credentials = await loadCredentials(profile);
  const historyPath = resolve(profile.directory, 'history.json');
  const turns = await loadWeixinHistory(historyPath, credentials.ownerId);
  const history = turns.flatMap<ModelMessage>(({ user, assistant }) => [
    { role: 'user', content: user },
    { role: 'assistant', content: assistant },
  ]);
  const connection = connectModel(undefined, undefined, fetchForProxy);
  const personalProject = profile.alias ? undefined : projectDirectory;
  const bashWorkspace = personalProject ? await createBashWorkspace() : undefined;
  windows = personalProject ? await connectWindowsMCP() : undefined;
  const bot = createWeixinChannel(credentials, async (text) => {
    let stopMessage = '';
    const agent = createLocalAgent(
      connection,
      personalProject,
      undefined,
      undefined,
      bashWorkspace,
      windows?.tools,
      async (event, details) => {
        if (event === 'guard-update') {
          const control = details.control as { status: string; message: string };
          if (control.status === 'paused' || control.status === 'cancelled')
            stopMessage = control.message;
        }
      },
      windows?.onTakeover,
    );
    const userMessage: ModelMessage = { role: 'user', content: text };
    const result = await agent
      .generate({
        messages: [...history, userMessage],
        abortSignal: AbortSignal.timeout(55_000),
      })
      .catch((error) => {
        if (stopMessage) return undefined;
        throw error;
      });
    if (!result) return stopMessage;
    const reply =
      [result.text.trim(), stopMessage ? `（运行已暂停：${stopMessage}）` : '']
        .filter(Boolean)
        .join('\n\n') || '模型本轮没有返回文字。';
    history.push(userMessage, ...result.response.messages);
    turns.push({ user: text, assistant: reply });
    try {
      await saveWeixinHistory(historyPath, credentials.ownerId, turns);
    } catch (error) {
      console.error('微信历史写入失败。', error);
      return `${reply}\n\n（本轮对话暂未写入电脑上的历史文件。）`;
    }
    return reply;
  });

  await bot.initialize();
  console.log(
    `[${label}] 微信监听已启动，载入 ${turns.length} 轮对话。可在 ClawBot 会话里发 /ping 或问题。模型 ${connection.modelId}。`,
  );
  const stop = () => {
    void bot.shutdown().finally(() => windows?.close());
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
} catch (error) {
  await windows?.close();
  console.error(error instanceof Error ? error.message : '微信入口启动失败。');
  process.exitCode = 1;
}
