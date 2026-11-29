import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import StudioBrand from "../StudioBrand";
import { FOUNDER_CREATIVE_GUIDE, CREATIVE_FORMAT_PROFILES, THOUGHTS_OF_CEE_CONTENT_TAXONOMY } from "@/lib/studio/creative-format-guide";

function safeMatch(a: string, b: string) {
  const left = Buffer.from(a); const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export default async function FounderCreativeGuidePage() {
  const secret = process.env.STUDIO_SESSION_SECRET;
  if (!secret || !process.env.STUDIO_ACCESS_CODE) redirect("/studio/access");
  const expected = createHmac("sha256", secret).update("thoughts-of-cee-studio").digest("hex");
  const store = await cookies();
  if (!safeMatch(store.get("toc_studio_session")?.value ?? "", expected)) redirect("/studio/access");

  const guide = FOUNDER_CREATIVE_GUIDE;
  return <main className="min-h-screen bg-[#EAE4DB] text-black">
    <header className="flex items-center justify-between border-b border-[#CFC4B7] px-5 py-4 sm:px-9">
      <StudioBrand compact />
      <div className="flex items-center gap-4"><span className="hidden text-[9px] uppercase tracking-[.18em] text-[#765D4B] sm:inline">Founder Creative Format Guide · v{guide.version}</span><Link href="/studio" className="text-[10px] font-bold uppercase tracking-[.16em] text-[#765D4B]">← Studio</Link></div>
    </header>
    <div className="mx-auto max-w-6xl px-5 py-10 sm:px-9">
      <p className="text-[10px] font-bold uppercase tracking-[.22em] text-[#765D4B]">Your permanent creative rules</p>
      <h1 className="mt-4 text-5xl leading-[.9] [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif] sm:text-7xl">MAKE IT<br/>FEEL LIKE CEE.</h1>
      <p className="mt-6 max-w-2xl text-sm leading-7 text-[#514941]">The shared creative standard for every Thoughts of Cee production. These rules guide format selection, writing, visual production, editing and Founder review.</p>
      <section className="mt-10">
        <p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#765D4B]">Editorial architecture · verified from the writing library</p>
        <h2 className="mt-2 text-3xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">THE THOUGHTS OF CEE UNIVERSE.</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#514941]">Categories, recurring series, creative formats and platform outputs are separate layers. A single story can belong to an editorial category and be adapted into several formats.</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {THOUGHTS_OF_CEE_CONTENT_TAXONOMY.editorialCategories.map((category,index) => <article key={category.id} className="studio-card bg-[#F5F0E9] p-5">
            <p className="text-[9px] font-bold uppercase tracking-[.15em] text-[#765D4B]">0{index+1} · Editorial category</p>
            <h3 className="mt-2 text-xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">{category.name}</h3>
            <p className="mt-2 text-xs leading-5 text-[#514941]">{category.description}</p>
          </article>)}
        </div>
        <div className="studio-dark-surface studio-card mt-4 bg-[#292522] p-5 text-[#EAE4DB]">
          <p className="text-[9px] font-bold uppercase tracking-[.15em] text-[#D1B9A2]">Recurring series and features</p>
          <div className="mt-3 flex flex-wrap gap-2">{THOUGHTS_OF_CEE_CONTENT_TAXONOMY.recurringSeries.map(series=><span key={series.name} className="border border-[#8B6F5C] px-3 py-2 text-xs">{series.name}</span>)}</div>
          <p className="mt-4 text-xs leading-5 text-[#E0D7CD]">{THOUGHTS_OF_CEE_CONTENT_TAXONOMY.rule}</p>
        </div>
      </section>
      <section className="mt-10 grid gap-4 md:grid-cols-2">
        <article className="studio-card bg-[#F5F0E9] p-5">
          <p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#765D4B]">Founder direction</p>
          <h2 className="mt-2 text-2xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">HYBRID CINEMATIC × EDITORIAL</h2>
          <p className="mt-3 text-sm leading-6 text-[#514941]">{guide.founderDirection.visualStyleDefinition}</p>
          <div className="mt-5 border-t border-[#CFC4B7] pt-4"><p className="text-[9px] font-bold uppercase tracking-[.15em] text-[#765D4B]">Dialogue presentation</p><p className="mt-2 text-sm leading-6 text-[#514941]">{guide.founderDirection.dialoguePresentationDefinition}</p></div>
        </article>
        <article className="border border-[#CFC4B7] bg-[#F5F0E9] p-5">
          <p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#765D4B]">Technical delivery standard</p>
          <h2 className="mt-2 text-2xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">VERTICAL FIRST.</h2>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-[9px] uppercase tracking-wider text-[#765D4B]">Canvas</dt><dd className="mt-1 font-semibold">{guide.technicalStandard.width} × {guide.technicalStandard.height}</dd></div>
            <div><dt className="text-[9px] uppercase tracking-wider text-[#765D4B]">Aspect</dt><dd className="mt-1 font-semibold">{guide.technicalStandard.aspectRatio}</dd></div>
            <div><dt className="text-[9px] uppercase tracking-wider text-[#765D4B]">Frame rate</dt><dd className="mt-1 font-semibold">{guide.technicalStandard.frameRate} fps</dd></div>
            <div><dt className="text-[9px] uppercase tracking-wider text-[#765D4B]">Delivery target</dt><dd className="mt-1 font-semibold">{guide.technicalStandard.targetContainer} · {guide.technicalStandard.targetVideoCodec}</dd></div>
            <div><dt className="text-[9px] uppercase tracking-wider text-[#765D4B]">Captions</dt><dd className="mt-1 font-semibold">Burned in</dd></div>
            <div><dt className="text-[9px] uppercase tracking-wider text-[#765D4B]">Default privacy</dt><dd className="mt-1 font-semibold">Private</dd></div>
          </dl>
          <p className="mt-4 border-t border-[#CFC4B7] pt-3 text-xs leading-5 text-[#765D4B]">{guide.technicalStandard.previewNote}</p>
        </article>
      </section>
      <section className="mt-10">
        <p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#765D4B]">Creative formats & outputs</p>
        <h2 className="mt-2 text-3xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">THE FULL CONTENT ECOSYSTEM.</h2>
        <div className="mt-5 grid gap-4 lg:grid-cols-3">
          {CREATIVE_FORMAT_PROFILES.map(profile => <article key={profile.id} className="studio-card bg-[#F5F0E9] p-5">
            <p className="text-[9px] font-bold uppercase tracking-[.15em] text-[#765D4B]">{profile.id.replaceAll("_"," ")}</p>
            <h3 className="mt-2 text-2xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">{profile.name}</h3>
            <p className="mt-3 text-sm leading-6 text-[#514941]">{profile.purpose}</p>
            {profile.defaultDurationSeconds.max > 0 && <><p className="mt-4 text-[9px] font-bold uppercase tracking-wider text-[#765D4B]">Duration guide</p><p className="mt-1 text-sm font-semibold">{profile.defaultDurationSeconds.min}–{profile.defaultDurationSeconds.max} seconds</p></>}
            <ul className="mt-4 space-y-2 text-xs leading-5 text-[#514941]">{profile.storyShape.map(item => <li key={item}>• {item}</li>)}</ul>
            <p className="mt-4 border-t border-[#CFC4B7] pt-3 text-xs leading-5 text-[#765D4B]">{profile.dialoguePresentation}</p>
          </article>)}
        </div>
      </section>
      <section className="mt-10 grid gap-4 md:grid-cols-2">
        {[
          ["Character rules", guide.founderDirection.characterRules],
          ["Writing rules", guide.founderDirection.writingRules],
          ["Text and safe zones", guide.founderDirection.textRules],
          ["Audio and approvals", [...guide.founderDirection.audioRules, ...guide.founderDirection.approvalRules]],
        ].map(([heading, items]) => <article key={heading as string} className="studio-card bg-[#F5F0E9] p-5"><h3 className="text-xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">{heading as string}</h3><ul className="mt-3 space-y-2 text-xs leading-5 text-[#514941]">{(items as string[]).map(item => <li key={item}>• {item}</li>)}</ul></article>)}
      </section>
      <p className="mt-10 border-t border-[#CFC4B7] pt-5 text-xs leading-6 text-[#765D4B]">Founder-controlled standard. Any exception, replacement of approved assets, paid generation or publishing requires explicit Founder approval.</p>
    </div>
  </main>;
}
