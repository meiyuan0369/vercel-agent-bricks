import type { UIMessage } from 'ai';
import type { GuardSummary } from '../agent/run-guard.ts';
import type { RetrievalReport } from '../storage/memory-index.ts';

export type ChatMessageMetadata = {
  runId?: string;
  retrieval?: RetrievalReport;
  reasoningSource?: 'summary' | 'provider';
  elapsedMs?: number;
  mcpInitMs?: number;
  mcpReused?: boolean;
  control?: GuardSummary;
};
export type ChatUIMessage = UIMessage<ChatMessageMetadata>;
