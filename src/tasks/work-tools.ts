import { asSchema } from 'ai';
import { readFile, stat } from 'node:fs/promises';
import { webSearchTool } from '../agent/web-search.ts';
import { nativeTools, invokeNative } from './native-tools.ts';
import { writeNew } from '../files/workspace.ts';
import { createDockerSandboxTools, invokeSandboxTool } from '../sandbox/tools.ts';
export async function download(root: string, input: { url: string; path: string }) {
  const url = new URL(input.url);
  if (!['http:', 'https:'].includes(url.protocol)) throw Error('只支持 HTTP(S) 下载');
  const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw Error('下载 HTTP ' + response.status);
  if (!response.body) throw Error('下载没有正文');
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 64 * 1024 * 1024) throw Error('第一版下载工具最大 64 MB');
    chunks.push(chunk);
  }
  return { ...(await writeNew(root, input.path, Buffer.concat(chunks))), sourceUrl: response.url };
}
export async function toolCatalog(root?: string) {
  const tools = {
    ...(await nativeTools()),
    ...(root ? await createDockerSandboxTools('work:' + root, root) : {}),
  };
  return Promise.all(
    Object.entries(tools).map(async ([name, t]) => ({
      name,
      description: t.description,
      inputSchema: await asSchema(t.inputSchema).jsonSchema,
    })),
  );
}
export async function executeAction(
  root: string,
  name: string,
  input: Record<string, unknown>,
  callId: string,
) {
  if (name.startsWith('sandbox')) return invokeSandboxTool(root, name, input, callId);
  if (name === 'downloadFile') {
    if (typeof input.url !== 'string' || typeof input.path !== 'string')
      throw Error('downloadFile 需要 url/path');
    return download(root, { url: input.url, path: input.path });
  }
  if (name === 'writeText') {
    if (typeof input.path !== 'string' || typeof input.text !== 'string')
      throw Error('writeText 需要 path/text');
    return writeNew(root, input.path, Buffer.from(input.text));
  }
  return invokeNative(name, input, callId);
}
export async function executeObservation(
  name: string,
  input: Record<string, unknown>,
  root?: string,
) {
  if (
    [
      'sandboxReadFile',
      'sandboxReadProcessOutput',
      'sandboxProcessStatus',
      'sandboxListProcesses',
    ].includes(name)
  ) {
    if (!root) throw Error('缺少沙箱任务范围');
    return invokeSandboxTool(root, name, input, 'work-sandbox-read');
  }
  if (name === 'webSearch')
    return webSearchTool.execute!(input as { query: string }, {
      toolCallId: 'work-search',
      messages: [],
      context: {},
    });
  if (name === 'readFile') {
    if (typeof input.path !== 'string') throw Error('需要 path');
    const info = await stat(input.path);
    if (info.size > 64 * 1024) throw Error('只读文本最大64KB');
    return { path: input.path, text: await readFile(input.path, 'utf8') };
  }
  if (!['windows_Snapshot', 'windows_Scrape'].includes(name))
    throw Error('观察工具只允许 Snapshot、Scrape、readFile、webSearch');
  const safe = { ...input };
  delete safe.save_path;
  if (name === 'windows_Scrape') safe.use_sampling = false;
  return invokeNative(name, safe, 'work-read');
}
