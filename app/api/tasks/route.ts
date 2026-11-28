import { isLocalRequest } from '../../../src/storage/local-request.ts';
import { workStore } from '../../../src/tasks/work-store.ts';
import {
  ensureWorkflow,
  startWorkTask,
  deliverAction,
  recoverTaskControls,
  requestWorkAction,
  workflowOwner,
  continueWorkTask,
  createWorkTask,
} from '../../../src/tasks/workflow-runtime.ts';
import { routeWorkMessage } from '../../../src/tasks/work-router.ts';
import { connectChatModel } from '../../../src/agent/chat-models.ts';
import { supportedEfforts } from '../../../src/agent/model-routing.ts';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  if (!isLocalRequest(request, true)) return new Response('仅允许本机读取', { status: 403 });
  const s = workStore();
  let engineError: string | undefined;
  try {
    await ensureWorkflow('http://' + request.headers.get('host'));
    await recoverTaskControls();
  } catch (e) {
    engineError = (e as Error).message;
  }
  const sessionId = new URL(request.url).searchParams.get('sessionId');
  const focus = sessionId ? s.focus(sessionId) : undefined;
  return Response.json(
    {
      owner: workflowOwner(),
      activeTaskId: focus,
      routing: sessionId ? s.routing(sessionId) : [],
      tasks: s
        .list()
        .filter((t) => !sessionId || t.sessionId === sessionId)
        .sort((a, b) => Number(b.id === focus) - Number(a.id === focus))
        .map((t) => ({
          ...t,
          canControl: t.owner === workflowOwner(),
          events: s.events(t.id, 0),
          versions: s.versions(t.id),
        })),
      engineError,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
export async function POST(request: Request) {
  if (!isLocalRequest(request)) return new Response('仅允许本机操作', { status: 403 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body.action !== 'string' || typeof body.id !== 'string')
    return new Response('无效操作', { status: 400 });
  try {
    await ensureWorkflow('http://' + request.headers.get('host'));
    const s = workStore();
    if (body.action === 'route') {
      if (
        typeof body.text !== 'string' ||
        typeof body.sessionId !== 'string' ||
        typeof body.model !== 'string' ||
        (body.targetId !== undefined && typeof body.targetId !== 'string')
      )
        throw Error('缺少消息、模型或会话');
      const connection = connectChatModel(body.model);
      if (body.effort !== undefined && !supportedEfforts(connection).includes(body.effort))
        throw Error('推理强度不支持');
      return Response.json(
        await routeWorkMessage({
          sessionId: body.sessionId,
          messageId: body.id,
          text: body.text,
          model: body.model,
          effort: body.effort,
          targetId: body.targetId,
        }),
        { status: 202 },
      );
    }
    if (body.action === 'message') {
      if (typeof body.text !== 'string' || typeof body.messageId !== 'string')
        throw Error('缺少消息');
      if (body.model) {
        const c = connectChatModel(body.model);
        if (body.effort !== undefined && !supportedEfforts(c).includes(body.effort))
          throw Error('推理强度不支持');
      }
      return Response.json(
        await continueWorkTask(body.id, body.text, body.messageId, body.model, body.effort),
        { status: 202 },
      );
    }
    if (body.action === 'create') {
      if (
        typeof body.goal !== 'string' ||
        !body.goal.trim() ||
        body.goal.length > 12000 ||
        typeof body.model !== 'string' ||
        typeof body.sessionId !== 'string'
      )
        throw Error('需要目标、模型和会话 ID');
      const connection = connectChatModel(body.model);
      if (body.effort !== undefined && !supportedEfforts(connection).includes(body.effort))
        throw Error('推理强度不支持');
      const task = createWorkTask({
        id: body.id,
        owner: workflowOwner(),
        sessionId: body.sessionId,
        model: body.model,
        effort: body.effort,
        goal: body.goal.trim(),
        approvalMode: ['auto', 'initial', 'manual'].includes(body.approvalMode)
          ? body.approvalMode
          : undefined,
      });
      return Response.json(await startWorkTask(task.id), { status: 202 });
    }
    if (!['approve', 'pause', 'resume', 'retry', 'cancel'].includes(body.action))
      throw Error('无效控制操作');
    const task = requestWorkAction(
      body.id,
      body.action,
      body.planVersion,
      typeof body.note === 'string' ? body.note : undefined,
    );
    let deliveryPending = false;
    if (task.pendingAction)
      try {
        await deliverAction(body.id);
      } catch {
        deliveryPending = true;
      }
    return Response.json({ ...s.get(body.id), deliveryPending }, { status: 202 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 409 });
  }
}
