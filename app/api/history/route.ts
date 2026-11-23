import { readHistory, saveHistoryMetadata, validHistory } from '../../../src/storage/chat-store.ts';
import { isLocalRequest } from '../../../src/storage/local-request.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!isLocalRequest(request, true)) return new Response('仅允许本机助手读取。', { status: 403 });
  try {
    return Response.json(await readHistory(), { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return new Response('无法读取 data/chats.json。请查看文件权限或历史格式，原文件未被覆盖。', { status: 500 });
  }
}

export async function PUT(request: Request) {
  if (!isLocalRequest(request)) return new Response('仅允许本机助手保存。', { status: 403 });
  const value: unknown = await request.json().catch(() => null);
  if (!validHistory(value)) return new Response('历史格式无效。', { status: 400 });
  try {
    await saveHistoryMetadata(value);
    return new Response(null, { status: 204 });
  } catch {
    return new Response('无法保存本地历史。请检查 data 目录权限及剩余空间。', { status: 500 });
  }
}
