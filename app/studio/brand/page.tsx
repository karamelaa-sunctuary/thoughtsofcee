import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import StudioBrand from "../StudioBrand";
import BrandAppearancePanel from "./BrandAppearancePanel";
function safeMatch(a:string,b:string){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
export default async function BrandAppearancePage(){
 const secret=process.env.STUDIO_SESSION_SECRET;if(!secret||!process.env.STUDIO_ACCESS_CODE)redirect("/studio/access");
 const expected=createHmac("sha256",secret).update("thoughts-of-cee-studio").digest("hex");
 const store=await cookies();if(!safeMatch(store.get("toc_studio_session")?.value??"",expected))redirect("/studio/access");
 return <main className="min-h-screen bg-[#EAE4DB] text-black"><header className="flex items-center justify-between border-b border-[#CFC4B7] px-5 py-4 sm:px-9"><StudioBrand compact/><span className="text-[9px] uppercase tracking-[.18em] text-[#765D4B]">Brand & appearance</span></header><div className="mx-auto max-w-5xl px-5 py-10 sm:px-9 sm:py-14"><p className="text-[10px] font-bold uppercase tracking-[.22em] text-[#765D4B]">The house style · Your controls</p><h1 className="mt-4 text-[clamp(3rem,7vw,6rem)] leading-[.84] tracking-[-.05em]">BRAND &<br/>APPEARANCE.</h1><p className="mb-9 mt-5 max-w-2xl text-sm leading-7 text-[#514941]">One place to shape the Founder Studio identity. Preview your palette, type and surfaces, then save your preferences for this browser.</p><BrandAppearancePanel/></div></main>;
}
