import { chatModelOptions } from '../src/agent/chat-models.ts';
import { ChatWorkspace } from '../components/chat/workspace.tsx';

export const dynamic = 'force-dynamic';

export default function Page() {
  return <ChatWorkspace models={chatModelOptions()} />;
}
