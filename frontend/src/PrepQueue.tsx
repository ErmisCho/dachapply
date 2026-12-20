// TASK-312: the queue of documents prepared automatically after analysis -- what is running, what waits,
// what was produced and what failed -- and the owner's controls over it. One module-level store feeds both
// this page and the navbar's count, so being on the page costs no second poll. No DOM in the test suite
// (TASK-177), so the store is plain functions and the page is a pure view of its snapshot.
import {useEffect,useRef,useState,useSyncExternalStore} from 'react'
import {Link} from 'react-router-dom'
import {api} from './api/client'
import {about,timeLeft} from './applicationPrep'
import {ModelSelect,SWITCH_LABELS,saveSwitch,useModels,type ModelsData,type SwitchKind} from './ModelSwitches'

// TASK-325: 'skipped' is the automatic pipeline's skip verdict (document null), listed under Done.
export type QueueStatus='queued'|'running'|'blocked'|'ready'|'skipped'|'failed'|'cancelled'
export type QueueItem={job_id:number;company:string;title:string;job_status:string;key:string;label:string;document:'cv'|'letter'|'message'|null;language:string|null;status:QueueStatus;position:number|null;progress:number;eta_seconds:number|null;error:string;files:string[];queued_at:string|null;started_at:string|null;finished_at:string|null;retry_at:string|null;incomplete?:boolean;stage?:string;cloud_retry?:boolean;needs_source_choice?:boolean;model?:string}
// TASK-418: model is 'provider|key' of the model that ran the row, '' when unknown.
// TASK-360: stage is a pipeline row's step ('models' = Finding models); cloud_retry offers "Use cloud models only this time".
// TASK-340: the server's estimate from measured durations -- finished today of the total, and the time left.
export type QueueSummary={done:number;total:number;analyses_left:number;documents_left:number;seconds_left:number}
// TASK-377: a provider pause is shown once for the whole queue.
export type QueueData={paused?:{reason:'provider_limit';resume_at:string}|null;concurrency:number;summary?:QueueSummary;items:QueueItem[]}
// TASK-322: 'continue' releases a job held for an incomplete posting; it acts on the whole job, so its key is ''.
// TASK-360: 'cloud' runs a running or failed analysis again with cloud models only, also on the whole job.
// TASK-375 TASK-376: job-wide skip and durable restart.
export type QueueAction='cancel'|'retry'|'first'|'continue'|'cloud'|'skip'|'restart'
export type QueueSnapshot={data:QueueData|null;error:string;busy:string[];failed:{id:string;detail:string}|null}

const PATH='/jobs/application-prep/queue/'
const ACTIONS:Record<QueueAction,string>={skip:'Skip',restart:'Restart',first:'Move to front',cancel:'Cancel',retry:'Retry',continue:'Continue anyway',cloud:'Use cloud models only this time'}
const actionId=(item:QueueItem,action:QueueAction)=>`${item.job_id}:${item.key}:${action}`

let snap:QueueSnapshot={data:null,error:'',busy:[],failed:null}
const listeners=new Set<()=>void>()
let pages=0,timer:ReturnType<typeof setTimeout>|undefined
function set(next:Partial<QueueSnapshot>){snap={...snap,...next};listeners.forEach(f=>f())}

export const activeCount=(data:QueueData|null)=>data?.items.filter(i=>i.status==='queued'||i.status==='running').length||0
const plural=(n:number,one:string,many:string)=>`${n} ${n===1?one:many}`
// TASK-340: the navbar link's badge while anything is running or queued, else null (plain 'Queue').
export function queueProgress(data:QueueData|null){const s=data?.summary;if(!s||!activeCount(data))return null
  const now=data!.items.filter(i=>i.status==='running').sort((a,b)=>(a.eta_seconds||0)-(b.eta_seconds||0)).map(i=>`${i.label} · ${i.company}: ${about(i.eta_seconds||0)} left`)
  const left=`${plural(s.analyses_left,'analysis','analyses')} and ${plural(s.documents_left,'document','documents')} left, ${about(s.seconds_left)} in total`
  return {text:`${s.done}/${s.total} · ${about(s.seconds_left)}`,label:`Queue: ${s.done} of ${s.total} done, ${about(s.seconds_left)} left`,title:[...now,left].join('\n')}}
