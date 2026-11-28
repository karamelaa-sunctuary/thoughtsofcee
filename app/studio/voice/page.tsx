"use client";

import { useState } from "react";
import Link from "next/link";

type Result = {
  ok: boolean;
  status?: string;
  error?: string;
  message?: string;
  voice?: { name?: string };
};

const SAMPLE = "Some days, all you need is a little reminder that you are allowed to begin again.";

export default function StudioVoicePage() {
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [script, setScript] = useState(SAMPLE);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioError, setAudioError] = useState("");

  async function verifyConnection() {
    setLoading(true);
    setResult(null);
    try {
      const response = await fetch("/api/studio/voice/test", { method: "GET", cache: "no-store" });
      const data = await response.json();
      setResult(data);
    } catch {
      setResult({ ok: false, error: "The Studio could not complete the verification request." });
    } finally {
      setLoading(false);
    }
  }

  async function generateSample() {
    setGenerating(true);
    setAudioError("");
    setAudioUrl(null);
    try {
      const response = await fetch("/api/studio/voice/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: script }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Voice sample generation failed.");
      }
      const blob = await response.blob();
      setAudioUrl(URL.createObjectURL(blob));
    } catch (error) {
      setAudioError(error instanceof Error ? error.message : "Voice sample generation failed.");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#EAE4DB] px-5 py-10 text-black sm:px-10">
      <div className="mx-auto max-w-3xl">
        <Link href="/studio" className="text-[10px] font-bold uppercase tracking-[.18em] text-[#765D4B] underline underline-offset-4">← Founder Studio</Link>
        <p className="mt-12 text-[10px] font-bold uppercase tracking-[.22em] text-[#765D4B]">Production tools · Voice</p>
        <h1 className="mt-3 text-6xl leading-[.9] [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">FOUNDER VOICE.</h1>
        <p className="mt-6 max-w-xl text-sm leading-7 text-[#514941]">Your cloned voice is available for narration. Verify access first, then generate a short sample when you're ready.</p>

        <section className="mt-10 border border-[#CFC4B7] bg-[#F5F0E9] p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#765D4B]">Configured voice</p>
              <h2 className="mt-2 text-2xl font-semibold">Founder Voice</h2>
              <p className="mt-2 text-xs text-[#6B625A]">Voice ID: ZPmYkS72hZYIeQT1Ibmd</p>
            </div>
            <span className="border border-[#CFC4B7] px-3 py-2 text-[9px] font-bold uppercase tracking-[.15em]">Connection check</span>
          </div>
          <button onClick={verifyConnection} disabled={loading} className="mt-7 bg-black px-5 py-4 text-[10px] font-bold uppercase tracking-[.16em] text-[#EAE4DB] disabled:opacity-50">
            {loading ? "Checking connection…" : "Verify ElevenLabs connection"}
          </button>
          {result && (
            <div className={`mt-6 border p-4 ${result.ok ? "border-[#8B9A79] bg-[#EEF0E8]" : "border-[#B78A78] bg-[#F3EAE5]"}`} role="status">
              <p className="text-[10px] font-bold uppercase tracking-[.16em]">{result.ok ? "Connection verified" : "Not connected"}</p>
              <p className="mt-2 text-sm">{result.ok ? `${result.voice?.name ?? "Founder Voice"} is accessible to Studio.` : result.error}</p>
              {result.message && <p className="mt-2 text-xs text-[#514941]">{result.message}</p>}
            </div>
          )}
        </section>

        <section className="mt-5 border border-[#CFC4B7] bg-[#F5F0E9] p-6 sm:p-8">
          <p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#765D4B]">First audio test · maximum 300 characters</p>
          <h2 className="mt-2 text-2xl font-semibold">Hear your Founder Voice</h2>
          <textarea value={script} onChange={(event) => setScript(event.target.value.slice(0, 300))} rows={4} maxLength={300} className="mt-5 w-full resize-y border border-[#CFC4B7] bg-[#EAE4DB] p-4 text-sm leading-6 outline-none focus:border-black" />
          <div className="mt-2 flex items-center justify-between text-[10px] text-[#765D4B]"><span>Short sample only</span><span>{script.length}/300</span></div>
          <button onClick={generateSample} disabled={generating || !script.trim()} className="mt-5 bg-black px-5 py-4 text-[10px] font-bold uppercase tracking-[.16em] text-[#EAE4DB] disabled:opacity-50">
            {generating ? "Generating audio…" : "Generate voice sample"}
          </button>
          <p className="mt-3 text-[11px] leading-5 text-[#6B625A]">This action makes one paid Text to Speech request to ElevenLabs. It does not publish or save the audio.</p>
          {audioError && <p className="mt-4 text-sm text-[#9A3D2D]" role="alert">{audioError}</p>}
          {audioUrl && <div className="mt-5 border-t border-[#CFC4B7] pt-5"><p className="mb-3 text-[10px] font-bold uppercase tracking-[.15em] text-[#765D4B]">Your sample is ready</p><audio controls src={audioUrl} className="w-full" /></div>}
        </section>

        <p className="mt-7 text-xs leading-6 text-[#6B625A]">Kar and Mini Kar voice profiles remain separate until you assign their voice IDs. No voice cloning or public publishing happens here.</p>
      </div>
    </main>
  );
}
