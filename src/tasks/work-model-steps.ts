import { connectChatModel } from '../agent/chat-models.ts';
import type { LanguageModel } from 'ai';
type NativeModel = Extract<LanguageModel, { specificationVersion: 'v4' }>;

// These functions also run inline when called from the SDK's model step.
// Their step boundary keeps Node-only networking out of the workflow bundle.
export async function generateConfiguredModelStep(
  selection: string,
  options: Parameters<NativeModel['doGenerate']>[0],
) {
  'use step';
  return (connectChatModel(selection).model as NativeModel).doGenerate(options);
}
export async function streamConfiguredModelStep(
  selection: string,
  options: Parameters<NativeModel['doStream']>[0],
) {
  'use step';
  return (connectChatModel(selection).model as NativeModel).doStream(options);
}
