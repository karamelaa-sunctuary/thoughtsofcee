import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 80 * 1024 * 1024;

export async function POST(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified Founder identity required." }, { status: 401 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("video");
  const title = String(form?.get("title") || "Thoughts of Cee private preview").slice(0, 120);
  const jobId = String(form?.get("job_id") || "");
  if (!(file instanceof File)) return NextResponse.json({ error: "A rendered video file is required." }, { status: 400 });
  const mimeType = file.type.toLowerCase().split(";")[0];
  if (!["video/mp4", "video/webm"].includes(mimeType) || file.size < 1000 || file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Upload a valid MP4 or WebM video between 1 KB and 80 MB." }, { status: 413 });
  }
  if (!jobId) return NextResponse.json({ error: "The private production ID is required." }, { status: 400 });
  const { data: job, error: jobError } = await founder.supabase.from("studio_production_jobs")
    .select("id,project_id,manifest").eq("id", jobId).eq("user_id", founder.userId).single();
  if (jobError || !job || job.manifest?.publication_status !== "private" || job.manifest?.voice?.status !== "rendered_private") {
    return NextResponse.json({ error: "The target production is unavailable, is no longer private, or its energetic narration is not ready." }, { status: 409 });
  }
  const base = `${founder.userId}/${job.project_id}/${job.id}`;
  const extension = mimeType === "video/mp4" ? "mp4" : "webm";
  const path = `${base}/video-preview-${Date.now()}.${extension}`;
  const storage = founder.supabase.storage.from("studio-production");
  const { error: uploadError } = await storage.upload(path, file, { contentType: mimeType, upsert: false });
  if (uploadError) return NextResponse.json({ error: "The private video could not be saved to production storage." }, { status: 503 });
  const video = { status: "rendered_private", storage_path: path, mime_type: mimeType, title, bytes: file.size, rendered_at: new Date().toISOString(), renderer: "browser-media-recorder", published: false };
  const manifest = { ...(job.manifest || {}), video, publication_status: "private" };
  const { error: updateError } = await founder.supabase.from("studio_production_jobs")
    .update({ manifest, updated_at: new Date().toISOString() }).eq("id", job.id).eq("user_id", founder.userId);
  if (updateError) return NextResponse.json({ error: "The video was uploaded privately, but its production manifest could not be updated. Keep it private and contact the Founder." }, { status: 503 });
  const { data: signed, error: signedError } = await storage.createSignedUrl(path, 3600);
  if (signedError || !signed?.signedUrl) return NextResponse.json({ ok: true, status: "rendered_private", video_url: null, published: false, message: "Video saved privately; signed preview URL could not be created." });
  return NextResponse.json({ ok: true, status: "rendered_private", video_url: signed.signedUrl, mime_type: mimeType, published: false, video_assembled: true });
}
