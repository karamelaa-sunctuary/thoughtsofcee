import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BRAIN_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const SPECIALIST_MODEL = "gemini-3.1-flash-lite";
const PROVIDER = "google";
const PROJECTS: Record<string,string> = {
  "d1f3b614-504e-4b77-8b0f-3635a0138712": "Thoughts of Cee",
  "4dbf44af-bbc0-4595-b732-aaa79dc95d8c": "Karamelaa AI",
};
const MAX_BRIEF = 5000;
const MAX_ASSETS = 8;

type JsonObject = Record<string, unknown>;
type ModelResult = { output: JsonObject; promptTokens: number|null; outputTokens: number|null };

function parseObject(text: string): JsonObject {
  const cleaned = text.trim().replace(/^\`\`\`(?:json)?\s*/i,"").replace(/\s*\`\`\`$/,"");
  const parsed = JSON.parse(cleaned);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Model returned invalid structured output.");
  return parsed as JsonObject;
}

async function callGemini(apiKey: string, model: string, instruction: string, input: unknown, maxOutputTokens: number): Promise<ModelResult> {
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method:"POST",
    headers:{"Content-Type":"application/json","x-goog-api-key":apiKey},
    body:JSON.stringify({
      systemInstruction:{parts:[{text:instruction}]},
      contents:[{role:"user",parts:[{text:JSON.stringify(input)}]}],
      generationConfig:{temperature:0.55,maxOutputTokens,responseMimeType:"application/json"},
    }),
    cache:"no-store",
    signal:AbortSignal.timeout(90000),
  });
  const data = await response.json().catch(()=>null);
  if (!response.ok) {
    const error = new Error(response.status===429 ? "Gemini quota or rate limit reached." : `Gemini request failed (${response.status}).`);
    (error as Error & {status?:number}).status=response.status;
    throw error;
  }
  const text = Array.isArray(data?.candidates?.[0]?.content?.parts)
    ? data.candidates[0].content.parts.map((p:{text?:string})=>p.text||"").join("").trim() : "";
  if (!text) throw new Error("Gemini returned no structured content.");
  return {
    output:parseObject(text),
    promptTokens:Number.isInteger(data?.usageMetadata?.promptTokenCount)?data.usageMetadata.promptTokenCount:null,
    outputTokens:Number.isInteger(data?.usageMetadata?.candidatesTokenCount)?data.usageMetadata.candidatesTokenCount:null,
  };
}

function profileId(role: "story-scriptwriter"|"creative-producer", userId: string) {
  return `${role}-${userId.replace(/-/g,"").slice(0,12)}`;
}

export async function POST(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({error:"Verified founder identity required."},{status:401});
  const apiKey=process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({error:"Gemini API is not configured."},{status:503});

  let body: JsonObject;
  try { body=await request.json() as JsonObject; } catch { return NextResponse.json({error:"Invalid JSON request."},{status:400}); }
  const projectId=typeof body.project_id==="string"?body.project_id:"";
  const brief=typeof body.brief==="string"?body.brief.trim():"";
  const title=typeof body.title==="string"?body.title.trim().slice(0,140):"Content production request";
  const assetIds=Array.isArray(body.asset_ids)?body.asset_ids.filter((x):x is string=>typeof x==="string").slice(0,MAX_ASSETS):[];

  if (!PROJECTS[projectId]) return NextResponse.json({error:"This pilot is limited to Thoughts of Cee and Karamelaa AI."},{status:400});
  if (!brief || brief.length>MAX_BRIEF) return NextResponse.json({error:`Brief must contain 1–${MAX_BRIEF} characters.`},{status:400});

  const {data:project,error:projectError}=await founder.supabase.from("projects").select("id,title").eq("id",projectId).maybeSingle();
  if (projectError||!project) return NextResponse.json({error:"Project not found or not accessible."},{status:404});

  const {data:profileData,error:profileError}=await founder.supabase.rpc("studio_agent_profile_list");
  if (profileError||!Array.isArray(profileData)) return NextResponse.json({error:"Agent registry is unavailable."},{status:503});
  const scriptProfile=profileData.find((p:JsonObject)=>p.id===profileId("story-scriptwriter",founder.userId));
  const producerProfile=profileData.find((p:JsonObject)=>p.id===profileId("creative-producer",founder.userId));
  const validProfile=(p:JsonObject|undefined,role:string)=>!!p&&p.enabled===true&&p.execution_mode==="on_demand"&&p.provider===PROVIDER&&p.model===SPECIALIST_MODEL&&p.autonomy_tier==="bounded"&&Array.isArray(p.project_scope)&&p.project_scope.includes(projectId)&&Array.isArray(p.tool_allowlist)&&p.tool_allowlist.length===0;
  if (!validProfile(scriptProfile,"scriptwriter")||!validProfile(producerProfile,"producer")) {
    return NextResponse.json({error:"The two content specialists are registered but not yet enabled for on-demand execution. No work was run."},{status:409});
  }

  const {data:assets,error:assetError}=assetIds.length
    ? await founder.supabase.from("studio_assets").select("id,file_name,asset_type,character_name,campaign,slide_number,approval_status,mime_type,size_bytes,prompt").eq("project_id",projectId).in("id",assetIds)
    : {data:[],error:null};
  if (assetError) return NextResponse.json({error:"Asset references could not be loaded."},{status:503});
  if (assetIds.length && (assets?.length||0)!==assetIds.length) return NextResponse.json({error:"One or more assets are not available in this project."},{status:400});

  const {data:taskId,error:taskError}=await founder.supabase.rpc("studio_task_create",{
    p_title:title||"Content production request",
    p_objective:brief,
    p_priority:"normal",
    p_acceptance_criteria:["Brain creates a structured work order","Story & Scriptwriter returns concept, slides and caption","Creative Producer reviews and prepares production direction","Final package is saved for Founder review; nothing is published"],
  });
  if (taskError||typeof taskId!=="string") return NextResponse.json({error:"Could not create the production task."},{status:503});

  const saveRun=async(agentId:string,runNumber:number,result:ModelResult)=>{
    const {error}=await founder.supabase.rpc("studio_content_record_run",{
      p_task_id:taskId,p_project_id:projectId,p_agent_id:agentId,p_run_number:runNumber,
      p_provider:PROVIDER,p_model:runNumber===1?BRAIN_MODEL:SPECIALIST_MODEL,
      p_status:"succeeded",p_output:result.output,p_error:null,
      p_prompt_tokens:result.promptTokens,p_output_tokens:result.outputTokens,
    });
    if(error) throw new Error("The task output could not be saved to the audit trail.");
  };

  const failTask=async(errorText:string)=>{
    await founder.supabase.rpc("studio_content_task_finish",{p_task_id:taskId,p_project_id:projectId,p_status:"failed",p_output:{error:errorText}});
  };

  try {
    const contextResult=await founder.supabase.rpc("studio_memory_list",{p_status:"approved"});
    const instructionResult=await founder.supabase.rpc("studio_instruction_list",{p_scope:"project"});
    const sharedContext={
      project:project.title,
      approved_memory:Array.isArray(contextResult.data)?contextResult.data.filter((m:JsonObject)=>m.status==="approved").slice(0,15):[],
      approved_instructions:Array.isArray(instructionResult.data)?instructionResult.data.filter((i:JsonObject)=>i.status==="approved"&&(i.scope_ref===projectId||i.scope==="global")).slice(0,10):[],
      supplied_assets:assets||[],
    };
    const plan=await callGemini(apiKey,BRAIN_MODEL,
      "You are The Brain, coordinator for a bounded-autonomy creative team. Convert the founder's brief into a concise work order for exactly two internal specialists: Story & Scriptwriter, then Creative Producer. Do not invent project facts. No external actions, publishing, spending, or image generation. Return JSON keys: task_title, objective, acceptance_criteria (array), scriptwriter_brief, producer_brief, founder_constraints.",
      {brief,context:sharedContext},2500);
    const brainId="brain";
    await saveRun(brainId,1,plan);

    const script=await callGemini(apiKey,SPECIALIST_MODEL,
      String(scriptProfile.system_instruction||"You are the Story & Scriptwriter. Produce an original, emotionally truthful creative package. Draft only; no external actions. Return JSON keys concept, emotional_arc, slides, caption, creative_notes, assumptions."),
      {work_order:plan.output.scriptwriter_brief||plan.output,founder_brief:brief,project_context:sharedContext},6000);
    await saveRun(String(scriptProfile.id),2,script);

    const production=await callGemini(apiKey,SPECIALIST_MODEL,
      String(producerProfile.system_instruction||"You are the Creative Producer. Review the script and provide production-ready art direction. Do not publish or generate images. Return JSON keys verdict, art_direction, slide_production_plan, asset_gaps, continuity_checks, revision_requests, founder_decisions."),
      {work_order:plan.output.producer_brief||plan.output,script:script.output,project_context:sharedContext},6000);
    await saveRun(String(producerProfile.id),3,production);

    const packageOutput={task_id:taskId,project_id:projectId,brain_work_order:plan.output,scriptwriter:script.output,creative_producer:production.output,asset_refs:assets||[],publication_status:"not_published",founder_approval_required:true};
    const {error:finishError}=await founder.supabase.rpc("studio_content_task_finish",{
      p_task_id:taskId,p_project_id:projectId,p_status:"awaiting_founder",p_output:packageOutput,
    });
    if(finishError) throw new Error("The finished package could not be moved into Founder review.");
    return NextResponse.json({ok:true,task_id:taskId,status:"awaiting_founder",model:{brain:BRAIN_MODEL,specialists:SPECIALIST_MODEL},package:packageOutput});
  } catch(error) {
    const message=error instanceof Error?error.message:"Content workflow failed.";
    await failTask(message).catch(()=>undefined);
    console.error("[studio-content] workflow failed",{taskId,message});
    return NextResponse.json({error:message,task_id:taskId,status:"failed"},{status:502});
  }
}
