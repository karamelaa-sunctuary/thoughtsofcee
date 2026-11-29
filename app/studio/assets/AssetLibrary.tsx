"use client";

import { useCallback, useEffect, useState } from "react";
import StudioSupabaseSignIn from "./StudioSupabaseSignIn";

type Project = { id: string; title: string };
type Asset = {
  id: string; project_id: string; file_name: string; mime_type: string; size_bytes: number;
  asset_type: string; character_name: string | null; campaign: string | null;
  slide_number: number | null; prompt: string | null; approval_status: string;
  created_at: string; signed_url: string | null;
};

const assetLabels: Record<string, string> = {
  character_reference: "Character reference",
  slide_artwork: "Slide artwork",
  brand_asset: "Brand asset",
  other: "Other",
};

export default function AssetLibrary() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [projectId, setProjectId] = useState("");
  const [assetType, setAssetType] = useState("character_reference");
  const [characterName, setCharacterName] = useState("Mini Kar");
  const [campaign, setCampaign] = useState("");
  const [slideNumber, setSlideNumber] = useState("");
  const [prompt, setPrompt] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = useState({ done: 0, total: 0 });
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [needsAuth, setNeedsAuth] = useState(false);
  const [decisionBusy, setDecisionBusy] = useState<string | null>(null);
  const [previewAsset, setPreviewAsset] = useState<Asset | null>(null);
  const [viewedAssets, setViewedAssets] = useState<string[]>([]);

  const refresh = useCallback(async (selectedProject?: string) => {
    setLoading(true);
    setError("");
    try {
      const query = selectedProject ? `?project_id=${encodeURIComponent(selectedProject)}` : "";
      const response = await fetch(`/api/studio/assets${query}`, { cache: "no-store" });
      const data = await response.json();
      if (response.status === 401) { setNeedsAuth(true); setAssets([]); return; }
      if (!response.ok) throw new Error(data.error || "Asset library could not be loaded.");
      setNeedsAuth(false);
      setProjects(data.projects ?? []);
      setAssets(data.assets ?? []);
      setProjectId((current) => current || data.projects?.[0]?.id || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Asset library could not be loaded.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function uploadAsset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!files.length || !projectId) { setError("Choose a project and at least one image first."); return; }
    if (files.length > 30) { setError("Please upload no more than 30 images per batch."); return; }
    setUploading(true); setError(""); setNotice(""); setUploadProgress({ done: 0, total: files.length });
    const failures: string[] = []; let succeeded = 0;
    try {
      for (let index = 0; index < files.length; index += 1) {
        const currentFile = files[index]; const form = new FormData();
        form.set("file", currentFile); form.set("project_id", projectId); form.set("asset_type", assetType);
        form.set("character_name", assetType === "character_reference" ? characterName : "");
        form.set("campaign", campaign); form.set("slide_number", slideNumber); form.set("prompt", prompt);
        try {
          const response = await fetch("/api/studio/assets", { method: "POST", body: form }); const data = await response.json();
          if (response.status === 401) { setNeedsAuth(true); throw new Error("Founder verification expired. Sign in again to continue."); }
          if (!response.ok) throw new Error(data.error || "Upload failed."); succeeded += 1;
        } catch (e) { failures.push(currentFile.name + ": " + (e instanceof Error ? e.message : "Upload failed")); if (e instanceof Error && e.message.includes("Founder verification")) break; }
        finally { setUploadProgress({ done: index + 1, total: files.length }); }
      }
      setNotice(succeeded + " of " + files.length + " images saved as private draft assets." + (failures.length ? " " + failures.length + " failed; see details below." : " All are awaiting Founder approval."));
      if (failures.length) setError(failures.slice(0, 5).join(" · ") + (failures.length > 5 ? " · and " + (failures.length - 5) + " more" : ""));
      setFiles([]); setCampaign(""); setSlideNumber(""); setPrompt("");
      const input = document.getElementById("studio-asset-file") as HTMLInputElement | null; if (input) input.value = "";
      await refresh(projectId);
    } finally { setUploading(false); setUploadProgress({ done: 0, total: 0 }); }
  }

  const visibleAssets = projectId ? assets.filter((asset) => asset.project_id === projectId) : assets;

  function openAssetPreview(asset: Asset) {
    setPreviewAsset(asset);
    setViewedAssets((current) => current.includes(asset.id) ? current : [...current, asset.id]);
  }

  async function decideAsset(asset: Asset, approval_status: "approved" | "rejected") {
    setDecisionBusy(asset.id); setError(""); setNotice("");
    try {
      const response = await fetch("/api/studio/assets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ asset_id: asset.id, approval_status }),
      });
      const data = await response.json();
      if (response.status === 401) { setNeedsAuth(true); throw new Error("Founder verification is required to approve assets."); }
      if (!response.ok) throw new Error(data.error || "The asset decision could not be saved.");
      setAssets((current) => current.map((item) => item.id === asset.id ? { ...item, approval_status } : item));
      setNotice(approval_status === "approved"
        ? (asset.asset_type === "character_reference" ? asset.character_name + " is now an approved character reference." : asset.file_name + " is approved.")
        : asset.file_name + " was rejected and will not be used for production.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The asset decision could not be saved.");
    } finally { setDecisionBusy(null); }
  }

  return <div className="grid gap-8 lg:grid-cols-[360px_1fr]">
    <form onSubmit={uploadAsset} className="h-fit border border-[#CFC4B7] bg-[#F5F0E9] p-5">
      <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">Add to the library</p>
      <h2 className="mt-2 text-2xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">SAVE AN ASSET</h2>
      <label className="mt-5 block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Project</label>
      <select className="mt-2 w-full border border-[#CFC4B7] bg-white p-3 text-sm" value={projectId} onChange={(e) => setProjectId(e.target.value)} required>
        <option value="">Choose project</option>
        {projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
      </select>
      <label className="mt-4 block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Asset type</label>
      <select className="mt-2 w-full border border-[#CFC4B7] bg-white p-3 text-sm" value={assetType} onChange={(e) => setAssetType(e.target.value)}>
        <option value="character_reference">Character reference</option>
        <option value="slide_artwork">Slide artwork</option>
        <option value="brand_asset">Brand asset</option>
        <option value="other">Other</option>
      </select>
      {assetType === "character_reference" && <>
        <label className="mt-4 block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Character</label>
        <input value={characterName} onChange={(e) => setCharacterName(e.target.value)} className="mt-2 w-full border border-[#CFC4B7] bg-white p-3 text-sm" placeholder="e.g. Mini Kar"/>
      </>}
      <label className="mt-4 block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Campaign / collection</label>
      <input value={campaign} onChange={(e) => setCampaign(e.target.value)} className="mt-2 w-full border border-[#CFC4B7] bg-white p-3 text-sm" placeholder="e.g. Give them some grace"/>
      {assetType === "slide_artwork" && <>
        <label className="mt-4 block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Slide number</label>
        <input type="number" min="1" max="30" value={slideNumber} onChange={(e) => setSlideNumber(e.target.value)} className="mt-2 w-full border border-[#CFC4B7] bg-white p-3 text-sm" placeholder="1–30"/>
      </>}
      <label className="mt-4 block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Image prompt / notes</label>
      <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3} maxLength={2000} className="mt-2 w-full border border-[#CFC4B7] bg-white p-3 text-sm" placeholder="Character details, visual direction, generation prompt…"/>
      <label className="mt-4 block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Image file</label>
      <input id="studio-asset-file" type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} className="mt-2 block w-full text-xs file:mr-3 file:border-0 file:bg-black file:px-3 file:py-2 file:text-[10px] file:font-bold file:uppercase file:text-[#EAE4DB]" required/>
      <p className="mt-2 text-[10px] leading-5 text-[#8A7A6B]">Select up to 30 PNG, JPEG or WebP images per batch · maximum 15 MB each. Private storage.</p>
      {files.length > 0 && <p className="mt-2 text-xs text-[#514941]">{files.length} images selected</p>}
      {uploading && <div className="mt-3" aria-live="polite"><div className="flex justify-between text-[10px] text-[#765D4B]"><span>Uploading images</span><span>{uploadProgress.done}/{uploadProgress.total}</span></div><div className="mt-1 h-1.5 overflow-hidden bg-[#D8CFC4]"><div className="h-full bg-[#765D4B] transition-all" style={{ width: uploadProgress.total ? ((uploadProgress.done / uploadProgress.total) * 100) + "%" : "0%" }}/></div></div>}
      <button disabled={uploading || !files.length || !projectId} className="mt-5 w-full bg-black px-5 py-3 text-[10px] font-bold uppercase tracking-[.15em] text-[#EAE4DB] disabled:opacity-50">{uploading ? "Uploading " + uploadProgress.done + "/" + uploadProgress.total + "…" : "Upload " + (files.length || "") + " images to Library"}</button>
    </form>

    <section>
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#CFC4B7] pb-4">
        <div><p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">Your stored files</p><h2 className="mt-2 text-3xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">THE COLLECTION</h2></div>
        <select aria-label="Filter by project" className="border border-[#CFC4B7] bg-[#F5F0E9] p-2 text-xs" value={projectId} onChange={(e) => { setProjectId(e.target.value); void refresh(e.target.value); }}>
          <option value="">All projects</option>
          {projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
        </select>
      </div>
      {needsAuth && <StudioSupabaseSignIn onSignedIn={() => { setNeedsAuth(false); setNotice("Founder account verified. Your private projects and assets are now loading."); void refresh(projectId); }} />}
      {notice && <p className="mt-4 border-l-2 border-[#765D4B] pl-3 text-xs text-[#292522]">{notice}</p>}
      {error && <p role="alert" className="mt-4 border-l-2 border-red-700 pl-3 text-xs text-red-800">{error}</p>}
      <div className="mt-5 mb-3 border border-[#CFC4B7] bg-[#F5F0E9] p-4"><p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">Founder approval queue</p><p className="mt-2 text-xs leading-5 text-[#514941]">Review each reference here. Only assets marked approved are eligible for character-consistent generation. Rejected and draft assets remain stored privately but are excluded from approved workflows.</p><p className="mt-2 text-[10px] text-[#765D4B]">{visibleAssets.filter((asset) => asset.approval_status === "draft").length} awaiting review · {visibleAssets.filter((asset) => asset.approval_status === "approved").length} approved · {visibleAssets.filter((asset) => asset.approval_status === "rejected").length} rejected</p></div>
      {loading ? <p className="py-10 text-xs text-[#6B625A]">Loading assets…</p> : visibleAssets.length === 0 ? <div className="mt-5 border border-dashed border-[#B9AA9A] p-10 text-center"><p className="text-[10px] uppercase tracking-[.15em] text-[#765D4B]">No assets saved yet</p><p className="mt-2 text-xs text-[#6B625A]">Start with the official Mini Kar character reference.</p></div> :
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{visibleAssets.map((asset) => <article key={asset.id} className="overflow-hidden border border-[#CFC4B7] bg-[#F5F0E9]">
          {asset.signed_url ? <button type="button" onClick={() => openAssetPreview(asset)} className="group relative block w-full cursor-zoom-in bg-[#E4DDD3]"><img src={asset.signed_url} alt={asset.character_name || asset.file_name} className="aspect-[4/5] w-full object-cover transition duration-300 group-hover:scale-[1.02]"/><span className="absolute bottom-3 right-3 bg-black/80 px-3 py-2 text-[9px] font-bold uppercase tracking-wider text-white">View full image ↗</span></button> : <div className="flex aspect-[4/5] items-center justify-center bg-[#E4DDD3] text-xs text-[#765D4B]">Preview unavailable</div>}
          <div className="p-3"><p className="truncate text-sm font-semibold">{asset.character_name || asset.file_name}</p><p className="mt-1 text-[9px] uppercase tracking-wider text-[#765D4B]">{assetLabels[asset.asset_type] || asset.asset_type} · {asset.approval_status}</p>{asset.campaign && <p className="mt-1 truncate text-[10px] text-[#6B625A]">{asset.campaign}{asset.slide_number ? ` · Slide ${asset.slide_number}` : ""}</p>}{asset.approval_status === "approved" ? <p className="mt-3 border-l-2 border-[#765D4B] pl-2 text-[10px] text-[#514941]">Founder approved · eligible for approved workflows</p> : <div className="mt-3"><p className="mb-2 text-[10px] text-[#765D4B]">{viewedAssets.includes(asset.id) ? "Image viewed · ready for your decision" : "Open and inspect the full image before deciding"}</p><div className="flex gap-2"><button type="button" disabled={decisionBusy === asset.id || !viewedAssets.includes(asset.id)} onClick={() => void decideAsset(asset,"approved")} className="flex-1 bg-black px-3 py-2 text-[9px] font-bold uppercase tracking-wider text-[#EAE4DB] disabled:opacity-35">{decisionBusy === asset.id ? "Saving…" : "Approve"}</button><button type="button" disabled={decisionBusy === asset.id || !viewedAssets.includes(asset.id)} onClick={() => void decideAsset(asset,"rejected")} className="border border-[#9A7766] px-3 py-2 text-[9px] font-bold uppercase tracking-wider text-[#765D4B] disabled:opacity-35">Reject</button></div></div>}</div>
        </article>)}</div>}
    </section>
    {previewAsset && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-8" role="dialog" aria-modal="true" aria-label="Full-size asset review" onClick={() => setPreviewAsset(null)}>
      <div className="relative flex max-h-full w-full max-w-5xl flex-col overflow-hidden border border-[#CFC4B7] bg-[#EAE4DB] shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 border-b border-[#CFC4B7] px-4 py-3"><div className="min-w-0"><p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#765D4B]">Full-size Founder review</p><p className="truncate text-sm font-semibold">{previewAsset.character_name || previewAsset.file_name}</p></div><button type="button" onClick={() => setPreviewAsset(null)} className="shrink-0 border border-[#CFC4B7] px-3 py-2 text-[10px] font-bold uppercase tracking-wider">Close ×</button></div>
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[#292522] p-2 sm:p-5">{previewAsset.signed_url ? <img src={previewAsset.signed_url} alt={previewAsset.character_name || previewAsset.file_name} className="max-h-[68vh] max-w-full object-contain"/> : <p className="p-8 text-sm text-white">Preview unavailable</p>}</div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#CFC4B7] p-4"><p className="text-[10px] text-[#765D4B]">Inspect the complete image before recording your decision.</p>{previewAsset.approval_status !== "approved" && <div className="flex gap-2"><button type="button" disabled={decisionBusy === previewAsset.id} onClick={() => { void decideAsset(previewAsset, "rejected"); setPreviewAsset(null); }} className="border border-[#9A7766] px-4 py-3 text-[9px] font-bold uppercase tracking-wider text-[#765D4B] disabled:opacity-50">Reject image</button><button type="button" disabled={decisionBusy === previewAsset.id} onClick={() => { void decideAsset(previewAsset, "approved"); setPreviewAsset(null); }} className="bg-black px-5 py-3 text-[9px] font-bold uppercase tracking-wider text-[#EAE4DB] disabled:opacity-50">Approve image ✓</button></div>}</div>
      </div>
    </div>}
  </div>;
}
