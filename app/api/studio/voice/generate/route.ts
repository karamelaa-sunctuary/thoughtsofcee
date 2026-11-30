import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_TEXT_CHARS = 300;
const MODEL_ID = "eleven_multilingual_v2";
const ENERGETIC_VOICE_ID = process.env.ELEVENLABS_FOUNDER_ENERGETIC_VOICE_ID || "i1JTUHMWfawsvIufkscM";

export async function POST(request: Request) {
  const founder = await getFounderContext();
  if (!founder) {
    return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });
  }

  const apiKey = process.env.ELEVENLABS_API_KEY;
  const reflectiveVoiceId = process.env.ELEVENLABS_FOUNDER_VOICE_ID;
  if (!apiKey || !reflectiveVoiceId) {
    return NextResponse.json({ error: "ElevenLabs API key or Founder Voice ID is not configured." }, { status: 503 });
  }

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "A JSON request is required." }, { status: 400 }); }

  const text = typeof body === "object" && body !== null && "text" in body && typeof body.text === "string"
    ? body.text.trim()
    : "";
  const voiceStyle = typeof body === "object" && body !== null && "voice_style" in body && body.voice_style === "energetic" ? "energetic" : "reflective";
  const voiceId = voiceStyle === "energetic" ? ENERGETIC_VOICE_ID : reflectiveVoiceId;
  if (!text || text.length > MAX_TEXT_CHARS) {
    return NextResponse.json({ error: `Enter between 1 and ${MAX_TEXT_CHARS} characters for this short voice test.` }, { status: 400 });
  }

  try {
    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "content-type": "application/json",
          "accept": "audio/mpeg",
        },
        body: JSON.stringify({
          text,
          model_id: MODEL_ID,
          voice_settings: { stability: 0.38, similarity_boost: 0.8, style: 0.3, use_speaker_boost: true },
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(45000),
      },
    );

    if (!response.ok) {
      const status = response.status;
      const details = await response.text().catch(() => "");
      console.error("[studio-voice] TTS failed", { status, detail: details.slice(0, 500) });
      return NextResponse.json({
        error: status === 401 || status === 403
          ? "ElevenLabs rejected the key or Text to Speech permission. Check the restricted key settings."
          : status === 429
            ? "The ElevenLabs usage limit or rate limit has been reached."
            : "ElevenLabs could not generate this sample. Check the voice and model access.",
      }, { status: 502 });
    }

    const audio = await response.arrayBuffer();
    if (audio.byteLength < 100) {
      return NextResponse.json({ error: "ElevenLabs returned an empty audio response." }, { status: 502 });
    }

    return new Response(audio, {
      status: 200,
      headers: {
        "content-type": "audio/mpeg",
        "content-length": String(audio.byteLength),
        "cache-control": "no-store",
        "content-disposition": 'inline; filename="founder-voice-sample.mp3"',
      },
    });
  } catch (error) {
    console.error("[studio-voice] TTS request failed", {
      reason: error instanceof Error ? error.name : "unknown",
    });
    return NextResponse.json({ error: "Could not reach ElevenLabs. Please try again." }, { status: 502 });
  }
}
