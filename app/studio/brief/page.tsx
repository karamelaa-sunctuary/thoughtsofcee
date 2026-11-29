import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import ProductionBriefBuilder from "./ProductionBriefBuilder";
import StudioBrand from "../StudioBrand";

function safeMatch(a: string, b: string) {
  const left = Buffer.from(a); const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export default async function ProductionBriefPage() {
  const secret = process.env.STUDIO_SESSION_SECRET;
  if (!secret || !process.env.STUDIO_ACCESS_CODE) redirect("/studio/access");
  const expected = createHmac("sha256", secret).update("thoughts-of-cee-studio").digest("hex");
  const store = await cookies();
  if (!safeMatch(store.get("toc_studio_session")?.value ?? "", expected)) redirect("/studio/access");

  return <main className="min-h-screen bg-[#EAE4DB] text-[#292522]">
    <header className="flex items-center justify-between border-b border-[#CFC4B7] px-5 py-4 sm:px-9"><StudioBrand compact/><Link href="/studio" className="text-[10px] font-bold uppercase tracking-[.16em] text-[#765D4B]">← Founder Studio</Link></header>
    <div className="mx-auto max-w-6xl px-5 py-10 sm:px-9 sm:py-14">
      <p className="text-[9px] font-bold uppercase tracking-[.22em] text-[#765D4B]">Creative direction · Production planning</p>
      <h1 className="mt-4 text-6xl leading-[.85] tracking-[-.04em] [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif] sm:text-8xl">THE PRODUCTION<br/>BRIEF ROOM.</h1>
      <p className="mb-9 mt-5 max-w-2xl text-sm leading-7 text-[#514941]">Give every story a clear editorial home, creative treatment and platform plan before production begins.</p>
      <ProductionBriefBuilder/>
    </div>
  </main>;
}
