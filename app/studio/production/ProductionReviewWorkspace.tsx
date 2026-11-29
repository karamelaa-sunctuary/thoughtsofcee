"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import ProductionRenderer from "./ProductionRenderer";
import StudioBrand from "../StudioBrand";

type Slide = { slide_number: number; dialogue: string; on_image_text: string; artwork_url: string | null; artwork_name: string };
type Word = { text: string; start: number; end: number };
type Review = { ok: boolean; error?: string; title: string; slides: Slide[]; aspect_ratio: string; audio_url: string; words: Word[]; mini_kar_audio_url: string | null; mini_kar_words: Word[]; video_url: string | null; video_download_url: string | null; video_mime_type?: string; video_status: string; founder_review_status: string; founder_review_note: string; published: boolean };
type Tab = "overview" | "storyboard" | "sound" | "video";

const tabs: { id: Tab; label: string; hint: string }[] = [
  { id: "overview", label: "Overview", hint: "Your production at a glance" },
  { id: "storyboard", label: "Storyboard", hint: "Inspect every scene" },
  { id: "sound", label: "Voice & sound", hint: "Listen to the approved tracks" },
  { id: "video", label: "Video preview", hint: "Assemble and review the film" },
];

export default function ProductionReviewWorkspace() {
  const [data, setData] = useState<Review | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("overview");
  const [selectedSlide, setSelectedSlide] = useState<Slide | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/studio/production/review", { cache: "no-store" })
      .then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error || "Could not load private production."); setData(j); })
      .catch(e => setError(e instanceof Error ? e.message : "Could not load private production."))
      .finally(() => setLoading(false));
  }, []);

  const slides = data?.slides ?? [];
  const artworkReady = slides.filter(s => Boolean(s.artwork_url)).length;
  const hasVoices = Boolean(data?.audio_url && data?.mini_kar_audio_url && data?.words?.length && data?.mini_kar_words?.length);
  const hasVideo = Boolean(data?.video_url);
  const status = hasVideo ? "Preview ready" : artworkReady === slides.length && slides.length ? "Ready to assemble" : "Artwork in progress";

  function renderPanel() {
    if (!data) return null;
    if (tab === "overview") return <div className="space-y-6">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Scenes with artwork", value: `${artworkReady} / ${slides.length}`, note: "Approved visual assets" },
          { label: "Voice tracks", value: hasVoices ? "2 / 2 ready" : "Check tracks", note: "Kar + Mini Kar" },
          { label: "Video preview", value: hasVideo ? "Ready" : "Not assembled", note: "Private render only" },
          { label: "Publishing", value: "Locked", note: "Separate Founder decision" },
        ].map(item => <div key={item.label} className="rounded-xl border border-[#D8CEC2] bg-white p-4"><p className="text-[10px] font-semibold text-[#75685D]">{item.label}</p><p className="mt-2 text-2xl font-bold tracking-tight">{item.value}</p><p className="mt-1 text-[11px] text-[#8A7A6B]">{item.note}</p></div>)}
      </section>
      <section className="rounded-xl border border-[#D8CEC2] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold text-[#765D4B]">YOUR PRODUCTION</p><h2 className="mt-1 text-2xl font-bold">{data.title}</h2></div><span className="rounded-full bg-[#EAE4DB] px-3 py-1.5 text-[10px] font-bold text-[#514941]">{status}</span></div>
        <div className="mt-5 h-2 overflow-hidden rounded-full bg-[#EEE8E0]"><div className="h-full rounded-full bg-[#765D4B] transition-all" style={{ width: `${slides.length ? Math.round((artworkReady / slides.length) * 65) + (hasVoices ? 20 : 0) + (hasVideo ? 15 : 0) : 0}%` }}/></div>
        <p className="mt-2 text-[11px] text-[#75685D]">Production readiness · artwork, voice and private video</p>
      </section>
      <section className="grid gap-3 md:grid-cols-3">
        <button onClick={() => setTab("storyboard")} className="rounded-xl border border-[#D8CEC2] bg-[#F5F0E9] p-5 text-left transition hover:border-[#765D4B] hover:bg-white"><span className="text-2xl">▦</span><h3 className="mt-3 font-bold">Review storyboard</h3><p className="mt-1 text-xs leading-5 text-[#75685D]">Open the scenes, see the artwork and check the dialogue.</p><span className="mt-4 inline-block text-[10px] font-bold text-[#765D4B]">OPEN SCENES →</span></button>
        <button onClick={() => setTab("sound")} className="rounded-xl border border-[#D8CEC2] bg-[#F5F0E9] p-5 text-left transition hover:border-[#765D4B] hover:bg-white"><span className="text-2xl">♫</span><h3 className="mt-3 font-bold">Listen to voices</h3><p className="mt-1 text-xs leading-5 text-[#75685D]">Check Kar and Mini Kar's approved voice tracks.</p><span className="mt-4 inline-block text-[10px] font-bold text-[#765D4B]">OPEN AUDIO →</span></button>
        <button onClick={() => setTab("video")} className="rounded-xl border border-[#D8CEC2] bg-[#F5F0E9] p-5 text-left transition hover:border-[#765D4B] hover:bg-white"><span className="text-2xl">▶</span><h3 className="mt-3 font-bold">Video room</h3><p className="mt-1 text-xs leading-5 text-[#75685D]">Assemble a private preview and watch the result.</p><span className="mt-4 inline-block text-[10px] font-bold text-[#765D4B]">OPEN VIDEO →</span></button>
      </section>
      <section className="rounded-xl border border-[#D8CEC2] bg-white p-5"><div className="flex items-center justify-between gap-3"><div><h3 className="font-bold">Scene strip</h3><p className="mt-1 text-xs text-[#75685D]">Select any scene to inspect it larger.</p></div><button onClick={() => setTab("storyboard")} className="text-[10px] font-bold text-[#765D4B]">VIEW ALL →</button></div><div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-7">{slides.map(s=><button key={s.slide_number} onClick={()=>setSelectedSlide(s)} className="group relative aspect-[3/4] overflow-hidden rounded-lg bg-[#EAE4DB] text-left">{s.artwork_url?<img src={s.artwork_url} alt={s.artwork_name||`Scene ${s.slide_number}`} className="h-full w-full object-cover transition group-hover:scale-105"/>:<span className="flex h-full items-center justify-center text-xs text-[#765D4B]">No art</span>}<span className="absolute bottom-1 left-1 rounded bg-black/80 px-1.5 py-1 text-[9px] text-white">{String(s.slide_number).padStart(2,"0")}</span></button>)}</div></section>
    </div>;

    if (tab === "storyboard") return <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-2xl font-bold">Your scenes</h2><p className="mt-1 text-sm text-[#75685D]">Tap any artwork to see it full size.</p></div><span className="rounded-full bg-[#EAE4DB] px-3 py-1.5 text-[10px] font-bold">{artworkReady} of {slides.length} artworks ready</span></div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{slides.map(slide=><article key={slide.slide_number} className="overflow-hidden rounded-xl border border-[#D8CEC2] bg-white">
        <button onClick={()=>setSelectedSlide(slide)} className="group relative block aspect-[4/5] w-full bg-[#EAE4DB] text-left">{slide.artwork_url?<img src={slide.artwork_url} alt={slide.artwork_name||`Scene ${slide.slide_number}`} className="h-full w-full object-contain transition group-hover:scale-[1.015]"/>:<span className="flex h-full items-center justify-center text-sm text-[#75685D]">Artwork not available</span>}<span className="absolute left-3 top-3 rounded-full bg-black/80 px-3 py-1.5 text-[10px] font-bold text-white">SCENE {String(slide.slide_number).padStart(2,"0")}</span><span className="absolute bottom-3 right-3 rounded-full bg-white/90 px-3 py-1.5 text-[10px] font-bold">VIEW LARGE ↗</span></button>
        <div className="p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">{/^Mini\s+Kar\s*:/i.test(slide.dialogue)?"Mini Kar speaks":"Kar speaks"}</p><p className="mt-2 text-sm font-semibold leading-6">{slide.dialogue}</p><p className="mt-3 rounded-lg bg-[#F5F0E9] p-3 text-xs italic leading-5 text-[#765D4B]">{slide.on_image_text}</p></div>
      </article>)}</div>
    </section>;

    if (tab === "sound") return <section className="space-y-4">
      <div><h2 className="text-2xl font-bold">Voice & sound</h2><p className="mt-1 text-sm text-[#75685D]">Listen to the existing approved recordings. Nothing will be regenerated here.</p></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[#D8CEC2] bg-white p-5"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#EAE4DB] text-lg">K</span><div><h3 className="font-bold">Kar · Founder voice</h3><p className="text-xs text-[#75685D]">Approved voice track</p></div></div><audio className="mt-5 w-full" controls preload="none" src={data.audio_url}/></div>
        <div className="rounded-xl border border-[#D8CEC2] bg-white p-5"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#EAE4DB] text-lg">m</span><div><h3 className="font-bold">Mini Kar · Jessica</h3><p className="text-xs text-[#75685D]">Approved character voice</p></div></div>{data.mini_kar_audio_url?<audio className="mt-5 w-full" controls preload="none" src={data.mini_kar_audio_url}/>:<p className="mt-5 rounded-lg bg-[#F5F0E9] p-4 text-sm text-[#75685D]">Mini Kar audio is not available yet.</p>}</div>
      </div>
      <div className="rounded-xl border border-[#D8CEC2] bg-[#F5F0E9] p-4 text-xs leading-5 text-[#75685D]">Voice tracks are read-only in this room. Voice changes or regeneration must be handled as a separate Founder-approved task.</div>
    </section>;

    return <section className="space-y-5">
      <div><h2 className="text-2xl font-bold">Private video preview</h2><p className="mt-1 text-sm text-[#75685D]">Your film stays private. This step does not publish anything.</p></div>
      {data.video_url ? <div className="rounded-xl border border-[#D8CEC2] bg-white p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-bold">Preview ready</h3><p className="mt-1 text-xs text-[#75685D]">Saved privately · Not published</p></div><span className="rounded-full bg-[#EAE4DB] px-3 py-1.5 text-[10px] font-bold">PRIVATE RENDER</span></div><video controls playsInline className="mt-5 mx-auto max-h-[72vh] w-auto max-w-full rounded-lg bg-black" src={data.video_url}/><div className="mt-4 flex flex-wrap items-center gap-3"><a href={data.video_download_url || data.video_url} className="inline-flex items-center gap-2 rounded-lg bg-black px-5 py-3 text-xs font-bold text-white" target="_blank" rel="noopener noreferrer">↓ Download video ({data.video_mime_type === "video/mp4" ? ".mp4" : ".webm"})</a><p className="text-xs text-[#75685D]">Save the private preview to your device, then attach it here for review.</p></div><p className="mt-3 text-xs text-[#75685D]">Watch the complete preview before recording your Founder decision.</p>
      {data.founder_review_status==="revision_requested"&&<div className="mt-5 rounded-lg border border-[#D8CEC2] bg-[#F5F0E9] p-4"><p className="text-xs font-bold">Your revision notes</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{data.founder_review_note}</p><p className="mt-4 text-xs leading-5 text-[#75685D]">The revised render uses the same approved storyboard, artwork and voice tracks.</p><ProductionRenderer slides={slides} karAudioUrl={data.audio_url} miniAudioUrl={data.mini_kar_audio_url} karWords={data.words||[]} miniWords={data.mini_kar_words||[]} onReady={(urls: { previewUrl: string; downloadUrl: string })=>setData(current=>current?{...current,video_url:urls.previewUrl,video_download_url:urls.downloadUrl,video_status:"rendered_private",founder_review_status:"awaiting_review",founder_review_note:""}:current)}/></div>}</div> : <div className="rounded-xl border border-[#D8CEC2] bg-white p-5 sm:p-7"><div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#EAE4DB] text-2xl">▶</div><h3 className="mt-4 text-xl font-bold">Ready to assemble your film?</h3><p className="mt-2 max-w-2xl text-sm leading-6 text-[#75685D]">The browser will combine the approved scene artwork with the existing voice recordings and word timings to create a private 9:16 MP4 preview (H.264 video + AAC audio). No new image generation, paid voice generation or publishing will run.</p><div className="mt-5 grid gap-2 text-xs text-[#514941] sm:grid-cols-2"><p className="rounded-lg bg-[#F5F0E9] p-3">✓ {artworkReady} approved scene artworks</p><p className="rounded-lg bg-[#F5F0E9] p-3">{hasVoices?"✓":"○"} Existing voice tracks and timings</p></div><ProductionRenderer slides={slides} karAudioUrl={data.audio_url} miniAudioUrl={data.mini_kar_audio_url} karWords={data.words||[]} miniWords={data.mini_kar_words||[]} onReady={(urls: { previewUrl: string; downloadUrl: string })=>setData(current=>current?{...current,video_url:urls.previewUrl,video_download_url:urls.downloadUrl,video_status:"rendered_private"}:current)}/></div>}
      <Link href="/studio/approvals" className="inline-flex rounded-lg bg-black px-5 py-3 text-xs font-bold text-white">Open Founder Decision Centre →</Link>
    </section>;
  }

  return <main className="min-h-screen bg-[#EAE4DB] text-[#211E1B]">
    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#D8CEC2] bg-[#EAE4DB]/95 px-4 py-3 backdrop-blur sm:px-7"><StudioBrand compact/><div className="text-right"><p className="text-[10px] font-bold uppercase tracking-wider">Production Room</p><p className="text-[10px] text-[#8A7A6B]">Private workspace</p></div></header>
    <div className="mx-auto grid max-w-[1500px] gap-5 px-4 py-5 sm:px-7 lg:grid-cols-[230px_minmax(0,1fr)] lg:py-8">
      <aside className="h-fit rounded-xl border border-[#D8CEC2] bg-[#F5F0E9] p-3 lg:sticky lg:top-20"><div className="px-3 pb-3 pt-2"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#765D4B]">YOUR WORKSPACE</p><p className="mt-1 text-sm font-semibold">{data?.title||"Current production"}</p></div><nav className="grid grid-cols-2 gap-1 lg:grid-cols-1">{tabs.map(item=><button key={item.id} onClick={()=>setTab(item.id)} className={`rounded-lg px-3 py-3 text-left transition ${tab===item.id?"bg-black text-white":"text-[#514941] hover:bg-[#EAE4DB]"}`}><span className="block text-xs font-semibold">{item.label}</span><span className={`mt-1 block text-[10px] ${tab===item.id?"text-white/65":"text-[#8A7A6B]"}`}>{item.hint}</span></button>)}</nav><div className="mt-4 hidden rounded-lg bg-[#EAE4DB] p-3 lg:block"><p className="text-[9px] font-bold uppercase tracking-wider text-[#765D4B]">Production status</p><p className="mt-1 text-sm font-bold">{loading?"Loading…":error?"Needs attention":status}</p><p className="mt-1 text-[10px] text-[#75685D]">{artworkReady}/{slides.length} scene artworks ready</p></div><Link href="/studio/assets" className="mt-3 block rounded-lg border border-[#D8CEC2] px-3 py-3 text-xs font-semibold hover:bg-white">Open Asset Library ↗</Link><Link href="/studio/content-team" className="mt-1 block rounded-lg border border-[#D8CEC2] px-3 py-3 text-xs font-semibold hover:bg-white">Back to Content Team ↗</Link></aside>
      <section className="min-w-0">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#765D4B]">THOUGHTS OF CEE · CREATIVE PRODUCTION</p><h1 className="mt-1 text-4xl font-black tracking-tight sm:text-5xl">{tabs.find(t=>t.id===tab)?.label}</h1><p className="mt-2 text-sm text-[#75685D]">{tabs.find(t=>t.id===tab)?.hint}</p></div>{data&&<span className="rounded-full border border-[#D8CEC2] bg-white px-3 py-2 text-[10px] font-semibold">PRIVATE · NOT PUBLISHED</span>}</div>
        {error&&<div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">{error}<button onClick={()=>location.reload()} className="ml-3 font-bold underline">Try again</button></div>}
        {loading&&!error&&<div className="rounded-xl border border-[#D8CEC2] bg-white p-8 text-sm text-[#75685D]">Loading your production…</div>}
        {!loading&&!error&&data&&renderPanel()}
        {!loading&&!error&&!data&&<div className="rounded-xl border border-[#D8CEC2] bg-white p-8"><h2 className="text-xl font-bold">No production is ready yet</h2><p className="mt-2 text-sm text-[#75685D]">Once a story is approved and handed off, its scenes will appear here.</p><Link href="/studio/content-team" className="mt-5 inline-flex rounded-lg bg-black px-4 py-3 text-xs font-bold text-white">Go to Content Team →</Link></div>}
      </section>
    </div>
    {selectedSlide&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" role="dialog" aria-modal="true" aria-label={`Scene ${selectedSlide.slide_number} artwork preview`} onClick={()=>setSelectedSlide(null)}><button onClick={()=>setSelectedSlide(null)} className="absolute right-5 top-5 rounded-full bg-white px-4 py-2 text-xs font-bold">CLOSE ✕</button><div className="grid max-h-[90vh] w-full max-w-5xl gap-4 overflow-auto rounded-xl bg-[#F5F0E9] p-4 md:grid-cols-[minmax(0,1fr)_280px]" onClick={e=>e.stopPropagation()}>{selectedSlide.artwork_url?<img src={selectedSlide.artwork_url} alt={selectedSlide.artwork_name||`Scene ${selectedSlide.slide_number}`} className="max-h-[78vh] w-full rounded-lg bg-[#EAE4DB] object-contain"/>:<div className="flex min-h-64 items-center justify-center text-sm">Artwork unavailable</div>}<div className="self-center p-2"><p className="text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Scene {String(selectedSlide.slide_number).padStart(2,"0")}</p><h2 className="mt-2 text-lg font-bold">{/^Mini\s+Kar\s*:/i.test(selectedSlide.dialogue)?"Mini Kar":"Kar"}</h2><p className="mt-3 text-sm leading-6">{selectedSlide.dialogue}</p><p className="mt-4 rounded-lg bg-[#EAE4DB] p-3 text-xs italic leading-5 text-[#765D4B]">{selectedSlide.on_image_text}</p><p className="mt-4 text-[10px] text-[#8A7A6B]">Artwork preview only · no changes made</p></div></div></div>}
  </main>;
}
