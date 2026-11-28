import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ALLOWED_PROJECTS = new Set([
  "d1f3b614-504e-4b77-8b0f-3635a0138712",
  "4dbf44af-bbc0-4595-b732-aaa79dc95d8c",
]);

export async function POST(request: Request) {
  try {
    const founder = await getFounderContext();
    if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });
    let body: unknown;
    try { body = await request.json(); } catch {
      return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
    }
    const taskId = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>).task_id : null;
    if (typeof taskId !== "string" || !UUID.test(taskId)) {
      return NextResponse.json({ error: "A valid task_id is required." }, { status: 400 });
    }

    const { data: review, error: reviewError } = await founder.supabase.rpc("studio_content_review_get", { p_task_id: taskId });
    if (reviewError || !review?.task || !review?.package) {
      return NextResponse.json({ error: "Approved content task not found for this Founder." }, { status: 404 });
    }
    const task = review.task;
    if (task.status !== "approved") return NextResponse.json({ error: "Only an already-approved story can start production." }, { status: 409 });
    const projectId = String(task.project_id || "");
    if (!ALLOWED_PROJECTS.has(projectId)) return NextResponse.json({ error: "This project is not enabled for the private production pilot." }, { status: 403 });

    const { data: draft, error: draftError } = await founder.supabase
      .from("website_content").select("id,status").eq("task_id", taskId).maybeSingle();
    if (draftError || !draft || draft.status !== "draft") {
      return NextResponse.json({ error: "A verified private website draft is required before production." }, { status: 409 });
    }

    const script = review.package.scriptwriter || {};
    const slides = Array.isArray(script.slides) ? script.slides : [];
    if (!slides.length) return NextResponse.json({ error: "The approved script has no slides to produce." }, { status: 409 });

    const { data: assets, error: assetError } = await founder.supabase
      .from("studio_assets")
      .select("id,storage_path,file_name,asset_type,character_name,size_bytes")
      .eq("project_id", projectId)
      .eq("approval_status", "approved")
      .in("asset_type", ["slide_artwork", "character_reference", "brand_asset"])
      .order("created_at", { ascending: false })
      .limit(100);
    if (assetError) return NextResponse.json({ error: "Approved production assets could not be loaded." }, { status: 503 });

    const artwork = (assets || []).filter((asset: any) =>
      asset.asset_type === "slide_artwork" && Number(asset.size_bytes || 0) >= 150000
    );
    const characters = (assets || []).filter((asset: any) => asset.asset_type === "character_reference");
    const signedUrl = async (asset: any) => {
      const { data, error } = await founder.supabase.storage.from("studio-assets").createSignedUrl(asset.storage_path, 3600);
      if (error) return null;
      return data?.signedUrl || null;
    };
    const characterRefs = await Promise.all(characters.map(async (asset: any) => ({
      asset_id: asset.id, file_name: asset.file_name, character_name: asset.character_name, url: await signedUrl(asset),
    })));
    const mappedSlides = await Promise.all(slides.map(async (slide: any, index: number) => {
      const art = artwork[index] || null;
      return {
        slide_number: Number(slide.number || index + 1),
        dialogue: String(slide.dialogue || ""),
        on_image_text: String(slide.on_image_text || ""),
        visual_beat: String(slide.visual_beat || ""),
        artwork: art ? { asset_id: art.id, file_name: art.file_name, url: await signedUrl(art) } : null,
        character_references: characterRefs,
        image_generation: "disabled_by_founder_budget",
      };
    }));
    const missing = mappedSlides.filter((slide: any) => !slide.artwork).length;
    const manifest = {
      task_id: taskId, project_id: projectId, website_draft_id: draft.id,
      title: String(task.title || "Approved story"), approved_script: script, slides: mappedSlides,
      voice: { provider: "elevenlabs", voice: "Founder Voice", status: "connection_not_rendered", automatic_render: false },
      captions: { style: "typewriter", status: "timing_manifest_pending" },
      image_generation_budget_usd: 0, publication_status: "private",
      asset_warnings: missing ? [`${missing} slide(s) do not have distinct approved full-size artwork; add assets before visual assembly.`] : [],
    };
    const status = missing === 0 ? "assets_mapped" : "needs_assets";
    const { data: job, error: jobError } = await founder.supabase
      .from("studio_production_jobs")
      .upsert({ user_id: founder.userId, task_id: taskId, project_id: projectId, status, manifest, updated_at: new Date().toISOString() }, { onConflict: "task_id" })
      .select("id,status,updated_at").single();
    if (jobError || !job) return NextResponse.json({ error: "The private production handoff could not be saved." }, { status: 503 });

    return NextResponse.json({
      ok: true, job_id: job.id, status: job.status, slide_count: slides.length,
      mapped_artwork_count: slides.length - missing, missing_artwork_count: missing,
      image_generation: "disabled", voice_rendered: false, published: false,
    });
  } catch {
    return NextResponse.json({ error: "Production handoff service is unavailable." }, { status: 503 });
  }
}
