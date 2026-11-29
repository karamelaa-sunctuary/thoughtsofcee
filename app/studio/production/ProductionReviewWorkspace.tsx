"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import ProductionRenderer from "./ProductionRenderer";

type Slide = { slide_number: number; dialogue: string; on_image_text: string; artwork_url: string | null; artwork_name: string };
type Word = { text: string; start: number; end: number };
type Review = { ok: boolean; error?: string; title: string; slides: Slide[]; aspect_ratio: string; audio_url: string; words: Word[]; mini_kar_audio_url: string | null; mini_kar_words: Word[]; video_url: string | null; video_status: string; founder_review_status: string; founder_review_note: string; published: boolean };

export default function ProductionReviewWorkspace() {
  const [data, setData] = useState<Review | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/studio/production/review", { cache: "no-store" })
      .then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error || "Could not load private production."); setData(j); })
      .catch(e => setError(e instanceof Error ? e.message : "Could not load private production."));
  }, []);

  return <main className="min-h-screen bg-[#EAE4DB] text-black">
    <header className="flex items-center justify-between border-b border-[#CFC4B7] px-5 py-5 sm:px-9">
      <Link href="/studio" className="text-[10px] font-bold uppercase tracking-[.16em] text-[#765D4B]">← Founder Studio</Link>
      <span className="text-[9px] uppercase tracking-[.18em] text-[#765D4B]">Private production · Founder review</span>
    </header>
    <div className="mx-auto max-w-6xl px-5 py-10 sm:px-9">
      <p className="text-[10px] font-bold uppercase tracking-[.22em] text-[#765D4B]">Production workspace · 9:16 vertical</p>
      <h1 className="mt-4 text-5xl leading-[.9] [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif] sm:text-7xl">THE PRIVATE<br/>PRODUCTION ROOM.</h1>
      {error && <p className="mt-8 border border-red-300 bg-red-50 p-4 text-sm">{error}</p>}
      {!data && !error && <p className="mt-8 text-sm text-[#6B625A]">Loading the approved production assets…</p>}
      {data && <>
        <section className="mt-8 border border-[#CFC4B7] bg-[#F5F0E9] p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#765D4B]">Current story</p><h2 className="mt-2 text-2xl font-semibold">{data.title}</h2><p className="mt-2 text-xs text-[#6B625A]">7 approved scenes · Vertical 9:16 · Private only</p></div>
            <span className="border border-[#CFC4B7] px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em]">Not published</span>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="border border-[#CFC4B7] bg-white/50 p-4"><p className="text-[9px] font-bold uppercase tracking-[.16em] text-[#765D4B]">Kar · Founder voice</p><audio className="mt-3 w-full" controls preload="none" src={data.audio_url}/></div>
            <div className="border border-[#CFC4B7] bg-white/50 p-4"><p className="text-[9px] font-bold uppercase tracking-[.16em] text-[#765D4B]">Mini Kar · Jessica</p>{data.mini_kar_audio_url ? <audio className="mt-3 w-full" controls preload="none" src={data.mini_kar_audio_url}/> : <p className="mt-3 text-xs text-[#6B625A]">Private Mini Kar audio is not available.</p>}</div>
          </div>
        </section>
        <div className="mt-10 flex items-end justify-between gap-4"><div><p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#765D4B]">Approved storyboard</p><h2 className="mt-2 text-3xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">SEVEN SCENES.</h2></div><p className="text-right text-[10px] text-[#6B625A]">Artwork and dialogue<br/>from the approved brief</p></div>
        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.slides.map(slide => <article key={slide.slide_number} className="overflow-hidden border border-[#CFC4B7] bg-[#F5F0E9]">
            <div className="relative aspect-[9/16] bg-[#D8D0C6]">{slide.artwork_url ? <img src={slide.artwork_url} alt={slide.artwork_name || `Scene ${slide.slide_number}`} className="h-full w-full object-cover"/> : <div className="flex h-full items-center justify-center p-6 text-center text-xs text-[#6B625A]">Approved artwork unavailable</div>}<span className="absolute left-3 top-3 bg-black px-2 py-1 text-[10px] text-white">SCENE {String(slide.slide_number).padStart(2,"0")}</span></div>
            <div className="p-4"><p className="mb-2 text-[9px] font-bold uppercase tracking-[.14em] text-[#765D4B]">{/^Mini\s+Kar\s*:/i.test(slide.dialogue) ? "MINI KAR SPEAKS" : "KAR SPEAKS"}</p><p className="text-xs font-semibold leading-5">{slide.dialogue}</p><p className="mt-3 border-t border-[#CFC4B7] pt-3 text-[11px] italic text-[#765D4B]">{slide.on_image_text}</p></div>
          </article>)}
        </div>
        <section className="mt-10 border border-[#CFC4B7] bg-[#F5F0E9] p-5 sm:p-7">
          <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">Assembly status</p>
          {data.video_url ? <>
            <h2 className="mt-2 text-2xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">PRIVATE VIDEO PREVIEW READY.</h2>
            <video controls playsInline className="mt-5 mx-auto max-h-[75vh] w-auto max-w-full bg-black" src={data.video_url}/>
            <p className="mt-3 text-xs text-[#514941]">Saved privately in the production vault. Not published. Founder review is the next step.</p>
            {data.founder_review_status === "revision_requested" && <>
              <div className="mt-4 border-l-2 border-[#765D4B] pl-3"><p className="text-[9px] font-bold uppercase tracking-[.16em] text-[#765D4B]">Founder revision instructions</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{data.founder_review_note}</p></div>
              <div className="mt-6 border-t border-[#CFC4B7] pt-5"><p className="text-[9px] font-bold uppercase tracking-[.16em] text-[#765D4B]">Create revised private render</p><p className="mt-2 text-sm leading-6 text-[#514941]">Use the approved storyboard, existing approved artwork and existing voice tracks. The new private render will replace the current preview while keeping publication locked.</p><ProductionRenderer slides={data.slides} karAudioUrl={data.audio_url} miniAudioUrl={data.mini_kar_audio_url} karWords={data.words || []} miniWords={data.mini_kar_words || []} onReady={(url) => setData(current => current ? { ...current, video_url: url, video_status: "rendered_private", founder_review_status: "awaiting_review", founder_review_note: "" } : current)} /></div>
            </>}
          </> : <>
            <h2 className="mt-2 text-2xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">ASSEMBLE THE PRIVATE PREVIEW.</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[#514941]">The browser will use the six approved Kar + Mini Kar duo artworks directly with the existing voice tracks, use their word timings to place each scene, and save a private 9:16 WebM preview. No new voice generation, paid rendering service, or publishing.</p>
            <ProductionRenderer slides={data.slides} karAudioUrl={data.audio_url} miniAudioUrl={data.mini_kar_audio_url} karWords={data.words || []} miniWords={data.mini_kar_words || []} onReady={(url) => setData(current => current ? { ...current, video_url: url, video_status: "rendered_private" } : current)} />
          </>}
          <div className="mt-5 flex flex-wrap gap-3"><Link href="/studio/approvals" className="bg-black px-5 py-3 text-[10px] font-bold uppercase tracking-[.12em] text-white">Open Founder Decision Centre</Link><p className="self-center text-xs text-[#6B625A]">Request revisions or record private final approval there. Publishing remains separate.</p></div>
        </section>
      </>}
    </div>
  </main>;
}
