// TASK-417: the CVs & letters and Fit analysis model switches on the Queue page.
import {describe,expect,it} from 'vitest'
import {renderToStaticMarkup} from 'react-dom/server'
import {MemoryRouter} from 'react-router-dom'
import {QueueView,switchOf,type QueueItem} from './PrepQueue'
import {switchPatch,type ModelsData} from './ModelSwitches'

const item=(extra:Partial<QueueItem>):QueueItem=>({job_id:7,company:'Acme GmbH',title:'Backend Developer',job_status:'to_apply',key:'cv-de',label:'German CV',document:'cv',language:'de',status:'blocked',position:null,progress:0,eta_seconds:null,error:'',files:[],queued_at:null,started_at:null,finished_at:null,retry_at:null,...extra})
const choice=(model:string,saved='')=>({provider:'openai',model,label:model,effort:'high',saved})
const MODELS:ModelsData={models:[{provider:'openai',key:'gpt-6.2-sol',label:'GPT-6.2-Sol'},{provider:'lmstudio',key:'qwen/qwen4-35b-a3b',label:'qwen4'}],
  default:choice('GPT-6.2-Sol'),document:{...choice('qwen4','lmstudio|qwen/qwen4-35b-a3b'),provider:'lmstudio'},analysis:choice('GPT-6.2-Sol')}
const noop=()=>{}
const view=(items:QueueItem[],models:ModelsData|null=MODELS)=>renderToStaticMarkup(<MemoryRouter><QueueView snap={{data:{concurrency:1,items},error:'',busy:[],failed:null}} models={models} onSwitch={noop} onRetryWith={noop}/></MemoryRouter>)

describe('model switches (TASK-417)',()=>{
  it('shows both saved switches on the queue, the saved model selected and the default named',()=>{
    const html=view([])
    expect(html).toContain('aria-label="CVs &amp; letters"')
    expect(html).toContain('aria-label="Fit analysis"')
    expect(html).toMatch(/<option value="lmstudio\|qwen\/qwen4-35b-a3b" selected="">LM Studio \(local\) · qwen4<\/option>/)
    expect(html).toContain('Default: GPT-6.2-Sol')
  })
  it('offers another model on a failed analysis and a failed document, never on a 404 or an incomplete posting',()=>{
    const analysis=item({key:'',document:null,label:'Documents',error:'Analysis failed: Codex gpt-6.2-sol could not complete the request. Press Retry.'})
    const doc=item({status:'failed',error:'LM Studio qwen/qwen4-35b-a3b could not complete the request.'})
    expect(switchOf(analysis)).toBe('analysis')
    expect(switchOf(doc)).toBe('document')
    expect(switchOf(item({key:'',document:null,error:'Qwen4 35B A3B (evaluation only) is available for job evaluation only. Pick a tool-capable local model for CV generation.'}))).toBe('document')  // TASK-417 AC5
    expect(switchOf(item({key:'',document:null,error:'The site answered 404 Not Found.'}))).toBeNull()
    expect(switchOf(item({key:'',document:null,error:'Posting incomplete: missing salary.',incomplete:true}))).toBeNull()
    const html=view([analysis,doc])
    expect(html).toContain('Retry with (Fit analysis)')
    expect(html).toContain('Retry with (CVs &amp; letters)')
  })
  it('a saved model that is no longer offered stays visible as such',()=>{
    const html=view([],{...MODELS,document:{...MODELS.document,saved:'lmstudio|unloaded'}})
    expect(html).toContain('unloaded (no longer offered)')
  })
  it('a pick writes the three profile fields; the default clears them',()=>{
    expect(switchPatch('analysis','lmstudio|qwen/qwen4-35b-a3b')).toEqual({analysis_provider:'lmstudio',analysis_model:'qwen/qwen4-35b-a3b',analysis_effort:''})
    expect(switchPatch('document','')).toEqual({document_provider:'',document_model:'',document_effort:''})
  })
})
