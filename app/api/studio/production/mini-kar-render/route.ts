import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const JOB_ID = "557f1bad-ccfe-4f0d-a764-6480b3218040";
const TASK_ID = "2ef3eab0-32fa-4e9a-8d1b-a113251e6689";
const HARD_LIMIT = 5000;
const MODEL_ID = "eleven_multilingual_v2";

function miniKarNarration(slides: any[]) {
  return slides.flatMap((slide) => {
    const raw = typeof slide?.dialogue === "string" ? slide.dialogue.trim() : "";
    if (!/^Mini\\s+Kar\\s*:/i.test(raw)) return [];
    const spoken = raw.replace(/^Mini\\s+Kar\\s*:\\s*/i, "").replace(/^['"]|['"]$/g, "").trim();
    return spoken ? [spoken] : [];
  }).join("\\n\\n");
}

function timestamp(seconds: number) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return [h, m, s].map(v => String(v).padStart(2, "0")).join(":") + "." + String(ms % 1000).padStart(3, "0");
}

function makeVtt(alignment: any) {
  const chars: string[] = Array.isArray(alignment?.characters) ? alignment.characters : [];
  const starts: number[] = Array.isArray(alignment?.character_start_times_seconds) ? alignment.character_start_times_seconds : [];
  const ends: number[] = Array.isArray(alignment?.character_end_times_seconds) ? alignment.character_end_times_seconds : [];
  const words: { text: string; start: number; end: number }[] = [];
  let text = "", start = 0, end = 0;
  chars.forEach((char, i) => {
    if (/\\s/.test(char)) {
      if (text) words.push({ text, start, end });
      text = "";
      return;
    }
    if (!text) start = Number(starts[i] || 0);
    text += char;
    end = Number(ends[i] || starts[i] || end);
  });
  if (text) words.push({ text, start, end });
  const cues = ["WEBVTT", ""];
  for (let i = 0; i < words.length; i += 6) {
    const group = words.slice(i, i + 6);
    cues.push(String(Math.floor(i / 6) + 1));
    cues.push(`${timestamp(group[0].start)} --> ${timestamp(group[group.length - 1].end)}`);
    cues.push(group.map(w => w.text).join(" "), "");
  }
  return cues.join("\\n");
}

async function loadProduction(founder: any) {
  const { data: job, error } = await founder.supabase
    .from("studio_production_jobs")
    .select("id,project_id,manifest")
    .eq("id", JOB_ID)
    .single();
  if (error || !job) return { error: "The existing private production job could not be found." };
  if (job.manifest?.publication_status !== "private") return { error: "This production is no longer private." };
  if (job.manifest?.task_id && job.manifest.task_id !== TASK_ID) return { error: "Production task verification failed." };
  if (job.manifest?.voice?.status !== "rendered_private") return { error: "Kar's approved narration must be rendered before Mini Kar's track." };
  const voice = job.manifest?.mini_kar_voice;
  if (!voice?.voice_id || voice.status !== "selected_not_rendered") {
    return { error: "Select Mini Kar's separate voice before rendering." };
  }
  const slides = Array.isArray(job.manifest?.slides) ? job.manifest.slides : [];
  const narration = miniKarNarration(slides);
  if (!narration) return { error: "No approved Mini Kar dialogue was found." };
  const karCount = Number(job.manifest?.voice?.character_count || 0);
  const totalCount = karCount + narration.length;
  if (totalCount > HARD_LIMIT) return { error: "Kar and Mini Kar together exceed the 5,000-character production limit. Nothing was generated.", kar_character_count: karCount, mini_kar_character_count: narration.length, total_character_count: totalCount, hard_limit: HARD_LIMIT };
  return { job, voice, narration, karCount, miniCount: narration.length, totalCount };
}

async function getUsage(apiKey: string) {
  const response = await fetch("https://api.elevenlabs.io/v1/user/subscription", {
    headers: { "xi-api-key": apiKey, accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) return null;
  const data = await response.json();
  const used = Number(data.character_count), limit = Number(data.character_limit);
  if (!Number.isFinite(used) || !Number.isFinite(limit)) return null;
  return { tier: String(data.tier || "unknown"), remaining: Math.max(0, limit - used) };
}

export async function POST(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "ElevenLabs API key is not configured." }, { status: 503 });

  let body: any;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "A valid preflight or render request is required." }, { status: 400 });
  }
  if (body?.task_id !== TASK_ID) return NextResponse.json({ error: "This endpoint is restricted to the approved production." }, { status: 403 });

  const production = await loadProduction(founder);
  if (production.error) return NextResponse.json(production, { status: 409 });
  const { job, voice, narration, karCount, miniCount, totalCount } = production as any;
  const scriptHash = createHash("sha256").update(narration).digest("hex");
  const usage = await getUsage(apiKey);
  if (!usage) return NextResponse.json({ error: "ElevenLabs account usage could not be rechecked. No audio was generated." }, { status: 502 });
  const covered = usage.remaining >= miniCount;
  const rate = Number(process.env.ELEVENLABS_USD_PER_1000_CHARS);
  const hasRate = Number.isFinite(rate) && rate >= 0;
  const estimatedUsd = covered ? 0 : hasRate ? Number((miniCount / 1000 * rate).toFixed(4)) : null;

  if (body?.action === "preview") {
    return NextResponse.json({
      ok: true, action: "preview", task_id: TASK_ID, script_sha256: scriptHash,
      mini_kar_voice: voice.name, mini_kar_character_count: miniCount,
      kar_character_count: karCount, combined_character_count: totalCount,
      hard_limit: HARD_LIMIT, subscription_tier: usage.tier,
      subscription_characters_remaining: usage.remaining,
      covered_by_included_quota: covered, estimated_incremental_usd: estimatedUsd,
      price_note: covered
        ? "Jessica's narration fits within the remaining included plan quota. Estimated incremental charge: $0.00; this does not include the existing monthly subscription fee."
        : hasRate
          ? "Estimate uses the configured ELEVENLABS_USD_PER_1000_CHARS rate. Review the current plan price before approval."
          : "Included quota is insufficient and no verified overage rate is configured. Rendering is locked.",
      generated: false, published: false,
    });
  }

  if (body?.action !== "render" || body?.approved !== true) {
    return NextResponse.json({ error: "Explicit Founder approval is required before rendering Mini Kar's narration." }, { status: 403 });
  }
  if (body?.script_sha256 !== scriptHash || Number(body?.approved_cost_usd) !== estimatedUsd || estimatedUsd === null) {
    return NextResponse.json({ error: "The script or cost changed since preview. Run the cost preview again; no audio was generated.", estimated_incremental_usd: estimatedUsd }, { status: 409 });
  }
  if (usage.remaining < miniCount) {
    return NextResponse.json({ error: "The current included quota no longer covers this narration. No audio was generated.", characters_required: miniCount, characters_remaining: usage.remaining }, { status: 409 });
  }

  let response: Response;
  try {
    response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice.voice_id)}/with-timestamps?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": apiKey, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ text: narration, model_id: MODEL_ID, voice_settings: { stability: 0.5, similarity_boost: 0.75 } }),
      cache: "no-store",
      signal: AbortSignal.timeout(90000),
    });
  } catch {
    return NextResponse.json({ error: "ElevenLabs could not be reached. No production files were saved." }, { status: 502 });
  }
  if (!response.ok) {
    console.error("[mini-kar-render] ElevenLabs TTS failed", { status: response.status, detail: (await response.text().catch(() => "")).slice(0, 300) });
    return NextResponse.json({ error: response.status === 429 ? "ElevenLabs rate or usage limit reached." : "ElevenLabs could not render Jessica's narration." }, { status: 502 });
  }
  const result = await response.json();
  if (typeof result.audio_base64 !== "string" || !result.alignment) return NextResponse.json({ error: "ElevenLabs did not return audio and timing alignment." }, { status: 502 });
  const audio = Buffer.from(result.audio_base64, "base64");
  if (audio.byteLength < 100) return NextResponse.json({ error: "ElevenLabs returned an empty audio file." }, { status: 502 });

  const base = `${founder.userId}/${job.project_id}/${job.id}`;
  const audioPath = `${base}/mini-kar-voice.mp3`;
  const captionsPath = `${base}/mini-kar-voice.vtt`;
  const alignmentPath = `${base}/mini-kar-voice-alignment.json`;
  const alignment = result.normalized_alignment || result.alignment;
  const storage = founder.supabase.storage.from("studio-production");
  const uploads = await Promise.all([
    storage.upload(audioPath, audio, { contentType: "audio/mpeg", upsert: true }),
    storage.upload(captionsPath, new Blob([makeVtt(alignment)], { type: "text/vtt" }), { contentType: "text/vtt", upsert: true }),
    storage.upload(alignmentPath, new Blob([JSON.stringify(alignment)], { type: "application/json" }), { contentType: "application/json", upsert: true }),
  ]);
  if (uploads.some(item => item.error)) return NextResponse.json({ error: "Jessica's audio or timing files could not all be saved. Keep this production private and check storage before retrying." }, { status: 503 });

  const manifest = {
    ...(job.manifest || {}),
    mini_kar_voice: {
      ...voice, status: "rendered_private", model_id: MODEL_ID,
      character_count: miniCount, hard_limit: HARD_LIMIT,
      combined_character_count: totalCount, estimated_incremental_usd: estimatedUsd,
      approved_cost_usd: Number(body.approved_cost_usd),
      audio_path: audioPath, captions_path: captionsPath, alignment_path: alignmentPath,
      rendered_at: new Date().toISOString(), generated: true,
    },
    publication_status: "private",
  };
  const { error: updateError } = await founder.supabase.from("studio_production_jobs")
    .update({ manifest, updated_at: new Date().toISOString() }).eq("id", job.id);
  if (updateError) return NextResponse.json({ error: "Jessica's files are saved privately, but the production manifest update failed. Repair the manifest before continuing." }, { status: 503 });

  const [audioSigned, captionsSigned] = await Promise.all([
    storage.createSignedUrl(audioPath, 3600),
    storage.createSignedUrl(captionsPath, 3600),
  ]);
  return NextResponse.json({
    ok: true, status: "rendered_private", mini_kar_character_count: miniCount,
    combined_character_count: totalCount, hard_limit: HARD_LIMIT,
    estimated_incremental_usd: estimatedUsd,
    audio_url: audioSigned.data?.signedUrl || null,
    captions_url: captionsSigned.data?.signedUrl || null,
    published: false, video_assembled: false,
  });
}
