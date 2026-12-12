import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import LaunchKitImporter from "./LaunchKitImporter";

function safeMatch(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export default async function LaunchKitPage() {
  const secret = process.env.STUDIO_SESSION_SECRET;
  if (!secret || !process.env.STUDIO_ACCESS_CODE) redirect("/studio/access");
  const expected = createHmac("sha256", secret).update("thoughts-of-cee-studio").digest("hex");
  const store = await cookies();
  if (!safeMatch(store.get("toc_studio_session")?.value ?? "", expected)) redirect("/studio/access");

  return <main className="min-h-screen bg-[#EAE4DB] text-black">
    <header className="flex items-center justify-between border-b border-[#CFC4B7] px-5 py-4 sm:px-9">
      <div><p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">FOUNDER STUDIO / WORKROOM</p><p className="mt-1 text-xs text-[#6B625A]">Launch Kit Import</p></div>
      <Link href="/studio" className="text-[10px] font-bold uppercase tracking-[.16em] text-[#765D4B]">← Studio home</Link>
    </header>
    <div className="mx-auto max-w-[1200px] px-5 py-10 sm:px-9">
      <p className="text-[10px] font-bold uppercase tracking-[.22em] text-[#765D4B]">Import · organise · review</p>
      <h1 className="mt-4 text-[clamp(3rem,7vw,6rem)] leading-[.85] tracking-[-.05em] [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">LAUNCH KIT.</h1>
      <p className="mt-5 max-w-2xl text-sm leading-7 text-[#514941]">Bring your prepared content into one private place. Review every item, leave notes and approve drafts individually. Approval here is a content review only; publishing remains a separate Founder decision in the Publishing Desk.</p>
      <div className="mt-8"><LaunchKitImporter/></div>
    </div>
  </main>;
}
