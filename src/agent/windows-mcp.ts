import { access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createMCPClient } from '@ai-sdk/mcp';
import { StdioMCPTransport } from '@ai-sdk/mcp/mcp-stdio';
import type { ToolSet } from 'ai';

export async function connectWindowsMCP(signal?: AbortSignal) {
  if (process.platform !== 'win32') throw new Error('Windows-MCP 需要在 Windows 上运行。');
  const directory = resolve(process.cwd(), '../Windows-MCP');
  const command = resolve(directory, '.venv/Scripts/python.exe');
  await access(command);
  // Python 冷启动可能超过默认的 1 秒发现窗口，统一使用下面的初始化时限。
  const transport = Object.assign(
    new StdioMCPTransport({
      command,
      args: ['-m', 'windows_mcp', 'serve'],
      cwd: directory,
      env: { PYTHONIOENCODING: 'utf-8', ANONYMIZED_TELEMETRY: 'false' },
      stderr: 'ignore',
    }),
    { waitsForProtocolVersionDiscovery: true },
  );
  const client = await createMCPClient({
    transport,
    initializationOptions: { timeout: 30_000, signal },
  });
  const takeoverListeners = new Set<() => void>();
  const onMessage = transport.onmessage;
  transport.onmessage = (message) => {
    if ('method' in message && message.method === 'notifications/message') {
      const params = message.params as { logger?: string; data?: { event?: string } } | undefined;
      if (params?.logger === 'windows-mcp.control' && params.data?.event === 'USER_CONTROL') {
        for (const listener of takeoverListeners) {
          try {
            listener();
          } catch {
            /* Keep protocol dispatch alive. */
          }
        }
      }
    }
    onMessage?.(message);
  };
  let connected = true;
  const onClose = transport.onclose;
  transport.onclose = () => {
    connected = false;
    onClose?.();
  };
  let closing: Promise<void> | undefined;
  const close = () => {
    connected = false;
    signal?.removeEventListener('abort', onAbort);
    takeoverListeners.clear();
    return (closing ??= client.close());
  };
  const onAbort = () => {
    void close().catch(() => {});
  };
  try {
    signal?.throwIfAborted();
    signal?.addEventListener('abort', onAbort, { once: true });
    const discovered = await client.tools();
    const tools: ToolSet = Object.fromEntries(
      Object.entries(discovered).map(([name, tool]) => [`windows_${name}`, tool]),
    );
    return {
      tools,
      close,
      isConnected: () => connected,
      onTakeover: (listener: () => void) => {
        takeoverListeners.add(listener);
        return () => {
          takeoverListeners.delete(listener);
        };
      },
    };
  } catch (error) {
    await close();
    throw error;
  }
}
