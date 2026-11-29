import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const JOB_ID = "557f1bad-ccfe-4f0d-a764-6480b3218040";

async function getJob(founder: any) {
  const { data, error } = await founder.supabase
    .from("studio_production_jobs")
    .select("id,project_id,status,manifest,created_at,updated_at")
    .eq("id", JOB_ID)
    .eq("user_id", founder.userId)
    .maybeSingle();
  if (error || !data || data.manifest?.publication_status !== "private") return null;
  return data;
}

export async function GET() {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });
  const job = await getJob(founder);
  if (!job || job.manifest?.video?.status !== "rendered_private" || !job.manifest?.video?.storage_path) {
    return NextResponse.json({ item: null });
  }
  const { data, error } = await founder.supabase.storage.from("studio-production")
    .createSignedUrl(String(job.manifest.video.storage_path), 3600);
  if (error || !data?.signedUrl) return NextResponse.json({ error: "The private video preview could not be opened." }, { status: 503 });
  const review = job.manifest?.founder_review || {};
  return NextResponse.json({
    item: {
      job_id: job.id,
      title: String(job.manifest?.title || "Private production"),
      status: String(review.status || "awaiting_review"),
      note: typeof review.note === "string" ? review.note : "",
      submitted_at: String(review.submitted_at || job.updated_at || job.created_at),
      decided_at: typeof review.decided_at === "string" ? review.decided_at : null,
      video_url: data.signedUrl,
      publication_status: "private",
    },
  });
}

export async function POST(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });
  const job = await getJob(founder);
  if (!job || job.manifest?.video?.status !== "rendered_private" || !job.manifest?.video?.storage_path) {
    return NextResponse.json({ error: "A verified private video is required before a Founder decision can be recorded." }, { status: 404 });
  }
  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid Founder decision." }, { status: 400 }); }
  const action = body?.action;
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 4000) : "";
  if (action !== "request_revision" && action !== "approve_final") {
    return NextResponse.json({ error: "Choose request_revision or approve_final." }, { status: 400 });
  }
  if (action === "request_revision" && !note) {
    return NextResponse.json({ error: "Please add revision instructions so the production team knows what to correct." }, { status: 400 });
  }
  const now = new Date().toISOString();
  const manifest = {
    ...(job.manifest || {}),
    publication_status: "private",
    founder_review: {
      status: action === "request_revision" ? "revision_requested" : "approved_private",
      note,
      decided_at: now,
      decided_by: founder.userId,
      decision: action,
    },
  };
  const { data: updated, error } = await founder.supabase
    .from("studio_production_jobs")
    .update({ manifest, updated_at: now })
    .eq("id", job.id)
    .eq("user_id", founder.userId)
    .select("id")
    .maybeSingle();
  if (error || !updated) return NextResponse.json({ error: "Your decision could not be saved. The video remains private and unchanged." }, { status: 503 });
  return NextResponse.json({
    ok: true,
    status: manifest.founder_review.status,
    published: false,
    message: action === "request_revision"
      ? "Revision instructions saved to the private production job. The current video remains available for comparison."
      : "Final video approved privately. It has not been published.",
  });
}
