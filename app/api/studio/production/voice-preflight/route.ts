import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HARD_CHARACTER_LIMIT = 5000;
const MODEL_ID = "eleven_multilingual_v2";

function karDialogue(slides: unknown[]) {
  return slides.flatMap((slide: any) => {
    const dialogue = typeof slide?.dialogue === "string" ? slide.dialogue.trim() : "";
    if (!dialogue || /^Mini\\s+Kar\\s*:/i.test(dialogue)) return [];
    // Match the Production Room storyboard: Mini Kar is explicitly tagged;
    // all other approved dialogue belongs to Kar, with an optional "Kar:" prefix.
    const spoken = dialogue
      .replace(/^Kar\\s*:\\s*/i, "")
      .replace(/^['"]|['"]$/g, "")
      .trim();
    return spoken ? [spoken] : [];
  }).join("\\n\\n");
}

export async function POST(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });

  let body: any;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "A valid JSON request is required." }, { status: 400 });
  }
  const { data: job, error: jobError } = await founder.supabase.from("studio_production_jobs")
    .select("id,task_id,project_id,manifest").eq("user_id", founder.userId)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  const taskId = String(job?.task_id || "");
  if (jobError || !job || !taskId || body?.task_id !== taskId || job.manifest?.publication_status !== "private") {
    return NextResponse.json({ error: "The latest private production could not be verified. Refresh Founder Voice and try again." }, { status: 409 });
  }
  const voiceStyle = body?.voice_style === "energetic" ? "energetic" : "reflective";
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = voiceStyle === "energetic"
    ? process.env.ELEVENLABS_FOUNDER_ENERGETIC_VOICE_ID || "i1JTUHMWfawsvIufkscM"
    : process.env.ELEVENLABS_FOUNDER_VOICE_ID;
  if (!apiKey || !voiceId) {
    return NextResponse.json({ error: "ElevenLabs key or Founder Voice ID is not configured." }, { status: 503 });
  }

  const { data: review, error: reviewError } = await founder.supabase.rpc("studio_content_review_get", { p_task_id: taskId });
  if (reviewError || !review?.task || !review?.package) {
    return NextResponse.json({ error: "The approved script could not be retrieved." }, { status: 404 });
  }
  if (review.task.status !== "approved") {
    return NextResponse.json({ error: "Only the approved script can be costed." }, { status: 409 });
  }

  const { data: draft, error: draftError } = await founder.supabase
    .from("website_content").select("id,status").eq("task_id", taskId).maybeSingle();
  if (draftError || !draft || draft.status !== "draft") {
    return NextResponse.json({ error: "The private website draft is missing or is no longer private." }, { status: 409 });
  }

  const slides = Array.isArray(review.package.scriptwriter?.slides) ? review.package.scriptwriter.slides : [];
  const narration = karDialogue(slides);
  const characterCount = narration.length;
  if (!characterCount) return NextResponse.json({ error: "No Kar dialogue was found in the approved script." }, { status: 409 });
  if (characterCount > HARD_CHARACTER_LIMIT) {
    return NextResponse.json({
      error: "The approved Kar narration exceeds the 5,000-character hard limit. No text was truncated and no audio was generated.",
      character_count: characterCount,
    hard_limit: HARD_CHARACTER_LIMIT,
    }, { status: 422 });
  }

  let subscription: any;
  try {
    const response = await fetch("https://api.elevenlabs.io/v1/user/subscription", {
      method: "GET",
      headers: { "xi-api-key": apiKey, accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      const providerBody = await response.json().catch(() => ({}));
      const providerMessage = typeof providerBody?.detail?.message === "string"
        ? providerBody.detail.message
        : typeof providerBody?.detail === "string"
          ? providerBody.detail
          : typeof providerBody?.message === "string" ? providerBody.message : "";
      const permissionDenied = response.status === 403;
      const authFailed = response.status === 401;
      console.error("[studio-production-preflight] ElevenLabs subscription check failed", {
        status: response.status,
        providerStatus: providerBody?.detail?.status || providerBody?.status || null,
        providerCode: providerBody?.detail?.code || providerBody?.code || null,
      });
      return NextResponse.json({
        error: permissionDenied
          ? "ElevenLabs denied access to account usage. Enable User: Read on this API key, save it, and retry."
          : authFailed
            ? "ElevenLabs rejected the API key for the account-usage request. Confirm the Preview environment is using the intended key."
            : "ElevenLabs account usage is temporarily unavailable. Retry later.",
        cost_status: "account_usage_unavailable",
        provider_http_status: response.status,
        provider_message: providerMessage || undefined,
      }, { status: 502 });
    }
    subscription = await response.json();
  } catch {
    return NextResponse.json({ error: "Could not retrieve ElevenLabs account usage." }, { status: 502 });
  }

  const used = Number(subscription.character_count);
  const limit = Number(subscription.character_limit);
  const remaining = Number.isFinite(used) && Number.isFinite(limit) ? Math.max(0, limit - used) : null;
  const withinIncludedAllowance = remaining !== null && characterCount <= remaining;
  const rate = Number(process.env.ELEVENLABS_USD_PER_1000_CHARS);
  const hasRate = Number.isFinite(rate) && rate >= 0;
  // If the request fits within the remaining prepaid plan quota, the incremental
  // charge for this render is $0. This does not represent the monthly plan fee.
  const estimatedUsd = withinIncludedAllowance
    ? 0
    : hasRate ? Number((characterCount / 1000 * rate).toFixed(4)) : null;

  return NextResponse.json({
    ok: true,
    task_id: taskId,
    voice_style: voiceStyle,
    script_sha256: createHash("sha256").update(narration).digest("hex"),
    title: String(review.task.title || "Approved production"),
    voice: voiceStyle === "energetic" ? "Founder Voice · Energetic" : "Founder Voice · Reflective",
    voice_id: voiceId,
    model_id: MODEL_ID,
    narration_scope: "Kar dialogue only; Mini Kar dialogue remains caption-only until a separate voice is assigned.",
    character_count: characterCount,
    hard_limit: HARD_CHARACTER_LIMIT,
    remaining_hard_limit: HARD_CHARACTER_LIMIT - characterCount,
    subscription_tier: typeof subscription.tier === "string" ? subscription.tier : "unknown",
    subscription_characters_used: Number.isFinite(used) ? used : null,
    subscription_character_limit: Number.isFinite(limit) ? limit : null,
    subscription_characters_remaining: remaining,
    covered_by_included_quota: withinIncludedAllowance,
    estimated_incremental_usd: estimatedUsd,
    cost_status: withinIncludedAllowance ? "included_quota" : hasRate ? "estimated" : "pricing_rate_required",
    price_note: withinIncludedAllowance
      ? "This narration fits within the remaining included Starter plan quota. Estimated incremental charge for this request is $0.00; the existing monthly subscription fee is not included in this figure."
      : hasRate
        ? "Estimate uses the ELEVENLABS_USD_PER_1000_CHARS server setting; verify it against the current plan before approval."
        : "The narration exceeds remaining included quota. Configure ELEVENLABS_USD_PER_1000_CHARS from the current plan overage pricing before this production can be approved.",
    generated: false,
    saved: false,
    published: false,
  });
}
