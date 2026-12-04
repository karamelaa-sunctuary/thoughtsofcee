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
  const hasMiniDialogue = Array.isArray(job?.manifest?.slides) && job.manifest.slides.some((slide: any) => /^Mini\s+Kar\s*:/i.test(String(slide?.dialogue || "")));
  if (jobError || !job || job.manifest?.publication_status !== "private" || job.manifest?.voice?.status !== "rendered_private"
    || (hasMiniDialogue && job.manifest?.mini_kar_voice?.status !== "rendered_private")) {
    return NextResponse.json({ error: hasMiniDialogue
      ? "This story includes Mini Kar dialogue, so both Kar and Mini Kar's private voice tracks must be ready before saving the final edit."
      : "The target production is unavailable, is no longer private, or its private narration is not ready." }, { status: 409 });
  }
  const base = `${founder.userId}/${job.project_id}/${job.id}`;
  const extension = mimeType === "video/mp4" ? "mp4" : "webm";
  const path = `${base}/video-preview-${Date.now()}.${extension}`;
  const storage = founder.supabase.storage.from("studio-production");
  const { error: uploadError } = await storage.upload(path, file, { contentType: mimeType, upsert: false });
  if (uploadError) return NextResponse.json({ error: "The private video could not be saved to production storage." }, { status: 503 });
  const previousVideo = job.manifest?.video && typeof job.manifest.video.storage_path === "string" ? job.manifest.video : null;
  const priorVersions = Array.isArray(job.manifest?.video_versions) ? job.manifest.video_versions : [];
  const version = Number(previousVideo?.version || priorVersions.length || 0) + 1;
  const renderedAt = new Date().toISOString();
  const video = {
    status: "rendered_private", storage_path: path, mime_type: mimeType, title,
    bytes: file.size, version, rendered_at: renderedAt, renderer: "founder-timeline-editor",
    published: false, editor_state: job.manifest?.editor_state || null,
  };
  const videoVersions = [...priorVersions, ...(previousVideo ? [previousVideo] : [])].slice(-20);
  const manifest = {
    ...(job.manifest || {}),
    video,
    video_versions: videoVersions,
    founder_review: { status: "awaiting_review", submitted_at: renderedAt, note: `Edited private version ${version} is ready for Founder review.` },
    publication_status: "private",
  };
  const { error: updateError } = await founder.supabase.from("studio_production_jobs")
    .update({ manifest, updated_at: new Date().toISOString() }).eq("id", job.id).eq("user_id", founder.userId);
  if (updateError) return NextResponse.json({ error: "The video was uploaded privately, but its production manifest could not be updated. Keep it private and contact the Founder." }, { status: 503 });
  const { data: signed, error: signedError } = await storage.createSignedUrl(path, 3600);
  if (signedError || !signed?.signedUrl) return NextResponse.json({ ok: true, status: "rendered_private", video_url: null, published: false, message: "Video saved privately; signed preview URL could not be created." });
  return NextResponse.json({ ok: true, status: "rendered_private", video_url: signed.signedUrl, mime_type: mimeType, video_version: version, founder_review_status: "awaiting_review", published: false, video_assembled: true });
}
