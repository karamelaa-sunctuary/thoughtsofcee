import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 45 * 1024 * 1024;
const VIDEO_MIMES = ["video/webm", "video/mp4"];

async function getPrivateJob(founder: any, jobId: string) {
  const { data: job, error } = await founder.supabase
    .from("studio_production_jobs")
    .select("id,project_id,manifest")
    .eq("id", jobId)
    .eq("user_id", founder.userId)
    .maybeSingle();

  if (error || !job || job.manifest?.publication_status !== "private" || job.manifest?.voice?.status !== "rendered_private") return null;
  const hasMiniDialogue = Array.isArray(job.manifest?.slides)
    && job.manifest.slides.some((slide: any) => /^Mini\s+Kar\s*:/i.test(String(slide?.dialogue || "")));
  if (hasMiniDialogue && job.manifest?.mini_kar_voice?.status !== "rendered_private") return null;
  return job;
}

export async function POST(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified Founder identity required." }, { status: 401 });

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid private video upload instruction." }, { status: 400 });
  }

  const action = body?.action;
  const jobId = typeof body?.job_id === "string" ? body.job_id : "";
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) {
    return NextResponse.json({ error: "A valid private production ID is required." }, { status: 400 });
  }

  const job = await getPrivateJob(founder, jobId);
  if (!job) {
    return NextResponse.json({ error: "The target production or its required private voice tracks could not be verified." }, { status: 409 });
  }

  const storage = founder.supabase.storage.from("studio-production");
  const folder = founder.userId + "/" + job.project_id + "/" + job.id;

  if (action === "prepare") {
    const mimeType = String(body?.mime_type || "").toLowerCase().split(";")[0];
    const size = Number(body?.size_bytes);
    if (!VIDEO_MIMES.includes(mimeType) || !Number.isFinite(size) || size < 1000 || size > MAX_BYTES) {
      return NextResponse.json({ error: "The rendered video must be MP4 or WebM and no larger than 45 MB." }, { status: 413 });
    }

    const extension = mimeType === "video/mp4" ? "mp4" : "webm";
    const path = folder + "/video-editor-" + crypto.randomUUID() + "." + extension;
    const { data, error } = await storage.createSignedUploadUrl(path, { upsert: false });
    if (error || !data?.token) {
      return NextResponse.json({ error: "A secure private upload link could not be created." }, { status: 503 });
    }
    return NextResponse.json({ ok: true, path, token: data.token, mime_type: mimeType });
  }

  if (action === "complete") {
    const path = typeof body?.path === "string" ? body.path : "";
    const mimeType = String(body?.mime_type || "").toLowerCase().split(";")[0];
    const size = Number(body?.size_bytes);
    const title = String(body?.title || job.manifest?.title || "Thoughts of Cee private preview").slice(0, 120);
    const prefix = folder + "/video-editor-";
    const extension = mimeType === "video/mp4" ? ".mp4" : mimeType === "video/webm" ? ".webm" : "";

    if (!extension || !VIDEO_MIMES.includes(mimeType) || !path.startsWith(prefix) || !path.endsWith(extension)
      || !/^video-editor-[0-9a-f-]+\.(mp4|webm)$/i.test(path.slice(folder.length + 1))
      || !Number.isFinite(size) || size < 1000 || size > MAX_BYTES) {
      return NextResponse.json({ error: "The uploaded private video details are invalid." }, { status: 400 });
    }

    const { data: files, error: listError } = await storage.list(folder, { limit: 100 });
    const filename = path.slice(folder.length + 1);
    const stored = files?.find((item: any) => item.name === filename);
    if (listError || !stored) {
      return NextResponse.json({ error: "The video upload has not reached private storage. Please retry the upload." }, { status: 404 });
    }

    const storedSize = Number(stored.metadata?.size || stored.metadata?.contentLength || 0);
    if (storedSize && storedSize !== size) {
      return NextResponse.json({ error: "The uploaded video size does not match the completed render." }, { status: 409 });
    }

    const previousVideo = job.manifest?.video && typeof job.manifest.video.storage_path === "string" ? job.manifest.video : null;
    const priorVersions = Array.isArray(job.manifest?.video_versions) ? job.manifest.video_versions : [];
    const version = Number(previousVideo?.version || priorVersions.length || 0) + 1;
    const renderedAt = new Date().toISOString();

    const video = {
      status: "rendered_private",
      storage_path: path,
      mime_type: mimeType,
      title,
      bytes: size,
      version,
      rendered_at: renderedAt,
      renderer: "founder-timeline-editor",
      published: false,
      editor_state: job.manifest?.editor_state || null,
    };

    const manifest = {
      ...(job.manifest || {}),
      video,
      video_versions: [...priorVersions, ...(previousVideo ? [previousVideo] : [])].slice(-20),
      founder_review: {
        status: "awaiting_review",
        submitted_at: renderedAt,
        note: "Edited private version " + version + " is ready for Founder review.",
      },
      publication_status: "private",
    };

    const { error: updateError } = await founder.supabase
      .from("studio_production_jobs")
      .update({ manifest, updated_at: renderedAt })
      .eq("id", job.id)
      .eq("user_id", founder.userId);

    if (updateError) {
      return NextResponse.json({ error: "The video was uploaded privately, but its production manifest could not be updated. Keep it private." }, { status: 503 });
    }

    const [{ data: signed, error: signedError }, { data: download, error: downloadError }] = await Promise.all([
      storage.createSignedUrl(path, 3600),
      storage.createSignedUrl(path, 3600, { download: "thoughts-of-cee-private-preview." + extension.slice(1) }),
    ]);

    if (signedError || !signed?.signedUrl) {
      return NextResponse.json({ error: "The video was saved privately, but its preview link could not be created." }, { status: 503 });
    }

    return NextResponse.json({
      ok: true,
      status: "rendered_private",
      video_url: signed.signedUrl,
      video_download_url: download?.signedUrl || null,
      mime_type: mimeType,
      video_version: version,
      founder_review_status: "awaiting_review",
      published: false,
      video_assembled: true,
    });
  }

  return NextResponse.json({ error: "Unknown private video upload action." }, { status: 400 });
}
