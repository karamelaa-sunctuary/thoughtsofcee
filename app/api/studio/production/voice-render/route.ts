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
    if (!dialogue || /^Mini\s+Kar\s*:/i.test(dialogue)) return [];
    // Match the Production Room storyboard: Mini Kar is explicitly tagged;
    // all other approved dialogue belongs to Kar, with an optional "Kar:" prefix.
    const spoken = dialogue
      .replace(/^Kar\s*:\s*/i, "")
      .replace(/^['"]|['"]$/g, "")
      .trim();
    return spoken ? [spoken] : [];
  }).join("\n\n");
}

function timestamp(seconds: number) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const milli = ms % 1000;
  return [h, m, s].map(v => String(v).padStart(2, "0")).join(":") + "." + String(milli).padStart(3, "0");
}

function makeVtt(alignment: any) {
  const chars: string[] = Array.isArray(alignment?.characters) ? alignment.characters : [];
  const starts: number[] = Array.isArray(alignment?.character_start_times_seconds) ? alignment.character_start_times_seconds : [];
  const ends: number[] = Array.isArray(alignment?.character_end_times_seconds) ? alignment.character_end_times_seconds : [];
  const words: { text: string; start: number; end: number }[] = [];
  let current = "";
  let start = 0;
  let end = 0;
  chars.forEach((char, i) => {
    if (/\s/.test(char)) {
      if (current) words.push({ text: current, start, end });
      current = "";
      return;
    }
    if (!current) start = Number(starts[i] || 0);
    current += char;
    end = Number(ends[i] || starts[i] || end);
  });
  if (current) words.push({ text: current, start, end });

  const cues: string[] = ["WEBVTT", ""];
  for (let i = 0; i < words.length; i += 6) {
    const group = words.slice(i, i + 6);
    if (!group.length) continue;
    cues.push(String(Math.floor(i / 6) + 1));
    cues.push(`${timestamp(group[0].start)} --> ${timestamp(group[group.length - 1].end)}`);
    cues.push(group.map(w => w.text).join(" "));
    cues.push("");
  }
  return cues.join("\n");
}

