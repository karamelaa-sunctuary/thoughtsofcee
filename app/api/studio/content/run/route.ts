import {NextResponse} from "next/server";
import {getFounderContext} from "@/lib/supabase/founder";
export const runtime="nodejs";export const dynamic="force-dynamic";
const MODEL="gemini-3.1-flash-lite",PROVIDER="google",LIMIT=.05,IN_RATE=.25,OUT_RATE=1.5,MAX_INPUT=40000;
const PROJECTS=["d1f3b614-504e-4b77-8b0f-3635a0138712","4dbf44af-bbc0-4595-b732-aaa79dc95d8c"];
type O=Record<string,unknown>;type R={output:O;promptTokens:number;outputTokens:number;costUsd:number};
const usd=(i:number,o:number)=>(i*IN_RATE+o*OUT_RATE)/1e6;
const agentId=(role:string,uid:string)=>role+"-"+uid.replace(/-/g,"").slice(0,12);
function json(text:string):O{const clean=text.trim().replace(/^\`\`\`(?:json)?\s*/i,"").replace(/\s*\`\`\`$/,"");const v=JSON.parse(clean);if(!v||typeof v!=="object"||Array.isArray(v))throw Error("Invalid structured model output.");return v as O;}
async function generate(a:{key:string;instruction:string;input:unknown;maxOut:number;task:string;project:string;db:any}):Promise<R>{
 const base="https://generativelanguage.googleapis.com/v1beta/models/"+MODEL,serialized=JSON.stringify(a.input);
 const count=await fetch(base+":countTokens",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":a.key},body:JSON.stringify({generateContentRequest:{model:"models/"+MODEL,systemInstruction:{parts:[{text:a.instruction}]},contents:[{role:"user",parts:[{text:serialized}]}]}}),cache:"no-store",signal:AbortSignal.timeout(30000)});
 const cd=await count.json().catch(()=>null),input=Number(cd?.totalTokens);
 if(!count.ok){const detail=typeof cd?.error?.message==="string"?cd.error.message.slice(0,500):"No provider detail returned.";throw Error("Gemini token counting failed (HTTP "+count.status+"): "+detail+" Generation was stopped.");}
 if(!Number.isInteger(input)||input<1)throw Error("Gemini token counting returned no valid token total; generation was stopped.");
 if(input>MAX_INPUT)throw Error("This step contains "+input.toLocaleString()+" input tokens; the safe per-call limit is "+MAX_INPUT.toLocaleString()+". Shorten the brief or reduce saved project context.");
 const reserve=usd(input,a.maxOut),reserved=await a.db.rpc("studio_content_budget_reserve",{p_task_id:a.task,p_project_id:a.project,p_amount_usd:reserve,p_limit_usd:LIMIT});
 if(reserved.error||reserved.data!==true)throw Error("The remaining US$0.05 task budget cannot cover this call. No generation was started.");
 const response=await fetch(base+":generateContent",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":a.key},body:JSON.stringify({systemInstruction:{parts:[{text:a.instruction}]},contents:[{role:"user",parts:[{text:serialized}]}],generationConfig:{temperature:.55,maxOutputTokens:a.maxOut,responseMimeType:"application/json"}}),cache:"no-store",signal:AbortSignal.timeout(90000)});
 const data=await response.json().catch(()=>null);
 if(!response.ok)throw Error("Gemini generation failed; reserved budget is held for this failed task.");
 const text=Array.isArray(data?.candidates?.[0]?.content?.parts)?data.candidates[0].content.parts.map((p:{text?:string})=>p.text||"").join(""):"";
 const pi=Number(data?.usageMetadata?.promptTokenCount),po=(Number(data?.usageMetadata?.candidatesTokenCount)||0)+(Number(data?.usageMetadata?.thoughtsTokenCount)||0);
 if(!text.trim()||!Number.isInteger(pi)||pi<1)throw Error("Gemini response or usage metadata missing; reserved budget remains held.");
 const actual=usd(pi,po),settle=await a.db.rpc("studio_content_budget_settle",{p_task_id:a.task,p_reserved_usd:reserve,p_actual_usd:actual});
 if(settle.error)throw Error("Usage settlement failed; further generation stopped.");
 return {output:json(text),promptTokens:pi,outputTokens:po,costUsd:actual};
}
export async function GET(req:Request){
 const f=await getFounderContext();if(!f)return NextResponse.json({error:"Verified founder identity required."},{status:401});
 const url=new URL(req.url);
 if(url.searchParams.get("history")==="1"){
  const all=await f.supabase.rpc("studio_task_list",{p_status:null});
  if(all.error||!Array.isArray(all.data))return NextResponse.json({error:"Production history could not be loaded."},{status:503});
  const history=all.data.filter((t:O)=>PROJECTS.includes(String(t.project_id))).slice(0,100);
  return NextResponse.json({ok:true,history});
 }
 const taskId=url.searchParams.get("task_id");
 if(taskId){
  const result=await f.supabase.rpc("studio_content_review_get",{p_task_id:taskId});
  if(result.error||!result.data)return NextResponse.json({error:"Review package not found."},{status:404});
  const { data: published } = await f.supabase.from("website_content").select("slug").eq("task_id",taskId).eq("status","published").maybeSingle();
  return NextResponse.json({ok:true,...result.data,website_url:published?.slug?"/stories/"+published.slug:null});
 }
 const list=await f.supabase.rpc("studio_task_list",{p_status:"awaiting_founder"});
 if(list.error||!Array.isArray(list.data)||!list.data.length)return NextResponse.json({ok:true,review:null});
 const result=await f.supabase.rpc("studio_content_review_get",{p_task_id:list.data[0].id});
 if(result.error||!result.data)return NextResponse.json({error:"Review package could not be loaded."},{status:503});
 const { data: published } = await f.supabase.from("website_content").select("slug").eq("task_id",list.data[0].id).eq("status","published").maybeSingle();
 return NextResponse.json({ok:true,...result.data,website_url:published?.slug?"/stories/"+published.slug:null});
}
export async function POST(req:Request){
 const f=await getFounderContext();if(!f)return NextResponse.json({error:"Verified founder identity required."},{status:401});
 const key=process.env.GEMINI_API_KEY;if(!key)return NextResponse.json({error:"Gemini API is not configured."},{status:503});
 let b:O;try{b=await req.json() as O;}catch{return NextResponse.json({error:"Invalid JSON."},{status:400});}
 const project=typeof b.project_id==="string"?b.project_id:"",brief=typeof b.brief==="string"?b.brief.trim():"",title=typeof b.title==="string"?b.title.slice(0,140):"Content task";
 if(!PROJECTS.includes(project))return NextResponse.json({error:"Project not in pilot scope."},{status:400});
 if(!brief||brief.length>5000)return NextResponse.json({error:"Brief must be 1–5,000 characters."},{status:400});
 const pr=await f.supabase.from("projects").select("id,title").eq("id",project).maybeSingle();if(pr.error||!pr.data)return NextResponse.json({error:"Project unavailable."},{status:404});
 const registry=await f.supabase.rpc("studio_agent_profile_list");if(registry.error||!Array.isArray(registry.data))return NextResponse.json({error:"Registry unavailable."},{status:503});
 const s=registry.data.find((x:O)=>x.id===agentId("story-scriptwriter",f.userId)),p=registry.data.find((x:O)=>x.id===agentId("creative-producer",f.userId));
 const valid=(x:O|undefined)=>!!x&&x.enabled===true&&x.execution_mode==="on_demand"&&x.provider===PROVIDER&&x.model===MODEL&&x.autonomy_tier==="bounded"&&Array.isArray(x.project_scope)&&x.project_scope.includes(project)&&Array.isArray(x.tool_allowlist)&&x.tool_allowlist.length===0&&Number((x.execution_limits as O)?.max_cost_usd)===LIMIT;
 if(!valid(s)||!valid(p))return NextResponse.json({error:"Content agents are not configured for the approved cap."},{status:409});
 const task=await f.supabase.rpc("studio_task_create",{p_title:title,p_objective:brief,p_priority:"normal",p_acceptance_criteria:["Brain work order","Script and caption","Producer review","Founder approval; no publishing"]});
 if(task.error||typeof task.data!=="string")return NextResponse.json({error:"Task creation failed."},{status:503});
 const taskId=task.data;
 const save=async(id:string,n:number,r:R)=>{const x=await f.supabase.rpc("studio_content_record_run",{p_task_id:taskId,p_project_id:project,p_agent_id:id,p_run_number:n,p_provider:PROVIDER,p_model:MODEL,p_status:"succeeded",p_output:r.output,p_prompt_tokens:r.promptTokens,p_output_tokens:r.outputTokens,p_cost_usd:r.costUsd});if(x.error)throw Error("Could not save run audit.");};
 const fail=async(message:string)=>f.supabase.rpc("studio_content_task_finish",{p_task_id:taskId,p_project_id:project,p_status:"failed",p_output:{error:message}});
 try{
  const [m,i]=await Promise.all([f.supabase.rpc("studio_memory_list",{p_status:"approved"}),f.supabase.rpc("studio_instruction_list",{p_scope:"project"})]);
  const context={project:pr.data.title,memory:Array.isArray(m.data)?m.data.filter((x:O)=>x.status==="approved").slice(0,8):[],instructions:Array.isArray(i.data)?i.data.filter((x:O)=>x.status==="approved"&&(x.scope_ref===project||x.scope==="global")).slice(0,6):[]};
  const brain=await generate({key,instruction:"You are The Brain. Create a bounded creative work order for Story & Scriptwriter followed by Creative Producer. No invented facts or external actions. JSON keys: objective, scriptwriter_brief, producer_brief, founder_constraints.",input:{brief,context},maxOut:2000,task:taskId,project,db:f.supabase});await save("brain",1,brain);
  const story=await generate({key,instruction:String(s.system_instruction),input:{brief,work_order:brain.output.scriptwriter_brief||brain.output,context},maxOut:4500,task:taskId,project,db:f.supabase});await save(String(s.id),2,story);
  const producer=await generate({key,instruction:String(p.system_instruction),input:{brief,work_order:brain.output.producer_brief||brain.output,script:story.output,context},maxOut:3000,task:taskId,project,db:f.supabase});await save(String(p.id),3,producer);
  const total=Number((brain.costUsd+story.costUsd+producer.costUsd).toFixed(6));
  const pack={task_id:taskId,project_id:project,brain_work_order:brain.output,scriptwriter:story.output,creative_producer:producer.output,publication_status:"not_published",founder_approval_required:true,budget:{limit_usd:LIMIT,actual_usd:total}};
  const done=await f.supabase.rpc("studio_content_task_finish",{p_task_id:taskId,p_project_id:project,p_status:"awaiting_founder",p_output:pack});if(done.error)throw Error("Could not save Founder review package.");
  return NextResponse.json({ok:true,task_id:taskId,status:"awaiting_founder",package:pack});
 }catch(e){const message=e instanceof Error?e.message:"Workflow failed.";await fail(message);console.error("[content-team]",{taskId,message});return NextResponse.json({error:message,task_id:taskId,status:"failed"},{status:502});}
}