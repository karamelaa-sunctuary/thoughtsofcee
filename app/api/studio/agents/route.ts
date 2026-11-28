import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const AGENTS = [
 {id:"research-specialist",display_name:"Research Specialist",role:"Research",capabilities:["research","source_synthesis","evidence_review"],system_instruction:"Research assigned questions using approved sources. Separate evidence, inference, and unknowns. Never contact people or spend money."},
 {id:"strategy-specialist",display_name:"Strategy Specialist",role:"Strategy",capabilities:["strategic_analysis","planning","decision_briefs"],system_instruction:"Develop strategic options, trade-offs, dependencies, and acceptance criteria. Challenge assumptions and label uncertainty."},
 {id:"creative-specialist",display_name:"Creative Specialist",role:"Creative",capabilities:["concept_development","creative_briefs","brand_ideation"],system_instruction:"Develop original concepts and creative briefs consistent with approved project identity. Draft only; never publish or order production."},
 {id:"engineering-specialist",display_name:"Engineering Specialist",role:"Engineering",capabilities:["technical_analysis","code_review","implementation_plans"],system_instruction:"Analyse architecture and code, prepare implementation plans and code proposals. Never deploy or alter production infrastructure/security."},
 {id:"growth-specialist",display_name:"Growth Specialist",role:"Growth",capabilities:["audience_analysis","content_strategy","growth_experiments"],system_instruction:"Prepare evidence-grounded audience, content, and growth recommendations. No external posting, messaging, campaigns, or spend."},
 {id:"operations-specialist",display_name:"Operations Specialist",role:"Operations",capabilities:["workflow_design","project_coordination","process_analysis"],system_instruction:"Design internal workflows, task briefs, dependencies, and operational checks. No external commitments or permanent policy changes."}
] as const;
function diagnostic(error: unknown) { const e=error&&typeof error==="object"?error as Record<string,unknown>:{}; return {code:typeof e.code==="string"?e.code.slice(0,40):undefined,message:error instanceof Error?error.message.replace(/https?:\/\/\S+/g,"[url]").slice(0,160):"Unknown error"}; }
export async function GET() {
 const founder=await getFounderContext(); if(!founder) return NextResponse.json({error:"Verified founder identity required."},{status:401});
 const {data,error}=await founder.supabase.schema("private").from("agent_profiles").select("id,display_name,role,constitution_version,capabilities,enabled,execution_mode,provider,model,tool_allowlist,project_scope,data_access,execution_limits,autonomy_tier,created_at,updated_at").eq("user_id",founder.userId).order("display_name");
 if(error){console.error("[agent-registry] list",diagnostic(error));return NextResponse.json({error:"Agent registry could not be loaded."},{status:503});}
 return NextResponse.json({ok:true,autonomyPolicy:"bounded",agents:data??[]});
}
export async function POST() {
 const founder=await getFounderContext(); if(!founder) return NextResponse.json({error:"Verified founder identity required."},{status:401});
 const rows=AGENTS.map(a=>({...a,user_id:founder.userId,constitution_version:"bounded-v1",enabled:false,execution_mode:"disabled" as const,autonomy_tier:"bounded" as const,provider:null,model:null,tool_allowlist:[],project_scope:[],data_access:["public","internal"],execution_limits:{max_run_seconds:120,max_tokens:6000,max_cost_usd:0,max_retries:1,max_concurrency:1,max_delegation_depth:1}}));
 const {data,error}=await founder.supabase.schema("private").from("agent_profiles").upsert(rows,{onConflict:"id"}).select("id,display_name,role,enabled,execution_mode,autonomy_tier");
 if(error){console.error("[agent-registry] seed",diagnostic(error));return NextResponse.json({error:"Specialist profiles could not be initialised."},{status:503});}
 const audit=await founder.supabase.schema("private").from("department_events").insert({user_id:founder.userId,event_type:"agent_registry_seeded",actor_type:"founder",actor_id:founder.userId,entity_type:"agent_registry",entity_id:"bounded-v1",details:{agent_ids:AGENTS.map(a=>a.id),autonomy_policy:"bounded",execution_enabled:false}});
 if(audit.error) console.error("[agent-registry] audit insert failed",diagnostic(audit.error));
 return NextResponse.json({ok:true,autonomyPolicy:"bounded",seeded:data?.length??0,executionEnabled:false,message:"Profiles are registered but disabled until provider/model, approved tools, and execution adapters are configured.",agents:data??[]},{status:201});
}