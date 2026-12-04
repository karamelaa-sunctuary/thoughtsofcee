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
  const { data: jobs } = await founder.supabase.from("studio_production_jobs")
    .select("id,task_id,manifest,updated_at")
    .eq("user_id", founder.userId)
    .eq("manifest->founder_review->>status", "approved_private")
    .eq("manifest->video->>status", "rendered_private")
    .order("updated_at", { ascending: false }).limit(20);
  const videos = await Promise.all((jobs ?? []).map(async (job) => {
    const path = typeof job.manifest?.video?.storage_path === "string" ? job.manifest.video.storage_path : "";
    const mimeType = typeof job.manifest?.video?.mime_type === "string" ? job.manifest.video.mime_type : "";
    if (!path || !["video/webm", "video/mp4"].includes(mimeType)) return null;
    const { data: signed } = await founder.supabase.storage.from("studio-production").createSignedUrl(path, 3600);
    let scriptCaption: string | null = null;
    if (typeof job.task_id === "string" && job.task_id) {
      const { data: contentReview } = await founder.supabase.rpc("studio_content_review_get", { p_task_id: job.task_id });
      const candidate = contentReview?.package?.scriptwriter?.caption;
      scriptCaption = typeof candidate === "string" && candidate.trim() ? candidate.trim().slice(0, 5000) : null;
    }
    return {
      id: job.id,
      task_id: job.task_id,
      title: String(job.manifest?.title || job.manifest?.video?.title || "Approved production video"),
      mime_type: mimeType,
      size_bytes: Number(job.manifest?.video?.size_bytes || job.manifest?.video?.bytes || 0),
      signed_url: signed?.signedUrl ?? null,
      script_caption: scriptCaption,
      caption_source: scriptCaption ? "content_team_scriptwriter" : null,
    };
  }));
  return NextResponse.json({ assets, videos: videos.filter(Boolean) });
}
