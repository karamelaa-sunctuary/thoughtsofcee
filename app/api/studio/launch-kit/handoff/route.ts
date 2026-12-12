import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Item = { id: string; title: string; file: string; review_status?: string; founder_note?: string };
type KitFile = { name: string; content: string };

export async function GET(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });
  const importId = new URL(request.url).searchParams.get("import_id");
  let query = founder.supabase.from("studio_launch_kit_handoffs")
    .select("id,import_id,item_id,item_title,status,content_task_id,error_message,created_at,updated_at")
    .eq("user_id", founder.userId).order("created_at", { ascending: false }).limit(100);
  if (importId) query = query.eq("import_id", importId);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "Production handoffs could not be loaded." }, { status: 503 });
  return NextResponse.json({ ok: true, handoffs: data ?? [] });
}

export async function POST(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });
  let body: { import_id?: unknown; item_ids?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid handoff request." }, { status: 400 }); }
  const importId = typeof body.import_id === "string" ? body.import_id : "";
  const itemIds = Array.isArray(body.item_ids) ? [...new Set(body.item_ids.filter((x): x is string => typeof x === "string"))] : [];
  if (!importId || !itemIds.length || itemIds.length > 30) return NextResponse.json({ error: "Select at least one item (up to 30)." }, { status: 400 });

  const { data: kit, error: kitError } = await founder.supabase.from("studio_launch_kit_imports")
    .select("id,project_id,manifest,files").eq("id", importId).eq("user_id", founder.userId).maybeSingle();
  if (kitError || !kit) return NextResponse.json({ error: "Launch Kit not found." }, { status: 404 });
  const manifest = kit.manifest as Record<string, unknown>;
  const items = Array.isArray(manifest.items) ? manifest.items as Item[] : [];
  if (manifest.global_status !== "FOUNDER_REVIEWED" || manifest.publishing_authorized === true) {
    if (manifest.global_status !== "FOUNDER_REVIEWED") return NextResponse.json({ error: "Approve every Launch Kit item before handing work to production." }, { status: 409 });
  }
  const files = Array.isArray(kit.files) ? kit.files as KitFile[] : [];
  const fileMap = new Map(files.map(file => [file.name, file.content]));
  const results: Array<{item_id:string;status:string;task_id?:string;error?:string}> = [];

  for (const itemId of itemIds) {
    const item = items.find(candidate => candidate.id === itemId);
    if (!item || item.review_status !== "approved") {
      results.push({ item_id: itemId, status: "blocked", error: "Item is not Founder-approved." });
      continue;
    }
    const source = fileMap.get(item.file);
    if (typeof source !== "string" || !source.trim()) {
      results.push({ item_id: itemId, status: "blocked", error: "Approved source file is missing." });
      continue;
    }

    const { data: existing } = await founder.supabase.from("studio_launch_kit_handoffs")
      .select("id,status,content_task_id").eq("import_id", importId).eq("item_id", itemId).maybeSingle();
    if (existing?.status === "awaiting_founder" && existing.content_task_id) {
      results.push({ item_id: itemId, status: "already_handed_off", task_id: existing.content_task_id });
      continue;
    }
    if (existing?.status === "processing") {
      results.push({ item_id: itemId, status: "already_processing" });
      continue;
    }

    let handoffId = existing?.id as string | undefined;
    if (handoffId) {
      const { error } = await founder.supabase.from("studio_launch_kit_handoffs")
        .update({ status: "processing", error_message: null, updated_at: new Date().toISOString() })
        .eq("id", handoffId).eq("user_id", founder.userId);
      if (error) { results.push({ item_id: itemId, status: "failed", error: "Could not restart failed handoff." }); continue; }
    } else {
      const { data: inserted, error } = await founder.supabase.from("studio_launch_kit_handoffs")
        .insert({ user_id: founder.userId, project_id: kit.project_id, import_id: importId, item_id: itemId, item_title: item.title, status: "processing" })
        .select("id").single();
      if (error || !inserted) { results.push({ item_id: itemId, status: "already_processing", error: "Handoff was claimed by another request or could not be created." }); continue; }
      handoffId = inserted.id;
    }

    const brief = [
      "SOURCE: Founder-approved Launch Kit item. Preserve its meaning and approved wording; do not invent a new concept.",
      "LAUNCH KIT ITEM: " + item.title,
      "ITEM ID: " + item.id,
      "SOURCE FILE: " + item.file,
      "FOUNDER REVIEW NOTE: " + (item.founder_note || "None"),
      "SOURCE CONTENT:",
      source,
      "",
      "PRODUCTION INSTRUCTIONS:",
      "Turn this approved source into a Content Team work package for Thoughts of Cee. Use the existing brand voice and project context. Clearly identify any platform-specific adaptation as a proposal. Do not create/publish posts, schedule content, or assume newly generated assets are approved. Return the script, caption, creative producer review, visual direction and any missing-asset list for separate Founder review."
    ].join("\n").slice(0, 5000);

    try {
      const origin = new URL(request.url).origin;
      const response = await fetch(origin + "/api/studio/content/run", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: request.headers.get("cookie") || "" },
        body: JSON.stringify({ project_id: kit.project_id, title: item.title.slice(0, 140), brief }),
        cache: "no-store",
        signal: AbortSignal.timeout(180000),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || typeof payload.task_id !== "string") throw new Error(typeof payload.error === "string" ? payload.error : "Content Team could not start.");
      const { error: saveError } = await founder.supabase.from("studio_launch_kit_handoffs")
        .update({ status: "awaiting_founder", content_task_id: payload.task_id, error_message: null, updated_at: new Date().toISOString() })
        .eq("id", handoffId).eq("user_id", founder.userId);
      if (saveError) throw new Error("Content task started, but its handoff link could not be saved. Task: " + payload.task_id);
      results.push({ item_id: itemId, status: "awaiting_founder", task_id: payload.task_id });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Content Team handoff failed.";
      await founder.supabase.from("studio_launch_kit_handoffs").update({ status: "failed", error_message: message.slice(0, 1000), updated_at: new Date().toISOString() }).eq("id", handoffId).eq("user_id", founder.userId);
      results.push({ item_id: itemId, status: "failed", error: message });
    }
  }
  return NextResponse.json({ ok: true, results });
}
