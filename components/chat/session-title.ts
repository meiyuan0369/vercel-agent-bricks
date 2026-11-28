import type { ChatSession } from '../../src/storage/chat-store.ts';
export function titleFor(session: ChatSession) {
  return (
    session.messages
      .find((message) => message.role === 'user')
      ?.parts.find((part) => part.type === 'text')
      ?.text.trim() || '新对话'
  );
}
