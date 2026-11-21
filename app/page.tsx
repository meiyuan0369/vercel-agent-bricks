import { chatModelOptions } from './chat-models.ts';
import { ChatWorkspace } from './chat-workspace.tsx';

export const dynamic = 'force-dynamic';

export default function Page() {
  return <ChatWorkspace models={chatModelOptions()} />;
}
