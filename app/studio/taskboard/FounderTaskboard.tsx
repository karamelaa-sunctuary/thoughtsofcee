"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock3, ClipboardList, RefreshCw, ArrowUpRight, AlertCircle, X } from "lucide-react";

type Item = Record<string, any> & { id: string; title?: string; status?: string };
type Detail = { kind: "task" | "memory" | "instructions" | "production"; item: Item; data?: any };

const label = (value: unknown) => typeof value === "string" ? value.replaceAll("_", " ") : "";
const text = (value: unknown) => typeof value === "string" ? value : "";
const list = (value: unknown) => Array.isArray(value) ? value : [];

function destination(item: Item, kind: string) {
  if (kind === "production") return "/studio/production";
  if (kind === "memory" || kind === "instructions") return "/studio/approvals";
  return "/studio/content-team";
}

export default function FounderTaskboard() {
  const [tasks, setTasks] = useState<Item[]>([]);
  const [memory, setMemory] = useState<Item[]>([]);
  const [instructions, setInstructions] = useState<Item[]>([]);
  const [production, setProduction] = useState<any>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const endpoints = [
        "/api/studio/departments/tasks",
        "/api/studio/departments/memory?status=draft",
        "/api/studio/departments/instructions?scope=global",
        "/api/studio/production/review",
        "/api/studio/production/founder-review",
      ];
      const responses = await Promise.all(endpoints.map(url => fetch(url, { cache: "no-store" })));
      const payloads = await Promise.all(responses.map(async response => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok && response.status !== 404) throw new Error(body.error || "The taskboard could not load all work items.");
        return body;
      }));
      setTasks(list(payloads[0].items).filter((x: Item) => !["approved","completed","cancelled","rejected"].includes(String(x.status))));
      setMemory(list(payloads[1].items).filter((x: Item) => ["draft","pending_review"].includes(String(x.status))));
      setInstructions(list(payloads[2].items).filter((x: Item) => ["draft","pending_review"].includes(String(x.status))));
      const review = payloads[3]?.ok ? payloads[3] : null;
      const founderReview = payloads[4]?.item || null;
      setProduction(review ? { ...review, founder_review_item: founderReview } : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load Founder tasks.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const groups = useMemo(() => ({
    needsReview: tasks.filter(x => ["review","awaiting_founder"].includes(String(x.status))),
    active: tasks.filter(x => ["draft","ready","assigned","running","changes_requested"].includes(String(x.status))),
    blocked: tasks.filter(x => ["blocked","failed"].includes(String(x.status))),
  }), [tasks]);

  async function open(item: Item, kind: Detail["kind"]) {
    setError(""); setNotice(""); setRevision("");
    if (kind === "task") {
      setBusy(true);
      try {
        const response = await fetch(`/api/studio/departments/tasks/${item.id}`, { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Full review package could not be loaded.");
        setDetail({ kind, item, data });
      } catch (e) { setError(e instanceof Error ? e.message : "Could not open task."); }
      finally { setBusy(false); }
    } else setDetail({ kind, item });
  }

  async function decide(decision: "approved" | "changes_requested" | "rejected") {
    if (!detail) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/studio/departments/${detail.kind}/${detail.item.id}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: detail.kind === "task" ? JSON.stringify({ decision, rationale: revision.trim() || (decision === "changes_requested" ? "Please revise and return for Founder review." : "Founder decision recorded in Founder Taskboard.") }) : "{}",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Decision could not be saved.");
      if (detail.kind === "task" && decision === "changes_requested") {
        const run = await fetch("/api/studio/content/revise", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ task_id: detail.item.id, rationale: revision.trim() || "Please revise and return for Founder review." }) });
        const result = await run.json().catch(() => ({}));
        if (!run.ok) throw new Error(result.error || "The request was saved, but the revision run failed.");
      }
      setNotice(decision === "approved" ? "Approved and saved privately. Nothing has been published." : decision === "changes_requested" ? "Revision requested. The task will return for your review." : "Task rejected.");
      setDetail(null); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Decision could not be saved."); }
    finally { setBusy(false); }
  }

  const total = tasks.length + memory.length + instructions.length + (production ? 1 : 0);
  const Card = ({ item, kind, hint }: { item: Item; kind: Detail["kind"]; hint: string }) => (
    <button onClick={() => void open(item, kind)} className="group flex w-full items-center gap-4 rounded-xl border border-[#CFC4B7] bg-[#F5F0E9] p-4 text-left transition hover:border-black hover:bg-white">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EAE4DB] text-black"><ClipboardList size={18}/></span>
      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-black">{text(item.title) || "Untitled task"}</span><span className="mt-1 block text-xs text-black">{hint}</span><span className="mt-1 block text-[10px] font-semibold uppercase tracking-wider text-[#765D4B]">{label(item.status) || kind}</span></span>
      <ArrowUpRight size={17} className="shrink-0 text-black transition group-hover:translate-x-0.5"/>
    </button>
  );

  return <main className="min-h-screen bg-[#EAE4DB] px-4 py-6 text-black sm:px-7 sm:py-9">
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-black">Founder control · one place to start</p><h1 className="mt-2 text-5xl font-black uppercase leading-none tracking-tight sm:text-7xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">YOUR TASKBOARD.</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-black">Everything waiting to be checked, reviewed or moved forward. Open any item to see the full details and the right next action.</p></div>
        <button onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-[#CFC4B7] px-4 py-3 text-xs font-bold uppercase tracking-wider disabled:opacity-50"><RefreshCw size={14}/> Refresh</button>
      </div>
      {notice && <p role="status" className="mt-5 rounded-lg border border-[#CFC4B7] bg-white p-3 text-sm">{notice}</p>}
      {error && <p role="alert" className="mt-5 rounded-lg border border-[#B98B69] bg-white p-3 text-sm text-black">{error}</p>}
      <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["All open items", total, ClipboardList],
          ["Needs your review", groups.needsReview.length + memory.length + instructions.length + (production?.founder_review_item ? 1 : 0), AlertCircle],
          ["In progress", groups.active.length, Clock3],
          ["Blocked / failed", groups.blocked.length, AlertCircle],
        ].map(([title,value,Icon]: any) => <div key={title} className="rounded-xl border border-[#CFC4B7] bg-[#F5F0E9] p-4"><Icon size={17}/><p className="mt-3 text-3xl font-black tabular-nums">{loading ? "—" : value}</p><p className="mt-1 text-[10px] font-bold uppercase tracking-wider">{title}</p></div>)}
      </div>
      {loading ? <p className="py-12 text-sm">Gathering your Studio tasks…</p> : total === 0 ? <div className="mt-8 rounded-xl border border-dashed border-[#B9AA9A] p-12 text-center"><CheckCircle2 className="mx-auto" size={28}/><h2 className="mt-3 text-xl font-bold">You're all caught up.</h2><p className="mt-2 text-sm">No open tasks or reviews were returned by the Studio.</p></div> : <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section className="space-y-3"><div className="flex items-center justify-between"><h2 className="text-lg font-black uppercase">Needs your review</h2><span className="text-xs font-bold">{groups.needsReview.length + memory.length + instructions.length + (production?.founder_review_item ? 1 : 0)}</span></div>
          {groups.needsReview.map(item => <Card key={item.id} item={item} kind="task" hint="Creative package · open full script and producer review"/> )}
          {memory.map(item => <Card key={item.id} item={item} kind="memory" hint="Brain memory · approve or inspect in Approvals"/> )}
          {instructions.map(item => <Card key={item.id} item={item} kind="instructions" hint="Standing instruction · approve or inspect in Approvals"/> )}
          {production?.founder_review_item && <Card item={{ id: production.founder_review_item.job_id, title: production.title, status: production.founder_review_item.status }} kind="production" hint="Private video · watch and approve in Production Room"/>}
          {groups.needsReview.length + memory.length + instructions.length + (production?.founder_review_item ? 1 : 0) === 0 && <p className="rounded-xl border border-dashed border-[#CFC4B7] p-5 text-xs">Nothing is waiting for your decision.</p>}
        </section>
        <section className="space-y-3"><div className="flex items-center justify-between"><h2 className="text-lg font-black uppercase">In progress & attention</h2><span className="text-xs font-bold">{groups.active.length + groups.blocked.length + (production && !production.founder_review_item ? 1 : 0)}</span></div>
          {groups.blocked.map(item => <Card key={item.id} item={item} kind="task" hint="Blocked or failed · open to inspect what needs attention"/> )}
          {groups.active.map(item => <Card key={item.id} item={item} kind="task" hint="Work in progress · open for status and next step"/> )}
          {production && !production.founder_review_item && <Card item={{ id: production.job_id || "production", title: production.title, status: production.video_status || "production_in_progress" }} kind="production" hint="Private video production · open storyboard, voices and video preview"/>}
          {groups.active.length + groups.blocked.length + (production && !production.founder_review_item ? 1 : 0) === 0 && <p className="rounded-xl border border-dashed border-[#CFC4B7] p-5 text-xs">No active or blocked work items.</p>}
        </section>
      </div>}
      <div className="mt-8 flex flex-wrap gap-3 border-t border-[#CFC4B7] pt-5"><Link href="/studio/approvals" className="rounded-lg border border-black px-4 py-3 text-xs font-bold">All approvals ↗</Link><Link href="/studio/content-team" className="rounded-lg border border-black px-4 py-3 text-xs font-bold">Content Team ↗</Link><Link href="/studio/production" className="rounded-lg border border-black px-4 py-3 text-xs font-bold">Production Room ↗</Link></div>
    </div>

    {detail && <div className="fixed inset-0 z-[100] overflow-y-auto bg-black/60 p-3 sm:p-8" role="dialog" aria-modal="true" aria-label="Task details">
      <div className="mx-auto my-4 max-w-4xl rounded-xl border border-[#CFC4B7] bg-[#EAE4DB] p-5 shadow-2xl sm:p-8">
        <div className="flex items-start justify-between gap-4"><div><p className="text-[10px] font-bold uppercase tracking-[.2em]">Founder task · full details</p><h2 className="mt-2 text-3xl font-black">{detail.item.title || "Task details"}</h2><p className="mt-2 text-xs uppercase tracking-wider">{label(detail.item.status)}</p></div><button onClick={() => setDetail(null)} aria-label="Close details" className="rounded-lg border border-[#CFC4B7] p-2"><X size={18}/></button></div>
        {detail.kind === "task" && detail.data && <div className="mt-6 space-y-5">
          <section className="rounded-lg border border-[#CFC4B7] bg-[#F5F0E9] p-4"><h3 className="text-xs font-bold uppercase tracking-wider">Brain work order</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{text(detail.data.package?.brain_work_order?.objective)}</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{text(detail.data.package?.brain_work_order?.scriptwriter_brief)}</p></section>
          <section><h3 className="text-xs font-bold uppercase tracking-wider">Script & story</h3><p className="mt-2 text-sm">{text(detail.data.package?.scriptwriter?.concept)}</p><div className="mt-3 grid gap-3 sm:grid-cols-2">{list(detail.data.package?.scriptwriter?.slides).map((slide:any,index:number)=><article key={slide.number||index} className="rounded-lg border border-[#CFC4B7] bg-[#F5F0E9] p-4"><p className="text-[10px] font-bold uppercase">Slide {slide.number||index+1}</p><p className="mt-3 text-sm leading-6">{text(slide.dialogue)}</p><p className="mt-3 border-l-2 border-[#765D4B] pl-3 text-xs font-semibold">{text(slide.on_image_text)}</p><p className="mt-3 text-xs">{text(slide.visual_beat)}</p></article>)}</div><div className="mt-3 rounded-lg bg-[#F5F0E9] p-4"><p className="text-[10px] font-bold uppercase">Caption</p><p className="mt-2 whitespace-pre-wrap text-sm">{text(detail.data.package?.scriptwriter?.caption)}</p></div></section>
          <section className="rounded-lg border border-[#CFC4B7] bg-[#F5F0E9] p-4"><h3 className="text-xs font-bold uppercase">Creative Producer</h3><p className="mt-2 text-sm">{text(detail.data.package?.creative_producer?.verdict)}</p><p className="mt-2 text-sm">{text(detail.data.package?.creative_producer?.art_direction)}</p>{(["asset_gaps","continuity_checks","revision_requests"] as const).map(key=><div className="mt-3" key={key}><p className="text-[10px] font-bold uppercase">{key.replaceAll("_"," ")}</p><ul className="mt-1 list-disc pl-5 text-xs leading-6">{list(detail.data.package?.creative_producer?.[key]).map((x:any,i:number)=><li key={i}>{String(x)}</li>)}</ul></div>)}</section>
        </div>}
        {detail.kind === "production" && <div className="mt-6 space-y-4"><p className="text-sm">This item is a private video production. Open Production Room for the full storyboard, approved voice tracks, rendering and private preview.</p><Link href="/studio/production" className="inline-flex rounded-lg bg-black px-4 py-3 text-xs font-bold text-white">Open Production Room ↗</Link></div>}
        {(detail.kind === "memory" || detail.kind === "instructions") && <div className="mt-6 rounded-lg border border-[#CFC4B7] bg-[#F5F0E9] p-4"><p className="text-xs font-bold uppercase">{detail.kind === "memory" ? "Memory content" : "Instruction content"}</p><p className="mt-3 whitespace-pre-wrap text-sm leading-6">{text(detail.item.content)}</p></div>}
        {detail.kind === "task" && ["review","awaiting_founder","changes_requested"].includes(String(detail.item.status)) && <section className="mt-6 border-t border-[#CFC4B7] pt-5"><label className="block text-xs font-bold">Revision instructions<textarea value={revision} onChange={e=>setRevision(e.target.value)} rows={4} maxLength={4000} className="mt-2 w-full rounded-lg border border-[#CFC4B7] bg-white p-3 text-sm font-normal" placeholder="Describe exactly what should change…"/></label><div className="mt-4 flex flex-wrap gap-2"><button disabled={busy} onClick={()=>void decide("changes_requested")} className="rounded-lg border border-black px-4 py-3 text-xs font-bold disabled:opacity-50">Request revisions</button><button disabled={busy} onClick={()=>void decide("approved")} className="rounded-lg bg-black px-4 py-3 text-xs font-bold text-white disabled:opacity-50">Approve private draft</button></div></section>}
        {(detail.kind === "memory" || detail.kind === "instructions") && <button disabled={busy} onClick={()=>void decide("approved")} className="mt-5 rounded-lg bg-black px-4 py-3 text-xs font-bold text-white disabled:opacity-50">Approve {detail.kind === "memory" ? "memory" : "instruction"}</button>}
        <div className="mt-6 flex flex-wrap gap-3 border-t border-[#CFC4B7] pt-4"><Link href={destination(detail.item,detail.kind)} className="inline-flex items-center gap-2 rounded-lg border border-black px-4 py-3 text-xs font-bold">Open relevant workspace <ArrowUpRight size={14}/></Link><button onClick={()=>setDetail(null)} className="rounded-lg px-4 py-3 text-xs font-semibold">Close</button></div>
      </div>
    </div>}
  </main>;
}
