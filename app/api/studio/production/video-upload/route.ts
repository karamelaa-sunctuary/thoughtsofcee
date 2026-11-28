import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const JOB_ID = "557f1bad-ccfe-4f0d-a764-6480b3218040";
const MAX_BYTES = 48 * 1024 * 1024;

export async function POST(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });

  let form: FormData;
  try { form = await request.formData(); } catch {
    return NextResponse.json({ error: "A WebM video file is required." }, { status: 400 });
  }
  const file = form.get("video");
  if (!(file instanceof File) || file.type !== "video/webm" || file.size < 1000 || file.size > MAX_BYTES) {
    return NextResponse.json({ error: "The private preview must be a valid WebM file under 48 MB." }, { status: 413 });
  }

  const { data: job, error: jobError } = await founder.supabase
    .from("studio_production_jobs")
    .select("id,project_id,manifest")
    .eq("id", JOB_ID)
    .eq("user_id", founder.userId)
    .single();
  if (jobError || !job || job.manifest?.publication_status !== "private") {
    return NextResponse.json({ error: "The existing private production could not be verified." }, { status: 404 });
  }
  if (job.manifest?.voice?.status !== "rendered_private" || job.manifest?.mini_kar_voice?.status !== "rendered_private") {
    return NextResponse.json({ error: "Both approved private voice tracks must be ready before video assembly." }, { status: 409 });
  }

  const storagePath = `${founder.userId}/${job.project_id}/${job.id}/private-preview.webm`;
  const storage = founder.supabase.storage.from("studio-production");
  const { error: uploadError } = await storage.upload(storagePath, file, {
    contentType: "video/webm",
    cacheControl: "3600",
    upsert: true,
  });
  if (uploadError) {
    console.error("[studio-production-video] upload failed", uploadError.message);
    return NextResponse.json({ error: "The private video could not be saved. The production remains unchanged." }, { status: 503 });
  }

  const manifest = {
    ...(job.manifest || {}),
    video: {
      status: "rendered_private",
      storage_path: storagePath,
      mime_type: "video/webm",
      size_bytes: file.size,
      aspect_ratio: "9:16",
      rendered_at: new Date().toISOString(),
    },
    publication_status: "private",
  };
  const { error: updateError } = await founder.supabase
    .from("studio_production_jobs")
    .update({ manifest, updated_at: new Date().toISOString() })
    .eq("id", job.id)
    .eq("user_id", founder.userId);
  if (updateError) {
    return NextResponse.json({ error: "The video is saved privately, but the production manifest needs repair before review." }, { status: 503 });
  }

  const { data: signed, error: signedError } = await storage.createSignedUrl(storagePath, 3600);
  if (signedError || !signed?.signedUrl) {
    return NextResponse.json({ error: "The private video was saved, but its review link could not be created." }, { status: 503 });
  }
  return NextResponse.json({
    ok: true,
    status: "rendered_private",
    video_url: signed.signedUrl,
    size_bytes: file.size,
    published: false,
  });
}
