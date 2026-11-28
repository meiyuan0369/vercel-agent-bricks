import {asSchema,type ToolSet} from 'ai';
import {readFile,stat,lstat,realpath,mkdir,writeFile,link,unlink} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,relative,isAbsolute,dirname,join} from 'node:path';
import {getWindowsMCPService} from '../agent/windows-mcp-service.ts';
import {webSearchTool} from '../agent/web-search.ts';
import {classifyOutcome} from '../agent/run-guard.ts';
import type {Criterion,Check} from './work-types.ts';
import {browserAddressCommand} from './browser-address.ts';
import {createDockerSandboxTools,invokeSandboxTool} from '../sandbox/tools.ts';

export function textOf(value:unknown):string{
  if(typeof value==='string'){try{const parsed=JSON.parse(value);if(Array.isArray(parsed)||typeof parsed==='string')return textOf(parsed);}catch{}return value;}
  return Array.isArray(value)?value.map(textOf).join('\n'):value&&typeof value==='object'?textOf((value as {text?:unknown;content?:unknown}).text??(value as {content?:unknown}).content):'';
}
export async function releaseDesktop(){try{await invokeNative('windows_ControlStatus',{release:true},'work-release',AbortSignal.timeout(2000));}catch{/* Release failure is not proof that the external operation stopped. */}}
export const digest=(value:Buffer|string)=>createHash('sha256').update(value).digest('hex');
export async function nativeTools():Promise<ToolSet>{return (await getWindowsMCPService()).tools;}
export async function invokeNative(name:string,input:Record<string,unknown>,callId:string,signal=AbortSignal.timeout(60000)){
  const service=await getWindowsMCPService(),definition=service.tools[name];if(!definition?.execute)throw Error('没有此 Windows 工具：'+name);
  const schema=asSchema(definition.inputSchema);const valid=await schema.validate?.(input);if(valid&&!valid.success)throw Error('工具参数无效：'+valid.error.message);
  const takeover=new AbortController(),unsubscribe=service.onTakeover(()=>takeover.abort(Error('USER_CONTROL：用户接管了桌面，当前操作结果需要回查'))),combined=AbortSignal.any([signal,takeover.signal]);
  const run=async()=>{let result:unknown=await definition.execute!(valid?.success?valid.value:input,{toolCallId:callId,messages:[],abortSignal:combined,context:undefined});if(result&&typeof result==='object'&&Symbol.asyncIterator in result){for await(const part of result as AsyncIterable<unknown>)result=part;}return result;};
  let onAbort:(()=>void)|undefined;
  try{return await Promise.race([run(),new Promise<never>((_,reject)=>{onAbort=()=>reject(combined.reason);if(combined.aborted)onAbort();else combined.addEventListener('abort',onAbort,{once:true});})]);}
  finally{if(onAbort)combined.removeEventListener('abort',onAbort);unsubscribe();}
}
export async function freshDesktop(){return invokeNative('windows_Snapshot',{use_vision:false,use_dom:true},'work-observe');}

