"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { STUDIO_THEME_KEY } from "../StudioThemeProvider";

type Theme = {
  paper: string; paperLight: string; ink: string; softInk: string;
  accent: string; line: string; headingFont: string; bodyFont: string;
  editorialFont: string; radius: number; subtitle: string;
};
const DEFAULTS: Theme = {
  paper: "#FBFAF7", paperLight: "#F3EDE4", ink: "#000000", softInk: "#292522",
  accent: "#765D4B", line: "#E5DDD3",
  headingFont: 'Impact, Haettenschweiler, "Arial Narrow Bold", sans-serif',
  bodyFont: 'var(--font-manrope), Manrope, Arial, sans-serif',
  editorialFont: 'var(--font-cormorant), Georgia, serif',
  radius: 14, subtitle: "FOUNDER STUDIO",
};
const COLORS: { key: keyof Pick<Theme,"paper"|"paperLight"|"ink"|"softInk"|"accent"|"line">; label: string; note: string }[] = [
  { key:"paper", label:"Warm white", note:"Main workspace background" },
  { key:"paperLight", label:"Soft cream", note:"Cards and writing surfaces" },
  { key:"ink", label:"Display black", note:"Headlines and primary text" },
  { key:"softInk", label:"Soft charcoal", note:"Body text and dark surfaces" },
  { key:"accent", label:"Muted mocha", note:"Highlights and editorial accents" },
  { key:"line", label:"Paper line", note:"Borders and dividers" },
];
const HEADING = [
  { label:"Impact — bold condensed", value:'Impact, Haettenschweiler, "Arial Narrow Bold", sans-serif' },
  { label:"Arial Black — heavy", value:'"Arial Black", Arial, sans-serif' },
  { label:"Georgia — literary serif", value:'Georgia, "Times New Roman", serif' },
];
const BODY = [
  { label:"Manrope — clean modern", value:'var(--font-manrope), Manrope, Arial, sans-serif' },
  { label:"Arial — neutral", value:'Arial, Helvetica, sans-serif' },
  { label:"Georgia — literary", value:'Georgia, "Times New Roman", serif' },
];
const EDITORIAL = [
  { label:"Cormorant / Georgia", value:'var(--font-cormorant), Georgia, serif' },
  { label:"Georgia", value:'Georgia, "Times New Roman", serif' },
  { label:"Times New Roman", value:'"Times New Roman", serif' },
];
export default function BrandAppearancePanel(){
 const [theme,setTheme]=useState<Theme>(DEFAULTS);
 const [saved,setSaved]=useState(false);
 useEffect(()=>{try{const raw=localStorage.getItem(STUDIO_THEME_KEY);if(raw){const saved=JSON.parse(raw) as Partial<Theme>;const migrated={...DEFAULTS,...saved};if(["#EAE4DB","#FFFFFF","#FBFAF7"].includes(saved.paper?.toUpperCase()??""))migrated.paper=DEFAULTS.paper;if(["#F5F0E9","#F5F1EB","#F3EDE4"].includes(saved.paperLight?.toUpperCase()??""))migrated.paperLight=DEFAULTS.paperLight;if(["#CFC4B7","#E8E3DC","#E5DDD3"].includes(saved.line?.toUpperCase()??""))migrated.line=DEFAULTS.line;setTheme(migrated);}}catch{}},[]);
 function update<K extends keyof Theme>(key:K,value:Theme[K]){setTheme(t=>({...t,[key]:value}));setSaved(false);}
 function save(){localStorage.setItem(STUDIO_THEME_KEY,JSON.stringify(theme));setSaved(true);window.dispatchEvent(new Event("toc-studio-theme-updated"));}
 function reset(){setTheme(DEFAULTS);localStorage.removeItem(STUDIO_THEME_KEY);setSaved(false);}
 return <div className="space-y-7">
  <section className="studio-panel bg-[#F5F0E9] p-5 sm:p-7">
   <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">01 · Brand lockup</p><h2 className="mt-2 text-2xl">Your Studio signature</h2><p className="mt-2 text-xs leading-5 text-[#6B625A]">The brand name stays THOUGHTS OF CEE. You can change the supporting line and how it appears.</p></div><span className="text-[9px] uppercase tracking-wider text-[#765D4B]">Live preview</span></div>
   <div className="mt-5 flex min-h-40 items-center justify-between gap-5 rounded-[var(--studio-radius)] border p-6" style={{backgroundColor:theme.paper,borderColor:theme.line,color:theme.ink}}>
    <div><div className="flex flex-col text-[clamp(2rem,5vw,3.3rem)] font-black uppercase leading-[.75] tracking-[-.06em]" style={{fontFamily:theme.headingFont}}><span>THOUGHTS</span><span>OF CEE</span></div><p className="mt-4 text-[10px] font-extrabold uppercase tracking-[.23em]" style={{color:theme.accent}}>{theme.subtitle||" "}</p></div>
    <span className="hidden font-serif text-sm italic sm:block" style={{color:theme.accent}}>where feelings become words.</span>
   </div>
   <label className="mt-5 block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Supporting line<input value={theme.subtitle} maxLength={32} onChange={e=>update("subtitle",e.target.value.toUpperCase())} className="studio-control mt-2 block w-full border border-[#CFC4B7] bg-white px-3 py-3 text-sm font-normal normal-case tracking-normal text-black"/></label>
  </section>
  <section className="studio-panel bg-[#F5F0E9] p-5 sm:p-7">
   <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">02 · Colour system</p><h2 className="mt-2 text-2xl">The Thoughts of Cee palette</h2><p className="mt-2 text-xs leading-5 text-[#6B625A]">Change any colour with the picker or enter an exact HEX value.</p>
   <div className="mt-5 grid gap-4 sm:grid-cols-2">{COLORS.map(item=><div key={item.key} className="flex items-center gap-3 rounded-xl border border-[#CFC4B7] bg-white p-3"><input aria-label={item.label} type="color" value={theme[item.key]} onChange={e=>update(item.key,e.target.value)} className="h-12 w-12 cursor-pointer rounded-lg border-0 bg-transparent p-0"/><div className="min-w-0 flex-1"><label className="block text-xs font-bold">{item.label}</label><p className="mt-1 text-[10px] text-[#76695E]">{item.note}</p></div><input aria-label={item.label+" HEX"} value={theme[item.key]} onChange={e=>update(item.key,e.target.value)} pattern="^#[0-9A-Fa-f]{6}$" className="w-[92px] rounded-lg border border-[#CFC4B7] px-2 py-2 text-[10px] uppercase"/></div>)}</div>
   <div className="mt-5 flex flex-wrap gap-2">{COLORS.map(item=><span key={item.key} title={item.label} className="h-9 w-9 rounded-full border border-black/10" style={{backgroundColor:theme[item.key]}}/>)}</div>
  </section>
  <section className="studio-panel bg-[#F5F0E9] p-5 sm:p-7">
   <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">03 · Typography</p><h2 className="mt-2 text-2xl">Choose the voice of the page</h2>
   {[["Display headline","headingFont",HEADING],["Body copy","bodyFont",BODY],["Editorial / quote text","editorialFont",EDITORIAL]].map(([label,key,options])=><label key={String(key)} className="mt-5 block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">{String(label)}<select value={theme[key as "headingFont"|"bodyFont"|"editorialFont"]} onChange={e=>update(key as "headingFont"|"bodyFont"|"editorialFont",e.target.value)} className="studio-control mt-2 block w-full border border-[#CFC4B7] bg-white px-3 py-3 text-sm font-normal normal-case tracking-normal text-black">{(options as {label:string;value:string}[]).map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>)}
   <div className="mt-5 rounded-xl border border-[#CFC4B7] bg-white p-5"><p className="text-3xl uppercase leading-none" style={{fontFamily:theme.headingFont}}>Stories have a home.</p><p className="mt-3 text-sm leading-6" style={{fontFamily:theme.bodyFont}}>A clear, thoughtful space for every story, image and idea.</p><p className="mt-3 text-xl italic" style={{fontFamily:theme.editorialFont}}>where feelings become words.</p></div>
  </section>
  <section className="studio-panel bg-[#F5F0E9] p-5 sm:p-7">
   <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">04 · Shape language</p><h2 className="mt-2 text-2xl">Corners & surfaces</h2><div className="mt-5 flex flex-wrap items-center gap-4"><input type="range" min="4" max="24" step="2" value={theme.radius} onChange={e=>update("radius",Number(e.target.value))} className="min-w-48 flex-1 accent-[#765D4B]"/><span className="w-16 text-right text-xs font-bold">{theme.radius}px</span></div><div className="mt-4 grid grid-cols-3 gap-3"><div className="h-20 border" style={{backgroundColor:theme.paper,borderColor:theme.line,borderRadius:theme.radius}}/><div className="h-20 border" style={{backgroundColor:theme.paperLight,borderColor:theme.line,borderRadius:theme.radius}}/><div className="h-20 border" style={{backgroundColor:theme.softInk,borderColor:theme.softInk,borderRadius:theme.radius}}/></div><p className="mt-3 text-[10px] text-[#76695E]">One corner setting for cards, panels and controls.</p>
  </section>
  <div className="flex flex-wrap gap-3"><button onClick={save} className="studio-control bg-black px-6 py-3 text-[10px] font-bold uppercase tracking-[.15em] text-white">{saved?"Saved ✓":"Save brand settings"}</button><button onClick={reset} className="studio-control border border-[#CFC4B7] px-6 py-3 text-[10px] font-bold uppercase tracking-[.15em] text-[#514941]">Restore original identity</button><Link href="/studio" className="studio-control border border-[#CFC4B7] px-6 py-3 text-[10px] font-bold uppercase tracking-[.15em] text-[#514941]">Back to Studio</Link></div>
  <p className="text-[10px] leading-5 text-[#76695E]">Settings are saved in this browser on this device. They do not change the public website or other devices yet.</p>
 </div>;
}
