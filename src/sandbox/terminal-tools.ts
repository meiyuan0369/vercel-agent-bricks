import { tool, type ToolSet } from 'ai';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { DockerCodeSandbox } from './docker.ts';

const sessionId = z.string().regex(/^[a-f0-9]{64}:[a-f0-9]{64}$/);
const reading = {
  cursor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0),
  waitMs: z.number().int().min(0).max(10000).default(1000),
};

/** Tool schemas/protocol are our adapter; the OS/Docker enforce isolation. */
export function createTerminalTools(scope: string, signal?: AbortSignal): ToolSet {
  const invoke = (request: Record<string, unknown>, abortSignal?: AbortSignal) =>
    new DockerCodeSandbox(scope, abortSignal ?? signal).terminalRequest(request);
  const key = (id: string) =>
    createHash('sha256')
      .update(scope + '\0' + id)
      .digest('hex');
  return {
    sandboxStartProcess: tool({
      description:
        '在当前 Docker /workspace 启动持续终端进程，立即返回 sessionId、状态和首批输出。用于超过短命令30秒期限或需要后续stdin的程序；Python标准库/Node可用，禁网。默认300秒、最多600秒，运行中不等于成功；不要重复启动，应按ID查询。不是Windows PowerShell，也不是完整PTY。',
      inputSchema: z.object({
        command: z.string().trim().min(1).max(64000),
        timeoutSeconds: z.number().int().min(1).max(600).default(300),
      }),
      execute: async (input, options) =>
        invoke(
          { op: 'start', ...input, key: key(options.toolCallId), waitMs: 150 },
          options.abortSignal,
        ),
    }),
    sandboxReadProcessOutput: tool({
      description:
        '按 sessionId 和上次 nextCursor 增量读取合并stdout/stderr，最多等待10秒，未结束正常返回running。长任务建议waitMs=10000减少空轮询和模型往返；有新输出会提前返回。持续读取直至终止且hasMore=false；相同ID保证连接同一个进程。丢失会话不得自动重放。',
      inputSchema: z.object({ sessionId, ...reading }),
      execute: async (input, options) => invoke({ op: 'read', ...input }, options.abortSignal),
    }),
    sandboxSendInput: tool({
      description:
        '向同一终端进程写入stdin（总UTF-8字节最多4096），需要回车时text末尾包含\n。可 closeStdin 发送EOF。写入成功不等于程序成功，之后读取结果；不是键盘操作。',
      inputSchema: z.object({
        sessionId,
        text: z.string().max(4096).default(''),
        closeStdin: z.boolean().default(false),
      }),
      execute: async ({ sessionId, text, closeStdin }, options) => {
        if (Buffer.byteLength(text, 'utf8') > 4096) throw Error('stdin 单次最多4096 UTF-8字节');
        return invoke(
          {
            op: 'input',
            sessionId,
            text,
            close: closeStdin,
            key: key(options.toolCallId),
            waitMs: 150,
          },
          options.abortSignal,
        );
      },
    }),
    sandboxProcessStatus: tool({
      description:
        '查询终端会话状态/退出码，不消费输出（从当前输出末尾查询）。running只能说明仍在运行，无法自动区分计算/等待输入/卡死。容器死亡则lost，不能假装恢复。',
      inputSchema: z.object({ sessionId }),
      execute: async (input, options) =>
        invoke({ op: 'status', ...input, cursor: Number.MAX_SAFE_INTEGER }, options.abortSignal),
    }),
    sandboxListProcesses: tool({
      description:
        '列出当前对话或工作任务的终端会话及状态；应用后端重启而原容器仍运行时可以重新发现会话。不会自动创建容器或重启丢失的程序。',
      inputSchema: z.object({}),
      execute: async (_input, options) => invoke({ op: 'list' }, options.abortSignal),
    }),
    sandboxStopProcess: tool({
      description:
        '按ID终止沙箱内该进程组（含子进程），先TERM再KILL；保留其他终端及/workspace文件。随后查询terminationConfirmed确认，不要把取消请求当成已成功完成任务。',
      inputSchema: z.object({ sessionId }),
      execute: async (input, options) =>
        invoke({ op: 'stop', ...input, waitMs: 0 }, options.abortSignal),
    }),
  };
}
