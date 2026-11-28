import { getStore } from '../../../../src/storage/chat-store.ts';
import { isLocalRequest } from '../../../../src/storage/local-request.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isLocalRequest(request, true)) return new Response('仅允许本机助手读取。', { status: 403 });
  const { id } = await context.params;
  const store = getStore();
  if (!store.assets.get(id)) return new Response('附件不存在。', { status: 404 });
  try {
    const { asset, bytes } = store.assets.bytes(id);
    const inline =
      /^(image\/(png|jpeg|gif|webp))$/.test(asset.mime_type) &&
      !new URL(request.url).searchParams.has('download');
    return new Response(new Uint8Array(bytes), {
      headers: {
        'Content-Type': asset.mime_type,
        'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="attachment"; filename*=UTF-8''${encodeURIComponent(asset.filename).replace(/'/g, '%27')}`,
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return new Response('附件缺失或内容校验失败，请检查备份。', { status: 500 });
  }
}
