import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified Founder identity required." }, { status: 401 });
  const { data, error } = await founder.supabase.from("studio_assets")
     .select("id,storage_path,file_name,mime_type,size_bytes,asset_type,character_name,campaign,approval_status,created_at")
    .eq("user_id", founder.userId).eq("approval_status", "approved")
    .order("created_at", { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: "Approved media could not be loaded." }, { status: 503 });
  const assets = await Promise.all((data ?? []).map(async (asset) => {
    const { data: signed } = await founder.supabase.storage.from("studio-assets").createSignedUrl(asset.storage_path, 3600);
    return { id: asset.id, file_name: asset.file_name, mime_type: asset.mime_type, size_bytes: asset.size_bytes, asset_type: asset.asset_type, character_name: asset.character_name, campaign: asset.campaign, signed_url: signed?.signedUrl ?? null };
  }));
  return NextResponse.json({ assets });
}
