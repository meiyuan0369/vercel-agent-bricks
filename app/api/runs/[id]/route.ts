import { getStore } from '../../../../src/storage/chat-store.ts';
import { isLocalRequest } from '../../../../src/storage/local-request.ts';
import { jsonlResponse } from '../../../../src/storage/export-response.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isLocalRequest(request, true)) return new Response('仅允许本机助手读取。', { status: 403 });
  const { id } = await context.params;
  if (!/^[\w-]{1,100}$/.test(id)) return new Response('无效运行 ID。', { status: 400 });
  const store = getStore();
  if (!store.db.prepare('SELECT 1 FROM runs WHERE id=?').get(id))
    return new Response('运行不存在。', { status: 404 });
  const lines = store.db.transaction(() => [
    ...store.runExport(id, new URL(request.url).searchParams.get('inline') === '1'),
  ])();
  return jsonlResponse(lines, `${id}.jsonl`);
}
