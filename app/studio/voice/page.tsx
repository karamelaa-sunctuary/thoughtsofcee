"use client";

import { useEffect, useState } from "react";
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
  const [voiceStyle, setVoiceStyle] = useState<"reflective" | "energetic">("reflective");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioError, setAudioError] = useState("");
  const [preflight, setPreflight] = useState<any>(null);
  const [preflightLoading, setPreflightLoading] = useState(false);
  const [preflightError, setPreflightError] = useState("");
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState("");
  const [renderResult, setRenderResult] = useState<any>(null);
  const [privateReview, setPrivateReview] = useState<any>(null);
  const [reviewError, setReviewError] = useState("");
  const [playbackTime, setPlaybackTime] = useState(0);
  const [miniVoices, setMiniVoices] = useState<any[]>([]);
  const [miniVoicesLoading, setMiniVoicesLoading] = useState(false);
  const [miniVoicesError, setMiniVoicesError] = useState("");
  const [selectedMiniVoice, setSelectedMiniVoice] = useState<any>(null);
  const [savingMiniVoice, setSavingMiniVoice] = useState(false);
  const [miniVoiceMessage, setMiniVoiceMessage] = useState("");
  const [miniPreflight, setMiniPreflight] = useState<any>(null);
  const [miniPreflightLoading, setMiniPreflightLoading] = useState(false);
  const [miniRenderLoading, setMiniRenderLoading] = useState(false);
  const [miniRenderError, setMiniRenderError] = useState("");
  const [miniPlaybackTime, setMiniPlaybackTime] = useState(0);

  useEffect(() => {
    let active = true;
    fetch("/api/studio/production/review", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Private production review could not be loaded.");
        if (active) setPrivateReview(data);
      })
      .catch((error) => {
        if (active) setReviewError(error instanceof Error ? error.message : "Private production review could not be loaded.");
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setMiniVoicesLoading(true);
    fetch("/api/studio/production/mini-kar-voice", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Mini Kar voice library could not be loaded.");
        if (!active) return;
        setMiniVoices(Array.isArray(data.voices) ? data.voices : []);
        setSelectedMiniVoice(data.selected_voice || null);
      })
      .catch((error) => {
        if (active) setMiniVoicesError(error instanceof Error ? error.message : "Mini Kar voice library could not be loaded.");
      })
      .finally(() => { if (active) setMiniVoicesLoading(false); });
    return () => { active = false; };
  }, []);

  async function previewMiniKarCost() {
    setMiniPreflightLoading(true);
    setMiniPreflight(null);
    setMiniRenderError("");
    try {
      const response = await fetch("/api/studio/production/mini-kar-render", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ task_id: privateReview?.task_id, voice_style: "energetic", action: "preview" }),
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Mini Kar cost preview failed.");
      setMiniPreflight(data);
    } catch (error) {
      setMiniRenderError(error instanceof Error ? error.message : "Mini Kar cost preview failed.");
    } finally {
      setMiniPreflightLoading(false);
    }
  }

  async function renderMiniKarVoice() {
    if (!miniPreflight || miniPreflight.estimated_incremental_usd == null || !miniPreflight.covered_by_included_quota) return;
    setMiniRenderLoading(true);
    setMiniRenderError("");
    try {
      const response = await fetch("/api/studio/production/mini-kar-render", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          task_id: miniPreflight.task_id,
          action: "render",
          approved: true,
          approved_cost_usd: miniPreflight.estimated_incremental_usd,
          script_sha256: miniPreflight.script_sha256,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Mini Kar private narration failed.");
      const reviewResponse = await fetch("/api/studio/production/review", { cache: "no-store" });
      const reviewData = await reviewResponse.json();
      if (!reviewResponse.ok) throw new Error(reviewData.error || "Audio rendered privately, but the review could not refresh.");
      setPrivateReview(reviewData);
      setMiniPreflight(null);
    } catch (error) {
      setMiniRenderError(error instanceof Error ? error.message : "Mini Kar private narration failed.");
    } finally {
      setMiniRenderLoading(false);
    }
  }

  async function chooseMiniVoice(voice: any) {
    setSavingMiniVoice(true);
    setMiniVoiceMessage("");
    try {
      const response = await fetch("/api/studio/production/mini-kar-voice", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ voice_id: voice.voice_id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save Mini Kar's voice.");
      setSelectedMiniVoice({ ...data.selected, status: data.status });
      setMiniVoiceMessage("Voice saved for Mini Kar. No narration has been generated.");
    } catch (error) {
      setMiniVoiceMessage(error instanceof Error ? error.message : "Could not save Mini Kar's voice.");
    } finally {
      setSavingMiniVoice(false);
    }
  }

  const visibleMiniCaptionWords = (() => {
    const words = Array.isArray(privateReview?.mini_kar_words) ? privateReview.mini_kar_words : [];
    let activeIndex = -1;
    for (let i = 0; i < words.length; i++) {
      if (Number(words[i].start) <= miniPlaybackTime) activeIndex = i;
      else break;
    }
    if (activeIndex < 0) return [];
    const chunkStart = Math.floor(activeIndex / 6) * 6;
    return words.slice(chunkStart, activeIndex + 1);
  })();

  const visibleCaptionWords = (() => {
    const words = Array.isArray(privateReview?.words) ? privateReview.words : [];
    let activeIndex = -1;
    for (let i = 0; i < words.length; i++) {
      if (Number(words[i].start) <= playbackTime) activeIndex = i;
      else break;
    }
    if (activeIndex < 0) return [];
    const chunkStart = Math.floor(activeIndex / 6) * 6;
    return words.slice(chunkStart, activeIndex + 1);
  })();

  async function previewProductionCost() {
    setPreflightLoading(true);
    setPreflight(null);
    setPreflightError("");
    try {
      const response = await fetch("/api/studio/production/voice-preflight", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ task_id: privateReview?.task_id, voice_style: "energetic" }),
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
          voice_style: "energetic",
          approved: true,
          approved_cost_usd: preflight.estimated_incremental_usd,
          script_sha256: preflight.script_sha256,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Private voice rendering failed.");
      setRenderResult(data);
      const refreshed = await fetch("/api/studio/production/review", { cache: "no-store" });
      const refreshedData = await refreshed.json();
      if (refreshed.ok) setPrivateReview(refreshedData);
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
        body: JSON.stringify({ text: script, voice_style: voiceStyle }),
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
        <p className="mt-6 max-w-xl text-sm leading-7 text-[#514941]">Your reflective and energetic Founder voices are available for samples. Production narration is set to use the energetic voice.</p>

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
          <div className="mt-5 flex flex-wrap gap-2"><button type="button" onClick={() => setVoiceStyle("reflective")} className={`border px-4 py-3 text-[10px] font-bold uppercase tracking-wider ${voiceStyle === "reflective" ? "border-black bg-black text-[#EAE4DB]" : "border-[#CFC4B7]"}`}>Reflective · Original</button><button type="button" onClick={() => setVoiceStyle("energetic")} className={`border px-4 py-3 text-[10px] font-bold uppercase tracking-wider ${voiceStyle === "energetic" ? "border-black bg-black text-[#EAE4DB]" : "border-[#CFC4B7]"}`}>Energetic · Upbeat</button></div>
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
          <h2 className="mt-2 text-2xl font-semibold">Prepare Kar’s energetic narration</h2>
          <p className="mt-3 text-sm leading-6 text-[#514941]">Review the exact Kar’s energetic narration length and your ElevenLabs account allowance before any paid generation. The hard ceiling is 5,000 characters. Mini Kar remains caption-only until a separate voice is assigned.</p>
          <button onClick={previewProductionCost} disabled={preflightLoading || !privateReview?.task_id} className="mt-5 border border-black px-5 py-4 text-[10px] font-bold uppercase tracking-[.16em] disabled:opacity-50">
            {preflightLoading ? "Checking approved script and plan…" : "Preview energetic narration cost"}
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
              {(renderResult || privateReview) && <div className="mt-5 border border-[#8B9A79] bg-[#EEF0E8] p-4">
                <p className="text-[10px] font-bold uppercase tracking-[.16em]">Founder review · private production</p>
                <p className="mt-2 text-sm">{(renderResult?.character_count ?? 392).toLocaleString()} characters rendered. Nothing was published and video assembly has not started.</p>
                {privateReview?.audio_url ? <audio controls src={privateReview.audio_url} onTimeUpdate={(event) => setPlaybackTime(event.currentTarget.currentTime)} onSeeked={(event) => setPlaybackTime(event.currentTarget.currentTime)} className="mt-4 w-full" /> : renderResult?.audio_url ? <audio controls src={renderResult.audio_url} className="mt-4 w-full" /> : <p className="mt-3 text-xs">{privateReview?.voice_status === "rendered_private" ? "Refreshing private narration…" : "Energetic narration has not been rendered yet. Preview the cost below when you are ready."}</p>}
                <div className="mt-4 border border-[#CFC4B7] bg-[#EAE4DB] p-4">
                  <p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#765D4B]">Synchronized typewriter captions · Kar</p>
                  <p className="mt-3 min-h-14 text-lg leading-7" aria-live="polite">{visibleCaptionWords.length ? visibleCaptionWords.map((word: any) => word.text).join(" ") : "Press play to preview the synchronized captions."}<span className="ml-1 inline-block h-5 w-px animate-pulse bg-black align-middle" /></p>
                  <p className="mt-2 text-[10px] text-[#765D4B]">Captions reveal in time with the actual narration.</p>
                </div>
                {privateReview?.script_caption && <div className="mt-4 border-t border-[#CFC4B7] pt-4">
                  <p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#765D4B]">Approved Story & Scriptwriter social caption</p>
                  <p className="mt-2 whitespace-pre-line text-sm leading-6">{privateReview.script_caption}</p>
                </div>}
                <p className="mt-3 text-[10px] text-[#6B625A]">{privateReview?.narration_scope || "Kar narration only. Mini Kar remains on-screen text until a separate voice is assigned."}</p>
              </div>}
              {reviewError && !privateReview && <p className="mt-4 text-xs text-[#9A3D2D]">{reviewError}</p>}
            </div>
          )}
        </section>
        {privateReview && <section className="mt-5 border border-[#CFC4B7] bg-[#F5F0E9] p-6 sm:p-8">
          <p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#765D4B]">Founder review · second dialogue track</p>
          <h2 className="mt-2 text-2xl font-semibold">Mini Kar — on-screen dialogue</h2>
          <p className="mt-2 text-xs leading-5 text-[#6B625A]">These are Mini Kar’s actual approved lines from the production manifest. They appear as visual dialogue; no Mini Kar audio is generated or implied.</p>
          {Array.isArray(privateReview.mini_kar_dialogue) && privateReview.mini_kar_dialogue.length > 0 ? (
            <div className="mt-4 space-y-3">
              {privateReview.mini_kar_dialogue.map((line: any, index: number) => (
                <div key={line.slide_number || index} className="border-l-2 border-[#765D4B] bg-[#EAE4DB] p-4">
                  <p className="text-[9px] font-bold uppercase tracking-[.14em] text-[#765D4B]">MINI KAR · SLIDE {line.slide_number || index + 1}</p>
                  <p className="mt-2 text-sm leading-6">{line.text}</p>
                </div>
              ))}
            </div>
          ) : <p className="mt-4 text-xs text-[#9A3D2D]">Mini Kar dialogue was not found in the production manifest.</p>}
        </section>}
        {privateReview && <section className="mt-5 border border-[#CFC4B7] bg-[#F5F0E9] p-6 sm:p-8">
          <p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#765D4B]">Next production step · Mini Kar audio</p>
          <h2 className="mt-2 text-2xl font-semibold">Render Jessica’s narration</h2>
          <p className="mt-3 text-sm leading-6 text-[#514941]">This uses the four approved Mini Kar lines and Jessica’s saved voice. The preview checks the current ElevenLabs allowance and counts both voices against the single 5,000-character production ceiling. No audio is generated by checking the preview.</p>
          {privateReview.mini_kar_voice?.status === "rendered_private" && privateReview.mini_kar_audio_url ? (
            <div className="mt-5 border border-[#8B9A79] bg-[#EEF0E8] p-4">
              <p className="text-[10px] font-bold uppercase tracking-[.16em]">Jessica’s audio · saved privately</p>
              <p className="mt-1 text-sm">{privateReview.mini_kar_voice.name} · {privateReview.mini_kar_voice.character_count} characters</p>
              <audio controls src={privateReview.mini_kar_audio_url} onTimeUpdate={(event) => setMiniPlaybackTime(event.currentTarget.currentTime)} onSeeked={(event) => setMiniPlaybackTime(event.currentTarget.currentTime)} className="mt-4 w-full" />
              <div className="mt-4 border border-[#CFC4B7] bg-[#EAE4DB] p-4">
                <p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#765D4B]">Synchronized typewriter captions · Mini Kar</p>
                <p className="mt-3 min-h-14 text-lg leading-7" aria-live="polite">{visibleMiniCaptionWords.length ? visibleMiniCaptionWords.map((word: any) => word.text).join(" ") : "Press play to preview Jessica’s timed captions."}<span className="ml-1 inline-block h-5 w-px animate-pulse bg-black align-middle" /></p>
                <p className="mt-2 text-[10px] text-[#765D4B]">Word timing comes from Jessica’s generated audio alignment.</p>
              </div>
              <p className="mt-3 text-[10px] text-[#6B625A]">Video assembly has not started. Review both voice tracks before moving to the visual edit.</p>
            </div>
          ) : (
            <>
              <button onClick={previewMiniKarCost} disabled={miniPreflightLoading} className="mt-5 border border-black px-5 py-4 text-[10px] font-bold uppercase tracking-[.16em] disabled:opacity-50">
                {miniPreflightLoading ? "Checking quota and character count…" : "Preview Jessica narration cost"}
              </button>
              {miniPreflight && <div className="mt-5 border border-[#CFC4B7] bg-[#EAE4DB] p-4" role="status">
                <p className="text-[10px] font-bold uppercase tracking-[.16em]">Combined production check · no audio generated</p>
                <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
                  <div><p className="text-[10px] uppercase tracking-wider text-[#765D4B]">Jessica / Mini Kar</p><p className="mt-1 text-xl font-semibold">{miniPreflight.mini_kar_character_count}</p></div>
                  <div><p className="text-[10px] uppercase tracking-wider text-[#765D4B]">Both voices total</p><p className="mt-1 text-xl font-semibold">{miniPreflight.combined_character_count} / 5,000</p></div>
                  <div><p className="text-[10px] uppercase tracking-wider text-[#765D4B]">Included quota left</p><p className="mt-1 text-xl font-semibold">{miniPreflight.subscription_characters_remaining?.toLocaleString?.() ?? "Unavailable"}</p></div>
                  <div><p className="text-[10px] uppercase tracking-wider text-[#765D4B]">Incremental cost</p><p className="mt-1 text-xl font-semibold">{miniPreflight.estimated_incremental_usd == null ? "Not calculable" : "$" + miniPreflight.estimated_incremental_usd.toFixed(4)}</p></div>
                </div>
                <p className="mt-3 text-xs leading-5 text-[#514941]">{miniPreflight.price_note}</p>
                <button onClick={renderMiniKarVoice} disabled={miniRenderLoading || miniPreflight.estimated_incremental_usd == null || !miniPreflight.covered_by_included_quota} className="mt-5 bg-black px-5 py-4 text-[10px] font-bold uppercase tracking-[.16em] text-[#EAE4DB] disabled:opacity-40">
                  {miniRenderLoading ? "Rendering Jessica privately…" : "I approve — render Jessica privately"}
                </button>
                {!miniPreflight.covered_by_included_quota && <p className="mt-3 text-xs text-[#9A3D2D]">Rendering remains locked unless the current included allowance covers the full request. No overage spend will be made.</p>}
              </div>}
              {miniRenderError && <p className="mt-4 text-sm text-[#9A3D2D]" role="alert">{miniRenderError}</p>}
            </>
          )}
        </section>}
        <section className="mt-5 border border-[#CFC4B7] bg-[#F5F0E9] p-6 sm:p-8">
          <p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#765D4B]">Character voice · Mini Kar</p>
          <h2 className="mt-2 text-2xl font-semibold">Choose Mini Kar’s separate voice</h2>
          <p className="mt-3 text-sm leading-6 text-[#514941]">Browse ElevenLabs’ premade young feminine English voices and listen to their existing samples. These previews are supplied by ElevenLabs; playing them does not create narration or consume your production character allowance.</p>
          {selectedMiniVoice && <div className="mt-4 border border-[#8B9A79] bg-[#EEF0E8] p-4">
            <p className="text-[9px] font-bold uppercase tracking-[.16em]">Currently selected · not rendered</p>
            <p className="mt-1 text-lg font-semibold">{selectedMiniVoice.name}</p>
            <p className="mt-1 text-xs text-[#514941]">Mini Kar has a separate voice ID saved. No audio has been generated with it.</p>
          </div>}
          {miniVoicesLoading && <p className="mt-4 text-sm">Loading available ElevenLabs voices…</p>}
          {miniVoicesError && <p className="mt-4 text-sm text-[#9A3D2D]" role="alert">{miniVoicesError}</p>}
          {!miniVoicesLoading && miniVoices.length === 0 && !miniVoicesError && <p className="mt-4 text-sm">No matching premade voices were returned by ElevenLabs.</p>}
          <div className="mt-5 grid gap-4">
            {miniVoices.map((voice: any) => (
              <article key={voice.voice_id} className="border border-[#CFC4B7] bg-[#EAE4DB] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">{voice.name}</h3>
                    <p className="mt-1 text-xs text-[#514941]">{voice.description}</p>
                    <p className="mt-2 text-[9px] uppercase tracking-[.12em] text-[#765D4B]">{[voice.accent, voice.age, voice.gender, voice.use_case].filter(Boolean).join(" · ")}</p>
                  </div>
                  {selectedMiniVoice?.voice_id === voice.voice_id && <span className="border border-[#8B9A79] px-2 py-1 text-[9px] font-bold uppercase tracking-wider">Selected</span>}
                </div>
                <audio controls preload="none" src={voice.preview_url} className="mt-3 w-full" />
                <button onClick={() => chooseMiniVoice(voice)} disabled={savingMiniVoice || selectedMiniVoice?.voice_id === voice.voice_id} className="mt-3 border border-black px-4 py-3 text-[9px] font-bold uppercase tracking-[.14em] disabled:opacity-40">
                  {savingMiniVoice ? "Saving…" : selectedMiniVoice?.voice_id === voice.voice_id ? "Currently selected" : "Select this voice for Mini Kar"}
                </button>
              </article>
            ))}
          </div>
          {miniVoiceMessage && <p className="mt-4 text-sm" role="status">{miniVoiceMessage}</p>}
          <p className="mt-4 text-[10px] leading-5 text-[#6B625A]">Selection only saves the voice ID to this existing private production manifest. It does not clone a voice, generate audio, start video assembly or publish.</p>
        </section>
        <p className="mt-7 text-xs leading-6 text-[#6B625A]">Kar and Mini Kar voice profiles remain separate. The production preflight is read-only: it does not generate audio, reserve credits, save media, or publish anything.</p>
      </div>
    </main>
  );
}
