"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { FolderKanban, Plus, RefreshCw, Sparkles } from "lucide-react";

type Project = {
  id: string;
  title: string;
  description: string | null;
  project_type: string;
  status: "draft" | "in_review" | "approved" | "archived";
  metadata: Record<string, unknown>;
  created_at: string;
};
type ApiResponse = { ok?: boolean; items?: Project[]; item?: Project; error?: string; created?: number };

const statusLabels: Record<Project["status"], string> = {
  draft: "Planning",
  in_review: "In review",
  approved: "Active",
  archived: "Archived",
};

export default function ProjectsBoard() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/studio/projects", { cache: "no-store" });
      const data = await response.json() as ApiResponse;
      if (!response.ok) throw new Error(data.error || "Projects could not be loaded.");
      setProjects(data.items ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Projects could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function seedFoundingProjects() {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/studio/projects", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "seed_founding_projects" }),
      });
      const data = await response.json() as ApiResponse;
      if (!response.ok) throw new Error(data.error || "Founding projects could not be added.");
      setProjects(data.items ?? []);
      setNotice(data.created ? `${data.created} founding projects added to your workspace.` : "Your founding projects are already in your workspace.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Founding projects could not be added.");
    } finally { setBusy(false); }
  }

  async function addProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim()) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/studio/projects", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, description }),
      });
      const data = await response.json() as ApiResponse;
      if (!response.ok || !data.item) throw new Error(data.error || "Project could not be created.");
      setProjects((current) => [...current, data.item!]);
      setTitle(""); setDescription(""); setNotice("Project created.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Project could not be created.");
    } finally { setBusy(false); }
  }

  async function updateStatus(project: Project, status: Project["status"]) {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/studio/projects", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: project.id, status }),
      });
      const data = await response.json() as ApiResponse;
      if (!response.ok || !data.item) throw new Error(data.error || "Project status could not be updated.");
      setProjects((current) => current.map((item) => item.id === project.id ? data.item! : item));
      setNotice("Project status updated.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Project status could not be updated.");
    } finally { setBusy(false); }
  }

  const hasFoundingSet = ["Thoughts of Cee", "Karamelaa AI", "The Dream Farm", "Family Wealth & Legacy"].every((name) => projects.some((project) => project.title === name));

  return <div className="mx-auto max-w-[1320px] px-5 py-12 sm:px-9">
    <p className="mb-5 text-[10px] font-bold uppercase tracking-[.25em] text-[#765D4B]">Your ambitions, organised</p>
    <div className="flex flex-wrap items-end justify-between gap-5">
      <div><h1 className="text-[clamp(3.5rem,8vw,7rem)] leading-[.82] tracking-[-.05em] [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">MY PROJECTS.</h1>
      <p className="mt-6 max-w-2xl text-sm leading-7 text-[#514941]">A home for the businesses, systems and long-term visions we're building. Projects are private to your authenticated founder account.</p></div>
      <button onClick={() => void load()} disabled={loading || busy} className="flex items-center gap-2 border border-[#CFC4B7] px-4 py-3 text-[10px] font-bold uppercase tracking-[.14em] disabled:opacity-50"><RefreshCw size={14}/> Refresh</button>
    </div>

    {error && <p role="alert" className="mt-6 border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice && <p role="status" className="mt-6 border border-[#B9AA9A] bg-[#F5F0E9] p-3 text-sm text-[#514941]">{notice}</p>}

    {!hasFoundingSet && <section className="studio-dark-surface studio-panel mt-9 flex flex-col justify-between gap-5 bg-[#292522] p-6 text-[#EAE4DB] sm:flex-row sm:items-center">
      <div className="flex items-start gap-4"><Sparkles size={22} className="mt-1 shrink-0"/><div><p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#D1B9A2]">The founder's first portfolio</p><h2 className="mt-2 text-2xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">ADD OUR FOUR FOUNDING PROJECTS</h2><p className="mt-2 max-w-2xl text-xs leading-6 text-[#E0D7CD]">Create Thoughts of Cee, Karamelaa AI, The Dream Farm and Family Wealth & Legacy with their initial briefs and department tags.</p></div></div>
      <button onClick={() => void seedFoundingProjects()} disabled={busy || loading} className="shrink-0 bg-[#EAE4DB] px-5 py-3 text-[10px] font-bold uppercase tracking-[.14em] text-black disabled:opacity-50">{busy ? "Adding..." : "Add founding projects"}</button>
    </section>}

    <section className="mt-9">
      <div className="mb-5 flex items-end justify-between"><div><p className="text-[9px] uppercase tracking-[.2em] text-[#765D4B]">Portfolio overview</p><h2 className="mt-2 text-3xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">{projects.length} PROJECT{projects.length === 1 ? "" : "S"}</h2></div><span className="text-[10px] uppercase tracking-[.14em] text-[#765D4B]">Saved to Supabase</span></div>
      {loading ? <p className="border border-[#CFC4B7] bg-[#F5F0E9] p-8 text-sm text-[#765D4B]">Loading your projects...</p> : projects.length === 0 ? <div className="border border-dashed border-[#B9AA9A] bg-[#F5F0E9] p-10 text-center"><FolderKanban size={28} className="mx-auto text-[#765D4B]"/><p className="mt-4 text-sm font-semibold">Your project portfolio is ready for its first entry.</p><p className="mt-2 text-xs text-[#765D4B]">Add the four founding projects above or create a project below.</p></div> : <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{projects.map((project, index) => {
        const palettes = ["bg-[#D8C9B8] text-[#292522]", "bg-[#292522] text-[#EAE4DB]", "bg-[#B8A18D] text-[#171411]", "bg-[#E1D8CE] text-[#292522]"];
        const palette = palettes[index % palettes.length];
        return <article key={project.id} className="studio-card group overflow-hidden bg-[#F5F0E9] transition hover:-translate-y-1 hover:shadow-lg">
          <div className={`relative flex min-h-[230px] flex-col justify-between overflow-hidden rounded-t-[14px] p-6 ${palette} ${index % 4 === 1 ? "studio-dark-surface" : ""}`}>
            <div className="absolute -right-12 -top-12 h-48 w-48 rounded-full border border-current opacity-20"/><div className="absolute -bottom-20 -left-12 h-56 w-56 rounded-full border border-current opacity-20"/>
            <div className="relative flex items-start justify-between gap-4"><span className="text-[8px] font-bold uppercase tracking-[.2em] opacity-70">THOUGHTS OF CEE · PROJECT {String(index + 1).padStart(2, "0")}</span><span className="border border-current/40 px-2 py-1 text-[8px] uppercase tracking-[.12em]">{statusLabels[project.status]}</span></div>
            <div className="relative"><h3 className="max-w-[320px] font-serif text-[clamp(2rem,4vw,3rem)] italic leading-[.92]">{project.title}</h3><p className="mt-4 text-[8px] font-bold uppercase tracking-[.18em] opacity-70">{project.project_type.replaceAll("_", " ")}</p></div>
            <span className="absolute bottom-5 right-5 text-[9px] tracking-[.18em] opacity-60">VOL. {String(index + 1).padStart(2, "0")}</span>
          </div>
          <div className="p-5"><p className="min-h-12 text-xs leading-6 text-[#514941]">{project.description || "A new idea taking shape."}</p>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#D8CEC3] pt-4"><span className="text-[9px] uppercase tracking-[.12em] text-[#765D4B]">Project status</span><label className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-[.1em]">Update<select value={project.status} disabled={busy} onChange={(event) => void updateStatus(project, event.target.value as Project["status"])} className="border border-[#CFC4B7] bg-white px-2 py-2 text-[10px] font-normal normal-case tracking-normal"><option value="draft">Planning</option><option value="in_review">In review</option><option value="approved">Active</option><option value="archived">Archived</option></select></label></div>
          </div>
        </article>;
      })}</div>}
    </section>

    <section className="mt-12 border-t border-[#CFC4B7] pt-9">
      <div className="mb-5 flex items-center gap-2"><Plus size={17}/><h2 className="text-2xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">CREATE A PROJECT</h2></div>
      <form onSubmit={addProject} className="grid gap-3 border border-[#CFC4B7] bg-[#F5F0E9] p-5 md:grid-cols-2">
        <label className="text-xs font-semibold">Project name<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} required placeholder="Give this project a name" className="mt-2 block w-full border border-[#CFC4B7] bg-white px-3 py-3 text-sm font-normal"/></label>
        <label className="text-xs font-semibold">What is it about?<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={4000} rows={2} placeholder="A short objective or description" className="mt-2 block w-full border border-[#CFC4B7] bg-white p-3 text-sm font-normal"/></label>
        <div className="md:col-span-2"><button disabled={busy || !title.trim()} className="bg-black px-5 py-3 text-[10px] font-bold uppercase tracking-[.15em] text-[#EAE4DB] disabled:opacity-50">{busy ? "Saving..." : "Create project"}</button></div>
      </form>
    </section>
  </div>;
}