// Fast only while the page is open and something is moving; the navbar count alone never polls fast.
export const queueDelay=(data:QueueData|null,onPage:boolean)=>onPage&&activeCount(data)?3000:30000
// TASK-354: a hidden tab does not poll at all, and showing it loads at once.
const hidden=()=>document.hidden
function schedule(){clearTimeout(timer);timer=listeners.size&&!hidden()?setTimeout(poll,queueDelay(snap.data,pages>0)):undefined}
async function poll(){try{set({data:await api(PATH),error:''})}catch(e:any){set({error:e?.detail||'Could not load the queue.'})}schedule()}
const visibilityChanged=()=>{if(hidden())schedule();else poll()}

// Subscribing loads at once (when shown) and keeps polling until the last subscriber leaves.
export function watchQueue(onChange:()=>void,page=false){if(!listeners.size)document.addEventListener('visibilitychange',visibilityChanged)
  listeners.add(onChange);if(page)pages++;if(!hidden())poll()
  return()=>{listeners.delete(onChange);if(page)pages--;if(!listeners.size){clearTimeout(timer);timer=undefined;document.removeEventListener('visibilitychange',visibilityChanged)}}}
const watchPage=(onChange:()=>void)=>watchQueue(onChange,true)
export const queueSnapshot=()=>snap
export function useQueue(page=false){return useSyncExternalStore(page?watchPage:watchQueue,queueSnapshot,queueSnapshot)}

export async function queueAction(item:QueueItem,action:QueueAction){
  const id=actionId(item,action);set({busy:[...snap.busy,id],failed:null})
  try{set({data:await api(PATH+'action/',{method:'POST',body:{job_id:item.job_id,key:action==='continue'||action==='cloud'?'':item.key,action}})})}
  catch(e:any){set({failed:{id,detail:e?.detail||'The action failed.'}})}
  finally{set({busy:snap.busy.filter(b=>b!==id)})}
  schedule()   // a retry can start the fast poll, a cancel can end it
}

const when=(iso:string|null)=>iso?new Date(iso).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):''
const pad=(n:number)=>String(n).padStart(2,'0')
// TASK-360: how long a stage has run, m:ss, from its start.
export const elapsed=(iso:string|null,now=Date.now())=>{const s=iso?Math.max(0,Math.floor((now-new Date(iso).getTime())/1000)):0;return `${Math.floor(s/60)}:${pad(s%60)}`}
// TASK-317: a usage-limited item the server re-queues by itself once the limit resets.
// TASK-359: not repeated when the error's one line already says when it continues.
const retries=(item:QueueItem)=>{if(!item.retry_at||item.error?.includes(' limit reached. Continues '))return null;const d=new Date(item.retry_at)
  return <p className="text-xs text-slate-600">{`Retries automatically at ${pad(d.getHours())}:${pad(d.getMinutes())}`}</p>}

// TASK-417: which switch a failed row's model came from; null when the failure is not a model's (a 404, an incomplete posting).
export const switchOf=(item:QueueItem):SwitchKind|null=>/^(Re-a|A)nalysis failed/.test(item.error)?'analysis':/^Requirements analysis failed| is available for job evaluation only\./.test(item.error)||(item.document&&item.status!=='cancelled')?'document':null

// TASK-418: one list, a status dot plus word per row, one primary action, the rest in a row menu.
const STATUS:Record<QueueStatus,[string,string]>={running:['Running','bg-blue-500'],queued:['Queued','bg-slate-400'],blocked:['Blocked','bg-amber-500'],failed:['Failed','bg-red-500'],cancelled:['Cancelled','bg-slate-400'],ready:['Ready','bg-green-500'],skipped:['Skipped','bg-slate-400']}

function Job({item}:{item:QueueItem}){return <Link className="min-w-0 break-words text-slate-600 underline-offset-2 hover:underline" to={`/jobs/${item.job_id}`}>{item.company} — {item.title}</Link>}

// Native details: Enter/Space opens; Escape and an outside click close it, Escape returns focus to the button.
function Menu({children}:{children:any}){const ref=useRef<HTMLDetailsElement>(null);const[open,setOpen]=useState(false)
  useEffect(()=>{if(!open)return;const f=(e:MouseEvent)=>{if(ref.current&&!ref.current.contains(e.target as Node))ref.current.open=false};document.addEventListener('mousedown',f);return()=>document.removeEventListener('mousedown',f)},[open])
  const close=()=>{if(ref.current)ref.current.open=false}
  return <details ref={ref} className="relative" onToggle={e=>setOpen(e.currentTarget.open)} onKeyDown={e=>{if(e.key==='Escape'&&open){close();e.currentTarget.querySelector('summary')?.focus()}}}>
    <summary role="button" aria-haspopup="menu" aria-expanded={open} aria-label="More actions" className="btn-muted cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden"><span aria-hidden="true">…</span></summary>
    <div role="menu" onClick={close} className="absolute right-0 z-10 mt-1 grid w-max min-w-44 max-w-[calc(100vw-2rem)] gap-1 rounded border border-slate-200 bg-white p-1 shadow-lg dark:border-white/10">{children}</div></details>}

