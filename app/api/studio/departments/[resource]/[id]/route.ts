import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DECISIONS = ["approved", "rejected", "changes_requested", "deferred"] as const;

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export async function GET(_request: Request, context: { params: Promise<{ resource: string; id: string }> }) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });
  const { resource, id } = await context.params;
  if (resource !== "tasks" || !UUID.test(id)) return NextResponse.json({ error: "Review package not found." }, { status: 404 });
  const { data, error } = await founder.supabase.rpc("studio_content_review_get", { p_task_id: id });
  if (error || !data) return NextResponse.json({ error: "Review package not found for this task." }, { status: 404 });
  return NextResponse.json({ ok: true, ...data });
}

export async function POST(request: Request, context: { params: Promise<{ resource: string; id: string }> }) {
  try {
    const founder = await getFounderContext();
    if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });

    const { resource, id } = await context.params;
    if (!UUID.test(id)) return NextResponse.json({ error: "A valid record ID is required." }, { status: 400 });

    if (resource === "memory") {
      const { data, error } = await founder.supabase.rpc("studio_memory_approve", { p_id: id });
      if (error) return NextResponse.json({ error: "Memory approval could not be completed." }, { status: 503 });
      if (data !== true) return NextResponse.json({ error: "Memory was not found or is not awaiting review." }, { status: 409 });
      return NextResponse.json({ ok: true, id, status: "approved" });
    }

    if (resource === "instructions") {
      const { data, error } = await founder.supabase.rpc("studio_instruction_approve", { p_id: id });
      if (error) return NextResponse.json({ error: "Instruction approval could not be completed." }, { status: 503 });
      if (data !== true) return NextResponse.json({ error: "Instruction was not found or is not awaiting review." }, { status: 409 });
      return NextResponse.json({ ok: true, id, status: "approved" });
    }

    if (resource === "tasks") {
      let body: unknown;
      try { body = await request.json(); } catch {
        return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
      }
      if (!isObject(body)) return NextResponse.json({ error: "A JSON object is required." }, { status: 400 });

      const decision = body.decision;
      const rationale = body.rationale == null ? null : typeof body.rationale === "string" ? body.rationale.trim() : undefined;
      if (typeof decision !== "string" || !DECISIONS.includes(decision as (typeof DECISIONS)[number])) {
        return NextResponse.json({ error: "decision must be approved, rejected, changes_requested or deferred." }, { status: 400 });
      }
      if (rationale === undefined || (rationale && rationale.length > 4000)) {
        return NextResponse.json({ error: "rationale must be a string no longer than 4,000 characters." }, { status: 400 });
      }

      const { data, error } = await founder.supabase.rpc("studio_task_decide", {
        p_task_id: id, p_decision: decision, p_rationale: rationale,
      });
      if (error) return NextResponse.json({ error: "Task decision could not be completed. It may not be awaiting a founder decision." }, { status: 409 });
      if (typeof data !== "string") return NextResponse.json({ error: "Task decision was not recorded." }, { status: 503 });

      let websiteStatus: string | null = null;
      if (decision === "approved") {
        const { data: savedDraft } = await founder.supabase
          .from("website_content")
          .select("id,status")
          .eq("task_id", id)
          .maybeSingle();
        if (!savedDraft || savedDraft.status !== "draft") {
          return NextResponse.json({ error: "Founder decision was saved, but the website draft could not be verified." }, { status: 503 });
        }
        // Approval automatically creates a private production handoff from the approved package.
        const review = await founder.supabase.rpc("studio_content_review_get", { p_task_id: id });
        if (review.error || !review.data?.task || !review.data?.package) {
          return NextResponse.json({ error: "The script was approved, but its production brief could not be loaded." }, { status: 503 });
        }
        const projectId = String(review.data.task.project_id || "");
        const script = review.data.package.scriptwriter || {};
        const slides = Array.isArray(script.slides) ? script.slides : [];
        const { data: assets, error: assetError } = await founder.supabase
          .from("studio_assets")
          .select("id,storage_path,file_name,asset_type,character_name,size_bytes")
          .eq("project_id", projectId)
          .eq("approval_status", "approved")
          .in("asset_type", ["slide_artwork", "character_reference", "brand_asset"])
          .order("created_at", { ascending: false })
          .limit(100);
        if (assetError) return NextResponse.json({ error: "The script was approved, but approved production assets could not be loaded." }, { status: 503 });
        const artwork = (assets || []).filter((a: any) => a.asset_type === "slide_artwork" && a.size_bytes >= 150000);
        const characters = (assets || []).filter((a: any) => a.asset_type === "character_reference");
        const signed = async (a: any) => {
          const result = await founder.supabase.storage.from("studio-assets").createSignedUrl(a.storage_path, 3600);
          return result.data?.signedUrl || null;
        };
        const mappedSlides = await Promise.all(slides.map(async (slide: any, index: number) => {
          const art = artwork[index % Math.max(artwork.length, 1)];
          const characterRefs = await Promise.all(characters.map(async (a: any) => ({
            asset_id: a.id, file_name: a.file_name, character_name: a.character_name, url: await signed(a),
          })));
          return {
            slide_number: Number(slide.number || index + 1),
            dialogue: String(slide.dialogue || ""),
            on_image_text: String(slide.on_image_text || ""),
            visual_beat: String(slide.visual_beat || ""),
            artwork: art ? { asset_id: art.id, file_name: art.file_name, url: await signed(art) } : null,
            character_references: characterRefs,
            image_generation: "disabled_by_founder_budget",
          };
        }));
        const manifest = {
          task_id: id, project_id: projectId, title: String(review.data.task.title || "Approved story"),
          approved_script: script, slides: mappedSlides,
          voice: { provider: "elevenlabs", voice: "Founder Voice", status: "ready_for_bounded_render", automatic_render: false },
          captions: { style: "typewriter", status: "timing_manifest_pending" },
          image_generation_budget_usd: 0,
          publication_status: "private",
          asset_warnings: artwork.length < slides.length ? ["Not enough approved full-size slide artwork for every slide; unmatched slides need Founder review."] : [],
        };
        const jobStatus = artwork.length >= slides.length && slides.length > 0 ? "assets_mapped" : "needs_assets";
        const { error: jobError } = await founder.supabase.from("studio_production_jobs").upsert({
          user_id: founder.userId, task_id: id, project_id: projectId, status: jobStatus, manifest, updated_at: new Date().toISOString(),
        }, { onConflict: "task_id" });
        if (jobError) return NextResponse.json({ error: "The script was approved and saved, but the automatic production handoff could not be queued." }, { status: 503 });
        websiteStatus = "draft";
      }
      return NextResponse.json({
        ok: true,
        task_id: id,
        decision,
        decision_id: data,
        website_status: websiteStatus,
        publication_status: decision === "approved" ? "not_published" : null,
      });
    }

    return NextResponse.json({ error: "Unknown department resource." }, { status: 404 });
  } catch {
    return NextResponse.json({ error: "Department action service is unavailable." }, { status: 503 });
  }
}
