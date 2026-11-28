"use client";

import { useEffect, useMemo, useState } from "react";

type Slide = {
  number?: number;
  dialogue?: string;
  on_image_text?: string;
  visual_beat?: string;
};
type Asset = {
  id: string;
  file_name: string;
  asset_type: string;
  character_name: string | null;
  approval_status: string;
  campaign: string | null;
  signed_url: string | null;
  prompt: string | null;
};

const APPROVED = "approved";
const BRAND_RULES = [
  "Thoughts of Cee vintage editorial art direction",
  "Warm paper palette #EAE4DB, charcoal/black #000000 and muted brown #765D4B",
  "Cinematic, intimate, restrained composition with natural texture and subtle film grain",
  "Keep all text areas high-contrast, uncluttered and readable on mobile",
  "No watercolour, bright saturated colours, generic stock-photo styling or invented character details",
  "Preserve the established Kar and Mini Kar appearance using only Founder-approved reference assets",
];

export default function CreativeHandoff({ projectId, title, slides }: {
  projectId: string;
  title: string;
  slides: Slide[];
}) {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/studio/assets?project_id=" + encodeURIComponent(projectId), { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Asset references could not be loaded.");
        if (active) setAssets(Array.isArray(data.assets) ? data.assets : []);
      })
      .catch((e) => { if (active) setError(e instanceof Error ? e.message : "Asset references could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [projectId]);

  const characterAssets = useMemo(() => assets.filter((asset) => asset.asset_type === "character_reference"), [assets]);
  const approvedAssets = characterAssets.filter((asset) => asset.approval_status === APPROVED);
  const draftAssets = characterAssets.filter((asset) => asset.approval_status !== APPROVED);
  const missingCharacters = ["Kar", "Mini Kar"].filter((name) =>
    !approvedAssets.some((asset) => (asset.character_name || "").toLowerCase().includes(name.toLowerCase()))
  );

  function promptFor(slide: Slide) {
    return [
      "CAMPAIGN: " + title,
      "SLIDE: " + String(slide.number || "Unnumbered"),
      "VISUAL DIRECTION: " + (slide.visual_beat || "No visual direction supplied; request Founder clarification."),
      "EMOTIONAL INTENT: Match the feeling and subtext of this dialogue without literal or melodramatic illustration: " + (slide.dialogue || "Not supplied."),
      "TEXT TO RESERVE SPACE FOR (do not render text into the image): " + (slide.on_image_text || "No on-image text supplied."),
      "CHARACTER CONTINUITY: Use only Founder-approved Kar and Mini Kar reference images. Do not redesign faces, age, hair, clothing identity or proportions. If the required pose is unavailable, flag the missing pose instead of inventing a new character design.",
      "BRAND ART DIRECTION: " + BRAND_RULES.join("; ") + ".",
      "COMPOSITION: Portrait 4:5 social carousel frame. Leave deliberate negative space for typography. Keep faces and important details clear of crop boundaries.",
      "OUTPUT: One clean background artwork only; no logos, captions, watermarks, mockup frames or extra text. This is a prompt draft only and must not be sent to an image generator until Founder approval."
    ].join("\n\n");
  }

  return <section className="border-t border-[#CFC4B7] pt-6">
    <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">03 · Visual production handoff</p>
    <h3 className="mt-1 text-3xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">FROM SCRIPT TO SHOT LIST.</h3>
    <p className="mt-3 max-w-3xl text-sm leading-6 text-[#514941]">A production-ready visual brief generated from the current script and Producer direction. These are prompt drafts and shot requirements—not generated images.</p>

    <div className="mt-5 grid gap-3 md:grid-cols-3">
      <div className="border border-[#CFC4B7] bg-[#F5F0E9] p-4">
        <p className="text-[9px] uppercase tracking-[.18em] text-[#765D4B]">Slides mapped</p>
        <p className="mt-2 text-3xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">{slides.length} / 7</p>
      </div>
      <div className="border border-[#CFC4B7] bg-[#F5F0E9] p-4">
        <p className="text-[9px] uppercase tracking-[.18em] text-[#765D4B]">Approved character refs</p>
        <p className="mt-2 text-3xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">{approvedAssets.length}</p>
      </div>
      <div className="border border-[#CFC4B7] bg-[#F5F0E9] p-4">
        <p className="text-[9px] uppercase tracking-[.18em] text-[#765D4B]">Production gate</p>
        <p className="mt-2 text-sm font-semibold">{missingCharacters.length ? "Founder asset approval needed" : "References ready for review"}</p>
      </div>
    </div>

    <div className="mt-5 border border-[#CFC4B7] bg-[#F5F0E9] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">Character reference check</h4>
        <span className="text-[9px] uppercase tracking-wider text-[#765D4B]">{loading ? "Checking private library…" : characterAssets.length + " reference file(s) found"}</span>
      </div>
      {error && <p role="alert" className="mt-3 text-xs text-red-800">{error}</p>}
      {!loading && !error && characterAssets.length === 0 && <p className="mt-3 text-xs text-[#6B625A]">No character references are saved for this project yet.</p>}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {characterAssets.map((asset) => <article key={asset.id} className="flex gap-3 border border-[#CFC4B7] bg-[#EAE4DB] p-3">
          {asset.signed_url ? <img src={asset.signed_url} alt={asset.character_name || asset.file_name} className="h-24 w-20 shrink-0 object-cover"/> : <div className="h-24 w-20 shrink-0 bg-[#D8CFC4]"/>}
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold">{asset.character_name || asset.file_name}</p>
            <p className="mt-1 text-[9px] uppercase tracking-wider text-[#765D4B]">{asset.approval_status}</p>
            <p className="mt-2 text-[10px] leading-4 text-[#6B625A]">{asset.approval_status === APPROVED ? "Available as an approved character reference." : "Reference only. Not cleared for production or generation yet."}</p>
          </div>
        </article>)}
      </div>
      {missingCharacters.length > 0 && <p className="mt-4 border-l-2 border-[#765D4B] pl-3 text-xs leading-5">Still needed: Founder-approved reference(s) for {missingCharacters.join(" and ")}. Existing draft images are visible for review but are not treated as approved.</p>}
    </div>

    <div className="mt-5 border border-[#CFC4B7] bg-[#F5F0E9] p-5">
      <h4 className="text-sm font-semibold">Global visual guardrails</h4>
      <ul className="mt-3 grid gap-2 text-xs leading-5 text-[#514941] sm:grid-cols-2">
        {BRAND_RULES.map((rule) => <li key={rule} className="border-l-2 border-[#765D4B] pl-3">{rule}</li>)}
      </ul>
    </div>

    <div className="mt-5 space-y-3">
      {slides.map((slide, index) => <details key={slide.number || index} className="border border-[#CFC4B7] bg-[#F5F0E9]">
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-4">
          <span className="text-[10px] font-bold uppercase tracking-[.16em]">Slide {String(slide.number || index + 1).padStart(2, "0")} · Visual prompt draft</span>
          <span className="text-[9px] uppercase tracking-wider text-[#765D4B]">Open handoff</span>
        </summary>
        <div className="border-t border-[#CFC4B7] p-4">
          <p className="text-xs leading-5"><strong>Shot:</strong> {slide.visual_beat || "Visual direction required."}</p>
          <p className="mt-2 text-xs leading-5"><strong>On-image copy:</strong> {slide.on_image_text || "Not supplied."}</p>
          <pre className="mt-4 whitespace-pre-wrap break-words border border-[#CFC4B7] bg-[#EAE4DB] p-4 text-[11px] leading-5">{promptFor(slide)}</pre>
          <p className="mt-3 text-[9px] uppercase tracking-wider text-[#765D4B]">Draft only · no image generation triggered</p>
        </div>
      </details>)}
    </div>
  </section>;
}
