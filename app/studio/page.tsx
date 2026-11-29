import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowUpRight, BookOpen, CheckCircle2, Clock3, FolderOpen, Image as ImageIcon, Layers3, ListTodo, Plus, Settings2, Sparkles, WandSparkles, MessageCircle } from "lucide-react";
import StudioBrand from "./StudioBrand";

async function endStudioSession() {
  "use server";
  const cookieStore = await cookies();
  cookieStore.set("toc_studio_session", "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  redirect("/studio/access");
}
function safeMatch(a: string, b: string) {
  const left = Buffer.from(a); const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

const navGroups = [
  { label: "THE HOUSE", items: [{ href: "/studio/our-room", label: "Our Room", icon: MessageCircle }, { href: "/studio", label: "Home", icon: FolderOpen }, { href: "/studio/projects", label: "Projects", icon: Layers3 }, { href: "/studio/brief", label: "New story", icon: Plus }] },
  { label: "THE WORKROOM", items: [{ href: "/studio/content-team", label: "Content team", icon: WandSparkles }, { href: "/studio/assets", label: "Creative library", icon: ImageIcon }, { href: "/studio/production", label: "Production room", icon: Sparkles }] },
  { label: "THE FOUNDER'S DESK", items: [{ href: "/studio/approvals", label: "Approvals", icon: CheckCircle2 }, { href: "/studio/brain", label: "Brain console", icon: Sparkles }, { href: "/studio/planning", label: "Planning room", icon: Clock3 }] },
];

const collections = [
  { title: "Letters I Never Sent", note: "The words that stayed with us", tone: "bg-[#D8C9B8]", ink: "text-[#292522]", stamp: "01 / THE LETTERS", href: "/studio/brief" },
  { title: "Days Between", note: "Everything that happens in the in-between", tone: "bg-[#292522]", ink: "text-[#EAE4DB]", stamp: "02 / THE EVERYDAY", href: "/studio/brief" },
  { title: "Things I Learned Slowly", note: "Lessons that took their time", tone: "bg-[#B8A18D]", ink: "text-[#171411]", stamp: "03 / THE LEARNINGS", href: "/studio/brief" },
  { title: "Love & Loss", note: "The tender, difficult things", tone: "bg-[#E1D8CE]", ink: "text-[#292522]", stamp: "04 / THE FEELING", href: "/studio/brief" },
];

export default async function CreativeStudioPage() {
  const accessCode = process.env.STUDIO_ACCESS_CODE;
  const sessionSecret = process.env.STUDIO_SESSION_SECRET;
  if (!accessCode || !sessionSecret) redirect("/studio/access");
  const expectedToken = createHmac("sha256", sessionSecret).update("thoughts-of-cee-studio").digest("hex");
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get("toc_studio_session")?.value ?? "";
  if (!safeMatch(sessionToken, expectedToken)) redirect("/studio/access");

  return <main className="studio-home min-h-screen bg-[#EAE4DB] text-[#292522]">
    <div className="flex min-h-screen">
      <aside className="hidden w-[252px] shrink-0 flex-col border-r border-[#CFC4B7] bg-[#E4DDD3] px-6 py-7 lg:flex">
        <StudioBrand className="mb-1" />
        <p className="font-serif text-[15px] italic text-[#765D4B]">The creative house</p>
        <div className="my-8 h-px bg-[#CFC4B7]" />
        {navGroups.map(group => <div key={group.label} className="mb-7">
          <p className="mb-3 text-[9px] font-bold tracking-[.2em] text-[#927D6B]">{group.label}</p>
          <nav className="space-y-1">{group.items.map(item => { const Icon = item.icon; const active = item.href === "/studio"; return <a key={item.href} href={item.href} className={`flex items-center gap-3 px-3 py-2.5 text-[12px] transition ${active ? "bg-[#292522]" : "text-[#62584F] hover:bg-black/5 hover:text-black"}`} style={active ? { color: "#F5F0E9" } : undefined}><Icon size={15} strokeWidth={1.6}/>{item.label}{active && <span className="ml-auto text-[9px]">●</span>}</a> })}</nav>
        </div>)}
        <div className="mt-auto border-t border-[#CFC4B7] pt-5">
          <a href="/studio/creative-guide" className="flex items-center gap-3 py-2 text-[11px] text-[#62584F]"><BookOpen size={15}/> Brand & creative guide</a>
          <a href="/studio/brand" className="flex items-center gap-3 py-2 text-[11px] text-[#62584F]"><Settings2 size={15}/> Brand & appearance</a>
          <a href="/studio/identity" className="flex items-center gap-3 py-2 text-[11px] text-[#62584F]"><Settings2 size={15}/> Founder identity & security</a>
          <form action={endStudioSession} className="mt-5"><button className="text-[9px] font-bold uppercase tracking-[.16em] text-[#765D4B]">Lock the house ↗</button></form>
        </div>
      </aside>

      <section className="min-w-0 flex-1">
        <header className="flex items-center justify-between border-b border-[#CFC4B7] px-5 py-4 sm:px-9">
          <div className="flex items-center gap-4"><span className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">FOUNDER STUDIO</span><span className="hidden h-8 w-px bg-[#CFC4B7] sm:block"/><p className="hidden font-serif text-sm italic text-[#76695E] sm:block">A little room to make something meaningful.</p></div>
          <div className="flex items-center gap-3"><span className="hidden border border-[#CFC4B7] px-3 py-2 text-[9px] uppercase tracking-[.12em] text-[#765D4B] sm:inline">Private workspace</span><form action={endStudioSession}><button className="border border-[#CFC4B7] px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em] hover:border-black">Lock</button></form></div>
        </header>

        <div className="mx-auto max-w-[1480px] px-5 py-8 sm:px-9 sm:py-11">
          <section className="studio-panel relative overflow-hidden bg-[#F5F0E9]">
            <div className="grid min-h-[360px] lg:grid-cols-[1.2fr_.8fr]">
              <div className="flex flex-col justify-between p-7 sm:p-10 lg:p-12">
                <div><p className="text-[9px] font-bold uppercase tracking-[.24em] text-[#765D4B]">THE FOUNDER'S CREATIVE HOUSE</p><h1 className="mt-7 max-w-[760px] text-[clamp(3.8rem,8vw,7.8rem)] leading-[.78] tracking-[-.055em] [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">MAKE ROOM<br/>FOR THE<br/><span className="text-[#765D4B]">MEANINGFUL.</span></h1><p className="mt-7 max-w-lg font-serif text-[18px] italic leading-7 text-[#6B625A]">A home for the stories, images and little details that bring Thoughts of Cee to life.</p></div>
                <div className="mt-8 flex flex-wrap items-center gap-3"><a href="/studio/our-room" className="inline-flex items-center gap-3 rounded-lg bg-[#765D4B] px-5 py-3.5 text-[10px] font-bold uppercase tracking-[.15em] text-[#F5F0E9] transition hover:bg-[#292522]">Come into Our Room <MessageCircle size={14}/></a><a href="/studio/brief" className="inline-flex items-center gap-3 bg-[#292522] px-5 py-3.5 text-[10px] font-bold uppercase tracking-[.15em] transition hover:bg-[#765D4B]" style={{ color: "#F5F0E9" }}>Begin a new story <ArrowUpRight size={14}/></a><a href="/studio/projects" className="inline-flex items-center gap-2 border border-[#CFC4B7] px-5 py-3.5 text-[10px] font-bold uppercase tracking-[.15em] hover:border-black">Explore projects <ArrowUpRight size={13}/></a></div>
              </div>
              <div className="relative hidden min-h-[360px] items-center justify-center overflow-hidden bg-[#D8C9B8] p-8 lg:flex">
                <div className="absolute -right-16 -top-16 h-72 w-72 rounded-full border border-[#765D4B]/25"/><div className="absolute -bottom-24 -left-16 h-80 w-80 rounded-full border border-[#765D4B]/25"/>
                <div className="relative flex aspect-[4/5] w-[min(72%,330px)] rotate-[3deg] flex-col justify-between border border-[#765D4B]/30 bg-[#EAE4DB] p-7 shadow-[18px_20px_45px_rgba(41,37,34,.16)]">
                  <div className="flex justify-between text-[8px] tracking-[.18em] text-[#765D4B]"><span>THOUGHTS OF CEE</span><span>EST. WITH FEELING</span></div>
                  <div><p className="font-serif text-[clamp(2rem,4vw,3.3rem)] italic leading-[.92] text-[#292522]">where feelings<br/>become words.</p><div className="mt-5 h-px w-12 bg-[#765D4B]"/><p className="mt-4 text-[8px] uppercase tracking-[.2em] text-[#765D4B]">A story is a place to begin.</p></div>
                  <div className="flex items-end justify-between"><span className="font-serif text-[13px] italic text-[#765D4B]">Cee.</span><span className="text-[8px] tracking-[.16em] text-[#765D4B]">VOL. 01</span></div>
                </div>
              </div>
            </div>
          </section>

          <section className="py-10">
            <div className="mb-5 flex items-end justify-between"><div><p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">A good place to pick up</p><h2 className="mt-2 text-3xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">THE WORKROOM</h2></div><span className="hidden font-serif text-sm italic text-[#76695E] sm:block">Everything has its place.</span></div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <a href="/studio/content-team" className="studio-card group bg-[#F5F0E9] p-5 transition hover:-translate-y-1 hover:shadow-md"><WandSparkles size={19} strokeWidth={1.5}/><p className="mt-7 text-[9px] uppercase tracking-[.18em] text-[#765D4B]">01 / Shape the words</p><h3 className="mt-2 text-2xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">CONTENT TEAM</h3><p className="mt-2 text-xs leading-5 text-[#6B625A]">Work through the story and creative direction.</p><span className="mt-5 inline-flex items-center gap-2 text-[9px] font-bold uppercase tracking-wider">Enter the room <ArrowUpRight size={12}/></span></a>
              <a href="/studio/assets" className="group border border-[#CFC4B7] bg-[#F5F0E9] p-5 transition hover:-translate-y-1 hover:shadow-md"><ImageIcon size={19} strokeWidth={1.5}/><p className="mt-7 text-[9px] uppercase tracking-[.18em] text-[#765D4B]">02 / Gather the pieces</p><h3 className="mt-2 text-2xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">CREATIVE LIBRARY</h3><p className="mt-2 text-xs leading-5 text-[#6B625A]">Your artwork, characters, voices and references.</p><span className="mt-5 inline-flex items-center gap-2 text-[9px] font-bold uppercase tracking-wider">Open the library <ArrowUpRight size={12}/></span></a>
              <a href="/studio/production" className="studio-dark-surface studio-card group bg-[#292522] p-5 text-[#EAE4DB] transition hover:-translate-y-1 hover:bg-black hover:shadow-md"><Sparkles size={19} strokeWidth={1.5}/><p className="mt-7 text-[9px] uppercase tracking-[.18em] text-[#D1B9A2]">03 / Bring it to life</p><h3 className="mt-2 text-2xl text-[#EAE4DB] [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">PRODUCTION ROOM</h3><p className="mt-2 text-xs leading-5 text-[#E0D7CD]">Storyboard, listen and review your private film.</p><span className="mt-5 inline-flex items-center gap-2 text-[9px] font-bold uppercase tracking-wider">View production <ArrowUpRight size={12}/></span></a>
              <a href="/studio/approvals" className="group border border-[#CFC4B7] bg-[#F5F0E9] p-5 transition hover:-translate-y-1 hover:shadow-md"><CheckCircle2 size={19} strokeWidth={1.5}/><p className="mt-7 text-[9px] uppercase tracking-[.18em] text-[#765D4B]">04 / Your call</p><h3 className="mt-2 text-2xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">FOUNDER APPROVALS</h3><p className="mt-2 text-xs leading-5 text-[#6B625A]">Review work and keep the final say.</p><span className="mt-5 inline-flex items-center gap-2 text-[9px] font-bold uppercase tracking-wider">Open your desk <ArrowUpRight size={12}/></span></a>
            </div>
          </section>

          <section className="border-t border-[#CFC4B7] py-10">
            <div className="mb-6 flex items-end justify-between"><div><p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">The editorial universe</p><h2 className="mt-2 text-3xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">STORIES HAVE A HOME.</h2></div><a href="/studio/creative-guide" className="hidden items-center gap-2 text-[9px] font-bold uppercase tracking-wider text-[#765D4B] underline underline-offset-4 sm:flex">Creative guide <ArrowUpRight size={12}/></a></div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{collections.map((item,index)=><a href={item.href} key={item.title} className={`studio-card group flex min-h-[235px] flex-col justify-between p-5 transition hover:-translate-y-1 hover:shadow-lg ${item.tone} ${item.ink} ${index === 1 ? "studio-dark-surface" : ""}`}><div className="flex items-center justify-between"><span className="text-[8px] font-bold tracking-[.18em] opacity-70">{item.stamp}</span><ArrowUpRight size={14} className="transition group-hover:translate-x-1 group-hover:-translate-y-1"/></div><div><h3 className="max-w-[230px] font-serif text-[clamp(1.8rem,3vw,2.5rem)] italic leading-[.95]">{item.title}</h3><p className="mt-3 max-w-[220px] text-[10px] leading-5 opacity-75">{item.note}</p></div></a>)}</div>
          </section>

          <section className="grid gap-4 border-y border-[#CFC4B7] py-8 md:grid-cols-[1fr_auto] md:items-center">
            <div><p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">A small reminder</p><p className="mt-2 max-w-2xl font-serif text-xl italic leading-7 text-[#514941]">The work moves at your pace. Nothing is published, and no paid creative generation is triggered, without your say-so.</p></div>
            <a href="/studio/brief" className="inline-flex w-fit items-center gap-2 border border-[#292522] px-4 py-3 text-[9px] font-bold uppercase tracking-[.14em] hover:bg-[#292522] hover:text-[#F5F0E9]">Start with a brief <ArrowUpRight size={13}/></a>
          </section>
          <footer className="flex flex-wrap justify-between gap-3 py-6 text-[9px] uppercase tracking-[.16em] text-[#8A7A6B]"><span>Thoughts of Cee · The Creative House</span><span>Where feelings become words.</span></footer>
        </div>
      </section>
    </div>
  </main>;
}
