import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { BrainCircuit } from "lucide-react";
import BrainConsole from "./BrainConsole";
import { getFounderContext } from "@/lib/supabase/founder";

function safeMatch(a: string, b: string) {
  const left = Buffer.from(a); const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export default async function BrainPage() {
  const secret = process.env.STUDIO_SESSION_SECRET;
  if (!secret || !process.env.STUDIO_ACCESS_CODE) redirect("/studio/access");
  const expected = createHmac("sha256", secret).update("thoughts-of-cee-studio").digest("hex");
  const store = await cookies();
  const token = store.get("toc_studio_session")?.value ?? "";
  if (!safeMatch(token, expected)) redirect("/studio/access");
  const founder = await getFounderContext();
  let configured = false;
  if (founder && process.env.GEMINI_API_KEY) {
    const { data: profiles, error } = await founder.supabase.rpc("studio_agent_profile_list");
    const brain = !error && Array.isArray(profiles)
      ? profiles.find((item: { id?: string; enabled?: boolean; execution_mode?: string; autonomy_tier?: string; provider?: string | null; model?: string | null; execution_limits?: Record<string, unknown> }) => item.id === "brain")
      : null;
    const limits = brain?.execution_limits ?? {};
    configured = Boolean(
      brain?.enabled === true &&
      brain.execution_mode === "on_demand" &&
      brain.autonomy_tier === "bounded" &&
      brain.provider === "google" &&
      brain.model &&
      Number(limits.max_tokens) > 0 &&
      Number(limits.max_cost_usd) > 0
    );
  }

  return <main className="min-h-screen bg-[#EAE4DB] text-black">
    <header className="flex items-center justify-between border-b border-[#CFC4B7] px-5 py-4 sm:px-9"><p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">FOUNDER STUDIO / INTELLIGENCE</p><Link href="/studio" className="text-[10px] font-bold uppercase tracking-[.16em] text-[#765D4B]">← Studio home</Link></header>
    <div className="mx-auto max-w-[1120px] px-5 py-10 sm:px-9 sm:py-14">
      <div className="flex items-center gap-3 text-[#765D4B]"><BrainCircuit size={22}/><p className="text-[10px] font-bold uppercase tracking-[.22em]">Central intelligence · supervised pilot</p></div>
      <h1 className="mt-5 text-[clamp(3.5rem,8vw,7rem)] leading-[.82] tracking-[-.05em] [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">THE BRAIN.</h1>
      <p className="mt-6 max-w-2xl text-sm leading-7 text-[#514941]">Your central coordinator. Give it an objective, ask it to challenge a plan or prepare specialist work orders. The Brain uses the enabled Gemini registry profile and approved shared project memory. This is still a supervised chat: conversation history is not saved yet, and independent specialist delegation remains gated until its task, approval and audit paths are verified.</p>
      <div className="mt-7 flex flex-wrap items-center gap-3 text-[9px] font-bold uppercase tracking-[.14em]">
        <span className={configured ? "border border-[#9C8B78] bg-[#F5F0E9] px-3 py-2 text-[#514941]" : "border border-[#B98B69] bg-[#F5F0E9] px-3 py-2 text-[#765D4B]"}>{configured ? "Brain registry + Gemini ready" : "Brain setup incomplete"}</span>
        <span className="border border-[#CFC4B7] px-3 py-2 text-[#765D4B]">One Gemini call per message · max $0.05 estimated request cap</span>
        <span className="border border-[#CFC4B7] px-3 py-2 text-[#765D4B]">No autonomous publishing</span>
        <span className="border border-[#CFC4B7] px-3 py-2 text-[#765D4B]">Founder approval required</span>
      </div>
      <div className="mt-7"><Link href="/studio/content-team" className="inline-flex items-center gap-2 bg-black px-5 py-3 text-[10px] font-bold uppercase tracking-[.15em] text-[#EAE4DB]">Open Content Team workspace →</Link></div>
      <div className="mt-9"><BrainConsole configured={configured}/></div>
    </div>
  </main>;
}
