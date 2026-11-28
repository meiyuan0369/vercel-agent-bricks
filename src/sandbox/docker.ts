import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve,posix} from 'node:path';
import {readFile} from 'node:fs/promises';
import type {Sandbox,CommandResult} from 'bash-tool';

export const SANDBOX_IMAGE='local-agent-code-sandbox:1';
export const MAX_FILE_BYTES=2*1024*1024;
const OWNER='local-agent.code-sandbox';
const POLICY='docker-offline-v1';
const project=createHash('sha256').update(resolve(process.cwd()).toLowerCase()).digest('hex').slice(0,12);
const state=globalThis as typeof globalThis&{dockerSandboxLocks?:Map<string,Promise<unknown>>};
const errorText=(e:unknown)=>e instanceof Error?e.message:String(e);
export function sandboxPath(path:string){
  if(!path||path.includes('\0')||path.includes('\\')||/^[a-z]:/i.test(path))throw Error('沙箱路径必须是 /workspace 内的 Linux 路径');
  const result=posix.resolve('/workspace',path);if(!result.startsWith('/workspace/'))throw Error('沙箱文件路径必须位于 /workspace 内');return result;
}
export function sandboxIdentity(scope:string){
  if(!scope||scope.length>200)throw Error('无效沙箱作用域');
  return {project,scope:createHash('sha256').update(scope).digest('hex'),name:'agent-sbx-'+project+'-'+createHash('sha256').update(scope).digest('hex').slice(0,16)};
}
export type DockerResult={stdout:string;stderr:string;exitCode:number;truncated:boolean};
// Never run a host shell. Only the fixed Docker executable receives arguments;
// model commands are a bash argument INSIDE the restricted container.
export async function docker(args:string[],options:{input?:string;timeoutMs?:number;signal?:AbortSignal;maxBytes?:number}={}):Promise<DockerResult>{
  const max=options.maxBytes??96*1024;
  return new Promise((res,rej)=>{
    options.signal?.throwIfAborted();
    const child=spawn('docker',args,{shell:false,windowsHide:true,stdio:['pipe','pipe','pipe']});
    let settled=false;const buffers={stdout:{head:Buffer.alloc(0),tail:Buffer.alloc(0),bytes:0},stderr:{head:Buffer.alloc(0),tail:Buffer.alloc(0),bytes:0}};
    const capture=(stream:'stdout'|'stderr',chunk:Buffer)=>{const b=buffers[stream];b.bytes+=chunk.length;if(b.head.length<max){const take=Math.min(max-b.head.length,chunk.length);b.head=Buffer.concat([b.head,chunk.subarray(0,take)]);}b.tail=Buffer.concat([b.tail,chunk]).subarray(-Math.min(max,8192));};
    const abort=()=>{child.kill();finish(options.signal?.reason??Error('Docker 调用已取消'));};
    const timer=setTimeout(()=>{child.kill();finish(Error('Docker 调用超时'));},options.timeoutMs??15000);
    function finish(error?:unknown,exitCode?:number){if(settled)return;settled=true;clearTimeout(timer);options.signal?.removeEventListener('abort',abort);if(error){rej(error);return;}
      const value=(b:typeof buffers.stdout)=>b.bytes<=max?b.head.toString('utf8'):b.head.toString('utf8')+'\n[输出超过上限，已截断]\n'+b.tail.toString('utf8');
      res({stdout:value(buffers.stdout),stderr:value(buffers.stderr),exitCode:exitCode??1,truncated:buffers.stdout.bytes>max||buffers.stderr.bytes>max});}
    child.stdout.on('data',chunk=>capture('stdout',chunk));child.stderr.on('data',chunk=>capture('stderr',chunk));child.on('error',finish);child.on('close',code=>finish(undefined,code??1));
    child.stdin.on('error',e=>{if((e as NodeJS.ErrnoException).code!=='EPIPE')finish(e);});
    options.signal?.addEventListener('abort',abort,{once:true});if(options.signal?.aborted){abort();return;}child.stdin.end(options.input);
  });
}
async function locked<T>(name:string,run:()=>Promise<T>):Promise<T>{
  const locks=state.dockerSandboxLocks??=new Map(),previous=locks.get(name)??Promise.resolve();
  const pending=previous.catch(()=>{}).then(run);locks.set(name,pending);
  try{return await pending;}finally{if(locks.get(name)===pending)locks.delete(name);}
}
const FILE_HELPER=`import json,sys,base64,pathlib,hashlib
req=json.load(sys.stdin); root=pathlib.Path('/workspace').resolve()
def locate(value):
 p=pathlib.Path(value).resolve()
 if not p.is_relative_to(root) or p==root: raise ValueError('path outside workspace')
 return p
if req['op']=='write':
 for f in req['files']:
  p=locate(f['path']); b=base64.b64decode(f['data'],validate=True)
  if len(b)>${MAX_FILE_BYTES}: raise ValueError('file too large')
  p.parent.mkdir(parents=True,exist_ok=True)
  if p.exists() and not p.is_file(): raise ValueError('destination is not a regular file')
  locate(str(p)).write_bytes(b)
 print(json.dumps({'success':True}))
else:
 p=locate(req['path'])
 if not p.is_file() or p.stat().st_size>${MAX_FILE_BYTES}: raise ValueError('not a bounded regular file')
 b=p.read_bytes()
 if len(b)>${MAX_FILE_BYTES}: raise ValueError('file grew beyond limit')
 print(json.dumps({'data':base64.b64encode(b).decode(),'size':len(b),'sha256':hashlib.sha256(b).hexdigest()}))
`;

