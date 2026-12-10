// TASK-312: the queue of documents prepared automatically after analysis -- what is running, what waits,
// what was produced and what failed -- and the owner's controls over it. One module-level store feeds both
// this page and the navbar's count, so being on the page costs no second poll. No DOM in the test suite
// (TASK-177), so the store is plain functions and the page is a pure view of its snapshot.
import {useSyncExternalStore} from 'react'
import {Link} from 'react-router-dom'
import {api} from './api/client'
import {about,timeLeft} from './applicationPrep'
import {ModelSelect,SWITCH_LABELS,saveSwitch,useModels,type ModelsData,type SwitchKind} from './ModelSwitches'

// TASK-325: 'skipped' is the automatic pipeline's skip verdict (document null), listed under Done.
export type QueueStatus='queued'|'running'|'blocked'|'ready'|'skipped'|'failed'|'cancelled'
export type QueueItem={job_id:number;company:string;title:string;job_status:string;key:string;label:string;document:'cv'|'letter'|'message'|null;language:string|null;status:QueueStatus;position:number|null;progress:number;eta_seconds:number|null;error:string;files:string[];queued_at:string|null;started_at:string|null;finished_at:string|null;retry_at:string|null;incomplete?:boolean;stage?:string;cloud_retry?:boolean;needs_source_choice?:boolean}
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
export const switchOf=(item:QueueItem):SwitchKind|null=>/^(Re-a|A)nalysis failed/.test(item.error)?'analysis':/^Requirements analysis failed/.test(item.error)||(item.document&&item.status!=='cancelled')?'document':null

function Job({item}:{item:QueueItem}){return <Link className="break-words text-slate-600 underline-offset-2 hover:underline" to={`/jobs/${item.job_id}`}>{item.company} — {item.title}</Link>}

function Section({title,items,children}:{title:string;items:QueueItem[];children:(item:QueueItem)=>any}){
  if(!items.length)return null
  return <section className="rounded bg-white p-4 shadow-sm" aria-label={title}><h2 className="font-semibold">{title} <span className="text-sm font-normal text-slate-500">({items.length})</span></h2>
    <ul className="mt-2 grid gap-2 text-sm">{items.map(item=><li key={`${item.job_id}:${item.key}`} className="min-w-0 rounded border border-slate-100 p-2">{children(item)}</li>)}</ul></section>
}

