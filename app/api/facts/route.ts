import { getStore } from '../../../src/storage/chat-store.ts';
import { FactMemory } from '../../../src/storage/fact-memory.ts';
import { isLocalRequest } from '../../../src/storage/local-request.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!isLocalRequest(request, true)) return new Response('仅允许本机助手读取。', { status: 403 });
  const url = new URL(request.url),
    namespace = url.searchParams.get('namespace');
  if (namespace && namespace !== 'profile' && namespace !== 'test')
    return new Response('无效记忆空间。', { status: 400 });
  try {
    const memory = new FactMemory(getStore());
    const all = memory.list({
      namespace: namespace === 'profile' || namespace === 'test' ? namespace : undefined,
      key: url.searchParams.get('key'),
      scope: url.searchParams.get('scope'),
      includeHistory: true,
    });
    const facts = all.slice(0, 500),
      ids = new Set(facts.map((f) => f.id));
    const events = (memory.events() as { fact_id: number }[]).filter((e) => ids.has(e.fact_id));
    return Response.json(
      { facts, events, truncated: all.length > 500 },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return new Response('无法读取本地事实版本，请查看后台日志。', { status: 500 });
  }
}
