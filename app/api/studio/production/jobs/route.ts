import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified Founder identity required." }, { status: 401 });
  const { data, error } = await founder.supabase.from("studio_production_jobs")
    .select("id,task_id,manifest,status,created_at,updated_at")
    .eq("user_id", founder.userId)
    .order("created_at", { ascending: false })
    .limit(40);
  if (error) return NextResponse.json({ error: "Production history could not be loaded." }, { status: 503 });
  const items = (data ?? []).filter((job: any) => job.manifest?.publication_status === "private").map((job: any) => {
    const hasMiniDialogue = Array.isArray(job.manifest?.slides)
      && job.manifest.slides.some((slide: any) => /^Mini\s+Kar\s*:/i.test(String(slide?.dialogue || "")));
    const miniVoiceReady = job.manifest?.mini_kar_voice?.status === "rendered_private";
    return {
      id: job.id,
      task_id: job.task_id,
      title: String(job.manifest?.title || "Private production"),
      character_scope: hasMiniDialogue || miniVoiceReady ? "KAR + MINI KAR" : "KAR",
      created_at: job.created_at,
      updated_at: job.updated_at,
      video_status: String(job.manifest?.video?.status || "not_assembled"),
      review_status: String(job.manifest?.founder_review?.status || "awaiting_review"),
      kar_voice_status: String(job.manifest?.voice?.status || "not_rendered"),
      mini_voice_status: String(job.manifest?.mini_kar_voice?.status || "not_rendered"),
      has_mini_dialogue: hasMiniDialogue,
    };
  });
  return NextResponse.json({ items });
}
