import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  ArrowUpRight, BookOpen, BrainCircuit, CheckCircle2, ChevronRight, Clapperboard,
  Clock3, FolderKanban, Image as ImageIcon, LockKeyhole, MessageCircle, Palette,
  PenLine, Plus, Settings2, ShieldCheck, Sparkles, Users, Workflow,
} from "lucide-react";
import StudioBrand from "./StudioBrand";

async function endStudioSession() {
  "use server";
  const cookieStore = await cookies();
  cookieStore.set("toc_studio_session", "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  redirect("/studio/access");
}
function safeMatch(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

const navigation = [
  { label: "THE HOUSE", links: [
    { href: "/studio", label: "Studio home", icon: Sparkles },
    { href: "/studio/our-room", label: "Our Room", icon: MessageCircle },
    { href: "/studio/projects", label: "Projects", icon: FolderKanban },
    { href: "/studio/taskboard", label: "Founder taskboard", icon: CheckCircle2 },
  ]},
  { label: "MAKE", links: [
    { href: "/studio/brief", label: "New brief", icon: Plus },
    { href: "/studio/content-team", label: "Content team", icon: Users },
    { href: "/studio/launch-kit", label: "Launch Kit import", icon: FolderKanban },
    { href: "/studio/assets", label: "Creative library", icon: ImageIcon },
    { href: "/studio/create", label: "Design studio", icon: Palette },
    { href: "/studio/voice", label: "Voice studio", icon: MessageCircle },
    { href: "/studio/production", label: "Production room", icon: Clapperboard },
  ]},
  { label: "REVIEW & STEER", links: [
    { href: "/studio/approvals", label: "Founder approvals", icon: ShieldCheck },
    { href: "/studio/review-board", label: "Review board", icon: CheckCircle2 },
    { href: "/studio/planning", label: "Planning room", icon: Clock3 },
    { href: "/studio/brain", label: "The Brain", icon: BrainCircuit },
    { href: "/studio/agents", label: "Specialists", icon: Workflow },
  ]},
];

const collections = [
  { title: "Letters I Never Sent", note: "The words that stayed with us", stamp: "01 / THE LETTERS", tone: "bg-[#D8C9B8] text-[#292522]", mark: "L" },
  { title: "Days Between", note: "Everything that happens in the in-between", stamp: "02 / THE EVERYDAY", tone: "bg-[#292522] text-[#F5F0E9]", mark: "D" },
  { title: "Things I Learned Slowly", note: "Lessons that took their time", stamp: "03 / THE LEARNINGS", tone: "bg-[#B8A18D] text-[#171411]", mark: "T" },
  { title: "Love & Loss", note: "The tender, difficult things", stamp: "04 / THE FEELING", tone: "bg-[#E1D8CE] text-[#292522]", mark: "♡" },
];

const workspaces = [
  { number: "01", eyebrow: "WORDS & DIRECTION", title: "Content room", body: "Shape the thought, refine the script and build the creative direction.", href: "/studio/content-team", action: "Meet the content team", icon: PenLine, tone: "light" },
  { number: "02", eyebrow: "IMAGES & REFERENCES", title: "Creative library", body: "Keep artwork, characters, visual references and approved assets together.", href: "/studio/assets", action: "Browse the library", icon: ImageIcon, tone: "light" },
  { number: "03", eyebrow: "FROM IDEA TO FILM", title: "Production room", body: "Move approved stories into production and review private previews.", href: "/studio/production", action: "Enter production", icon: Clapperboard, tone: "dark" },
];

export default async function CreativeStudioPage() {
  const accessCode = process.env.STUDIO_ACCESS_CODE;
  const sessionSecret = process.env.STUDIO_SESSION_SECRET;
  if (!accessCode || !sessionSecret) redirect("/studio/access");
  const expectedToken = createHmac("sha256", sessionSecret).update("thoughts-of-cee-studio").digest("hex");
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get("toc_studio_session")?.value ?? "";
  if (!safeMatch(sessionToken, expectedToken)) redirect("/studio/access");

  return (
    <main className="min-h-screen bg-[#EAE4DB] text-[#211E1B]">
      <div className="flex min-h-screen">
        <aside className="hidden w-[258px] shrink-0 flex-col border-r border-[#CFC4B7] bg-[#E4DDD3] px-6 py-7 xl:flex">
          <StudioBrand className="mb-2" />
          <div className="mt-1 flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[.2em] text-[#765D4B]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#8B725C]" /> PRIVATE CREATIVE WORKSPACE
          </div>
          <div className="my-7 h-px bg-[#CFC4B7]" />
          <nav aria-label="Creative Studio navigation" className="space-y-7">
            {navigation.map((group) => (
              <div key={group.label}>
                <p className="mb-3 px-3 text-[9px] font-bold tracking-[.2em] text-[#927D6B]">{group.label}</p>
                <div className="space-y-1">
                  {group.links.map(({ href, label, icon: Icon }) => (
                    <a key={href} href={href} aria-current={href === "/studio" ? "page" : undefined}
                      className={`group flex items-center gap-3 rounded-md px-3 py-2.5 text-[11px] transition ${href === "/studio" ? "bg-[#292522] text-[#F5F0E9]" : "text-[#62584F] hover:bg-black/5 hover:text-black"}`}>
                      <Icon size={15} strokeWidth={1.65} />
                      <span>{label}</span>
                      {href === "/studio" && <span className="ml-auto text-[8px] tracking-widest">YOU ARE HERE</span>}
                    </a>
                  ))}
                </div>
              </div>
            ))}
          </nav>
          <div className="mt-auto border-t border-[#CFC4B7] pt-5">
            <a href="/studio/creative-guide" className="flex items-center gap-3 py-2 text-[10px] text-[#62584F] hover:text-black"><BookOpen size={14}/> Creative guide</a>
            <a href="/studio/brand" className="flex items-center gap-3 py-2 text-[10px] text-[#62584F] hover:text-black"><Settings2 size={14}/> Brand & appearance</a>
            <a href="/studio/identity" className="flex items-center gap-3 py-2 text-[10px] text-[#62584F] hover:text-black"><LockKeyhole size={14}/> Founder security</a>
            <form action={endStudioSession} className="mt-4"><button className="text-[9px] font-bold uppercase tracking-[.16em] text-[#765D4B] hover:text-black">Lock the house ↗</button></form>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#CFC4B7] px-5 py-4 sm:px-8 lg:px-10">
            <div className="flex items-center gap-3">
              <span className="text-[9px] font-bold uppercase tracking-[.22em] text-[#765D4B]">THOUGHTS OF CEE</span>
              <span className="h-5 w-px bg-[#CFC4B7]" />
              <span className="text-[11px] text-[#6B625A]">The Creative House</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden items-center gap-2 rounded-full border border-[#CFC4B7] px-3 py-1.5 text-[9px] uppercase tracking-[.12em] text-[#765D4B] sm:flex"><LockKeyhole size={11}/> Private workspace</span>
              <a href="/studio/brief" className="inline-flex items-center gap-2 rounded-full bg-[#765D4B] px-4 py-2.5 text-[9px] font-bold uppercase tracking-[.14em] text-[#F5F0E9] transition hover:bg-[#292522]">New brief <Plus size={13}/></a>
              <form action={endStudioSession}><button aria-label="Lock studio" className="rounded-full border border-[#CFC4B7] p-2.5 text-[#62584F] hover:border-black hover:text-black"><LockKeyhole size={13}/></button></form>
            </div>
          </header>

          <div className="mx-auto max-w-[1500px] px-5 py-7 sm:px-8 sm:py-9 lg:px-10 lg:py-11">
            <section className="relative overflow-hidden rounded-[3px] bg-[#F5F0E9]">
              <div className="grid lg:grid-cols-[1.12fr_.88fr]">
                <div className="flex min-h-[410px] flex-col justify-between p-7 sm:p-10 lg:p-12">
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-[.24em] text-[#765D4B]">A PRIVATE SPACE TO MAKE THINGS THAT MATTER</p>
                    <h1 className="mt-8 max-w-[760px] text-[clamp(3.6rem,7vw,7.2rem)] leading-[.79] tracking-[-.055em] [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">
                      MAKE ROOM<br/>FOR THE<br/><span className="text-[#765D4B]">MEANINGFUL.</span>
                    </h1>
                    <p className="mt-8 max-w-md text-[14px] leading-7 text-[#62584F]">A home for the stories, images and little details that bring Thoughts of Cee to life. Start with a feeling. We’ll shape the rest together.</p>
                  </div>
                  <div className="mt-9 flex flex-wrap items-center gap-3">
                    <a href="/studio/brief" className="inline-flex items-center gap-3 rounded-full bg-[#292522] px-5 py-3.5 text-[9px] font-bold uppercase tracking-[.15em] text-[#F5F0E9] transition hover:bg-[#765D4B]">Start a new story <ArrowUpRight size={14}/></a>
                    <a href="/studio/projects" className="inline-flex items-center gap-2 rounded-full border border-[#CFC4B7] px-5 py-3.5 text-[9px] font-bold uppercase tracking-[.15em] text-[#292522] transition hover:border-[#292522]">Explore projects <ChevronRight size={13}/></a>
                  </div>
                </div>
                <div className="relative flex min-h-[330px] flex-col justify-between overflow-hidden bg-[#D8C9B8] p-7 sm:p-9 lg:min-h-[410px]">
                  <div className="flex items-center justify-between border-b border-[#292522]/25 pb-4 text-[8px] font-bold uppercase tracking-[.2em] text-[#292522]"><span>THOUGHTS OF CEE</span><span>EST. WITH FEELING</span></div>
                  <div className="relative z-10 py-10">
                    <p className="text-[9px] font-bold uppercase tracking-[.22em] text-[#765D4B]">The heart of it all</p>
                    <h2 className="mt-5 text-[clamp(3rem,5vw,5.5rem)] font-black uppercase leading-[.8] tracking-[-.075em] text-[#211E1B]">WHERE<br/>FEELINGS<br/><span className="text-[#765D4B]">BECOME</span><br/>WORDS.</h2>
                  </div>
                  <div className="flex items-end justify-between border-t border-[#292522]/25 pt-4 text-[8px] font-bold uppercase tracking-[.16em] text-[#292522]"><span>Stories · Images · Ideas</span><span>VOL. 01</span></div>
                  <div className="pointer-events-none absolute -right-24 top-1/4 h-80 w-80 rounded-full border border-[#292522]/15"/>
                  <div className="pointer-events-none absolute -bottom-40 -left-20 h-80 w-80 rounded-full border border-[#292522]/15"/>
                  <span className="pointer-events-none absolute right-8 top-1/2 -translate-y-1/2 font-serif text-[17rem] italic leading-none text-[#765D4B]/10">C</span>
                </div>
              </div>
            </section>

            <section className="py-10 lg:py-12">
              <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                <div><p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">THE CREATIVE PROCESS</p><h2 className="mt-2 text-3xl tracking-[-.04em] [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif] sm:text-4xl">FROM FIRST THOUGHT TO FINAL FRAME.</h2></div>
                <p className="max-w-xs text-[11px] leading-5 text-[#76695E]">Three rooms. One creative journey. Your approval stays at the centre.</p>
              </div>
              <div className="grid gap-3 lg:grid-cols-3">
                {workspaces.map(({ number, eyebrow, title, body, href, action, icon: Icon, tone }) => (
                  <a key={number} href={href} className={`group flex min-h-[245px] flex-col rounded-[3px] p-6 transition duration-200 hover:-translate-y-1 hover:shadow-lg ${tone === "dark" ? "bg-[#292522] text-[#F5F0E9]" : "border border-[#D3C8BC] bg-[#F5F0E9] text-[#292522]"}`}>
                    <div className="flex items-center justify-between"><span className="text-[9px] font-bold tracking-[.18em] opacity-60">{number} / {eyebrow}</span><Icon size={19} strokeWidth={1.5}/></div>
                    <div className="mt-auto"><h3 className="mt-9 text-3xl tracking-[-.035em] [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">{title}</h3><p className="mt-2 max-w-xs text-[11px] leading-5 opacity-70">{body}</p><span className="mt-6 inline-flex items-center gap-2 text-[9px] font-bold uppercase tracking-[.14em]">{action}<ArrowUpRight size={13} className="transition group-hover:translate-x-1 group-hover:-translate-y-1"/></span></div>
                  </a>
                ))}
              </div>
            </section>

            <section className="border-t border-[#CFC4B7] py-10 lg:py-12">
              <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">THE EDITORIAL UNIVERSE</p><h2 className="mt-2 text-3xl tracking-[-.04em] [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif] sm:text-4xl">EVERY STORY HAS A HOME.</h2></div><a href="/studio/creative-guide" className="inline-flex items-center gap-2 text-[9px] font-bold uppercase tracking-wider text-[#765D4B] underline underline-offset-4">Open creative guide <ArrowUpRight size={12}/></a></div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {collections.map((item) => <a href="/studio/brief" key={item.title} className={`group flex min-h-[220px] flex-col justify-between overflow-hidden rounded-[3px] p-5 transition hover:-translate-y-1 hover:shadow-lg ${item.tone}`}>
                  <div className="flex items-start justify-between"><span className="text-[8px] font-bold tracking-[.18em] opacity-65">{item.stamp}</span><ArrowUpRight size={14} className="transition group-hover:translate-x-1 group-hover:-translate-y-1"/></div>
                  <div><div className="mb-3 font-serif text-4xl italic opacity-35">{item.mark}</div><h3 className="max-w-[230px] font-serif text-[clamp(1.7rem,2.6vw,2.3rem)] italic leading-[.95]">{item.title}</h3><p className="mt-3 max-w-[220px] text-[10px] leading-5 opacity-70">{item.note}</p></div>
                </a>)}
              </div>
            </section>

            <section className="grid gap-6 border-y border-[#CFC4B7] py-8 md:grid-cols-[1fr_auto] md:items-center">
              <div><p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">THE FOUNDER'S DESK</p><h2 className="mt-2 text-2xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">THE FINAL WORD IS ALWAYS YOURS.</h2><p className="mt-2 max-w-2xl text-[11px] leading-6 text-[#62584F]">Review work, manage approvals and guide the next steps. Nothing is published and no paid creative generation is triggered without the required approval.</p></div>
              <div className="flex flex-wrap gap-2">
                <a href="/studio/approvals" className="inline-flex items-center gap-2 rounded-full bg-[#765D4B] px-4 py-3 text-[9px] font-bold uppercase tracking-[.13em] text-[#F5F0E9] hover:bg-[#292522]">Review approvals <ArrowUpRight size={13}/></a>
                <a href="/studio/brain" className="inline-flex items-center gap-2 rounded-full border border-[#CFC4B7] px-4 py-3 text-[9px] font-bold uppercase tracking-[.13em] hover:border-[#292522]">Talk to the Brain <BrainCircuit size={13}/></a>
              </div>
            </section>

            <footer className="flex flex-wrap justify-between gap-3 py-6 text-[8px] font-semibold uppercase tracking-[.17em] text-[#8A7A6B]"><span>Thoughts of Cee · The Creative House</span><span>Made with feeling. Guided by you.</span></footer>
          </div>
        </div>
      </div>
    </main>
  );
}
