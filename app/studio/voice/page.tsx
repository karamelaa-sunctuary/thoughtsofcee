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
  const [preflight, setPreflight] = useState<any>(null);
  const [preflightLoading, setPreflightLoading] = useState(false);
  const [preflightError, setPreflightError] = useState("");
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState("");
  const [renderResult, setRenderResult] = useState<any>(null);

  async function previewProductionCost() {
    setPreflightLoading(true);
    setPreflight(null);
    setPreflightError("");
    try {
      const response = await fetch("/api/studio/production/voice-preflight", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ task_id: "2ef3eab0-32fa-4e9a-8d1b-a113251e6689" }),
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not prepare the production cost preview.");
      setPreflight(data);
    } catch (error) {
      setPreflightError(error instanceof Error ? error.message : "Could not prepare the production cost preview.");
    } finally {
      setPreflightLoading(false);
    }
  }

  async function approveAndRender() {
    if (!preflight || preflight.estimated_incremental_usd == null || !preflight.covered_by_included_quota) return;
    setRendering(true);
    setRenderError("");
    setRenderResult(null);
    try {
      const response = await fetch("/api/studio/production/voice-render", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          task_id: preflight.task_id,
          approved: true,
          approved_cost_usd: preflight.estimated_incremental_usd,
          script_sha256: preflight.script_sha256,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Private voice rendering failed.");
      setRenderResult(data);
    } catch (error) {
      setRenderError(error instanceof Error ? error.message : "Private voice rendering failed.");
    } finally {
      setRendering(false);
    }
  }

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

        <section className="mt-5 border border-[#CFC4B7] bg-[#F5F0E9] p-6 sm:p-8">
          <p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#765D4B]">Approved production · cost preflight</p>
          <h2 className="mt-2 text-2xl font-semibold">Prepare Founder Voice narration</h2>
          <p className="mt-3 text-sm leading-6 text-[#514941]">Review the exact Kar narration length and your ElevenLabs account allowance before any paid generation. The hard ceiling is 5,000 characters. Mini Kar remains caption-only until a separate voice is assigned.</p>
          <button onClick={previewProductionCost} disabled={preflightLoading} className="mt-5 border border-black px-5 py-4 text-[10px] font-bold uppercase tracking-[.16em] disabled:opacity-50">
            {preflightLoading ? "Checking approved script and plan…" : "Preview production cost"}
          </button>
          {preflightError && <p className="mt-4 text-sm text-[#9A3D2D]" role="alert">{preflightError}</p>}
          {preflight && (
            <div className="mt-5 border border-[#CFC4B7] bg-[#EAE4DB] p-4" role="status">
              <p className="text-[10px] font-bold uppercase tracking-[.16em]">Cost preview · no audio generated</p>
              <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
                <div><p className="text-[10px] uppercase tracking-wider text-[#765D4B]">Kar narration</p><p className="mt-1 text-xl font-semibold">{preflight.character_count.toLocaleString()} / 5,000</p></div>
                <div><p className="text-[10px] uppercase tracking-wider text-[#765D4B]">Included quota left</p><p className="mt-1 text-xl font-semibold">{preflight.subscription_characters_remaining == null ? "Unavailable" : preflight.subscription_characters_remaining.toLocaleString()}</p></div>
                <div><p className="text-[10px] uppercase tracking-wider text-[#765D4B]">Account plan</p><p className="mt-1 font-semibold">{preflight.subscription_tier}</p></div>
                <div><p className="text-[10px] uppercase tracking-wider text-[#765D4B]">Estimated incremental cost</p><p className="mt-1 text-xl font-semibold">{preflight.estimated_incremental_usd == null ? "Not yet calculable" : "$" + preflight.estimated_incremental_usd.toFixed(4)}</p></div>
              </div>
              <p className="mt-4 text-xs leading-5 text-[#514941]">{preflight.price_note}</p>
              <p className="mt-3 text-[10px] font-bold uppercase tracking-[.12em] text-[#765D4B]">Nothing has been generated. Review the figures above before choosing to render.</p>
              <button onClick={approveAndRender} disabled={rendering || preflight.estimated_incremental_usd == null || !preflight.covered_by_included_quota} className="mt-5 bg-black px-5 py-4 text-[10px] font-bold uppercase tracking-[.16em] text-[#EAE4DB] disabled:opacity-40">
                {rendering ? "Rendering approved narration…" : "I approve this cost — render privately"}
              </button>
              {(!preflight.covered_by_included_quota || preflight.estimated_incremental_usd == null) && <p className="mt-3 text-xs text-[#9A3D2D]">Rendering remains locked until a valid USD rate is configured and included character quota is confirmed.</p>}
              {renderError && <p className="mt-4 text-sm text-[#9A3D2D]" role="alert">{renderError}</p>}
              {renderResult && <div className="mt-5 border border-[#8B9A79] bg-[#EEF0E8] p-4">
                <p className="text-[10px] font-bold uppercase tracking-[.16em]">Private narration rendered</p>
                <p className="mt-2 text-sm">{renderResult.character_count.toLocaleString()} characters used. Nothing was published and video assembly has not started.</p>
                {renderResult.audio_url && <audio controls src={renderResult.audio_url} className="mt-4 w-full" />}
                {renderResult.captions_url && <a href={renderResult.captions_url} target="_blank" rel="noreferrer" className="mt-3 inline-block text-xs underline">Review timed captions</a>}
              </div>}
            </div>
          )}
        </section>
        <p className="mt-7 text-xs leading-6 text-[#6B625A]">Kar and Mini Kar voice profiles remain separate. The production preflight is read-only: it does not generate audio, reserve credits, save media, or publish anything.</p>
      </div>
    </main>
  );
}
