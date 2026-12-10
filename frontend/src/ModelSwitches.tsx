// TASK-417: the saved models for CVs/letters and for fit analysis, shown on the Queue and in Settings.
// A change saves at once (PATCH /profile/); '' is the server's default (GPT-6.2-Sol).
import {useEffect,useState} from 'react'
import {api} from './api/client'

export type SwitchKind='document'|'analysis'
export type ModelChoice={provider:string;model:string;label:string;effort:string;saved:string}
export type ModelsData={models:{provider:string;key:string;label:string}[];default:ModelChoice;document:ModelChoice;analysis:ModelChoice}
export const SWITCH_LABELS:Record<SwitchKind,string>={document:'CVs & letters',analysis:'Fit analysis'}
const PROVIDERS:Record<string,string>={openai:'Codex',anthropic:'Claude',lmstudio:'LM Studio (local)',ollama:'Ollama (local)'}

// The profile fields one pick writes; effort '' lets the server pick the model's effort.
export function switchPatch(kind:SwitchKind,value:string){const [provider='',model='']=value?value.split('|'):[]
  return {[`${kind}_provider`]:provider,[`${kind}_model`]:model,[`${kind}_effort`]:''}}
export async function saveSwitch(kind:SwitchKind,value:string){const patch=switchPatch(kind,value);await api('/profile/',{method:'PATCH',body:patch});return patch}
export const loadModels=():Promise<ModelsData>=>api('/jobs/application-prep/models/')

export function ModelSelect({kind,data,value,onChange,label=SWITCH_LABELS[kind],disabled=false}:{kind:SwitchKind;data:ModelsData;value:string;onChange:(value:string)=>void;label?:string;disabled?:boolean}){
  const gone=value&&!data.models.some(m=>`${m.provider}|${m.key}`===value)
  return <label className="text-sm font-medium text-slate-700">{label}<select className="mt-1 block" value={value} disabled={disabled} aria-label={label} onChange={e=>onChange(e.target.value)}>
    <option value="">Default: {data.default.label||data.default.model||'none available'}</option>
    {gone&&<option value={value}>{value.split('|')[1]} (no longer offered)</option>}
    {data.models.map(m=><option key={`${m.provider}|${m.key}`} value={`${m.provider}|${m.key}`}>{PROVIDERS[m.provider]||m.provider} · {m.label}</option>)}
  </select></label>
}

export function useModels(){const[data,setData]=useState<ModelsData|null>(null);const[error,setError]=useState('')
  const reload=()=>loadModels().then(d=>{setData(d);setError('')}).catch((e:any)=>setError(e?.detail||'Could not load the models.'))
  useEffect(()=>{reload()},[])
  return {data,error,reload}}

// Both switches; onSaved hands the saved profile fields back (Settings merges them into its form).
export function ModelSwitches({onSaved}:{onSaved?:(patch:Record<string,string>)=>void}){
  const{data,error,reload}=useModels();const[busy,setBusy]=useState(false);const[saveError,setSaveError]=useState('')
  async function change(kind:SwitchKind,value:string){setBusy(true);setSaveError('')
    try{onSaved?.(await saveSwitch(kind,value));await reload()}catch(e:any){setSaveError(e?.detail||'Could not save the model.')}finally{setBusy(false)}}
  return <section className="rounded bg-white p-4 shadow-sm" aria-label="Models"><h2 className="font-semibold">Models</h2>
    <p className="text-xs text-slate-500">Used by the queue. A usage limit on Codex or Claude switches to the other one automatically. Creating a CV or letter by hand also sets the CVs & letters model.</p>
    {!data&&!error&&<p className="text-sm text-slate-500">Loading models…</p>}
    {data&&<div className="mt-2 grid gap-3 md:grid-cols-2">{(['document','analysis'] as SwitchKind[]).map(kind=><ModelSelect key={kind} kind={kind} data={data} value={data[kind].saved} disabled={busy} onChange={v=>change(kind,v)}/>)}</div>}
    {(error||saveError)&&<p className="mt-1 text-xs text-red-700" role="alert">{error||saveError}</p>}
  </section>
}
