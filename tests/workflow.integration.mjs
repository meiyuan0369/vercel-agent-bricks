import {createServer} from 'node:http';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtemp,mkdir,rm,readFile,stat,writeFile} from 'node:fs/promises';
import {resolve,dirname,basename,join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {RolloutStore} from '../src/storage/chat-store.ts';
import {WorkStore} from '../src/tasks/work-store.ts';
const project=resolve(import.meta.dirname,'..'),root=join(project,'data');await mkdir(root,{recursive:true});const dir=await mkdtemp(join(root,'dynamic-work-test-'));
const issued=new Map(),networkFailures=new Map(),longRunChecks=new Map(); const wait=ms=>new Promise(r=>setTimeout(r,ms));let calls=0,downloadCount=0,child,origin='',log='',baseURL='';
const mock=createServer(async(req,res)=>{
  if(req.url==='/fixture.txt'){downloadCount++;res.end('durable download fixture\n');return;}
  let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);calls++;
  const receipts=body.messages.filter(m=>m.role==='tool').map(m=>m.tool_call_id);assert.equal(new Set(receipts).size,receipts.length,'Persisted context duplicated tool receipts');
  const system=body.messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');const workspace=system.match(/本任务工作目录：([^\n]+)/)?.[1];assert.ok(workspace);
  const state=JSON.parse(system.split('当前任务状态与恢复观测（以此为准）：').at(-1));
  if(system.includes('network-retry-fixture')&&state.planVersion>0&&(networkFailures.get(workspace)??0)<2){networkFailures.set(workspace,(networkFailures.get(workspace)??0)+1);res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({error:{message:'Fixture temporary network failure'}}));return;}
  let name,input;
  if(!state.planVersion){name='updatePlan';input={expectedVersion:0,goal:'下载并生成说明',reason:'两个有依赖的子任务，文件分别验收',steps:[{id:'download',title:'下载测试文档',allowedTools:['downloadFile'],dependsOn:[],preconditions:[],acceptance:[{kind:'file',path:join(workspace,'download.txt'),type:'file',minBytes:5,contains:'durable download fixture'}]},{id:'report',title:'写入使用说明',allowedTools:['writeText'],dependsOn:['download'],preconditions:[{kind:'file',path:join(workspace,'download.txt'),type:'file',contains:'durable download fixture'}],acceptance:[{kind:'file',path:join(workspace,'report.md'),type:'file',contains:'验证通过'}]}]};}
  // Exercise the real durable loop beyond both the SDK's 20-step default and
  // the application's former 40-step cap, without paid model requests.
  else if(system.includes('long-run-fixture')&&(longRunChecks.get(workspace)??0)<41){longRunChecks.set(workspace,(longRunChecks.get(workspace)??0)+1);name='getPlan';input={};}
  else if(state.userFeedback==='change-acceptance'&&state.planVersion===1){name='updatePlan';input={expectedVersion:1,goal:state.plan.goal,reason:'用户要求修订说明，生成第二版并重新确认',steps:state.plan.steps.map(({status,checks,...s})=>s)};}
  else if((state.requirementsVersion??0)>(state.plannedForRevision??0)){
    const steps=state.plan.steps.map(({status,checks,...s})=>s);
    if(state.userFeedback?.includes('extra-fixture')&&!steps.some(s=>s.id==='extra'))steps.push({id:'extra',title:'按补充要求生成附加文件',allowedTools:['writeText'],dependsOn:['report'],preconditions:[],acceptance:[{kind:'file',path:join(workspace,'extra.txt'),type:'file',contains:'新增成功'}]});
    name='updatePlan';input={expectedVersion:state.planVersion,goal:state.plan.goal,reason:'纳入用户的最新补充，保留未变的验收',steps};
  }
  else {
    const pending=state.plan.steps.find(s=>s.status!=='verified');
    if(!pending){name='completeTask';input={summary:'下载和说明均已通过独立文件验收。'};}
    else if(body.messages.some(m=>m.role==='tool'&&issued.get(m.tool_call_id)?.name==='performAction'&&issued.get(m.tool_call_id)?.input?.subtaskId===pending.id&&m.content.includes('"outcome":"returned"'))){name='verifySubtask';input={subtaskId:pending.id};}
    else {name='performAction';input={subtaskId:pending.id,toolName:pending.id==='download'?'downloadFile':'writeText',input:pending.id==='download'?{url:baseURL+'/fixture.txt',path:'download.txt'}:pending.id==='extra'?{path:'extra.txt',text:'新增成功'}:{path:'report.md',text:'# 验证通过\n'}};}
  }
  await wait(name==='performAction'&&input.subtaskId==='report'?3000:150);
  issued.set('call-'+calls,{name,input});res.setHeader('Content-Type','application/json');res.end(JSON.stringify({id:'fixture-'+calls,object:'chat.completion',created:1,model:'fixture',choices:[{index:0,message:{role:'assistant',content:null,tool_calls:[{id:'call-'+calls,type:'function',function:{name,arguments:JSON.stringify(input)}}]},finish_reason:'tool_calls'}],usage:{prompt_tokens:30,completion_tokens:10,total_tokens:40}}));
});
await new Promise(r=>mock.listen(0,'127.0.0.1',r));baseURL='http://127.0.0.1:'+mock.address().port;
async function boot(){
  const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));origin='http://127.0.0.1:'+port;
  child=spawn(process.execPath,['node_modules/next/dist/bin/next',process.env.SMOKE_DEV==='1'?'dev':'start','--hostname','127.0.0.1','--port',String(port)],{cwd:project,windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,DESKTOP_RUNTIME:process.env.SMOKE_DEV==='1'?'0':'1',NEXT_TEST_DIST:process.env.SMOKE_DEV==='1'?'1':'0',AGENT_DATA_DIRECTORY:dir,WORKFLOW_LOCAL_BASE_URL:process.env.WORKFLOW_OMIT_BASE_URL==='1'?undefined:origin,NEXT_TELEMETRY_DISABLED:'1',LLM_BASE_URL:baseURL+'/v1',LLM_MODEL:'fixture',LLM_API_KEY:'fixture-not-secret',HTTPS_PROXY:'',RELAY_HTTPS_PROXY:''}});
  child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
  for(let i=0;i<160;i++){try{if((await fetch(origin)).ok)return;}catch{}if(child.exitCode!==null)throw Error(log);await wait(250);}throw Error(log);
}
async function stop(){if(child?.pid&&child.exitCode===null){const ended=new Promise(r=>child.once('exit',r));try{execFileSync('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});}catch{}await ended;}await wait(200);}
async function api(body){const response=await fetch(origin+'/api/tasks',{method:body?'POST':'GET',headers:{Origin:origin,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});const result=await response.json();if(result.engineError)throw Error(result.engineError);return {status:response.status,body:result};}
async function until(id,predicate){let last;for(let i=0;i<360;i++){const r=await api();last=r.body.tasks.find(t=>t.id===id);if(last&&predicate(last))return last;if(last?.state==='failed')throw Error(last.error+'\n'+log.slice(-8000));await wait(150);}throw Error(JSON.stringify({state:last?.state,error:last?.error,calls:last?.modelCalls,steps:last?.plan?.steps.map(s=>s.status)})+'\n'+log.slice(-10000));}
try{
  await boot();const id=randomUUID(),sessionId=randomUUID();const created=await api({action:'create',id,sessionId,model:'default/relay/fixture',approvalMode:'manual',goal:'下载本地测试文档，然后写入使用说明；逐步验收。'});assert.equal(created.status,202,JSON.stringify(created));
  const planned=await until(id,t=>t.state==='awaiting_confirmation');assert.equal(planned.plan.steps.length,2);assert.equal(calls,1);assert.equal(downloadCount,0);
  assert.equal((await api({action:'approve',id,planVersion:99})).status,409);
  await stop();await boot();const restored=await until(id,t=>t.state==='awaiting_confirmation');assert.equal(restored.runId,planned.runId);assert.equal(calls,1);
  await api({action:'approve',id,planVersion:1});await until(id,t=>t.plan.steps[0].status==='verified');await api({action:'pause',id});
  const paused=await until(id,t=>t.state==='paused');assert.equal(paused.plan.steps[0].status,'verified');assert.equal(paused.plan.steps[1].status,'pending');
  const path=join(paused.workspace,'download.txt'),mtime=(await stat(path)).mtimeMs;const pausedCalls=calls;
  await stop();await boot();const pausedAgain=await until(id,t=>t.state==='paused');assert.equal(pausedAgain.runId,planned.runId);assert.equal(calls,pausedCalls);
  await api({action:'resume',id});const completed=await until(id,t=>t.state==='completed');assert.equal(completed.runId,planned.runId);assert.equal(completed.plan.steps.filter(s=>s.status==='verified').length,2);assert.equal(downloadCount,1);assert.equal((await stat(path)).mtimeMs,mtime);assert.ok(completed.events.filter(e=>e.event==='fresh-observation').length>=2);
  assert.ok((await readFile(join(completed.workspace,'report.md'),'utf8')).includes('验证通过'));
  const report=await fetch(origin+'/api/tasks/report?id='+id,{headers:{Origin:origin}});assert.equal(report.status,200);const audit=await report.json();assert.equal(audit.versions.length,1);
  const denied=await fetch(origin+'/api/tasks/report?id='+id,{headers:{Origin:'https://example.com'}});assert.equal(denied.status,403);
  const revisedId=randomUUID();await api({action:'create',id:revisedId,sessionId:randomUUID(),model:'default/relay/fixture',approvalMode:'manual',goal:'规划可修订任务'});await until(revisedId,t=>t.state==='awaiting_confirmation');
  const beforeRevisionDownloads=downloadCount;await api({action:'approve',id:revisedId,planVersion:1,note:'change-acceptance'});const revised=await until(revisedId,t=>t.state==='awaiting_confirmation'&&t.planVersion===2);
  assert.equal(revised.approvedVersion,1);assert.equal(revised.versions.length,2);assert.equal(downloadCount,beforeRevisionDownloads);assert.equal((await api({action:'approve',id:revisedId,planVersion:1})).status,409);
  await api({action:'approve',id:revisedId,planVersion:2});await until(revisedId,t=>t.state==='completed');
  const crashId=randomUUID();await api({action:'create',id:crashId,sessionId:randomUUID(),model:'default/relay/fixture',approvalMode:'manual',goal:'模拟确认后后台突然退出'});const crash=await until(crashId,t=>t.state==='awaiting_confirmation');
  const approving=api({action:'approve',id:crashId,planVersion:1}).catch(()=>{});await wait(30);await stop();await approving;await boot();const recovered=await until(crashId,t=>t.state==='completed');assert.equal(recovered.runId,crash.runId);assert.equal(downloadCount,3);
  const networkId=randomUUID(),networkSession=randomUUID();await api({action:'create',id:networkId,sessionId:networkSession,model:'default/relay/fixture',goal:'network-retry-fixture：下载并生成报告'});
  const interrupted=await until(networkId,t=>t.state==='blocked'&&t.waitingToken);assert.equal(interrupted.stopReason,'model-error');assert.equal(interrupted.approvedVersion,1);
  const messageId=randomUUID();const retryBody={action:'message',id:networkId,messageId,text:'网络已经修复，现在重试以上任务'};assert.equal((await api(retryBody)).status,202);assert.equal((await api(retryBody)).status,202);
  await until(networkId,t=>t.plan.steps[0].status==='verified');assert.equal((await api({action:'message',id:networkId,messageId:randomUUID(),text:'extra-fixture：请另外生成一个写有新增成功的文件'})).status,202);
  const continued=await until(networkId,t=>t.state==='completed');assert.equal(continued.runId,interrupted.runId);assert.equal(continued.plan.steps.length,3);assert.equal(continued.plan.steps.filter(s=>s.status==='verified').length,3);assert.equal(downloadCount,4);
  assert.equal(continued.events.filter(e=>e.event==='user-message'&&JSON.parse(e.body_json).messageId===messageId).length,1);
  const oldWorkspace=continued.workspace,oldMtime=(await stat(join(oldWorkspace,'download.txt'))).mtimeMs;
  await api({action:'message',id:networkId,messageId:randomUUID(),text:'完成后请再检查一次 extra-fixture',model:'default/relay/fixture'});const followup=await until(networkId,t=>t.state==='completed'&&t.execution===1);assert.equal(followup.id,networkId);assert.equal(followup.workspace,oldWorkspace);assert.notEqual(followup.runId,continued.runId);assert.equal(downloadCount,4);assert.equal((await stat(join(oldWorkspace,'download.txt'))).mtimeMs,oldMtime);
  const scoped=await fetch(origin+'/api/tasks?sessionId='+networkSession,{headers:{Origin:origin}}).then(r=>r.json());assert.equal(scoped.tasks.length,1);
  const fixtureDB=new Database(join(dir,'rollouts.sqlite'));const legacy=JSON.parse(fixtureDB.prepare('SELECT body_json FROM work_tasks WHERE id=?').get(networkId).body_json);legacy.state='failed';legacy.error='Legacy fatal network error';fixtureDB.prepare('UPDATE work_tasks SET body_json=? WHERE id=?').run(JSON.stringify(legacy),networkId);fixtureDB.close();
  assert.equal((await api({action:'message',id:networkId,messageId:randomUUID(),text:'重试当前任务'})).status,202);const legacyRetried=await until(networkId,t=>t.state==='completed'&&t.execution===2);assert.equal(legacyRetried.workspace,oldWorkspace);assert.equal(legacyRetried.attempts.at(-1).state,'failed');assert.equal(downloadCount,4);
  const noop=await api({action:'message',id:networkId,messageId:randomUUID(),text:'取消任务'});assert.equal(noop.status,202);assert.equal(noop.body.state,'completed');assert.equal(noop.body.execution,2);
  const exported=await fetch(origin+'/api/history/export?sessionId='+networkSession,{headers:{Origin:origin}}).then(r=>r.text());assert.ok(exported.includes('work-plan-version'));assert.ok(exported.includes('work-event'));
  // Genuine legacy shape: approved plan, terminal failed run, no work_context
  // and none of the new execution/requirements fields.
  const oldStore=new RolloutStore(dir),oldTasks=new WorkStore(oldStore),oldId=randomUUID(),oldSession=randomUUID();
  const old=oldTasks.create({id:oldId,sessionId:oldSession,owner:process.env.SMOKE_DEV==='1'?'web':'desktop',model:'default/relay/fixture',goal:'先生成计划，等我确认后下载测试资料',approvalMode:'initial'});
  oldStore.messages(oldSession,old.model,[{id:'legacy-user',role:'user',parts:[{type:'text',text:old.goal}]}]);
  const planCopy=JSON.parse(JSON.stringify(planned.plan));planCopy.steps=planCopy.steps.map(({status,checks,...s})=>JSON.parse(JSON.stringify(s).replaceAll(planned.workspace.replaceAll('\\','\\\\'),old.workspace.replaceAll('\\','\\\\'))));
  oldTasks.setPlan(oldId,planCopy,0);oldTasks.update(oldId,'legacy-fixture',t=>{t.state='failed';t.approvedVersion=1;t.runId=planned.runId;t.error='Old network failure';delete t.execution;delete t.requirementsVersion;delete t.plannedForRevision;delete t.approvalMode;});oldStore.close();
  assert.equal((await api({action:'message',id:oldId,messageId:randomUUID(),text:'网络已经解决，请重试原任务'})).status,202);const oldRetried=await until(oldId,t=>t.state==='completed');assert.equal(oldRetried.id,oldId);assert.equal(oldRetried.workspace,old.workspace);assert.equal(downloadCount,5);
  const longId=randomUUID();await api({action:'create',id:longId,sessionId:randomUUID(),model:'default/relay/fixture',goal:'long-run-fixture：超过40次调用后仍正常执行和验收'});
  const longTask=await until(longId,t=>t.state==='completed');assert.ok(longTask.modelCalls>40);assert.equal(longTask.execution,0);assert.equal(longTask.plan.steps.filter(s=>s.status==='verified').length,2);assert.ok(!longTask.events.some(e=>e.event==='agent-paused'&&e.body_json.includes('step-limit')));
  console.log(JSON.stringify({passed:true,checks:['durable WorkflowAgent','explicit initial/manual approval','pause and full restart','no duplicate download','version/acceptance guards','model API failure resumes same run through message','live requirement update auto-replans','completed task follow-up keeps task/workspace','legacy failed task retried in same conversation','deduplicated user messages and model receipts','complete work JSONL export','over 40 model calls in one durable execution'],longRunModelCalls:longTask.modelCalls,modelCalls:calls,downloadCount}));
  if(process.env.WORKFLOW_UI==='1'){
    await wait(500);const seed=new RolloutStore(dir),seedTasks=new WorkStore(seed);seedTasks.update(oldId,'agent-failed',t=>{t.state='failed';t.error='Legacy UI retry fixture';},{message:'Legacy UI retry fixture'});
    await wait(25);const sibling=seedTasks.create({id:randomUUID(),sessionId:oldSession,owner:process.env.SMOKE_DEV==='1'?'web':'desktop',model:'default/relay/fixture',goal:'同一旧对话中后来完成的另一条任务'});seedTasks.update(sibling.id,'task-verified',t=>{t.state='completed';t.answer='历史任务已完成';},{summary:'历史任务已完成'});seed.messages(oldSession,sibling.model,[{id:'legacy-sibling-user',role:'user',parts:[{type:'text',text:sibling.goal}]}]);seed.close();
    const ui=spawn(join(project,'node_modules/electron/dist/electron.exe'),['tests/workflow-ui.cjs'],{cwd:project,windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,WORK_UI_ORIGIN:origin,WORK_UI_PROFILE:join(dir,'electron'),WORK_UI_RESULT:join(dir,'ui.json'),WORK_UI_LEGACY_TASK:oldId}});let out='';ui.stdout.on('data',b=>out+=b);ui.stderr.on('data',b=>out+=b);const code=await new Promise(r=>ui.on('exit',r));assert.equal(code,0,out);console.log(await readFile(join(dir,'ui.json'),'utf8'));
  }
}catch(error){await writeFile(join(project,'data','dynamic-work-test-error.log'),log);throw error;}finally{await stop();await new Promise(r=>mock.close(r));if(dirname(dir)!==root||!basename(dir).startsWith('dynamic-work-test-'))throw Error('Unsafe cleanup');await rm(dir,{recursive:true,force:true,maxRetries:40,retryDelay:150});}




