"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, RefreshCw, Video } from "lucide-react";

type ProductionItem = {
  job_id: string;
  title: string;
  status: string;
  note: string;
  submitted_at: string;
  decided_at: string | null;
  video_url: string;
  publication_status: "private";
};

export default function ProductionApprovalCard() {
  const [item, setItem] = useState<ProductionItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/studio/production/founder-review", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not load the private production review.");
      setItem(data.item || null);
      if (data.item?.note) setNote(data.item.note);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load production review."); }
    finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  async function decide(action: "request_revision" | "approve_final") {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/studio/production/founder-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "The Founder decision could not be saved.");
      setMessage(data.message || "Decision saved.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "The Founder decision could not be saved."); }
    finally { setBusy(false); }
  }

  if (loading) return <p className="text-sm text-[#765D4B]">Checking private video submissions…</p>;
  if (!item) return <p className="text-xs text-[#6B625A]">No private production video is currently waiting for review.</p>;

  const statusLabel = item.status.replaceAll("_", " ");
  return <article className="rounded-lg border border-[#B9AA9A] bg-[#F5F0E9] p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.14em] text-[#765D4B]"><Video size={15}/> Private video production</div>
      <span className="border border-[#CFC4B7] px-2 py-1 text-[9px] font-bold uppercase tracking-wider">{statusLabel}</span>
    </div>
    <h3 className="mt-3 text-lg font-semibold">{item.title}</h3>
    <p className="mt-1 text-xs text-[#6B625A]">Saved privately · Not published · Founder decision required</p>
    <video controls playsInline preload="metadata" src={item.video_url} className="mt-4 max-h-[65vh] w-auto max-w-full bg-black"/>
    {item.status === "revision_requested" && <p className="mt-3 border-l-2 border-[#765D4B] pl-3 text-xs leading-5">Revision requested: {item.note || "Instructions saved."}</p>}
    {item.status === "approved_private" && <p className="mt-3 border-l-2 border-[#765D4B] pl-3 text-xs leading-5">Approved privately. Publishing remains a separate Founder decision.</p>}
    <label className="mt-4 block text-xs font-semibold text-[#514941]">Founder revision notes
      <textarea value={note} onChange={e => setNote(e.target.value)} rows={3} maxLength={4000} placeholder="Describe the scene order, dialogue, captions, pacing or visual changes needed…" className="mt-2 w-full border border-[#CFC4B7] bg-white p-3 text-sm font-normal leading-6"/>
    </label>
    {message && <p role="status" className="mt-3 border border-[#B9AA9A] bg-white p-3 text-sm">{message}</p>}
    {error && <p role="alert" className="mt-3 border border-[#B98B69] bg-white p-3 text-sm text-[#765D4B]">{error}</p>}
    <div className="mt-4 flex flex-wrap gap-2">
      <button disabled={busy || !note.trim()} onClick={() => void decide("request_revision")} className="inline-flex items-center gap-2 border border-[#765D4B] px-4 py-2 text-xs font-semibold disabled:opacity-50"><RefreshCw size={14}/> Request revision</button>
      <button disabled={busy || item.status === "approved_private" || item.status === "revision_requested"} onClick={() => void decide("approve_final")} className="inline-flex items-center gap-2 bg-black px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"><Check size={14}/> Approve final video</button>
      <Link href="/studio/production" className="inline-flex items-center border border-[#CFC4B7] px-4 py-2 text-xs font-semibold">Open production room</Link>
    </div>
    <p className="mt-3 text-[10px] text-[#6B625A]">Approval here records a private Founder decision only. It never publishes or shares the video.</p>
  </article>;
}
