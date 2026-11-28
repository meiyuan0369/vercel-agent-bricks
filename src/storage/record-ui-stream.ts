import { readUIMessageStream, type UIMessageChunk } from 'ai';
import type { ChatUIMessage } from '../shared/chat-types.ts';
import { appendRunEvent, saveSessionMessages } from './chat-store.ts';

// Persist raw structured chunks before delivery; periodically materialize a UI
// snapshot so a crash does not erase the visible part of an unfinished answer.
export function recordUIStream(
  source: ReadableStream<UIMessageChunk>,
  runId: string,
  sessionId: string,
  model: string,
) {
  const recorded = source.pipeThrough(
    new TransformStream<UIMessageChunk, UIMessageChunk>({
      async transform(chunk, controller) {
        await appendRunEvent(runId, { event: 'ui-chunk', chunk });
        controller.enqueue(chunk);
      },
    }),
  );
  const [stream, snapshots] = recorded.tee();
  const persisted = (async () => {
    let last: ChatUIMessage | undefined;
    let savedAt = 0;
    // An SDK `error` chunk is part of the response protocol. Let it reach the
    // browser normally instead of rejecting persistence and tearing down SSE.
    for await (const message of readUIMessageStream<ChatUIMessage>({
      stream: snapshots,
      terminateOnError: false,
    })) {
      last = message;
      if (message.id && Date.now() - savedAt >= 500) {
        await saveSessionMessages(sessionId, model, [message]);
        savedAt = Date.now();
      }
    }
    if (last?.id) await saveSessionMessages(sessionId, model, [last]);
  })();
  // The HTTP stream awaits this promise on completion/cancel; register a handler
  // immediately as stream-processing errors may happen before that await.
  void persisted.catch(() => {});
  return { stream, persisted };
}
