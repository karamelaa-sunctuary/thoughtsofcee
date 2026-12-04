import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 15 * 1024 * 1024;

export async function POST(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified Founder identity required." }, { status: 401 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("audio");
  const jobId = String(form?.get("job_id") || "");
  const rightsConfirmed = form?.get("rights_confirmed") === "true";
  if (!(file instanceof File) || !/^[0-9a-f-]{36}$/i.test(jobId)) {
    return NextResponse.json({ error: "Choose an MP3 soundtrack and a private production." }, { status: 400 });
  }
  if (!rightsConfirmed) return NextResponse.json({ error: "Confirm that you own or have permission to use this soundtrack." }, { status: 400 });
  if (file.type !== "audio/mpeg" || file.size < 1000 || file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Use an MP3 soundtrack no larger than 15 MB." }, { status: 400 });
  }
  const { data: job, error: jobError } = await founder.supabase.from("studio_production_jobs")
    .select("id,project_id,manifest").eq("id", jobId).eq("user_id", founder.userId).maybeSingle();
  if (jobError || !job || job.manifest?.publication_status !== "private") {
    return NextResponse.json({ error: "The private production could not be found." }, { status: 404 });
  }
  const path = `${founder.userId}/${job.project_id}/${job.id}/soundtrack-${randomUUID()}.mp3`;
  const storage = founder.supabase.storage.from("studio-production");
  const { error: uploadError } = await storage.upload(path, file, { contentType: "audio/mpeg", upsert: false });
  if (uploadError) return NextResponse.json({ error: "The soundtrack could not be saved to private production storage." }, { status: 503 });
  const soundtrack = {
    storage_path: path,
    title: String(file.name || "Founder soundtrack").replace(/\.mp3$/i, "").slice(0, 120),
    mime_type: "audio/mpeg",
    size_bytes: file.size,
    rights_confirmed: true,
    uploaded_at: new Date().toISOString(),
  };
  const editorState = { ...(job.manifest?.editor_state || {}), version: 1, soundtrack };
  const manifest = { ...(job.manifest || {}), editor_state: editorState, publication_status: "private" };
  const { error: saveError } = await founder.supabase.from("studio_production_jobs")
    .update({ manifest, updated_at: new Date().toISOString() }).eq("id", job.id).eq("user_id", founder.userId);
  if (saveError) return NextResponse.json({ error: "The MP3 was uploaded privately, but its editor settings could not be updated." }, { status: 503 });
  const { data: signed, error: signedError } = await storage.createSignedUrl(path, 3600);
  if (signedError || !signed?.signedUrl) return NextResponse.json({ error: "The MP3 is stored privately, but a preview URL could not be generated." }, { status: 503 });
  return NextResponse.json({ ok: true, soundtrack: { ...soundtrack, signed_url: signed.signedUrl } });
}
