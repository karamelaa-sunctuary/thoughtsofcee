"use client";

import { useEffect, useState } from "react";
import {
  THOUGHTS_OF_CEE_CONTENT_TAXONOMY,
  CREATIVE_FORMAT_PROFILES,
} from "@/lib/studio/creative-format-guide";

const PLATFORMS = ["Instagram", "TikTok", "Facebook", "Pinterest", "Thoughts of Cee website"] as const;
type Brief = {
  title: string;
  category: string;
  series: string;
  format: string;
  platforms: string[];
  sourceStory: string;
  founderNotes: string;
};

const emptyBrief: Brief = {
  title: "",
  category: THOUGHTS_OF_CEE_CONTENT_TAXONOMY.editorialCategories[0].id,
  series: "",
  format: CREATIVE_FORMAT_PROFILES[0].id,
  platforms: ["Instagram", "TikTok", "Facebook"],
  sourceStory: "",
  founderNotes: "",
};

export default function ProductionBriefBuilder() {
  const [brief, setBrief] = useState<Brief>(emptyBrief);
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("toc-production-brief-v1");
      if (raw) setBrief({ ...emptyBrief, ...JSON.parse(raw) });
    } catch { /* Start with a clean brief if local data is unreadable. */ }
    setReady(true);
  }, []);

  function update<K extends keyof Brief>(key: K, value: Brief[K]) {
    setBrief(current => ({ ...current, [key]: value }));
    setSaved(false);
    setCopied(false);
  }

  function togglePlatform(platform: string) {
    update("platforms", brief.platforms.includes(platform)
      ? brief.platforms.filter(item => item !== platform)
      : [...brief.platforms, platform]);
  }

  const category = THOUGHTS_OF_CEE_CONTENT_TAXONOMY.editorialCategories.find(item => item.id === brief.category);
  const series = THOUGHTS_OF_CEE_CONTENT_TAXONOMY.recurringSeries.find(item => item.name === brief.series);
  const format = CREATIVE_FORMAT_PROFILES.find(item => item.id === brief.format);

  const output = {
    brand: "Thoughts of Cee",
    title: brief.title.trim(),
    editorial_category: category?.name || "",
    recurring_series: series?.name || null,
    creative_format: format?.name || "",
    platform_outputs: brief.platforms,
    source_story: brief.sourceStory.trim(),
    founder_notes: brief.founderNotes.trim(),
    production_rules: {
      visual_style: "hybrid cinematic/editorial",
      dialogue_presentation: "integrated",
      captions_and_hashtags: "separate platform metadata; never burn into the video",
      privacy: "private by default",
      founder_approval_required: true,
      publishing_requires_separate_founder_approval: true,
      paid_generation_requires_explicit_founder_approval: true,
    },
  };

  async function copyBrief() {
    await navigator.clipboard.writeText(JSON.stringify(output, null, 2));
    setCopied(true);
  }

  function saveBrief() {
    localStorage.setItem("toc-production-brief-v1", JSON.stringify(brief));
    setSaved(true);
  }

  function continueToContentTeam() {
    localStorage.setItem("toc-production-brief-v1", JSON.stringify(brief));
    window.location.assign("/studio/content-team?from=brief");
  }

  const canCopy = Boolean(brief.title.trim() && brief.sourceStory.trim() && brief.platforms.length && format);

  return <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
    <section className="space-y-6">
      <div className="border border-[#CFC4B7] bg-[#F5F0E9] p-5 sm:p-7">
        <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">01 · The story</p>
        <label className="mt-4 block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Working title</label>
        <input value={brief.title} onChange={e => update("title", e.target.value)} placeholder="Give this story a name" className="mt-2 w-full border border-[#CFC4B7] bg-white p-3 text-sm outline-none focus:border-black"/>
        <label className="mt-5 block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Source writing / approved script</label>
        <textarea value={brief.sourceStory} onChange={e => update("sourceStory", e.target.value)} rows={9} placeholder="Paste the original writing or approved script here. Keep the source intact." className="mt-2 w-full border border-[#CFC4B7] bg-white p-3 text-sm leading-6 outline-none focus:border-black"/>
      </div>

      <div className="border border-[#CFC4B7] bg-[#F5F0E9] p-5 sm:p-7">
        <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">02 · Editorial home</p>
        <label className="mt-4 block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Editorial category</label>
        <select value={brief.category} onChange={e => update("category", e.target.value)} className="mt-2 w-full border border-[#CFC4B7] bg-white p-3 text-sm">
          {THOUGHTS_OF_CEE_CONTENT_TAXONOMY.editorialCategories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <p className="mt-2 text-xs leading-5 text-[#765D4B]">{category?.description}</p>
        <label className="mt-5 block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Recurring series <span className="font-normal normal-case">(optional)</span></label>
        <select value={brief.series} onChange={e => update("series", e.target.value)} className="mt-2 w-full border border-[#CFC4B7] bg-white p-3 text-sm">
          <option value="">No series selected</option>
          {THOUGHTS_OF_CEE_CONTENT_TAXONOMY.recurringSeries.map(item => <option key={item.name} value={item.name}>{item.name}</option>)}
        </select>
        <p className="mt-2 text-[10px] leading-5 text-[#765D4B]">A category is where the story belongs. A series is a repeatable editorial concept.</p>
      </div>

      <div className="border border-[#CFC4B7] bg-[#F5F0E9] p-5 sm:p-7">
        <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">03 · Creative treatment</p>
        <label className="mt-4 block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Choose the production format</label>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {CREATIVE_FORMAT_PROFILES.map(profile => <button type="button" key={profile.id} onClick={() => update("format", profile.id)} className={`border p-4 text-left transition ${brief.format === profile.id ? "border-black bg-[#E5DCD1] shadow-sm" : "border-[#CFC4B7] bg-white hover:border-[#765D4B]"}`}>
            <span className="block text-xs font-bold">{profile.name}</span>
            <span className="mt-1 block text-[10px] leading-5 text-[#6B625A]">{profile.purpose}</span>
            <span className="mt-2 block text-[9px] uppercase tracking-wider text-[#765D4B]">{profile.defaultDurationSeconds.max ? profile.defaultDurationSeconds.min + "–" + profile.defaultDurationSeconds.max + " sec" : "Static / slide-based"}</span>
          </button>)}
        </div>
      </div>

      <div className="border border-[#CFC4B7] bg-[#F5F0E9] p-5 sm:p-7">
        <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">04 · Where it will live</p>
        <p className="mt-2 text-xs text-[#6B625A]">Select one or more outputs. The same source story can be adapted for each platform.</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {PLATFORMS.map(platform => <label key={platform} className="flex items-center gap-3 border border-[#CFC4B7] bg-white p-3 text-xs"><input type="checkbox" checked={brief.platforms.includes(platform)} onChange={() => togglePlatform(platform)} className="h-4 w-4 accent-black"/>{platform}</label>)}
        </div>
        <label className="mt-5 block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Founder notes <span className="font-normal normal-case">(optional)</span></label>
        <textarea value={brief.founderNotes} onChange={e => update("founderNotes", e.target.value)} rows={3} placeholder="Anything the team should preserve or pay attention to?" className="mt-2 w-full border border-[#CFC4B7] bg-white p-3 text-sm leading-6 outline-none focus:border-black"/>
      </div>
    </section>

    <aside className="h-fit border border-[#292522] bg-[#292522] p-5 text-[#EAE4DB] lg:sticky lg:top-6">
      <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#D1B9A2]">Your creative brief</p>
      <h2 className="mt-3 text-3xl leading-[.95] [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">ONE STORY.<br/>CLEAR DIRECTION.</h2>
      <div className="mt-6 space-y-4 border-t border-white/20 pt-5 text-xs">
        <div><p className="text-[9px] uppercase tracking-wider text-[#D1B9A2]">Category</p><p className="mt-1">{category?.name}</p></div>
        <div><p className="text-[9px] uppercase tracking-wider text-[#D1B9A2]">Series</p><p className="mt-1">{series?.name || "Not assigned"}</p></div>
        <div><p className="text-[9px] uppercase tracking-wider text-[#D1B9A2]">Format</p><p className="mt-1">{format?.name}</p></div>
        <div><p className="text-[9px] uppercase tracking-wider text-[#D1B9A2]">Platform outputs</p><p className="mt-1 leading-5">{brief.platforms.length ? brief.platforms.join(" · ") : "Select at least one"}</p></div>
      </div>
      <div className="mt-6 border-t border-white/20 pt-5"><p className="text-[9px] font-bold uppercase tracking-wider text-[#D1B9A2]">Always protected</p><ul className="mt-3 space-y-2 text-[10px] leading-5 text-[#E0D7CD]"><li>• Hybrid cinematic/editorial direction</li><li>• Integrated dialogue presentation</li><li>• Captions and hashtags stay separate</li><li>• Private by default</li><li>• Founder approval before final decisions</li><li>• Publishing requires separate approval</li></ul></div>
      <button type="button" disabled={!ready} onClick={saveBrief} className="mt-6 w-full border border-white/40 px-4 py-3 text-[10px] font-bold uppercase tracking-wider disabled:opacity-40">{saved ? "Brief saved on this device ✓" : "Save brief on this device"}</button>
      <button type="button" disabled={!canCopy} onClick={() => void copyBrief()} className="mt-2 w-full bg-[#EAE4DB] px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-black disabled:opacity-40">{copied ? "Brief copied ✓" : "Copy production brief"}</button>
      <button type="button" disabled={!canCopy} onClick={continueToContentTeam} className="mt-2 w-full border border-[#D1B9A2] px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-[#EAE4DB] disabled:opacity-40">Continue to Content Team →</button>
      <p className="mt-3 text-[9px] leading-5 text-[#D1B9A2]">This passes your brief to the Content Team for review. Nothing runs until you press its Run button; that workflow has a displayed API budget cap and returns to Founder review. No images are generated or published here.</p>
    </aside>
  </div>;
}
