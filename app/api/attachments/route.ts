import { getStore } from '../../../src/storage/chat-store.ts';
import { isLocalRequest } from '../../../src/storage/local-request.ts';
import { randomUUID } from 'node:crypto';

export const runtime = 'nodejs';
const limit = 25 * 1024 * 1024;
export async function POST(request: Request) {
  if (!isLocalRequest(request)) return new Response('仅允许本机助手上传。', { status: 403 });
  if (Number(request.headers.get('content-length') || 0) > limit + 65536)
    return new Response('单个附件不能超过 25 MB。', { status: 413 });
  try {
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File) || file.size > limit)
      return new Response('请选择不超过 25 MB 的文件。', { status: 400 });
    const store = getStore();
    const bytes = Buffer.from(await file.arrayBuffer());
    const asset = store.db.transaction(() =>
      store.assets.put(bytes, file.type, file.name, { type: 'upload', id: randomUUID() }),
    )();
    return Response.json({
      type: 'file',
      mediaType: asset.mime_type,
      filename: file.name,
      url: `/api/attachments/${asset.id}`,
    });
  } catch {
    return new Response('附件保存失败，请检查文件和磁盘空间。', { status: 500 });
  }
}
