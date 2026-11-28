import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const founder = await getFounderContext();
  if (!founder) {
    return NextResponse.json({ ok: false, error: "Verified founder identity required." }, { status: 401 });
  }

  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_FOUNDER_VOICE_ID;
  if (!apiKey || !voiceId) {
    return NextResponse.json({
      ok: false,
      status: "not_configured",
      error: "Add ELEVENLABS_API_KEY and ELEVENLABS_FOUNDER_VOICE_ID to the server environment.",
    }, { status: 503 });
  }

  try {
    // Read-only verification: confirms the key can access this voice without generating audio.
    const response = await fetch(`https://api.elevenlabs.io/v1/voices/${encodeURIComponent(voiceId)}`, {
      method: "GET",
      headers: { "xi-api-key": apiKey, "accept": "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });

    if (!response.ok) {
      const status = response.status;
      console.error("[studio-voice] ElevenLabs verification failed", { status });
      return NextResponse.json({
        ok: false,
        status: "verification_failed",
        error: status === 401 || status === 403
          ? "ElevenLabs rejected the key or its Voices permission. Check the restricted key settings."
          : status === 404
            ? "The configured Founder Voice ID was not found or is not accessible to this API key."
            : "ElevenLabs could not verify the voice right now. Try again shortly.",
      }, { status: 502 });
    }

    const voice = await response.json();
    return NextResponse.json({
      ok: true,
      status: "connected",
      voice: {
        name: typeof voice.name === "string" ? voice.name : "Founder Voice",
        voice_id: voice.voice_id === voiceId ? voice.voice_id : null,
      },
      verification: "read_only",
      message: "ElevenLabs key and Founder Voice access verified. No audio was generated.",
    });
  } catch (error) {
    console.error("[studio-voice] ElevenLabs request failed", {
      reason: error instanceof Error ? error.name : "unknown",
    });
    return NextResponse.json({
      ok: false,
      status: "unreachable",
      error: "Could not reach ElevenLabs. Check the deployment and try again.",
    }, { status: 502 });
  }
}
