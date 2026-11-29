"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, RefreshCw, X, Clock3, Inbox } from "lucide-react";
import ProductionApprovalCard from "./ProductionApprovalCard";

type Item = Record<string, unknown> & { id: string; title?: string; content?: string; objective?: string; status?: string; scope?: string; memory_type?: string; priority?: string };

function label(value: unknown) { return typeof value === "string" ? value.replaceAll("_", " ") : ""; }

export default function ApprovalInbox() {
  const [memory, setMemory] = useState<Item[]>([]);
  const [instructions, setInstructions] = useState<Item[]>([]);
  const [tasks, setTasks] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState<{id:string; data:Record<string, any>} | null>(null);
  const [revisionNotes, setRevisionNotes] = useState<Record<string,string>>({});
  const [previewBusy, setPreviewBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const responses = await Promise.all([
        fetch("/api/studio/departments/memory", { cache: "no-store" }),
        fetch("/api/studio/departments/instructions", { cache: "no-store" }),
        fetch("/api/studio/departments/tasks?status=review"),
        fetch("/api/studio/departments/tasks?status=awaiting_founder"),
      ]);
      const payloads = await Promise.all(responses.map(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data?.error || (r.status === 401 ? "Founder authentication is required. Sign in to the founder account, then reload." : "The approval queue could not be loaded."));
        return data;
      }));
      setMemory((payloads[0].items ?? []).filter((x: Item) => ["draft", "pending_review"].includes(String(x.status))));
      setInstructions((payloads[1].items ?? []).filter((x: Item) => ["draft", "pending_review"].includes(String(x.status))));
      const combined = [...(payloads[2].items ?? []), ...(payloads[3].items ?? [])];
      setTasks(Array.from(new Map(combined.map((x: Item) => [x.id, x])).values()));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load approvals.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function openPreview(item: Item) {
    setPreviewBusy(item.id); setError("");
    try {
      const r = await fetch(`/api/studio/departments/tasks/${item.id}`, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "The agent work preview could not be loaded.");
      setPreview({ id: item.id, data: d });
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load preview."); }
    finally { setPreviewBusy(null); }
  }

  async function act(resource: "memory" | "instructions" | "tasks", item: Item, decision?: string) {
    const key = resource + ":" + item.id;
    setBusy(key); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/studio/departments/${resource}/${item.id}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: resource === "tasks" ? JSON.stringify({ decision, rationale: decision === "changes_requested" ? (revisionNotes[item.id]?.trim() || "Please revise this work and return an updated version for Founder review.") : "Founder decision recorded in the Studio approval inbox." }) : "{}",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || "The decision could not be saved.");
      if (resource === "tasks" && decision === "changes_requested") {
        const revision = await fetch("/api/studio/content/revise", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ task_id: item.id, rationale: revisionNotes[item.id]?.trim() || "Please revise the work and return an improved complete version for Founder review." }),
        });
        const revised = await revision.json().catch(() => ({}));
        if (!revision.ok) throw new Error(revised.error || "The team recorded your notes, but could not complete the revision.");
        setNotice("The team has revised the work and returned it for your review. The original task budget still applies.");
        setPreview(null);
      } else {
        setNotice(resource === "tasks" ? (decision === "approved" ? "Task approved and saved as a private website draft. It is not live." : `Task ${label(decision)}.`) : `${resource === "memory" ? "Memory" : "Instruction"} approved.`);
      }
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "The decision could not be saved."); }
    finally { setBusy(null); }
  }

  function Card({ item, kind }: { item: Item; kind: "memory" | "instructions" | "tasks" }) {
    const key = kind + ":" + item.id;
    const heading = typeof item.title === "string" ? item.title : "Untitled task";
    const body = kind === "tasks" ? item.objective : item.content;
    return <article className="rounded-lg border border-[#CFC4B7] bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2 text-[9px] font-bold uppercase tracking-[.13em] text-[#765D4B]">
        <span>{label(kind === "memory" ? item.memory_type : kind === "instructions" ? item.scope : item.priority) || kind}</span>
        <span>·</span><span>{label(item.status)}</span>
      </div>
      <h3 className="mt-2 text-lg font-semibold">{heading}</h3>
      {typeof body === "string" && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#514941]">{body}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {kind === "tasks" ? <>
          <button disabled={previewBusy === item.id} onClick={() => void openPreview(item)} className="inline-flex items-center gap-2 border border-[#765D4B] px-4 py-2 text-xs font-semibold disabled:opacity-50">{previewBusy === item.id ? "Loading preview…" : "Review full package"}</button>
          <button disabled={busy === key} onClick={() => void act(kind, item, "approved")} className="inline-flex items-center gap-2 bg-black px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"><Check size={14}/> Approve</button>
          <button disabled={busy === key} onClick={() => void act(kind, item, "changes_requested")} className="inline-flex items-center gap-2 border border-[#CFC4B7] px-4 py-2 text-xs font-semibold disabled:opacity-50"><RefreshCw size={14}/> Request changes</button>
          <button disabled={busy === key} onClick={() => void act(kind, item, "rejected")} className="inline-flex items-center gap-2 border border-[#CFC4B7] px-4 py-2 text-xs font-semibold disabled:opacity-50"><X size={14}/> Reject</button>
        </> : <button disabled={busy === key} onClick={() => void act(kind, item)} className="inline-flex items-center gap-2 bg-black px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"><Check size={14}/> Approve {kind === "memory" ? "memory" : "instruction"}</button>}
      </div>
      {kind === "tasks" && <label className="mt-3 block text-xs font-semibold text-[#514941]">Revision instructions (optional)<textarea value={revisionNotes[item.id] || ""} onChange={e => setRevisionNotes(prev => ({ ...prev, [item.id]: e.target.value }))} rows={3} maxLength={4000} placeholder="Tell the team exactly what to change before you request revisions…" className="mt-2 w-full border border-[#CFC4B7] bg-[#F5F0E9] p-3 text-sm font-normal leading-6"/></label>}
    </article>;
  }

  const total = memory.length + instructions.length + tasks.length;
  return <section className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#765D4B]">Founder control</p><h2 className="mt-1 text-2xl font-semibold">Your approval inbox</h2><p className="mt-1 text-xs text-[#6B625A]">Nothing is published or approved without your decision.</p></div>
      <button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 border border-[#CFC4B7] px-3 py-2 text-xs font-semibold disabled:opacity-50"><RefreshCw size={14}/> Refresh</button>
    </div>
    {notice && <p role="status" className="border border-[#9C8B78] bg-white p-3 text-sm">{notice}</p>}
    {error && <p role="alert" className="border border-[#B98B69] bg-white p-3 text-sm text-[#765D4B]">{error}</p>}
    <section className="space-y-3"><h3 className="text-sm font-bold">Private video productions</h3><ProductionApprovalCard /></section>
    {preview && <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-3 sm:p-8" role="dialog" aria-modal="true" aria-label="Agent work preview"><div className="mx-auto max-w-4xl border border-[#CFC4B7] bg-[#EAE4DB] p-5 shadow-xl sm:p-8"><div className="flex items-start justify-between gap-4"><div><p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">Founder review · full package</p><h2 className="mt-2 text-3xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">{String(preview.data.task?.title || "Agent work")}</h2></div><button onClick={() => setPreview(null)} className="border border-[#CFC4B7] px-3 py-2 text-xs">Close</button></div><div className="mt-6 space-y-5"><section><h3 className="text-xs font-bold uppercase tracking-wider text-[#765D4B]">Brain work order</h3><div className="mt-2 grid gap-3 sm:grid-cols-2">{([["Purpose",preview.data.package?.brain_work_order?.objective],["For Story & Scriptwriter",preview.data.package?.brain_work_order?.scriptwriter_brief],["For Creative Producer",preview.data.package?.brain_work_order?.producer_brief],["Founder guardrails",preview.data.package?.brain_work_order?.founder_constraints]] as [string,unknown][]).filter(([,value])=>value!==undefined&&value!==null&&value!=="").map(([heading,value])=><article key={heading} className="border border-[#CFC4B7] bg-[#F5F0E9] p-4"><h4 className="text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">{heading}</h4><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{typeof value==="string"?value:Array.isArray(value)?value.map(String).join("\n• "):JSON.stringify(value,null,2)}</p></article>)}</div></section><section><h3 className="text-xs font-bold uppercase tracking-wider text-[#765D4B]">Script & carousel</h3><p className="mt-2 text-sm">{String(preview.data.package?.scriptwriter?.concept || "")}</p><div className="mt-3 grid gap-3 sm:grid-cols-2">{(Array.isArray(preview.data.package?.scriptwriter?.slides) ? preview.data.package.scriptwriter.slides : []).map((slide:any,i:number)=><article key={slide.number || i} className="border border-[#CFC4B7] bg-[#F5F0E9] p-4"><p className="text-[9px] font-bold uppercase tracking-wider text-[#765D4B]">Slide {slide.number || i+1}</p><p className="mt-3 text-lg leading-7">{String(slide.dialogue || "")}</p><p className="mt-3 border-l-2 border-[#765D4B] pl-3 text-xs font-semibold">{String(slide.on_image_text || "")}</p><p className="mt-3 text-xs leading-5 text-[#6B625A]">{String(slide.visual_beat || "")}</p></article>)}</div><div className="mt-3 border border-[#CFC4B7] bg-[#F5F0E9] p-4"><p className="text-[9px] font-bold uppercase tracking-wider text-[#765D4B]">Caption</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{String(preview.data.package?.scriptwriter?.caption || "")}</p></div></section><section><h3 className="text-xs font-bold uppercase tracking-wider text-[#765D4B]">Creative Producer review</h3><div className="mt-2 border border-[#CFC4B7] bg-[#F5F0E9] p-4 text-sm leading-6"><p>{String(preview.data.package?.creative_producer?.verdict || "")}</p><p className="mt-2">{String(preview.data.package?.creative_producer?.art_direction || "")}</p><pre className="mt-3 whitespace-pre-wrap text-xs">{JSON.stringify({asset_gaps:preview.data.package?.creative_producer?.asset_gaps,continuity_checks:preview.data.package?.creative_producer?.continuity_checks,revision_requests:preview.data.package?.creative_producer?.revision_requests},null,2)}</pre></div></section></div><div className="mt-6 flex justify-end"><button onClick={() => setPreview(null)} className="bg-black px-5 py-3 text-xs font-bold uppercase tracking-wider text-white">Back to decisions</button></div></div></div>}
    {loading ? <p className="py-8 text-sm text-[#765D4B]">Loading your approval queue…</p> : total === 0 ? <div className="border border-dashed border-[#B9AA9A] bg-[#F5F0E9] px-5 py-12 text-center"><Inbox className="mx-auto mb-3 text-[#765D4B]" size={26}/><p className="font-semibold">Nothing waiting for your approval.</p><p className="mt-2 text-xs text-[#6B625A]">New memory drafts, instructions and completed agent tasks will appear here.</p></div> : <>
      {tasks.length > 0 && <section className="space-y-3"><h3 className="flex items-center gap-2 text-sm font-bold"><Clock3 size={16}/> Work awaiting your decision ({tasks.length})</h3>{tasks.map(item => <Card key={item.id} item={item} kind="tasks"/>)}</section>}
      {memory.length > 0 && <section className="space-y-3"><h3 className="text-sm font-bold">Memory drafts ({memory.length})</h3><p className="text-xs text-[#6B625A]">Approving makes these records available to the Brain as trusted project knowledge.</p>{memory.map(item => <Card key={item.id} item={item} kind="memory"/>)}</section>}
      {instructions.length > 0 && <section className="space-y-3"><h3 className="text-sm font-bold">Instruction drafts ({instructions.length})</h3><p className="text-xs text-[#6B625A]">Only approve instructions you want the agents to follow as standing guidance.</p>{instructions.map(item => <Card key={item.id} item={item} kind="instructions"/>)}</section>}
    </>}
  </section>;
}
