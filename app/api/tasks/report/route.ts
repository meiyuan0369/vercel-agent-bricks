import { isLocalRequest } from '../../../../src/storage/local-request.ts';
import { workStore } from '../../../../src/tasks/work-store.ts';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  if (!isLocalRequest(request, true)) return new Response('仅允许本机读取', { status: 403 });
  try {
    const s = workStore(),
      task = s.get(new URL(request.url).searchParams.get('id') ?? '');
    return Response.json(
      { task, versions: s.versions(task.id), events: s.events(task.id, 0) },
      {
        headers: {
          'Content-Disposition': `attachment; filename="work-${task.id}.json"`,
          'Cache-Control': 'no-store',
        },
      },
    );
  } catch {
    return new Response('报告不可用', { status: 404 });
  }
}
