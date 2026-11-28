import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Image as ImageIcon } from "lucide-react";
import AssetLibrary from "./AssetLibrary";

function safeMatch(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export default async function AssetLibraryPage() {
  const secret = process.env.STUDIO_SESSION_SECRET;
  if (!secret || !process.env.STUDIO_ACCESS_CODE) redirect("/studio/access");
  const expected = createHmac("sha256", secret).update("thoughts-of-cee-studio").digest("hex");
  const store = await cookies();
  const token = store.get("toc_studio_session")?.value ?? "";
  if (!safeMatch(token, expected)) redirect("/studio/access");

  return <main className="min-h-screen bg-[#EAE4DB] text-black">
    <header className="flex items-center justify-between border-b border-[#CFC4B7] px-5 py-5 sm:px-9">
      <Link href="/studio" className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.16em] text-[#765D4B]"><ArrowLeft size={14}/> Creative Studio</Link>
      <span className="text-[9px] uppercase tracking-[.18em] text-[#765D4B]">Private asset workspace</span>
    </header>
    <div className="mx-auto max-w-[1200px] px-5 py-10 sm:px-9 sm:py-14">
      <div className="flex items-center gap-3 text-[#765D4B]"><ImageIcon size={22}/><p className="text-[10px] font-bold uppercase tracking-[.22em]">Creative resources</p></div>
      <h1 className="mt-5 text-[clamp(3.5rem,8vw,6rem)] leading-[.82] tracking-[-.05em] [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">ASSET LIBRARY.</h1>
      <p className="mt-6 max-w-2xl text-sm leading-7 text-[#514941]">A private home for character references, campaign artwork and brand assets. Files are stored in a private bucket and served through short-lived signed links.</p>
      <div className="mt-9"><AssetLibrary/></div>
    </div>
  </main>;
}
