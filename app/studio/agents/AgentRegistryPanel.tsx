"use client";
import { useCallback, useEffect, useState } from "react";

type Agent = { id:string; display_name:string; role:string; enabled:boolean; execution_mode:string; autonomy_tier:string; provider?:string|null; model?:string|null };
export default function AgentRegistryPanel() {
 const [agents,setAgents]=useState<Agent[]>([]);
 const [loading,setLoading]=useState(true);
 const [working,setWorking]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const refresh=useCallback(async()=>{
  setLoading(true); setError("");
  try {
   const response=await fetch("/api/studio/agents",{cache:"no-store"});
   const data=await response.json();
   if(!response.ok) throw new Error(data.error||"Registry unavailable.");
   setAgents(data.agents||[]);
  } catch(e) {setError(e instanceof Error?e.message:"Registry unavailable.");}
  finally {setLoading(false);}
 },[]);
 useEffect(()=>{void refresh();},[refresh]);
 async function initialise(){
  setWorking(true);setError("");setNotice("");
  try{
   const response=await fetch("/api/studio/agents",{method:"POST"});
   const data=await response.json();
   if(!response.ok) throw new Error(data.error||"Could not initialise registry.");
   setAgents(data.agents||[]);
   setNotice(`${data.seeded} specialist profiles registered. Execution remains safely disabled until provider and tool configuration is complete.`);
  }catch(e){setError(e instanceof Error?e.message:"Could not initialise registry.");}
  finally{setWorking(false);}
 }
 return <section className="mt-10 border border-[#B9AA9A] bg-[#F5F0E9] p-6">
  <div className="flex flex-wrap items-start justify-between gap-4">
   <div><p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">Bounded autonomy · Registry</p><h2 className="mt-2 text-3xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">THE REAL TEAM REGISTRY</h2><p className="mt-2 max-w-2xl text-xs leading-6 text-[#6B625A]">Registered profiles, role capabilities, approved tools, project scope and execution limits. Profiles are disabled by default; no agent can run until its provider, model, tools and execution adapter are verified.</p></div>
   <button onClick={initialise} disabled={working} className="bg-black px-5 py-3 text-[9px] font-bold uppercase tracking-[.15em] text-[#EAE4DB] disabled:opacity-50">{working?"Initialising…":agents.length?"Refresh / Sync Registry":"Initialise Specialist Registry"}</button>
  </div>
  {notice&&<p className="mt-4 border-l-2 border-[#765D4B] pl-3 text-xs text-[#292522]">{notice}</p>}
  {error&&<p role="alert" className="mt-4 border-l-2 border-red-700 pl-3 text-xs text-red-800">{error}</p>}
  {loading?<p className="mt-5 text-xs text-[#6B625A]">Loading registry…</p>:agents.length===0?<p className="mt-5 text-xs text-[#6B625A]">No specialist profiles registered yet. Initialise the six founding specialists to create their role and permission records.</p>:
   <div className="mt-6 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{agents.map(agent=><div key={agent.id} className="border border-[#D4C9BE] bg-[#EAE4DB] p-4"><div className="flex items-start justify-between gap-3"><p className="text-sm font-semibold">{agent.display_name}</p><span className="text-[8px] uppercase tracking-wider text-[#765D4B]">{agent.enabled&&agent.execution_mode!=="disabled"?"Enabled":"Disabled"}</span></div><p className="mt-1 text-[10px] uppercase tracking-wider text-[#765D4B]">{agent.role}</p><p className="mt-3 text-[9px] text-[#6B625A]">Policy: {agent.autonomy_tier} · Mode: {agent.execution_mode}</p><p className="mt-1 text-[9px] text-[#6B625A]">Provider: {agent.provider||"Not configured"} · Model: {agent.model||"Not configured"}</p></div>)}</div>}
  <p className="mt-5 text-[10px] leading-5 text-[#765D4B]">Security default: zero paid-tool allowance, empty tool allowlist, no project scope, and execution disabled until explicitly configured.</p>
 </section>;
}