export function QueueView({snap,onAction=queueAction,models=null,onSwitch,onRetryWith,doneOpen=false}:{snap:QueueSnapshot;onAction?:(item:QueueItem,action:QueueAction)=>void;models?:ModelsData|null;onSwitch?:(kind:SwitchKind,value:string)=>void;onRetryWith?:(item:QueueItem,kind:SwitchKind,value:string)=>void;doneOpen?:boolean}){
  const[showDone,setShowDone]=useState(doneOpen)
  const items=snap.data?.items||[]
  const of=(...statuses:QueueStatus[])=>items.filter(i=>statuses.includes(i.status))
  const button=(item:QueueItem,action:QueueAction,menu=false)=>{const id=actionId(item,action);const busy=snap.busy.includes(id)
    return <button type="button" role={menu?'menuitem':undefined} className={`${action==='cancel'?'btn-danger':'btn-muted'}${menu?' w-full justify-start':''}`} disabled={busy||(action==='first'&&item.position===1)} aria-busy={busy||undefined} onClick={()=>onAction(item,action)}>{ACTIONS[action]}</button>}
  // TASK-417: pick another model for this row; it becomes the saved choice and the row is retried with it.
  const retryWith=(item:QueueItem)=>{const kind=switchOf(item);return kind&&models&&onRetryWith?<div className="mt-1 [&_label]:flex [&_label]:flex-wrap [&_label]:items-center [&_label]:gap-2 [&_label]:text-xs [&_label]:font-normal [&_label]:text-slate-500 [&_select]:mt-0 [&_select]:w-auto [&_select]:py-1 [&_select]:text-xs"><ModelSelect kind={kind} data={models} value={models[kind].saved} label={`Retry with (${SWITCH_LABELS[kind]})`} onChange={v=>onRetryWith(item,kind,v)}/></div>:null}
  // TASK-417 AC5: the model a failed or blocked row ran on, when the row is a model's and the server knows it.
  const ranOn=(item:QueueItem)=>{if(!item.model||!switchOf(item))return null;const label=models?.models.find(m=>`${m.provider}|${m.key}`===item.model)?.label||item.model.split('|')[1]
    return <p className="text-xs text-slate-500">{item.status==='failed'?'Failed with':'Ran on'} {label}</p>}
  const failure=(item:QueueItem)=>snap.failed?.id.startsWith(`${item.job_id}:${item.key}:`)?<div className="field-error-message mt-1" role="alert"><span className="field-error-icon" aria-hidden="true">!</span><span>{snap.failed.detail}</span></div>:null
  const actions=(item:QueueItem)=>{const live=item.key!=='interview-prep'   // TASK-375 TASK-376
    const A=(a:QueueAction)=>button(item,a,true)
    switch(item.status){
      case 'running':return {primary:item.cloud_retry?button(item,'cloud'):null,menu:live?[A('cancel'),A('skip')]:[]}
      case 'queued':return {primary:null,menu:[A('first'),A('cancel'),A('skip')]}
      case 'blocked':return {primary:item.needs_source_choice?<Link className="btn-muted" to={`/jobs/${item.job_id}#job-text`}>Choose job text</Link>:button(item,'retry'),menu:[item.incomplete&&A('continue'),item.cloud_retry&&A('cloud'),A('skip')]}
      case 'failed':return {primary:button(item,'retry'),menu:[]}
      case 'cancelled':return {primary:button(item,'restart'),menu:[]}
      default:return {primary:<Link className="btn-muted" to={`/jobs/${item.job_id}`}>Review</Link>,menu:[]}}}
  const meta=(item:QueueItem)=>{switch(item.status){
    case 'running':return <>{item.document&&<><progress className="mt-1 block h-2 w-full appearance-none overflow-hidden rounded-full bg-slate-200 dark:bg-white/10 [&::-moz-progress-bar]:bg-blue-500 [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-blue-500" max={100} value={item.progress} aria-label={`${item.label} progress`}/>
      <p className="text-xs text-slate-500">{Math.round(item.progress)}%{item.eta_seconds?` · ${timeLeft(item.eta_seconds)}`:''}</p></>}
      {!item.document&&item.eta_seconds!=null&&<p className="text-xs text-slate-500">{item.stage==='models'&&item.started_at?`${elapsed(item.started_at)} so far · `:''}{about(item.eta_seconds)} left</p>}</>
    case 'queued':return item.eta_seconds!=null?<p className="text-xs text-slate-500">Ready in {about(item.eta_seconds)}</p>:null
    case 'blocked':return <>{ranOn(item)}<p className="text-xs text-red-700">{item.error}</p>{retries(item)}{retryWith(item)}</>
    case 'failed':return <>{ranOn(item)}<p className="text-xs text-red-700">{item.error||'unknown error'}</p>{retries(item)}{retryWith(item)}</>
    case 'cancelled':return retries(item)
    default:return <>{item.status==='skipped'&&<p className="text-xs text-slate-600">{item.error}</p>}
      {item.files.length>0&&<ul className="mt-1 break-all text-xs text-slate-600">{item.files.map(f=><li key={f}>{f}</li>)}</ul>}
      {item.finished_at&&<p className="text-xs text-slate-500">Finished {when(item.finished_at)}</p>}</>}}
  const row=(item:QueueItem)=>{const[word,dot]=STATUS[item.status];const{primary,menu}=actions(item);const more=menu.filter(Boolean)
    return <li key={`${item.job_id}:${item.key}`} className="min-w-0 py-2.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600"><span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden="true"/>{word}{item.status==='queued'&&` #${item.position}`}</span>
        <span className="font-medium">{item.label}</span><Job item={item}/>
        <span className="ml-auto flex items-center gap-1">{primary}{more.length>0&&<Menu>{more}</Menu>}</span></div>
      {meta(item)}{failure(item)}</li>}
  const group=(title:string,list:QueueItem[],extra?:any)=>list.length?<section key={title} aria-label={title} className="px-4 py-2">
    {extra||<h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title} <span className="font-normal">({list.length})</span></h2>}
    {(!extra||showDone)&&<ul className="divide-y divide-slate-100 text-sm dark:divide-white/10">{list.map(row)}</ul>}</section>:null
  const done=of('ready','skipped')
  return <main className="mx-auto max-w-4xl space-y-4 px-4 py-6">
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2"><div><h1 className="text-xl font-semibold">Document queue</h1>{snap.data&&<p className="text-xs text-slate-500">Up to {snap.data.concurrency} document{snap.data.concurrency===1?' is':'s are'} prepared at a time.</p>}</div>
      {/* TASK-417 */}{models&&onSwitch&&<div className="flex flex-wrap items-end gap-3 text-xs text-slate-500" aria-label="Models" title="A usage limit on Codex or Claude switches to the other one automatically.">{(['document','analysis'] as SwitchKind[]).map(kind=><ModelSelect key={kind} kind={kind} data={models} value={models[kind].saved} onChange={v=>onSwitch(kind,v)}/>)}</div>}</div>
    {models&&onSwitch&&<p className="-mt-3 text-xs text-slate-500">A usage limit on Codex or Claude switches to the other one automatically.</p>}
    {/* TASK-377 */}{snap.data?.paused&&<p role="status" className="text-sm text-amber-800">Provider limit affecting all jobs. Resumes {when(snap.data.paused.resume_at)}.</p>}
    {snap.error&&<div className="field-error-message" role="alert"><span className="field-error-icon" aria-hidden="true">!</span><span>{snap.error}</span></div>}
    {!snap.data&&!snap.error&&<p className="text-slate-500">Loading…</p>}
    {snap.data&&!items.length&&<p className="text-sm text-slate-600">Nothing in the queue. Documents are queued automatically once a job is analysed as apply or maybe.</p>}
    {items.length>0&&<div className="divide-y divide-slate-100 rounded bg-white py-1 shadow-sm dark:divide-white/10">
      {group('Needs attention',of('blocked','failed','cancelled'))}{group('Running',of('running'))}{group('Queued',of('queued'))}
      {group('Done',done,<h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500"><button type="button" className="inline-flex items-center gap-1 bg-transparent p-0 font-semibold uppercase tracking-wide text-slate-500 hover:text-slate-800" aria-expanded={showDone} onClick={()=>setShowDone(!showDone)}><span aria-hidden="true">{showDone?'▾':'▸'}</span>Done <span className="font-normal">({done.length})</span></button></h2>)}</div>}
  </main>
}

export default function PrepQueue(){const{data,reload}=useModels()
  const onSwitch=async(kind:SwitchKind,value:string)=>{await saveSwitch(kind,value);await reload()}
  const onRetryWith=async(item:QueueItem,kind:SwitchKind,value:string)=>{await onSwitch(kind,value);await queueAction(item,'retry')}
  return <QueueView snap={useQueue(true)} models={data} onSwitch={onSwitch} onRetryWith={onRetryWith}/>}
