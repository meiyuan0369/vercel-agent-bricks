import { asSchema, type ToolSet } from 'ai';
import { getWindowsMCPService } from '../agent/windows-mcp-service.ts';
export function textOf(value: unknown): string {
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed) || typeof parsed === 'string') return textOf(parsed);
    } catch {}
    return value;
  }
  return Array.isArray(value)
    ? value.map(textOf).join('\n')
    : value && typeof value === 'object'
      ? textOf(
          (value as { text?: unknown; content?: unknown }).text ??
            (value as { content?: unknown }).content,
        )
      : '';
}
export async function releaseDesktop() {
  try {
    await invokeNative(
      'windows_ControlStatus',
      { release: true },
      'work-release',
      AbortSignal.timeout(2000),
    );
  } catch {
    /* Release failure is not proof that the external operation stopped. */
  }
}
export async function nativeTools(): Promise<ToolSet> {
  return (await getWindowsMCPService()).tools;
}
export async function invokeNative(
  name: string,
  input: Record<string, unknown>,
  callId: string,
  signal = AbortSignal.timeout(60000),
) {
  const service = await getWindowsMCPService(),
    definition = service.tools[name];
  if (!definition?.execute) throw Error('没有此 Windows 工具：' + name);
  const schema = asSchema(definition.inputSchema);
  const valid = await schema.validate?.(input);
  if (valid && !valid.success) throw Error('工具参数无效：' + valid.error.message);
  const takeover = new AbortController(),
    unsubscribe = service.onTakeover(() =>
      takeover.abort(Error('USER_CONTROL：用户接管了桌面，当前操作结果需要回查')),
    ),
    combined = AbortSignal.any([signal, takeover.signal]);
  const run = async () => {
    let result: unknown = await definition.execute!(valid?.success ? valid.value : input, {
      toolCallId: callId,
      messages: [],
      abortSignal: combined,
      context: undefined,
    });
    if (result && typeof result === 'object' && Symbol.asyncIterator in result) {
      for await (const part of result as AsyncIterable<unknown>) result = part;
    }
    return result;
  };
  let onAbort: (() => void) | undefined;
  try {
    return await Promise.race([
      run(),
      new Promise<never>((_, reject) => {
        onAbort = () => reject(combined.reason);
        if (combined.aborted) onAbort();
        else combined.addEventListener('abort', onAbort, { once: true });
      }),
    ]);
  } finally {
    if (onAbort) combined.removeEventListener('abort', onAbort);
    unsubscribe();
  }
}
export async function freshDesktop() {
  return invokeNative('windows_Snapshot', { use_vision: false, use_dom: true }, 'work-observe');
}
