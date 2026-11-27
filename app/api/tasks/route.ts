import {isLocalRequest} from '../../../src/storage/local-request.ts';
import {workStore} from '../../../src/tasks/work-store.ts';
import {terminal} from '../../../src/tasks/work-types.ts';
import {ensureWorkflow,startWorkTask,deliverAction,recoverTaskControls,requestWorkAction,workflowOwner,continueWorkTask} from '../../../src/tasks/workflow-runtime.ts';
import {connectChatModel} from '../../chat-models.ts';
import {supportedEfforts} from '../../../src/agent/model-routing.ts';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(request:Request){
  if(!isLocalRequest(request,true))return new Response('仅允许本机读取',{status:403});
  const s=workStore();let engineError:string|undefined;
  try{await ensureWorkflow('http://'+request.headers.get('host'));await recoverTaskControls();}catch(e){engineError=(e as Error).message;}
  const sessionId=new URL(request.url).searchParams.get('sessionId');
  return Response.json({owner:workflowOwner(),tasks:s.list().filter(t=>!sessionId||t.sessionId===sessionId).map(t=>({...t,canControl:t.owner===workflowOwner(),events:s.events(t.id,0),versions:s.versions(t.id)})),engineError},{headers:{'Cache-Control':'no-store'}});
}
export async function POST(request:Request){
  if(!isLocalRequest(request))return new Response('仅允许本机操作',{status:403});
  const body=await request.json().catch(()=>null);if(!body||typeof body.action!=='string'||typeof body.id!=='string')return new Response('无效操作',{status:400});
  try{
    await ensureWorkflow('http://'+request.headers.get('host'));const s=workStore();
    if(body.action==='message'){
      if(typeof body.text!=='string'||typeof body.messageId!=='string')throw Error('缺少消息');
      if(body.model){const c=connectChatModel(body.model);if(body.effort!==undefined&&!supportedEfforts(c).includes(body.effort))throw Error('推理强度不支持');}
      return Response.json(await continueWorkTask(body.id,body.text,body.messageId,body.model,body.effort),{status:202});
    }
    if(body.action==='create'){
      if(typeof body.goal!=='string'||!body.goal.trim()||body.goal.length>12000||typeof body.model!=='string'||typeof body.sessionId!=='string')throw Error('需要目标、模型和会话 ID');
      const connection=connectChatModel(body.model);if(body.effort!==undefined&&!supportedEfforts(connection).includes(body.effort))throw Error('推理强度不支持');
      const task=s.store.db.transaction(()=>{
        const active=s.list().find(t=>!terminal(t.state)&&t.id!==body.id);if(active)throw Error('请先完成或取消现有工作任务，避免多个任务争用桌面');
        if(s.store.history().sessions.find(t=>t.id===body.sessionId)?.running)throw Error('请等待当前聊天结束后再创建工作任务');
        const previous=s.list().find(t=>t.sessionId===body.sessionId&&t.id!==body.id);if(previous)throw Error('此对话已有工作任务，请发送补充消息或重试原任务');
        const task=s.create({id:body.id,owner:workflowOwner(),sessionId:body.sessionId,model:body.model,effort:body.effort,goal:body.goal.trim(),approvalMode:['auto','initial','manual'].includes(body.approvalMode)?body.approvalMode:undefined});
        s.store.messages(task.sessionId,task.model,[{id:'work-request-'+task.id,role:'user',parts:[{type:'text',text:task.goal}]}]);return task;
      }).immediate();
      return Response.json(await startWorkTask(task.id),{status:202});
    }
    if(!['approve','pause','resume','retry','cancel'].includes(body.action))throw Error('无效控制操作');
    const task=requestWorkAction(body.id,body.action,body.planVersion,typeof body.note==='string'?body.note:undefined);let deliveryPending=false;
    if(task.pendingAction)try{await deliverAction(body.id);}catch{deliveryPending=true;}
    return Response.json({...s.get(body.id),deliveryPending},{status:202});
  }catch(e){return Response.json({error:(e as Error).message},{status:409});}
}
