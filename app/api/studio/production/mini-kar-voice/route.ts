import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const JOB_ID = "557f1bad-ccfe-4f0d-a764-6480b3218040";
const FOUNDER_VOICE_ID = process.env.ELEVENLABS_FOUNDER_VOICE_ID;

async function getVoice(apiKey: string, voiceId: string) {
  const url = new URL("https://api.elevenlabs.io/v2/voices");
  url.searchParams.set("voice_ids", voiceId);
  url.searchParams.set("page_size", "1");
  const response = await fetch(url, {
    headers: { "xi-api-key": apiKey, accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) return null;
  const data = await response.json();
  return Array.isArray(data.voices) ? data.voices.find((voice: any) => voice.voice_id === voiceId) || null : null;
}

export async function GET() {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "ElevenLabs API key is not configured." }, { status: 503 });

  const { data: currentJob } = await founder.supabase
    .from("studio_production_jobs").select("manifest").eq("id", JOB_ID).maybeSingle();
  const selectedVoice = currentJob?.manifest?.mini_kar_voice || null;

  const url = new URL("https://api.elevenlabs.io/v2/voices");
  url.searchParams.set("category", "premade");
  url.searchParams.set("gender", "female");
  url.searchParams.set("age", "young");
  url.searchParams.set("language", "en");
  url.searchParams.set("page_size", "100");
  url.searchParams.set("include_total_count", "false");

  try {
    const response = await fetch(url, {
      headers: { "xi-api-key": apiKey, accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) {
      console.error("[mini-kar-voice-library] ElevenLabs list failed", { status: response.status });
      return NextResponse.json({ error: response.status === 403
        ? "ElevenLabs denied voice-library access. Enable Voices: Read on the API key."
        : "ElevenLabs could not load the available voice library." }, { status: 502 });
    }
    const data = await response.json();
    const voices = (Array.isArray(data.voices) ? data.voices : [])
      .filter((voice: any) => {
        const gender = String(voice.labels?.gender || "").toLowerCase();
        const tiers = Array.isArray(voice.available_for_tiers) ? voice.available_for_tiers.map((tier: string) => tier.toLowerCase()) : [];
        const availableToStarter = tiers.length === 0 || tiers.includes("starter") || tiers.includes("free");
        return voice.voice_id && voice.voice_id !== FOUNDER_VOICE_ID && voice.preview_url && gender === "female" && availableToStarter;
      })
      .map((voice: any) => ({
        voice_id: voice.voice_id,
        name: String(voice.name || "Unnamed voice"),
        description: String(voice.description || voice.labels?.description || "No description supplied."),
        accent: voice.labels?.accent || null,
        age: voice.labels?.age || null,
        gender: voice.labels?.gender || null,
        use_case: voice.labels?.use_case || null,
        preview_url: voice.preview_url,
        available_for_tiers: Array.isArray(voice.available_for_tiers) ? voice.available_for_tiers : [],
        category: voice.category || "premade",
      }));
    return NextResponse.json({ ok: true, voices, count: voices.length, selected_voice: selectedVoice, generated: false });
  } catch {
    return NextResponse.json({ error: "Could not connect to the ElevenLabs voice library." }, { status: 502 });
  }
}

export async function POST(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "ElevenLabs API key is not configured." }, { status: 503 });

  let body: any;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "A valid voice selection is required." }, { status: 400 });
  }
  const voiceId = typeof body?.voice_id === "string" ? body.voice_id.trim() : "";
  if (!voiceId || voiceId.length > 128 || voiceId === FOUNDER_VOICE_ID) {
    return NextResponse.json({ error: "Choose a separate premade voice for Mini Kar." }, { status: 400 });
  }

  const voice = await getVoice(apiKey, voiceId);
  if (!voice || voice.category !== "premade" || !voice.preview_url) {
    return NextResponse.json({ error: "That voice is unavailable as a premade ElevenLabs voice." }, { status: 422 });
  }
  const gender = String(voice.labels?.gender || "").toLowerCase();
  if (gender !== "female") {
    return NextResponse.json({ error: "Mini Kar's selected voice must be from the female voice options." }, { status: 422 });
  }

  const { data: job, error } = await founder.supabase
    .from("studio_production_jobs")
    .select("id,manifest")
    .eq("id", JOB_ID)
    .single();
  if (error || !job) return NextResponse.json({ error: "The existing private production job could not be found." }, { status: 404 });
  if (job.manifest?.publication_status !== "private") {
    return NextResponse.json({ error: "Voice selection is allowed only while this production remains private." }, { status: 409 });
  }

  const manifest = {
    ...(job.manifest || {}),
    mini_kar_voice: {
      provider: "elevenlabs",
      voice_id: voice.voice_id,
      name: voice.name,
      category: voice.category,
      labels: voice.labels || {},
      status: "selected_not_rendered",
      selected_at: new Date().toISOString(),
      generated: false,
    },
  };
  const { error: updateError } = await founder.supabase
    .from("studio_production_jobs")
    .update({ manifest, updated_at: new Date().toISOString() })
    .eq("id", JOB_ID);
  if (updateError) return NextResponse.json({ error: "The Mini Kar voice selection could not be saved." }, { status: 503 });

  return NextResponse.json({
    ok: true,
    selected: { voice_id: voice.voice_id, name: voice.name, description: voice.description || null },
    status: "selected_not_rendered",
    generated: false,
    published: false,
  });
}
