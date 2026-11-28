import { createBashTool } from 'bash-tool';
import { tool, type ToolSet, asSchema } from 'ai';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { basename, extname } from 'node:path';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { DockerCodeSandbox, MAX_FILE_BYTES } from './docker.ts';
import { workspacePath, writeNew } from '../files/workspace.ts';
import { createTerminalTools } from './terminal-tools.ts';

export async function createDockerSandboxTools(
  scope: string,
  exportRoot: string,
  signal?: AbortSignal,
): Promise<ToolSet> {
  const sandbox = new DockerCodeSandbox(scope, signal);
  const kit = await createBashTool({
    sandbox,
    destination: '/workspace',
    maxOutputLength: 30000,
    promptOptions: {
      toolPrompt:
        'Real local Docker Linux container. Python 3.14, Node.js 24 and Bash are installed. No host mounts, credentials or network. Commands are bounded, synchronous and non-interactive.',
    },
    extraInstructions:
      '运行模型生成的算法/脚本使用此 Docker 沙箱；不是主机 PowerShell，也不是 just-bash。只在 /workspace 中读写；本工具每条命令默认30秒。长任务或后续stdin交互请改用 sandboxStartProcess，再按sessionId读取/输入/停止。任务要求生成的文件必须显式导出并独立验收。',
  });
  const wrap = (definition: ToolSet[string]): ToolSet[string] => ({
    ...definition,
    execute: async (input, options) => {
      const bound = new DockerCodeSandbox(scope, options.abortSignal ?? signal);
      // The official tool's schema, descriptions and behavior are preserved;
      // bind its Sandbox operations to this invocation's cancellation signal.
      const local = await createBashTool({
        sandbox: bound,
        destination: '/workspace',
        maxOutputLength: 30000,
        promptOptions: { toolPrompt: '' },
      });
      const key =
        definition === kit.tools.bash
          ? 'bash'
          : definition === kit.tools.readFile
            ? 'readFile'
            : 'writeFile';
      const result = await local.tools[key].execute!(input as never, options);
      return {
        ...(result && typeof result === 'object' ? result : { result }),
        sandbox: bound.info(),
        ...(key === 'bash' &&
        result &&
        typeof result === 'object' &&
        'exitCode' in result &&
        result.exitCode === 124
          ? { timedOut: true }
          : {}),
      };
    },
  });
  return {
    sandboxBash: wrap(kit.tools.bash),
    sandboxReadFile: wrap(kit.tools.readFile),
    sandboxWriteFile: wrap(kit.tools.writeFile),
    ...createTerminalTools(scope, signal),
    sandboxImportFile: tool({
      description:
        '把当前任务工作目录中的一个明确文件复制到沙箱 /workspace；不挂载主机目录。最大2MB。',
      inputSchema: z.object({ path: z.string().min(1), destination: z.string().min(1) }),
      execute: async ({ path, destination }, options) => {
        const source = await workspacePath(exportRoot, path),
          info = await stat(source);
        if (!info.isFile() || info.size > MAX_FILE_BYTES)
          throw Error('只允许导入任务目录内不超过2MB的普通文件');
        const bytes = await readFile(source);
        if (bytes.length > MAX_FILE_BYTES) throw Error('导入文件在读取期间超过上限');
        const bound = new DockerCodeSandbox(scope, options.abortSignal ?? signal);
        await bound.writeFiles([{ path: destination, content: bytes }]);
        return { success: true, source, destination, size: bytes.length, sandbox: bound.info() };
      },
    }),
    sandboxExportFile: tool({
      description:
        '把沙箱 /workspace 中的文件显式导出到当前任务目录的 sandbox-artifacts；返回真实Windows路径、大小和SHA-256，随后用文件验收。最大2MB，按内容命名，不覆盖原文件。',
      inputSchema: z.object({ path: z.string().min(1) }),
      execute: async ({ path }, options) => {
        const bound = new DockerCodeSandbox(scope, options.abortSignal ?? signal),
          bytes = await bound.readBytes(path),
          sha256 = createHash('sha256').update(bytes).digest('hex');
        const sourceName = basename(path),
          extension = extname(sourceName)
            .replace(/[^.a-zA-Z0-9]/g, '')
            .slice(0, 15),
          stem =
            basename(sourceName, extname(sourceName))
              .replace(/[^\p{L}\p{N}_.-]/gu, '_')
              .replace(/[. ]+$/, '')
              .slice(0, 70) || 'artifact';
        const relative = 'sandbox-artifacts/' + stem + '-' + sha256.slice(0, 16) + extension;
        await mkdir(exportRoot, { recursive: true });
        await writeNew(exportRoot, relative, bytes);
        return {
          success: true,
          path: await workspacePath(exportRoot, relative),
          sandboxPath: path,
          size: bytes.length,
          sha256,
          sandbox: bound.info(),
        };
      },
    }),
  };
}
export async function invokeSandboxTool(
  root: string,
  name: string,
  input: Record<string, unknown>,
  callId: string,
) {
  const tools = await createDockerSandboxTools('work:' + root, root),
    definition = tools[name];
  if (!definition?.execute) throw Error('不存在该沙箱工具');
  const validation = await asSchema(definition.inputSchema).validate?.(input);
  if (validation && !validation.success) throw Error('沙箱参数无效：' + validation.error.message);
  return definition.execute(validation?.success ? validation.value : input, {
    toolCallId: callId,
    messages: [],
    context: undefined,
  });
}
