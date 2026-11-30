import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import OurRoomChat from "./OurRoomChat";

function safeMatch(a: string, b: string) {
  const left = Buffer.from(a); const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export default async function OurRoomPage() {
  const secret = process.env.STUDIO_SESSION_SECRET;
  if (!secret || !process.env.STUDIO_ACCESS_CODE) redirect("/studio/access");
  const expected = createHmac("sha256", secret).update("thoughts-of-cee-studio").digest("hex");
  const store = await cookies();
  if (!safeMatch(store.get("toc_studio_session")?.value ?? "", expected)) redirect("/studio/access");

  return <main className="studio-our-room min-h-screen bg-[#EAE4DB] text-black">
    <header className="flex items-center justify-between border-b border-[#CFC4B7] px-5 py-4 sm:px-9">
      <div className="our-room-header-label"><span>FOUNDER STUDIO</span><span aria-hidden="true">/</span><strong>OUR ROOM</strong></div>
      <a href="/studio" className="text-[10px] font-bold uppercase tracking-[.16em] text-[#765D4B]">← Founder Studio</a>
    </header>
    <div className="mx-auto max-w-[1380px] px-5 py-9 sm:px-9 sm:py-12">
      <p className="text-[9px] font-bold uppercase tracking-[.23em] text-[#765D4B]">A little corner of the creative house</p>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-5">
        <div><h1 className="text-[clamp(3.6rem,8vw,7rem)] leading-[.8] tracking-[-.055em] [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">OUR ROOM.</h1>
        <p className="mt-5 max-w-2xl text-lg font-medium leading-7 text-black">Come as you are. Bring the half-formed idea, the big question or the “wait, what if…” thought.</p></div>
        <span className="rounded-full border border-[#CFC4B7] px-4 py-2 text-[9px] font-bold uppercase tracking-[.14em] text-[#765D4B]">Private founder space</span>
      </div>
      <div className="mt-8"><OurRoomChat /></div>
    </div>
  </main>;
}
