import { createMemoryState } from '@chat-adapter/state-memory';
import { Chat } from 'chat';
import { WeixinAdapter } from 'chat-adapter-weixin';
import type { WeixinCredentials } from './credentials.ts';
import { weixinFetch } from './transport.ts';

export function createWeixinChannel(
  credentials: WeixinCredentials,
  answer: (text: string) => Promise<string>,
  fetchFn = weixinFetch,
) {
  const adapter = new WeixinAdapter({
    accountId: credentials.accountId,
    token: credentials.token,
    baseUrl: credentials.baseUrl,
    userName: '本机助手',
    fetchFn,
  });
  const bot = new Chat({
    userName: '本机助手',
    adapters: { weixin: adapter },
    state: createMemoryState(),
    logger: 'error',
  });

  bot.onDirectMessage(async (thread, message) => {
    if (message.author.isBot || message.author.userId !== credentials.ownerId) return;
    const text = message.text.trim();
    if (!text) return;

    if (text === '/ping') {
      await thread.post('本机助手在线。');
      console.log('微信 /ping 已回复。');
      return;
    }

    let response;
    try {
      response = await answer(text);
    } catch {
      console.error('微信消息的 Agent 请求失败。');
      response = '本机助手本轮没有完成请求。请检查电脑上的模型连接，再重试。';
    }
    await thread.post(response);
  });
  return bot;
}