// Read-only file checks can inspect user-selected files. Mutating helper tools
// are confined to this task's workspace; native tools retain their own policy.
export async function workspacePath(root:string,path:string){
  const target=resolve(root,path),rel=relative(root,target);if(!rel||rel.startsWith('..')||isAbsolute(rel))throw Error('写入路径必须位于本任务工作目录内');
  let current=root;for(const segment of rel.split(/[\\/]/)){current=join(current,segment);try{if((await lstat(current)).isSymbolicLink())throw Error('工作目录不允许链接');}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}}
  const actual=await realpath(root);if(actual!==resolve(root))throw Error('工作目录不能是链接');return target;
}
export async function writeNew(root:string,path:string,bytes:Buffer){
  const target=await workspacePath(root,path);await mkdir(dirname(target),{recursive:true});
  try{const previous=await readFile(target);if(digest(previous)===digest(bytes))return {path:target,sha256:digest(bytes),bytes:bytes.length,reused:true};throw Error('目标已有不同内容，拒绝覆盖');}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
  const temp=join(root,'.'+randomUUID()+'.tmp');const handle=await import('node:fs/promises').then(fs=>fs.open(temp,'wx'));try{await handle.writeFile(bytes);await handle.sync();}finally{await handle.close();}
  try{await link(temp,target);}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST'||digest(await readFile(target))!==digest(bytes))throw error;}finally{await unlink(temp);}
  return {path:target,sha256:digest(bytes),bytes:bytes.length,reused:false};
}
export async function download(root:string,input:{url:string;path:string}){
  const url=new URL(input.url);if(!['http:','https:'].includes(url.protocol))throw Error('只支持 HTTP(S) 下载');
  const response=await fetch(url,{signal:AbortSignal.timeout(60000)});if(!response.ok)throw Error('下载 HTTP '+response.status);if(!response.body)throw Error('下载没有正文');
  const chunks:Uint8Array[]=[];let size=0;for await(const chunk of response.body){size+=chunk.length;if(size>64*1024*1024)throw Error('第一版下载工具最大 64 MB');chunks.push(chunk);}
  return {...await writeNew(root,input.path,Buffer.concat(chunks)),sourceUrl:response.url};
}
export async function checkCriterion(c:Criterion):Promise<Check>{
  const observedAt=new Date().toISOString();try{
    if(c.kind==='file'){
      const info=await stat(c.path),correctType=c.type==='directory'?info.isDirectory():info.isFile();
      let passed=correctType;let sha256:string|undefined,contains:boolean|undefined;
      if(c.minBytes!==undefined)passed&&=info.size>=c.minBytes;
      if(info.isFile()&&info.size<=64*1024*1024){const bytes=await readFile(c.path);sha256=digest(bytes);if(c.sha256)passed&&=sha256===c.sha256.toLowerCase();if(c.contains){contains=bytes.toString('utf8').includes(c.contains);passed&&=contains;}}
      else if(c.sha256||c.contains)return {criterion:c,status:'unknown',observedAt,evidence:'文本/哈希检查仅支持不超过 64 MB 的文件'};
      return {criterion:c,status:passed?'passed':'failed',observedAt,evidence:{path:await realpath(c.path),size:info.size,sha256,contains,type:info.isDirectory()?'directory':'file'}};
    }
    if(c.kind==='window'){
      const prefix=c.focused?'Add-Type -TypeDefinition \'using System;using System.Runtime.InteropServices;public class VerifyForeground{[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();}\'; $workHandle=[VerifyForeground]::GetForegroundWindow().ToInt64(); ':'';
      const result=await invokeNative('windows_PowerShell',{command:prefix+'Get-Process | Where-Object { $_.MainWindowTitle'+(c.focused?' -and $_.MainWindowHandle.ToInt64() -eq $workHandle':'')+' } | Select-Object ProcessName,MainWindowTitle | ConvertTo-Json -Compress',timeout:15},'verify-window');
      if(classifyOutcome(result,false,'windows_PowerShell')!=='returned')return {criterion:c,status:'unknown',observedAt,evidence:result};
      const raw=textOf(result),start=raw.search(/[\[{]/),end=Math.max(raw.lastIndexOf(']'),raw.lastIndexOf('}'));let rows=JSON.parse(raw.slice(start,end+1));if(!Array.isArray(rows))rows=[rows];
      const match=rows.filter((r:{ProcessName:string;MainWindowTitle:string})=>r.MainWindowTitle?.includes(c.titleIncludes)&&(!c.process||r.ProcessName.toLowerCase()===c.process.toLowerCase()));
      return {criterion:c,status:match.length?'passed':'failed',observedAt,evidence:match};
    }
    if(c.mode==='http'){
      const response=await fetch(c.url,{signal:AbortSignal.timeout(20000)});const body=(await response.text()).slice(0,2_000_000);return {criterion:c,status:response.ok&&body.includes(c.textIncludes)?'passed':'failed',observedAt,evidence:{source:'fresh-http',url:response.url,httpStatus:response.status,textPresent:body.includes(c.textIncludes)}};
    }
    const address=async()=>{const output=await invokeNative('windows_PowerShell',{command:browserAddressCommand,timeout:15},'verify-browser-address');const text=textOf(output);return JSON.parse(text.slice(text.indexOf('{'),text.lastIndexOf('}')+1)) as {url:string|null;handle:number;title:string};};
    const before=await address();if(!before.url)return {criterion:c,status:'unknown',observedAt,evidence:{reason:'无法从前台浏览器地址栏读取 URL；不能把请求 URL 或页面内链接当作已打开页面'}};
    const observed=new URL(before.url.startsWith('http')?before.url:'https://'+before.url),expected=new URL(c.url);
    if(observed.origin!==expected.origin||observed.pathname!==expected.pathname||expected.search&&observed.search!==expected.search)return {criterion:c,status:'failed',observedAt,evidence:{observedUrl:observed.href}};
    const body=textOf(await invokeNative('windows_Scrape',{url:c.url,use_dom:true,use_sampling:false},'verify-dom'));
    const after=await address();if(after.handle!==before.handle||after.url!==before.url)return {criterion:c,status:'unknown',observedAt,evidence:'读取 DOM 期间前台窗口或地址改变，需要重新检查'};
    return {criterion:c,status:body.includes(c.textIncludes)?'passed':'failed',observedAt,evidence:{source:'active-tab',observedUrl:observed.href,windowHandle:before.handle,textPresent:body.includes(c.textIncludes),excerpt:body.slice(0,12000)}};
  }catch(error){return {criterion:c,status:(error as NodeJS.ErrnoException).code==='ENOENT'?'failed':'unknown',observedAt,evidence:(error as Error).message};}
}
export async function checkAll(criteria:Criterion[]){const results:Check[]=[];for(const c of criteria)results.push(await checkCriterion(c));return results;}
export async function toolCatalog(root?:string){const tools={...await nativeTools(),...(root?await createDockerSandboxTools('work:'+root,root):{})};return Promise.all(Object.entries(tools).map(async([name,t])=>({name,description:t.description,inputSchema:await asSchema(t.inputSchema).jsonSchema})));}
export async function executeAction(root:string,name:string,input:Record<string,unknown>,callId:string){
  if(name.startsWith('sandbox'))return invokeSandboxTool(root,name,input,callId);
  if(name==='downloadFile'){if(typeof input.url!=='string'||typeof input.path!=='string')throw Error('downloadFile 需要 url/path');return download(root,{url:input.url,path:input.path});}
  if(name==='writeText'){if(typeof input.path!=='string'||typeof input.text!=='string')throw Error('writeText 需要 path/text');return writeNew(root,input.path,Buffer.from(input.text));}
  return invokeNative(name,input,callId);
}
export async function executeObservation(name:string,input:Record<string,unknown>,root?:string){
  if(['sandboxReadFile','sandboxReadProcessOutput','sandboxProcessStatus','sandboxListProcesses'].includes(name)){if(!root)throw Error('缺少沙箱任务范围');return invokeSandboxTool(root,name,input,'work-sandbox-read');}
  if(name==='webSearch')return webSearchTool.execute!(input as {query:string},{toolCallId:'work-search',messages:[],context:{}});
  if(name==='readFile'){if(typeof input.path!=='string')throw Error('需要 path');const info=await stat(input.path);if(info.size>64*1024)throw Error('只读文本最大64KB');return {path:input.path,text:await readFile(input.path,'utf8')};}
  if(!['windows_Snapshot','windows_Scrape'].includes(name))throw Error('观察工具只允许 Snapshot、Scrape、readFile、webSearch');
  const safe={...input};delete safe.save_path;if(name==='windows_Scrape')safe.use_sampling=false;return invokeNative(name,safe,'work-read');
}
