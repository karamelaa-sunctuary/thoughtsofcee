"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Project = { id: string; title: string };
type KitFile = { name: string; content: string; size_bytes: number };
type KitItem = {
  id: string;
  title: string;
  file: string;
  source_status?: string;
  review_status?: "pending" | "approved" | "changes_requested";
  founder_note?: string;
  pin?: boolean;
};
type Handoff = { item_id: string; item_title: string; status: string; content_task_id?: string | null; content_task_status?: string; production_job_id?: string | null; production_status?: string | null; production_review_status?: string | null; error_message?: string | null };\ntype KitImport = {
  id: string;
  project_id: string;
  archive_name: string;
  item_count: number;
  status: string;
  created_at: string;
  manifest: {
    project?: string;
    version?: string;
    timezone?: string;
    global_status?: string;
    publishing_authorized?: boolean;
    instruction?: string;
    items?: KitItem[];
    supporting_files?: string[];
  };
  files: KitFile[];
};

const PROJECT_FALLBACK = "d1f3b614-504e-4b77-8b0f-3635a0138712";

export default function LaunchKitImporter() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState(PROJECT_FALLBACK);
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imports, setImports] = useState<KitImport[]>([]);\n  const [handoffs, setHandoffs] = useState<Handoff[]>([]);\n  const [handoffBusy, setHandoffBusy] = useState("");
  const [activeId, setActiveId] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyItem, setBusyItem] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});

  const activeImport = useMemo(() => imports.find((item) => item.id === activeId) ?? imports[0] ?? null, [imports, activeId]);
  const manifestItems = activeImport?.manifest.items ?? [];
  const fileMap = useMemo(() => new Map((activeImport?.files ?? []).map((item) => [item.name, item.content])), [activeImport]);

  async function loadImports(nextProjectId = projectId) {
    const response = await fetch("/api/studio/launch-kit/import?project_id=" + encodeURIComponent(nextProjectId), { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Imported Launch Kits could not be loaded.");
    const rows = Array.isArray(data.imports) ? data.imports as KitImport[] : [];
    setImports(rows);
    setActiveId((current) => rows.some((row) => row.id === current) ? current : rows[0]?.id ?? "");
  }

  useEffect(() => {
    let alive = true;
    fetch("/api/studio/assets", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        if (!alive || !Array.isArray(data.projects)) return;
        const available = (data.projects as Project[]).filter((item) => item.id === PROJECT_FALLBACK || item.id === "4dbf44af-bbc0-4595-b732-aaa79dc95d8c");
        setProjects(available);
        if (available.length && !available.some((item) => item.id === PROJECT_FALLBACK)) setProjectId(available[0].id);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    loadImports().catch((e) => setError(e instanceof Error ? e.message : "Launch Kits could not be loaded."));
    // Initial load only; project changes are handled by the selector.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function selectImport(nextId: string) {\n    setActiveId(nextId);\n    try {\n      const response = await fetch("/api/studio/launch-kit/handoff?import_id=" + encodeURIComponent(nextId), { cache: "no-store" });\n      const data = await response.json();\n      if (response.ok) setHandoffs(Array.isArray(data.handoffs) ? data.handoffs as Handoff[] : []);\n    } catch { setHandoffs([]); }\n  }\n\n  async function changeProject(nextId: string) {
    setProjectId(nextId);
    setError("");
    try { await loadImports(nextId); }
    catch (e) { setError(e instanceof Error ? e.message : "Launch Kits could not be loaded."); }
  }

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("project_id", projectId);
      const response = await fetch("/api/studio/launch-kit/import", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The Launch Kit could not be imported.");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setMessage("Launch Kit imported as a private draft. No social posts were created or scheduled.");
      await loadImports();
      if (data.import?.id) setActiveId(data.import.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The Launch Kit could not be imported.");
    } finally {
      setBusy(false);
    }
  }

  async function handoffItem(item: KitItem) {
    if (!activeImport || item.review_status !== "approved") return;
    setHandoffBusy(item.id); setError(""); setMessage("");
    try {
      const response = await fetch("/api/studio/launch-kit/handoff", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ import_id: activeImport.id, item_ids: [item.id] }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Production handoff failed.");
      const result = Array.isArray(data.results) ? data.results[0] : null;
      if (result?.status === "awaiting_founder" || result?.status === "already_handed_off") {
        setMessage("Sent to Content Team. Its script and producer package will return for a separate Founder review. No assets are approved and nothing is published.");
      } else if (result?.status === "already_processing") {
        setMessage("This item is already being handed to the Content Team.");
      } else {
        throw new Error(result?.error || "This item could not be handed off.");
      }
      await loadImports();
    } catch (e) { setError(e instanceof Error ? e.message : "Production handoff failed."); }
    finally { setHandoffBusy(""); }
  }

  async function reviewItem(item: KitItem, decision: "approved" | "changes_requested") {
    if (!activeImport) return;
    setBusyItem(item.id);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/studio/launch-kit/import", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ import_id: activeImport.id, item_id: item.id, decision, note: notes[item.id] || "" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The review decision could not be saved.");
      setMessage(decision === "approved" ? "Founder review saved for " + item.title + ". This does not publish it." : "Changes requested for " + item.title + ".");
      await loadImports();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The review decision could not be saved.");
    } finally {
      setBusyItem("");
    }
  }

  const approvedCount = manifestItems.filter((item) => item.review_status === "approved").length;

  return <div className="space-y-8">
    <section className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="border border-[#CFC4B7] bg-[#F5F0E9] p-6 sm:p-8">
        <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">Private content intake</p>
        <h2 className="mt-3 text-3xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">BRING THE WHOLE KIT IN.</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#514941]">Upload a Launch Kit ZIP. Studio checks the archive, reads its manifest and text files, then saves a private review workspace under the selected project.</p>
        <form onSubmit={upload} className="mt-6 space-y-4">
          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Project
            <select value={projectId} onChange={(event) => changeProject(event.target.value)} className="mt-2 w-full border border-[#CFC4B7] bg-white p-3 text-sm font-normal text-black">
              {projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
              {!projects.length && <option value={PROJECT_FALLBACK}>Thoughts of Cee</option>}
            </select>
          </label>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Launch Kit ZIP
            <input ref={fileInputRef} type="file" accept=".zip,application/zip" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="mt-2 block w-full border border-[#CFC4B7] bg-white p-3 text-xs font-normal file:mr-3 file:border-0 file:bg-[#EAE4DB] file:px-3 file:py-2 file:text-[10px] file:font-bold file:uppercase file:tracking-wider"/>
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[10px] leading-5 text-[#765D4B]">ZIP up to 8 MB · up to 30 UTF-8 text files · Markdown, CSV and JSON.</p>
            <button disabled={!file || busy} className="bg-black px-5 py-3 text-[10px] font-bold uppercase tracking-[.15em] text-[#F5F0E9] disabled:opacity-40">{busy ? "Importing privately…" : "Import Launch Kit"}</button>
          </div>
        </form>
        {error && <p role="alert" className="mt-4 border-l-2 border-red-700 bg-red-50 p-3 text-xs text-red-900">{error}</p>}
        {message && <p role="status" className="mt-4 border-l-2 border-[#765D4B] bg-[#EAE4DB] p-3 text-xs leading-5 text-[#292522]">{message}</p>}
      </div>
      <aside className="border border-[#CFC4B7] bg-[#EAE4DB] p-6">
        <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">Founder safeguards</p>
        <ul className="mt-4 space-y-3 text-xs leading-5 text-[#514941]">
          <li>• Importing is not approval.</li>
          <li>• Every manifest item starts as pending review.</li>
          <li>• No social post, Buffer schedule or publishing job is created.</li>
          <li>• ZIP paths are checked; encrypted, nested and unsupported files are rejected.</li>
          <li>• Imported files are private to the signed-in Founder account.</li>
        </ul>
        <div className="mt-6 border-t border-[#CFC4B7] pt-4">
          <p className="text-[9px] font-bold uppercase tracking-wider text-[#765D4B]">Review progress</p>
          <p className="mt-2 text-3xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">{approvedCount} / {manifestItems.length}</p>
          <p className="mt-1 text-[10px] text-[#6B625A]">Items reviewed and approved in the selected kit.</p>
        </div>
      </aside>
    </section>

    <section className="border-t border-[#CFC4B7] pt-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">Imported work</p><h2 className="mt-1 text-3xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">YOUR LAUNCH KITS.</h2></div>
        <span className="text-[10px] text-[#765D4B]">{imports.length} saved import(s)</span>
      </div>
      {!imports.length ? <p className="mt-5 border border-dashed border-[#B9AA9A] p-7 text-sm text-[#6B625A]">No Launch Kits imported yet. Upload the ZIP above to create your first private review workspace.</p> : <>
        <div className="mt-5 flex flex-wrap gap-2">
          {imports.map((item) => <button key={item.id} type="button" onClick={() => void selectImport(item.id)} className={"border px-4 py-3 text-left text-xs transition " + (activeImport?.id === item.id ? "border-black bg-[#292522] text-[#F5F0E9]" : "border-[#CFC4B7] bg-[#F5F0E9] hover:border-[#765D4B]")}>
            <span className="block font-semibold">{item.manifest.project || item.archive_name}</span>
            <span className="mt-1 block text-[9px] uppercase tracking-wider opacity-70">{item.item_count} items · {new Date(item.created_at).toLocaleDateString()}</span>
          </button>)}
        </div>
        {activeImport && <div className="mt-5 border border-[#CFC4B7] bg-[#F5F0E9]">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#CFC4B7] p-5">
            <div><p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#765D4B]">Private review package</p><h3 className="mt-1 text-2xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">{activeImport.manifest.project || activeImport.archive_name}</h3><p className="mt-2 text-[10px] text-[#6B625A]">{activeImport.archive_name} · {activeImport.manifest.timezone || "Timezone not specified"} · Version {activeImport.manifest.version || "—"}</p></div>
            <span className="border border-[#CFC4B7] px-3 py-2 text-[9px] font-bold uppercase tracking-wider">Draft · not published</span>
          </div>
          {activeImport.manifest.instruction && <p className="border-b border-[#CFC4B7] bg-[#EAE4DB] p-4 text-xs leading-5 text-[#514941]">{activeImport.manifest.instruction}</p>}
          <div className="divide-y divide-[#CFC4B7]">
            {manifestItems.map((item) => <article key={item.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><p className="text-[9px] font-bold uppercase tracking-[.16em] text-[#765D4B]">{item.id}</p><h4 className="mt-1 text-lg font-semibold">{item.title}</h4><p className="mt-1 text-[10px] text-[#6B625A]">Source: {item.file} {item.pin ? "· Pinned post" : ""}</p></div>
                <span className={"border px-3 py-1.5 text-[9px] font-bold uppercase tracking-wider " + (item.review_status === "approved" ? "border-[#71816B] text-[#42563E]" : item.review_status === "changes_requested" ? "border-[#A56C4D] text-[#8A482C]" : "border-[#CFC4B7] text-[#765D4B]")}>{(item.review_status || "pending").replaceAll("_", " ")}</span>
              </div>
              <details className="mt-4">
                <summary className="cursor-pointer text-[10px] font-bold uppercase tracking-wider text-[#765D4B] underline underline-offset-4">Read source file</summary>
                <pre className="mt-3 max-h-[420px] overflow-auto whitespace-pre-wrap break-words border border-[#CFC4B7] bg-white p-4 text-[11px] leading-5 text-[#292522]">{fileMap.get(item.file) || "The referenced source file is not available in this import."}</pre>
              </details>
              <label className="mt-4 block text-[9px] font-bold uppercase tracking-wider text-[#765D4B]">Founder review note
                <textarea value={notes[item.id] ?? item.founder_note ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))} rows={2} maxLength={1200} placeholder="Add a note or requested refinement…" className="mt-2 w-full border border-[#CFC4B7] bg-white p-3 text-xs font-normal text-black"/>
              </label>
              {handoffs.filter((handoff) => handoff.item_id === item.id).map((handoff) => <div key={handoff.item_id} className="mt-3 w-full border border-[#CFC4B7] bg-[#EAE4DB] p-3 text-[10px] leading-5"><strong className="uppercase tracking-wider">Handoff: {handoff.status.replaceAll("_", " ")}</strong>{handoff.content_task_status && <p>Content Team: {handoff.content_task_status.replaceAll("_", " ")}</p>}{handoff.production_status && <p>Production: {handoff.production_status.replaceAll("_", " ")}{handoff.production_review_status ? " · Founder review: " + handoff.production_review_status.replaceAll("_", " ") : ""}</p>}{handoff.content_task_id && <p><a className="font-bold underline" href={`/studio/content-team?task_id=${handoff.content_task_id}`}>Open Content Team task ↗</a></p>}{handoff.production_job_id && <p><a className="font-bold underline" href={`/studio/production?job_id=${handoff.production_job_id}`}>Open Production Room ↗</a></p>}{handoff.error_message && <p className="text-red-800">{handoff.error_message}</p>}</div>)}\n              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={busyItem === item.id} onClick={() => reviewItem(item, "changes_requested")} className="border border-[#765D4B] px-4 py-2.5 text-[9px] font-bold uppercase tracking-wider text-[#765D4B] disabled:opacity-40">Request changes</button>
                <button type="button" disabled={busyItem === item.id} onClick={() => reviewItem(item, "approved")} className="bg-black px-4 py-2.5 text-[9px] font-bold uppercase tracking-wider text-[#F5F0E9] disabled:opacity-40">{busyItem === item.id ? "Saving…" : "Approve this item"}</button>\n                {item.review_status === "approved" && <button type="button" disabled={handoffBusy === item.id || handoffs.some((h) => h.item_id === item.id && h.status === "processing")} onClick={() => handoffItem(item)} className="border border-[#765D4B] px-4 py-2.5 text-[9px] font-bold uppercase tracking-wider text-[#765D4B] disabled:opacity-40">{handoffBusy === item.id ? "Sending…" : "Send to Content Team"}</button>}
              </div>
            </article>)}
          </div>
          <div className="border-t border-[#CFC4B7] p-5">
            <p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#765D4B]">Supporting files</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {(activeImport.manifest.supporting_files || []).map((name) => <details key={name} className="border border-[#CFC4B7] bg-[#EAE4DB] p-3">
                <summary className="cursor-pointer text-[10px] font-semibold">{name}</summary>
                <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-words text-[10px] leading-5">{fileMap.get(name) || "File not available."}</pre>
              </details>)}
            </div>
          </div>
        </div>}
      </>}
    </section>
  </div>;
}