export class DockerCodeSandbox implements Sandbox{
  readonly identity:ReturnType<typeof sandboxIdentity>;readonly signal?:AbortSignal;readonly commandTimeoutMs:number;
  constructor(scope:string,signal?:AbortSignal,commandTimeoutMs=Number(process.env.SANDBOX_COMMAND_TIMEOUT_MS)||30000){
    this.identity=sandboxIdentity(scope);this.signal=signal;this.commandTimeoutMs=Math.min(45000,Math.max(1000,commandTimeoutMs));
  }
  private async inspect(){
    const r=await docker(['inspect','--type','container',this.identity.name]);
    if(r.exitCode!==0){if(/No such (object|container)/i.test(r.stderr))return undefined;throw Error('Docker 不可用，请先启动 Docker Desktop。'+r.stderr.slice(0,350));}
    const c=JSON.parse(r.stdout)[0];this.validate(c);return c;
  }
  private validate(c:any){
    const h=c.HostConfig,labels=c.Config?.Labels;
    if(labels?.[OWNER]!==project||labels?.['agent.scope']!==this.identity.scope||labels?.['agent.policy']!==POLICY)throw Error('同名容器不属于当前应用，拒绝复用或删除');
    if(h.Privileged||!h.ReadonlyRootfs||h.NetworkMode!=='none'||c.Config.User!=='10001:10001'||h.Binds?.length||c.Mounts?.some((m:any)=>m.Type!=='tmpfs')||h.PidMode||!(h.CapDrop??[]).includes('ALL')||!(h.SecurityOpt??[]).includes('no-new-privileges:true')||h.Memory!==512*1024*1024||h.MemorySwap!==512*1024*1024||h.NanoCpus!==1_000_000_000||h.PidsLimit!==64||!h.Tmpfs?.['/workspace']||!h.Tmpfs?.['/tmp'])throw Error('已有容器不符合沙箱隔离策略，拒绝执行');
  }
  private async ensure(){
    this.signal?.throwIfAborted();const existing=await this.inspect();if(existing?.State.Running)return;
    if(existing)await this.removeOwned();
    const count=await docker(['ps','--filter','label='+OWNER+'='+project,'--format','{{.ID}}']);if(count.exitCode!==0)throw Error(count.stderr);if(count.stdout.trim().split('\n').filter(Boolean).length>=4)throw Error('当前已有四个运行中的代码沙箱，请用 npm run sandbox:status 查看或停止旧沙箱');
    const image=await docker(['image','inspect','--format','{{.Id}}',SANDBOX_IMAGE]);if(image.exitCode!==0)throw Error('沙箱镜像尚未准备，请先运行 npm run sandbox:setup');
    const id=image.stdout.trim();if(!/^sha256:[a-f0-9]{64}$/.test(id))throw Error('沙箱镜像 ID 无效');
    const created=await docker(['run','--detach','--pull','never','--name',this.identity.name,'--label',OWNER+'='+project,'--label','agent.scope='+this.identity.scope,'--label','agent.policy='+POLICY,'--init','--read-only','--network','none','--user','10001:10001','--cap-drop','ALL','--security-opt','no-new-privileges:true','--memory','512m','--memory-swap','512m','--cpus','1','--pids-limit','64','--tmpfs','/workspace:rw,nosuid,nodev,size=134217728,mode=1777','--tmpfs','/tmp:rw,nosuid,nodev,size=67108864,mode=1777',id,'sleep','1800'],{timeoutMs:20000});
    if(created.exitCode!==0){const concurrent=await this.inspect();if(!concurrent?.State.Running)throw Error('沙箱启动失败：'+created.stderr.slice(0,500));}
    await this.inspect();
  }
  private async removeOwned(){const c=await this.inspect();if(c){const r=await docker(['rm','--force',this.identity.name],{timeoutMs:10000});if(r.exitCode!==0&&!/No such container/i.test(r.stderr))throw Error('未确认沙箱已停止：'+r.stderr);}}
  async stop(){return locked(this.identity.name,()=>this.removeOwned());}
  // RPC clients are short lived. The process owner is a Python broker INSIDE
  // this container, so closing the UI/Node server does not close its stdin.
  async terminalRequest(request:Record<string,unknown>){return locked(this.identity.name,async()=>{
    this.signal?.throwIfAborted();
    if(request.op==='start')await this.ensure();
    const container=await this.inspect();
    const lost={status:'lost',success:false,message:'原终端所在容器已停止或被替换；不能恢复其进程，也不会自动重放命令。'};
    if(!container?.State.Running)return lost;
    const payload={...request};
    if(request.sessionId){
      const match=String(request.sessionId).match(/^([a-f0-9]{64}):([a-f0-9]{64})$/);
      if(!match||match[1]!==container.Id)return lost;
      payload.id=match[2];delete payload.sessionId;
    }
    const source=await readFile(resolve(process.cwd(),'src/sandbox/terminal-broker.py'),'utf8');
    const r=await docker(['exec','--interactive',container.Id,'python','-c',source],{
      input:JSON.stringify({...payload,_source:source}),signal:this.signal,timeoutMs:14000,maxBytes:192*1024,
    });
    // An interrupted RPC is not evidence that a job stopped. Do not remove the
    // container or launch a replacement; list/read will reconcile its state.
    if(r.exitCode!==0||r.truncated)throw Error('终端状态未确认，请先查询会话，勿重放命令：'+r.stderr.slice(0,500));
    const result=JSON.parse(r.stdout);
    const decorate=(job:Record<string,unknown>)=>({...job,...(job.id?{sessionId:container.Id+':'+job.id}:{}),...(job.status==='timed-out'?{timedOut:true}:{}),managedTerminal:true,sandbox:this.info()});
    return Array.isArray(result.sessions)?{sessions:result.sessions.map(decorate),sandbox:this.info()}:decorate(result);
  });}
  info(){return {provider:'local-docker',container:this.identity.name,os:'Linux',workspace:'/workspace',network:'none',hostMounts:false,memoryMB:512,cpus:1,pidsLimit:64,commandTimeoutMs:this.commandTimeoutMs,lifetimeSeconds:1800,ephemeral:true};}
  async executeCommand(command:string):Promise<CommandResult>{
    if(typeof command!=='string'||!command.trim()||command.length>64000)throw Error('沙箱命令为空或超过64KB');
    return locked(this.identity.name,async()=>{await this.ensure();try{
      const r=await docker(['exec','--workdir','/workspace',this.identity.name,'timeout','--signal=TERM','--kill-after=1s',String(this.commandTimeoutMs/1000)+'s','bash','-lc',command],{timeoutMs:this.commandTimeoutMs+5000,signal:this.signal});
      if(r.exitCode===124){await this.removeOwned();r.stderr+='\n沙箱命令超时；容器及其子进程已清理，未导出的临时文件已丢失。';}
      return {stdout:r.stdout,stderr:r.stderr,exitCode:r.exitCode};
    }catch(e){try{await this.removeOwned();}catch(cleanup){throw Error(errorText(e)+'；清理未确认：'+errorText(cleanup));}throw e;}});
  }
  async writeFiles(files:{path:string;content:string|Buffer}[]){
    if(files.length>20)throw Error('单次最多写入20个文件');let total=0;
    const payload=files.map(f=>{const bytes=Buffer.from(f.content);total+=bytes.length;if(bytes.length>MAX_FILE_BYTES||total>4*MAX_FILE_BYTES)throw Error('沙箱文件超过大小上限');return {path:sandboxPath(f.path),data:bytes.toString('base64')};});
    await this.fileCall({op:'write',files:payload});
  }
  async readBytes(path:string):Promise<Buffer>{const r=await this.fileCall({op:'read',path:sandboxPath(path)});const b=Buffer.from(r.data,'base64');if(b.length>MAX_FILE_BYTES||r.size!==b.length||createHash('sha256').update(b).digest('hex')!==r.sha256)throw Error('沙箱文件传输校验失败');return b;}
  async readFile(path:string){return (await this.readBytes(path)).toString('utf8');}
  private async fileCall(payload:unknown){return locked(this.identity.name,async()=>{await this.ensure();let r:DockerResult;try{r=await docker(['exec','--interactive',this.identity.name,'python','-c',FILE_HELPER],{input:JSON.stringify(payload),signal:this.signal,timeoutMs:10000,maxBytes:3*MAX_FILE_BYTES});}catch(error){try{await this.removeOwned();}catch(cleanup){throw Error(errorText(error)+'；清理未确认：'+errorText(cleanup));}throw error;}if(r.exitCode!==0||r.truncated)throw Error('沙箱文件操作失败：'+r.stderr.slice(0,1000));return JSON.parse(r.stdout);});}
}

export async function listProjectSandboxes(){const r=await docker(['ps','--all','--filter','label='+OWNER+'='+project,'--format','{{json .}}']);if(r.exitCode!==0)throw Error(r.stderr);return r.stdout.trim()?r.stdout.trim().split('\n').map(s=>JSON.parse(s)):[];}
export async function stopProjectSandboxes(){
  for(const c of await listProjectSandboxes()){
    const r=await docker(['inspect',c.ID]);if(r.exitCode!==0)continue;const info=JSON.parse(r.stdout)[0];
    if(info.Config?.Labels?.[OWNER]!==project||!/^agent-sbx-[a-f0-9-]+$/.test(info.Name?.slice(1)??''))throw Error('拒绝清理非本项目容器');
    const removed=await docker(['rm','--force',c.ID]);if(removed.exitCode!==0)throw Error(removed.stderr);
  }
}
