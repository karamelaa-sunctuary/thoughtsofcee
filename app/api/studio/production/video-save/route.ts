import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const JOB_ID = "557f1bad-ccfe-4f0d-a764-6480b3218040";
const MAX_BYTES = 80 * 1024 * 1024;

export async function POST(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified Founder identity required." }, { status: 401 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("video");
  const title = String(form?.get("title") || "Thoughts of Cee private preview").slice(0, 120);
  if (!(file instanceof File)) return NextResponse.json({ error: "A rendered video file is required." }, { status: 400 });
  if (!file.type.startsWith("video/webm") || file.size < 1000 || file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Upload a valid WebM video between 1 KB and 80 MB." }, { status: 413 });
  }
  const { data: job, error: jobError } = await founder.supabase.from("studio_production_jobs")
    .select("id,project_id,manifest").eq("id", JOB_ID).eq("user_id", founder.userId).single();
  if (jobError || !job || job.manifest?.publication_status !== "private") {
    return NextResponse.json({ error: "The target production is unavailable or is no longer private." }, { status: 409 });
  }
  const base = `${founder.userId}/${job.project_id}/${job.id}`;
  const path = `${base}/video-preview-${Date.now()}.webm`;
  const storage = founder.supabase.storage.from("studio-production");
  const { error: uploadError } = await storage.upload(path, file, { contentType: "video/webm", upsert: false });
  if (uploadError) return NextResponse.json({ error: "The private video could not be saved to production storage." }, { status: 503 });
  const video = { status: "rendered_private", storage_path: path, mime_type: "video/webm", title, bytes: file.size, rendered_at: new Date().toISOString(), renderer: "browser-media-recorder", published: false };
  const manifest = { ...(job.manifest || {}), video, publication_status: "private" };
  const { error: updateError } = await founder.supabase.from("studio_production_jobs")
    .update({ manifest, updated_at: new Date().toISOString() }).eq("id", job.id).eq("user_id", founder.userId);
  if (updateError) return NextResponse.json({ error: "The video was uploaded privately, but its production manifest could not be updated. Keep it private and contact the Founder." }, { status: 503 });
  const { data: signed, error: signedError } = await storage.createSignedUrl(path, 3600);
  if (signedError || !signed?.signedUrl) return NextResponse.json({ ok: true, status: "rendered_private", video_url: null, published: false, message: "Video saved privately; signed preview URL could not be created." });
  return NextResponse.json({ ok: true, status: "rendered_private", video_url: signed.signedUrl, mime_type: "video/webm", published: false, video_assembled: true });
}