export async function POST(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });

  let body: any;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "A valid approval request is required." }, { status: 400 });
  }
  const { data: latestJob, error: latestJobError } = await founder.supabase.from("studio_production_jobs")
    .select("id,task_id,project_id,manifest").eq("user_id", founder.userId)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  const taskId = String(latestJob?.task_id || "");
  if (latestJobError || !latestJob || !taskId || body?.task_id !== taskId || latestJob.manifest?.publication_status !== "private" || body?.approved !== true) {
    return NextResponse.json({ error: "Explicit Founder approval for the latest verified private production is required." }, { status: 403 });
  }
  const voiceStyle = body?.voice_style === "energetic" ? "energetic" : "reflective";
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = voiceStyle === "energetic"
    ? process.env.ELEVENLABS_FOUNDER_ENERGETIC_VOICE_ID || "i1JTUHMWfawsvIufkscM"
    : process.env.ELEVENLABS_FOUNDER_VOICE_ID;
  const rate = Number(process.env.ELEVENLABS_USD_PER_1000_CHARS);
  const hasRate = Number.isFinite(rate) && rate >= 0;
  if (!apiKey || !voiceId) return NextResponse.json({ error: "ElevenLabs key or Founder Voice ID is not configured." }, { status: 503 });

  const { data: review, error: reviewError } = await founder.supabase.rpc("studio_content_review_get", { p_task_id: taskId });
  if (reviewError || !review?.task || !review?.package || review.task.status !== "approved") {
    return NextResponse.json({ error: "The approved script is unavailable or no longer approved." }, { status: 409 });
  }
  const { data: draft, error: draftError } = await founder.supabase
    .from("website_content").select("id,status").eq("task_id", taskId).maybeSingle();
  if (draftError || !draft || draft.status !== "draft") {
    return NextResponse.json({ error: "The private website draft is missing or is no longer private." }, { status: 409 });
  }

  const slides = Array.isArray(review.package.scriptwriter?.slides) ? review.package.scriptwriter.slides : [];
  const narration = karDialogue(slides);
  const characterCount = narration.length;
  const scriptHash = createHash("sha256").update(narration).digest("hex");
  if (!characterCount || characterCount > HARD_CHARACTER_LIMIT) {
    return NextResponse.json({
      error: characterCount ? "The 5,000-character hard ceiling was exceeded. No audio was generated." : "No Kar dialogue was found. No audio was generated.",
      character_count: characterCount,
      hard_limit: HARD_CHARACTER_LIMIT,
    }, { status: 422 });
  }
  if (body?.script_sha256 !== scriptHash) {
    return NextResponse.json({ error: "The approved narration changed after the cost preview. Run the cost preview again." }, { status: 409 });
  }

  const { data: job, error: jobError } = await founder.supabase
    .from("studio_production_jobs").select("id,project_id,manifest").eq("task_id", taskId).eq("user_id", founder.userId).single();
  if (jobError || !job) return NextResponse.json({ error: "The private production job could not be found." }, { status: 404 });

  const subscriptionResponse = await fetch("https://api.elevenlabs.io/v1/user/subscription", {
    headers: { "xi-api-key": apiKey, accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!subscriptionResponse.ok) {
    return NextResponse.json({ error: "ElevenLabs account usage could not be rechecked. No audio was generated." }, { status: 502 });
  }
  const subscription = await subscriptionResponse.json();
  const remaining = Number(subscription.character_limit) - Number(subscription.character_count);
  const coveredByIncludedQuota = Number.isFinite(remaining) && remaining >= characterCount;
  if (!coveredByIncludedQuota && (!Number.isFinite(remaining) || remaining < characterCount)) {
    return NextResponse.json({ error: "Insufficient included ElevenLabs character allowance. No audio was generated.", characters_required: characterCount, characters_remaining: Number.isFinite(remaining) ? Math.max(0, remaining) : null }, { status: 409 });
  }
  const estimatedUsd = coveredByIncludedQuota ? 0 : hasRate ? Number((characterCount / 1000 * rate).toFixed(4)) : null;
  const approvedCost = Number(body?.approved_cost_usd);
  if (estimatedUsd === null || !Number.isFinite(approvedCost) || approvedCost !== estimatedUsd) {
    return NextResponse.json({ error: "The approved incremental cost does not match the current server-side estimate. No audio was generated.", estimated_incremental_usd: estimatedUsd }, { status: 409 });
  }

  let audioResponse: Response;
  try {
    audioResponse = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: { "xi-api-key": apiKey, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ text: narration, model_id: MODEL_ID, voice_settings: { stability: 0.38, similarity_boost: 0.8, style: 0.3, use_speaker_boost: true } }),
        cache: "no-store",
        signal: AbortSignal.timeout(90000),
      },
    );
  } catch {
    return NextResponse.json({ error: "ElevenLabs could not be reached. No production files were saved." }, { status: 502 });
  }
  if (!audioResponse.ok) {
    const status = audioResponse.status;
    const details = await audioResponse.text().catch(() => "");
    console.error("[studio-production-voice] TTS failed", { status, detail: details.slice(0, 400) });
    return NextResponse.json({ error: status === 429 ? "ElevenLabs rate or usage limit reached." : "ElevenLabs could not render the approved narration." }, { status: 502 });
  }

  const result = await audioResponse.json();
  if (typeof result.audio_base64 !== "string" || !result.alignment) {
    return NextResponse.json({ error: "ElevenLabs did not return audio and word alignment. No files were saved." }, { status: 502 });
  }
  const audio = Buffer.from(result.audio_base64, "base64");
  if (audio.byteLength < 100) return NextResponse.json({ error: "ElevenLabs returned an empty audio file." }, { status: 502 });

  const basePath = `${founder.userId}/${job.project_id}/${job.id}`;
  const audioPath = `${basePath}/founder-voice.mp3`;
  const captionsPath = `${basePath}/founder-voice.vtt`;
  const alignmentPath = `${basePath}/founder-voice-alignment.json`;
  const captions = makeVtt(result.normalized_alignment || result.alignment);
  const storage = founder.supabase.storage.from("studio-production");

  const audioUpload = await storage.upload(audioPath, audio, { contentType: "audio/mpeg", upsert: true });
  if (audioUpload.error) return NextResponse.json({ error: "Private audio storage failed. The audio was generated but not saved; do not retry until storage is checked." }, { status: 503 });

  const captionsUpload = await storage.upload(captionsPath, new Blob([captions], { type: "text/vtt" }), { contentType: "text/vtt", upsert: true });
  if (captionsUpload.error) return NextResponse.json({ error: "Private caption storage failed. Audio is saved privately; caption save needs repair." }, { status: 503 });

  const alignment = result.normalized_alignment || result.alignment;
  const alignmentUpload = await storage.upload(alignmentPath, new Blob([JSON.stringify(alignment)], { type: "application/json" }), { contentType: "application/json", upsert: true });
  if (alignmentUpload.error) return NextResponse.json({ error: "Private alignment storage failed. Audio and captions are saved privately; alignment save needs repair." }, { status: 503 });

  const manifest = {
    ...(job.manifest || {}),
    voice: {
      provider: "elevenlabs", voice: voiceStyle === "energetic" ? "Founder Voice · Energetic" : "Founder Voice · Reflective", voice_style: voiceStyle, voice_id: voiceId, model_id: MODEL_ID,
      status: "rendered_private", character_count: characterCount, hard_limit: HARD_CHARACTER_LIMIT,
      estimated_incremental_usd: estimatedUsd, approved_cost_usd: approvedCost,
      audio_path: audioPath, captions_path: captionsPath, alignment_path: alignmentPath,
      rendered_at: new Date().toISOString(),
    },
    captions: { style: "word_timed_vtt", status: "rendered_private", path: captionsPath, source: "ElevenLabs character alignment" },
    publication_status: "private",
  };
  const { error: updateError } = await founder.supabase
    .from("studio_production_jobs").update({ manifest, updated_at: new Date().toISOString() }).eq("id", job.id);
  if (updateError) {
    return NextResponse.json({ error: "Audio and captions are saved privately, but the production manifest could not be updated. Keep this job private and repair the manifest before continuing." }, { status: 503 });
  }

  const { data: playback } = await storage.createSignedUrl(audioPath, 3600);
  const { data: captionPlayback } = await storage.createSignedUrl(captionsPath, 3600);

  return NextResponse.json({
    ok: true, status: "rendered_private", character_count: characterCount,
    audio_url: playback?.signedUrl || null, captions_url: captionPlayback?.signedUrl || null,
    hard_limit: HARD_CHARACTER_LIMIT, estimated_incremental_usd: estimatedUsd,
    audio_path: audioPath, captions_path: captionsPath,
    published: false, video_assembled: false,
  });
}
