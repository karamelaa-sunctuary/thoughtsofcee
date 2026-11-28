import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function diagnostic(error: unknown) { const e=error&&typeof error==="object"?error as Record<string,unknown>:{}; return {code:typeof e.code==="string"?e.code.slice(0,40):undefined,message:error instanceof Error?error.message.replace(/https?:\/\/\S+/g,"[url]").slice(0,160):"Unknown error"}; }
export async function GET() {
 const founder=await getFounderContext(); if(!founder) return NextResponse.json({error:"Verified founder identity required."},{status:401});
 const {data,error}=await founder.supabase.rpc("studio_agent_profile_list");
 if(error){console.error("[agent-registry] list failed",diagnostic(error));return NextResponse.json({error:"Agent registry could not be loaded."},{status:503});}
 return NextResponse.json({ok:true,autonomyPolicy:"bounded",agents:Array.isArray(data)?data:[]});
}
export async function POST() {
 const founder=await getFounderContext(); if(!founder) return NextResponse.json({error:"Verified founder identity required."},{status:401});
 const {data,error}=await founder.supabase.rpc("studio_agent_profile_seed");
 if(error){console.error("[agent-registry] seed failed",diagnostic(error));return NextResponse.json({error:"Specialist profiles could not be initialised."},{status:503});}
 const agents=Array.isArray(data)?data:[];
 return NextResponse.json({ok:true,autonomyPolicy:"bounded",seeded:agents.length,executionEnabled:false,message:"Profiles are registered but disabled until provider/model, approved tools, and execution adapters are configured.",agents},{status:201});
}
