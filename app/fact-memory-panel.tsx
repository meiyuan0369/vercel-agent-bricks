'use client';

import { useState } from 'react';
import type { FactVersion, FactStatus } from '../src/storage/fact-memory.ts';

export const factLabels: Record<FactStatus,string> = {
  active:'当前有效',superseded:'曾经有效，已被替代',corrected:'旧陈述已被纠正',retracted:'已撤回',expired:'已失效',pending:'冲突待确认',rejected:'待确认说法已被取代',
};
type Event = {seq:number;fact_id:number;event:string;at:string;source_quote:string};
type Result = {facts:FactVersion[];events:Event[];truncated:boolean};

export function FactMemoryPanel() {
  const [open,setOpen] = useState(false), [data,setData] = useState<Result>(), [error,setError] = useState('');
  async function refresh() {
    setError('');
    try {
      const response = await fetch('/api/facts',{cache:'no-store'});
      if (!response.ok) throw new Error(await response.text());
      setData(await response.json());
    } catch (e) { setError((e as Error).message); }
  }
  return <>
    <button type="button" className="export-link" onClick={()=>{setOpen(true);void refresh();}}>事实记忆</button>
    {open && <aside aria-label="事实记忆与版本追溯" style={{position:'fixed',zIndex:50,right:20,top:65,bottom:35,width:'min(620px, calc(100vw - 40px))',background:'var(--background, #f8faf8)',color:'inherit',border:'1px solid #a8b9b0',borderRadius:12,padding:20,overflowY:'auto',boxShadow:'0 10px 40px #0003'}}>
      <div style={{display:'flex',gap:20,alignItems:'center'}}><strong>事实记忆与版本追溯</strong><button type="button" onClick={()=>void refresh()}>刷新</button><button type="button" onClick={()=>setOpen(false)}>关闭</button></div>
      <p className="activity-label">保留聊天原文。profile 为本机用户，test 为虚构测试；两者隔离。此处只读，更正请直接在聊天中说明。</p>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p>读取中…</p>}
      {data && !data.facts.length && <p>尚无事实。明确告诉助手一条需要长期记住的偏好，执行 rememberFact 后会在这里出现。</p>}
      {data?.truncated && <p>仅展示最近 500 个版本，请使用 /api/facts 的 key/scope 参数缩小范围。</p>}
      {data?.facts.map(fact=><details key={fact.id} style={{padding:'12px 0',borderBottom:'1px solid #b9c8c0'}}>
        <summary>事实#{fact.id} · {fact.fact_key} · {fact.scope} · v{fact.version} · {factLabels[fact.status]}</summary>
        <p className="user-text">值：{fact.value ?? '无新值（撤回/失效记录）'}</p>
        <p className="activity-label">空间 {fact.namespace} · 操作 {fact.operation} · 前一版本 {fact.previous_id ? `事实#${fact.previous_id}` : '无'}</p>
        <p className="activity-label">记录时间 {fact.recorded_at}<br/>有效起点 {fact.valid_from ?? '未确认'} · 有效终点 {fact.valid_to ?? '未设定'}</p>
        <p className="user-text">依据原文：{fact.source_quote}</p><p>原因：{fact.reason}</p>
        <p className="activity-label">来源会话 {fact.source_session_id} · 消息 {fact.source_message_id}</p>
        <a className="export-link" href={`/api/history/export?sessionId=${encodeURIComponent(fact.source_session_id)}`}>导出来源原文</a>
        <ul>{data.events.filter(e=>e.fact_id===fact.id).map(event=><li key={event.seq}>{event.at} · {event.event} · {event.source_quote}</li>)}</ul>
      </details>)}
    </aside>}
  </>;
}
