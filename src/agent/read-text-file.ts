import { open, realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { jsonSchema, tool } from 'ai';

const maxFileBytes = 64 * 1024;

function checkedRelativePath(projectRoot: string, absolutePath: string): string {
  const path = relative(projectRoot, absolutePath);
  if (!path || path === '..' || path.startsWith(`..${sep}`) || isAbsolute(path)) {
    throw new Error('请选择当前项目目录内的文件。');
  }

  const protectedPath = path.split(sep).some((part) => {
    const name = part.toLowerCase().replace(/[ .]+$/, '');
    return (
      name === '.git' ||
      name === '.weixin' ||
      name === '.env' ||
      name.startsWith('.env.') ||
      (process.platform === 'win32' && name.includes(':'))
    );
  });
  if (protectedPath) {
    throw new Error('此路径不在文本读取范围内。');
  }

  return path;
}

export function createReadTextFileTool(projectDirectory: string) {
  return tool({
    description:
      '读取本机当前项目内的 UTF-8 文本文件。支持相对于项目目录的路径和指向项目内文件的绝对路径。',
    inputSchema: jsonSchema<{ filePath: string }>(
      {
        type: 'object',
        properties: { filePath: { type: 'string', description: '要读取的单个文件路径' } },
        required: ['filePath'],
        additionalProperties: false,
      },
      {
        validate(value) {
          if (
            typeof value !== 'object' ||
            value === null ||
            !('filePath' in value) ||
            typeof value.filePath !== 'string' ||
            !value.filePath.trim() ||
            value.filePath.includes('\0') ||
            Object.keys(value).length !== 1
          ) {
            return { success: false, error: new Error('请输入一个有效的文件路径 filePath。') };
          }

          return { success: true, value: { filePath: value.filePath } };
        },
      },
    ),
    execute: async ({ filePath }) => {
      const projectRoot = await realpath(projectDirectory);
      const requestedPath = resolve(projectRoot, filePath);
      checkedRelativePath(projectRoot, requestedPath);

      // 再检查解析后的真实路径，避免符号链接或目录联接跳出项目。
      const actualPath = await realpath(requestedPath);
      const path = checkedRelativePath(projectRoot, actualPath);
      const file = await open(actualPath, 'r');

      try {
        if (!(await file.stat()).isFile()) {
          throw new Error('请选择一个普通文本文件。');
        }

        const buffer = Buffer.alloc(maxFileBytes + 1);
        let length = 0;
        while (length < buffer.length) {
          const { bytesRead } = await file.read(buffer, length, buffer.length - length, null);
          if (bytesRead === 0) break;
          length += bytesRead;
        }
        if (length > maxFileBytes) {
          throw new Error('文件超过 64 KiB，请选择更小的文本文件。');
        }

        const content = new TextDecoder('utf-8', { fatal: true }).decode(
          buffer.subarray(0, length),
        );
        if (content.includes('\0')) {
          throw new Error('文件包含二进制数据，请选择 UTF-8 文本文件。');
        }
        return { path, content };
      } finally {
        await file.close();
      }
    },
  });
}
