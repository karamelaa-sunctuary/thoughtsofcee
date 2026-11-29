import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const JOB_ID = "557f1bad-ccfe-4f0d-a764-6480b3218040";
const MAX_BYTES = 48 * 1024 * 1024;

async function getPrivateJob(founder: any) {
  const { data: job, error } = await founder.supabase
    .from("studio_production_jobs")
    .select("id,project_id,manifest")
    .eq("id", JOB_ID)
    .eq("user_id", founder.userId)
    .single();
  if (error || !job || job.manifest?.publication_status !== "private") return null;
  if (job.manifest?.voice?.status !== "rendered_private" || job.manifest?.mini_kar_voice?.status !== "rendered_private") return null;
  return job;
}

export async function POST(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });
  const job = await getPrivateJob(founder);
  if (!job) return NextResponse.json({ error: "The existing private production and both voice tracks could not be verified." }, { status: 404 });

  const storage = founder.supabase.storage.from("studio-production");
  const storagePath = `${founder.userId}/${job.project_id}/${job.id}/private-preview.mp4`;

  if (request.headers.get("content-type")?.includes("application/json")) {
    let body: any;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid upload completion request." }, { status: 400 }); }
    const size = Number(body?.size_bytes);
    if (body?.format !== "mp4") return NextResponse.json({ error: "Only verified MP4 uploads are accepted." }, { status: 400 });
    if (!Number.isFinite(size) || size < 1000 || size > MAX_BYTES) return NextResponse.json({ error: "The private MP4 size is invalid." }, { status: 400 });
    const folder = `${founder.userId}/${job.project_id}/${job.id}`;
    const { data: files, error: listError } = await storage.list(folder);
    const stored = files?.find((item: any) => item.name === "private-preview.mp4");
    if (listError || !stored) return NextResponse.json({ error: "The video upload has not reached private storage." }, { status: 404 });
    const manifest = {
      ...(job.manifest || {}),
      video: { status: "rendered_private", storage_path: storagePath, mime_type: "video/mp4", size_bytes: size, aspect_ratio: "9:16", rendered_at: new Date().toISOString() },
      publication_status: "private",
      founder_review: { status: "awaiting_review", submitted_at: new Date().toISOString(), note: "" },
    };
    const { error: updateError } = await founder.supabase.from("studio_production_jobs").update({ manifest, updated_at: new Date().toISOString() }).eq("id", job.id).eq("user_id", founder.userId);
    if (updateError) return NextResponse.json({ error: "The video is saved privately, but the production manifest needs repair before review." }, { status: 503 });
    const [{ data: signed, error: signedError }, { data: download, error: downloadError }] = await Promise.all([
      storage.createSignedUrl(storagePath, 3600),
      storage.createSignedUrl(storagePath, 3600, { download: "thoughts-of-cee-private-preview.mp4" }),
    ]);
    if (signedError || !signed?.signedUrl || downloadError || !download?.signedUrl) return NextResponse.json({ error: "The private video was saved, but its preview or download link could not be created." }, { status: 503 });
    return NextResponse.json({ ok: true, status: "rendered_private", video_url: signed.signedUrl, video_download_url: download.signedUrl, size_bytes: size, published: false });
  }

  const { data, error } = await storage.createSignedUploadUrl(storagePath, { upsert: true });
  if (error || !data?.token) return NextResponse.json({ error: "A secure private upload link could not be created." }, { status: 503 });
  return NextResponse.json({ ok: true, path: storagePath, token: data.token });
}
