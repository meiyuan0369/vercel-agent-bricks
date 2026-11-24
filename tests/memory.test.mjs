import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,mkdir } from 'node:fs/promises';
import { resolve,dirname } from 'node:path';
import { RolloutStore } from '../src/storage/chat-store.ts';
import { MemoryIndex } from '../src/storage/memory-index.ts';
const message=(id,text)=>({id,role:'user',parts:[{type:'text',text}]});
test('real Chinese embedding + vec0 ranks evidence, indexes tool failures, excludes web and updates index',async()=>{
  const root=resolve('data');await mkdir(root,{recursive:true});const dir=await mkdtemp(resolve(root,'memory-test-'));const store=new RolloutStore(dir);
  try {
    store.messages('wechat','fixture',[message('u1','微信 ClawBot 会话超时 errcode=-14，解决办法是重新扫码绑定，然后重启监听。')]);
    store.messages('food','fixture',[message('u2','今天晚饭吃番茄炒蛋和米饭。')]);
    store.event('tool-run',{event:'run-start',sessionId:'wechat',model:'fixture'});
    store.event('tool-run',{event:'tool-end',toolCall:{toolCallId:'cmd',toolName:'windows_PowerShell',input:{command:'npm run weixin'}},toolOutput:{type:'tool-result',output:{exitCode:1,text:'微信登录失效 session timeout errcode=-14，请重新扫码'}},classification:'failed'});
    store.event('tool-run',{event:'tool-end',toolCall:{toolCallId:'web',toolName:'webSearch',input:{query:'secretweb'}},toolOutput:{output:{rawContent:'WEB_ONLY_MARKER'}},classification:'returned'});
    store.event('tool-run',{event:'run-end',outcome:{status:'completed'}});
    const index=new MemoryIndex(store);const first=await index.search('微信登录过期应该如何恢复？');
    assert.ok(first.hits.length);assert.equal(first.hits[0].sessionId,'wechat');
    assert.ok(store.db.prepare("SELECT 1 FROM memory_chunks WHERE kind='tool' AND text LIKE '%failed%'").get());
    assert.equal(store.db.prepare("SELECT COUNT(*) n FROM memory_chunks WHERE text LIKE '%WEB_ONLY_MARKER%'").get().n,0);
    const count=store.db.prepare('SELECT COUNT(*) n FROM memory_chunks').get().n;
    const again=await index.search('微信登录过期应该如何恢复？');assert.equal(again.indexed,0);assert.equal(again.candidates,count);
    store.messages('food','fixture',[message('u2','改为吃饺子，不再吃番茄炒蛋。')]);await index.sync();
    assert.equal(store.db.prepare("SELECT COUNT(*) n FROM memory_chunks WHERE text LIKE '%今天晚饭%'").get().n,0);
    assert.equal(store.db.prepare('SELECT COUNT(*) n FROM memory_vec0').get().n,store.db.prepare('SELECT COUNT(*) n FROM memory_chunks').get().n);
    console.log(JSON.stringify({model:first.model,topDistance:first.hits[0].distance,chunks:count}));
  } finally {store.close();assert.equal(dirname(dir),root);await rm(dir,{recursive:true,force:true,maxRetries:10,retryDelay:100});}
});
