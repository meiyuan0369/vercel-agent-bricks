import { DefaultChatTransport, isToolUIPart } from 'ai';
import type { ChatUIMessage } from '../../src/shared/chat-types.ts';

export const chatTransport = new DefaultChatTransport<ChatUIMessage>({
  api: '/api/chat',
  prepareSendMessagesRequest({ id, messages, body }) {
    const { model, effort, textHistoryThrough } = body ?? {};
    const switchIndex = messages.findIndex((message) => message.id === textHistoryThrough);
    const finishedMessages = messages
      .map((message, index) => {
        // Older turns carry only portable conversation text when replayed to a new model.
        if (index <= switchIndex) {
          return {
            id: message.id,
            role: message.role,
            parts: message.parts
              .filter((part) => part.type === 'text')
              .map(({ text }) => ({ type: 'text' as const, text })),
          };
        }

        // A stopped stream may end before a tool has returned a result.
        return {
          ...message,
          parts: message.parts.filter(
            (part) =>
              !isToolUIPart(part) ||
              part.state === 'output-available' ||
              part.state === 'output-error',
          ),
        };
      })
      .filter((message) => message.parts.some((part) => part.type !== 'step-start'));
    return {
      body: { model, effort, id, historyHead: messages.at(-2)?.id, messages: finishedMessages },
    };
  },
});