export function QueueView({snap,onAction=queueAction,models=null,onSwitch,onRetryWith}:{snap:QueueSnapshot;onAction?:(item:QueueItem,action:QueueAction)=>void;models?:ModelsData|null;onSwitch?:(kind:SwitchKind,value:string)=>void;onRetryWith?:(item:QueueItem,kind:SwitchKind,value:string)=>void}){
  const items=snap.data?.items||[]
  const of=(...statuses:QueueStatus[])=>items.filter(i=>statuses.includes(i.status))
  const button=(item:QueueItem,action:QueueAction)=>{const id=actionId(item,action);const busy=snap.busy.includes(id)
    return <button type="button" className={action==='cancel'?'btn-danger':'btn-muted'} disabled={busy||(action==='first'&&item.position===1)} aria-busy={busy||undefined} onClick={()=>onAction(item,action)}>{ACTIONS[action]}</button>}
  // TASK-417: pick another model for this row; it becomes the saved choice and the row is retried with it.
  const retryWith=(item:QueueItem)=>{const kind=switchOf(item);return kind&&models&&onRetryWith?<div className="mt-1 max-w-xs"><ModelSelect kind={kind} data={models} value={models[kind].saved} label={`Retry with (${SWITCH_LABELS[kind]})`} onChange={v=>onRetryWith(item,kind,v)}/></div>:null}
  const failure=(item:QueueItem)=>snap.failed?.id.startsWith(`${item.job_id}:${item.key}:`)?<div className="field-error-message mt-1" role="alert"><span className="field-error-icon" aria-hidden="true">!</span><span>{snap.failed.detail}</span></div>:null
  return <main className="mx-auto max-w-4xl space-y-4 px-4 py-6">
    <div><h1 className="text-xl font-semibold">Document queue</h1>{snap.data&&<p className="text-sm text-slate-500">Up to {snap.data.concurrency} document{snap.data.concurrency===1?' is':'s are'} prepared at a time.</p>}</div>
    {/* TASK-417 */}{models&&onSwitch&&<section className="rounded bg-white p-4 shadow-sm" aria-label="Models"><div className="grid gap-3 md:grid-cols-2">{(['document','analysis'] as SwitchKind[]).map(kind=><ModelSelect key={kind} kind={kind} data={models} value={models[kind].saved} onChange={v=>onSwitch(kind,v)}/>)}</div>
      <p className="mt-1 text-xs text-slate-500">Saved for the queue. A usage limit on Codex or Claude switches to the other one automatically.</p></section>}
    {/* TASK-377 */}{snap.data?.paused&&<p role="status" className="text-sm text-amber-800">Provider limit affecting all jobs. Resumes {when(snap.data.paused.resume_at)}.</p>}
    {snap.error&&<div className="field-error-message" role="alert"><span className="field-error-icon" aria-hidden="true">!</span><span>{snap.error}</span></div>}
    {!snap.data&&!snap.error&&<p className="text-slate-500">Loading…</p>}
    {snap.data&&!items.length&&<p className="text-sm text-slate-600">Nothing in the queue. Documents are queued automatically once a job is analysed as apply or maybe.</p>}
    <Section title="Running" items={of('running')}>{item=><>
      <div className="flex flex-wrap items-baseline gap-x-2"><span className="font-medium">{item.label}</span><Job item={item}/></div>
      {item.document&&<><progress className="mt-1 block h-2 w-full appearance-none overflow-hidden rounded-full bg-slate-200 dark:bg-white/10 [&::-moz-progress-bar]:bg-blue-500 [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-blue-500" max={100} value={item.progress} aria-label={`${item.label} progress`}/>
      <p className="text-xs text-slate-500">{Math.round(item.progress)}%{item.eta_seconds?` · ${timeLeft(item.eta_seconds)}`:''}</p></>}
      {!item.document&&item.eta_seconds!=null&&<p className="text-xs text-slate-500">{item.stage==='models'&&item.started_at?`${elapsed(item.started_at)} so far · `:''}{about(item.eta_seconds)} left</p>}
      {/* TASK-375 TASK-376 */}{item.key!=='interview-prep'&&<div className="mt-1 flex gap-1">{button(item,'cancel')}{button(item,'skip')}</div>}{item.cloud_retry&&<div className="mt-1">{button(item,'cloud')}</div>}{failure(item)}</>}</Section>
    <Section title="Queued" items={of('queued')}>{item=><>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="font-medium">#{item.position} {item.label}</span><Job item={item}/><span className="ml-auto flex gap-1">{/* TASK-375 */}{button(item,'first')}{button(item,'cancel')}{button(item,'skip')}</span></div>
      {item.eta_seconds!=null&&<p className="text-xs text-slate-500">Ready in {about(item.eta_seconds)}</p>}{failure(item)}</>}</Section>
    <Section title="Blocked" items={of('blocked')}>{item=><>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="font-medium">{item.label}</span><Job item={item}/><span className="ml-auto flex gap-1">{item.needs_source_choice?<Link className="btn-muted" to={`/jobs/${item.job_id}#job-text`}>Choose job text</Link>:button(item,'retry')}{item.incomplete&&button(item,'continue')}{item.cloud_retry&&button(item,'cloud')}{/* TASK-375 */}{button(item,'skip')}</span></div>
      <p className="text-xs text-red-700">{item.error}</p>{retries(item)}{retryWith(item)}{failure(item)}</>}</Section>
    <Section title="Done" items={of('ready','skipped')}>{item=><>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="font-medium">{item.label}</span><Job item={item}/><Link className="btn-muted ml-auto" to={`/jobs/${item.job_id}`}>Review</Link></div>
      {item.status==='skipped'&&<p className="text-xs text-slate-600">{item.error}</p>}
      {item.files.length>0&&<ul className="mt-1 break-all text-xs text-slate-600">{item.files.map(f=><li key={f}>{f}</li>)}</ul>}
      {item.finished_at&&<p className="text-xs text-slate-500">Finished {when(item.finished_at)}</p>}</>}</Section>
    <Section title="Failed / cancelled" items={of('failed','cancelled')}>{item=><>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="font-medium">{item.label}</span><Job item={item}/><span className="ml-auto">{/* TASK-376 */}{button(item,item.status==='cancelled'?'restart':'retry')}</span></div>
      <p className={item.status==='cancelled'?'text-xs text-slate-600':'text-xs text-red-700'}>{item.status==='cancelled'?'Cancelled':`Failed: ${item.error||'unknown error'}`}</p>{retries(item)}{item.status==='failed'&&retryWith(item)}{failure(item)}</>}</Section>
  </main>
}

export default function PrepQueue(){const{data,reload}=useModels()
  const onSwitch=async(kind:SwitchKind,value:string)=>{await saveSwitch(kind,value);await reload()}
  const onRetryWith=async(item:QueueItem,kind:SwitchKind,value:string)=>{await onSwitch(kind,value);await queueAction(item,'retry')}
  return <QueueView snap={useQueue(true)} models={data} onSwitch={onSwitch} onRetryWith={onRetryWith}/>}
