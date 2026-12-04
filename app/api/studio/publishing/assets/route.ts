import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified Founder identity required." }, { status: 401 });
  const { data, error } = await founder.supabase.from("studio_assets")
    .select("id,file_name,mime_type,size_bytes,asset_type,character_name,campaign,approval_status,created_at")
    .eq("user_id", founder.userId).eq("approval_status", "approved")
    .in("asset_type", ["slide_artwork", "brand_asset", "other"])
    .order("created_at", { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: "Approved media could not be loaded." }, { status: 503 });
  return NextResponse.json({ assets: data ?? [] });
}
