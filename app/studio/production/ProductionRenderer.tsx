"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { FOUNDER_CREATIVE_GUIDE } from "@/lib/studio/creative-format-guide";

type Word = { text: string; start: number; end: number };
type Slide = { slide_number: number; dialogue: string; on_image_text: string; artwork_url: string | null; artwork_name: string };
type Props = {
  slides: Slide[];
  karAudioUrl: string;
  miniAudioUrl: string | null;
  karWords: Word[];
  miniWords: Word[];
  onReady: (urls: { previewUrl: string; downloadUrl: string }) => void;
};

type Segment = { start: number; end: number; words: Word[] };

function tokens(value: string) {
  return (value.toLowerCase().replace(/[’‘]/g, "'").match(/[a-z0-9]+(?:'[a-z0-9]+)?/g) || [])
    .map(token => token.replace(/'/g, ""));
}

function editDistance(a: string[], b: string[]) {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length];
}

function findSegment(dialogue: string, words: Word[], cursor: number): Segment | null {
  const expected = tokens(dialogue.replace(/^Mini\s+Kar\s*:\s*/i, "").replace(/^Kar\s*:\s*/i, ""));
  if (!expected.length) return null;
  const actual = words.map(word => tokens(word.text)[0] || "");
  let best: { start: number; end: number; score: number } | null = null;
  const minLength = Math.max(1, expected.length - Math.max(2, Math.ceil(expected.length * 0.12)));
  const maxLength = expected.length + Math.max(2, Math.ceil(expected.length * 0.12));
  for (let start = cursor; start < actual.length; start++) {
    for (let length = minLength; length <= maxLength && start + length <= actual.length; length++) {
      const candidate = actual.slice(start, start + length);
      const score = 1 - editDistance(expected, candidate) / Math.max(expected.length, candidate.length);
      if (!best || score > best.score) best = { start, end: start + length, score };
      if (score === 1) break;
    }
    if (best?.score === 1) break;
  }
  // A small transcript variation is safe to align; a substantially different script is not.
  if (!best || best.score < 0.78) return null;
  const selected = words.slice(best.start, best.end);
  return { start: selected[0].start, end: selected[selected.length - 1].end, words: selected };
}

function drawCover(ctx: CanvasRenderingContext2D, image: HTMLImageElement, width: number, height: number, scale: number) {
  const sourceRatio = image.width / image.height;
  const targetRatio = width / height;
  let sw = image.width, sh = image.height, sx = 0, sy = 0;
  if (sourceRatio > targetRatio) { sw = image.height * targetRatio; sx = (image.width - sw) / 2; }
  else { sh = image.width / targetRatio; sy = (image.height - sh) / 2; }
  const dw = width * scale, dh = height * scale;
  ctx.drawImage(image, sx, sy, sw, sh, (width - dw) / 2, (height - dh) / 2, dw, dh);
}

export default function ProductionRenderer({ slides, karAudioUrl, miniAudioUrl, karWords, miniWords, onReady }: Props) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  async function render() {
    if (busy) return;
    setBusy(true); setError(""); setProgress("Preparing the six approved Kar + Mini Kar scenes and voice tracks…");
    let audioContext: AudioContext | null = null;
    try {
      if (!slides.length || slides.some(slide => !slide.artwork_url)) throw new Error("All seven approved artworks must be available before rendering.");
      if (!miniAudioUrl || !karAudioUrl || !karWords.length || !miniWords.length) throw new Error("Both private voice tracks and their word timings are required.");
      const images = await Promise.all(slides.map(slide => new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image(); image.crossOrigin = "anonymous";
        image.onload = () => resolve(image); image.onerror = () => reject(new Error("An approved artwork could not be loaded."));
        image.src = slide.artwork_url!;
      })));
      const [karResponse, miniResponse] = await Promise.all([fetch(karAudioUrl), fetch(miniAudioUrl)]);
      if (!karResponse.ok || !miniResponse.ok) throw new Error("Private narration could not be fetched for assembly.");
      const [karBytes, miniBytes] = await Promise.all([karResponse.arrayBuffer(), miniResponse.arrayBuffer()]);
      audioContext = new AudioContext();
      const [karBuffer, miniBuffer] = await Promise.all([audioContext.decodeAudioData(karBytes), audioContext.decodeAudioData(miniBytes)]);

      let karCursor = 0, miniCursor = 0, timeline = 0;
      const scenes = slides.map((slide, index) => {
        const isMini = /^Mini\s+Kar\s*:/i.test(slide.dialogue);
        const isKar = /^Kar\s*:/i.test(slide.dialogue);
        const segment = isMini ? findSegment(slide.dialogue, miniWords, miniCursor) : isKar ? findSegment(slide.dialogue, karWords, karCursor) : null;
        if (segment && isMini) miniCursor = miniWords.findIndex((w, i) => i >= miniCursor && w.start === segment.start) + segment.words.length;
        if (segment && isKar) karCursor = karWords.findIndex((w, i) => i >= karCursor && w.start === segment.start) + segment.words.length;
        const duration = Math.max(2.8, segment ? segment.end - segment.start + 1.0 : 3.2);
        const scene = { slide, image: images[index], segment, speaker: isMini ? "mini" : "kar", start: timeline, duration };
        timeline += duration + (index === slides.length - 1 ? 0 : 1.35);
        return scene;
      });
      if (scenes.some(scene => !scene.segment)) { const failed = scenes.filter(scene => !scene.segment).map(scene => `Scene ${scene.slide.slide_number} (${scene.speaker})`).join(", "); throw new Error(`Voice timing could not be aligned for: ${failed}. Check that the approved dialogue matches the private voice tracks.`); }

      const { width, height, frameRate: fps } = FOUNDER_CREATIVE_GUIDE.technicalStandard;
      const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("Canvas rendering is unavailable in this browser.");
      const canvasStream = canvas.captureStream(fps);
      const destination = audioContext.createMediaStreamDestination();
      // Keep the two approved voices at a controlled, matched starting level.
      // A shared compressor prevents peaks from clipping during dialogue.
      const karGain = audioContext.createGain();
      const miniGain = audioContext.createGain();
      const masterGain = audioContext.createGain();
      const limiter = audioContext.createDynamicsCompressor();
      karGain.gain.value = 0.78;
      miniGain.gain.value = 0.78;
      masterGain.gain.value = 0.82;
      limiter.threshold.value = -18;
      limiter.knee.value = 12;
      limiter.ratio.value = 4;
      limiter.attack.value = 0.004;
      limiter.release.value = 0.22;
      karGain.connect(masterGain);
      miniGain.connect(masterGain);
      masterGain.connect(limiter);
      limiter.connect(destination);
      const stream = new MediaStream([...canvasStream.getVideoTracks(), ...destination.stream.getAudioTracks()]);
      const mimeType = ['video/mp4;codecs="avc1.640028,mp4a.40.2"', "video/mp4"].find(type => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw new Error("This browser cannot record MP4/H.264 directly. Please use an up-to-date Chrome or Edge browser with MP4 recording support; no WebM file will be saved.");
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5_000_000, audioBitsPerSecond: 160_000 });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      const finished = new Promise<Blob>((resolve, reject) => {
        recorder.onerror = () => reject(new Error("Browser video recording failed."));
        recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || mimeType }));
      });

      await audioContext.resume();
      const startAt = audioContext.currentTime + 0.5;
      for (const scene of scenes) {
        const buffer = scene.speaker === "mini" ? miniBuffer : karBuffer;
        const source = audioContext.createBufferSource();
        source.buffer = buffer;
        source.connect(scene.speaker === "mini" ? miniGain : karGain);
        source.start(startAt + scene.start, scene.segment!.start, scene.segment!.end - scene.segment!.start + 0.04);
      }

      function frame(now: number) {
        const elapsed = Math.max(0, (now - startedAt) / 1000);
        // Hold the current scene through its transition gap. Do not fall back
        // to the final scene during every gap (that repeated the closing artwork).
        const scene = scenes.find((item, index) => {
          const next = scenes[index + 1];
          const visibleUntil = next ? next.start : item.start + item.duration;
          return elapsed >= item.start && elapsed < visibleUntil;
        }) || scenes[scenes.length - 1];
        const local = Math.min(scene.duration, Math.max(0, elapsed - scene.start));
        const scale = 1.015 + Math.min(0.035, local / Math.max(1, scene.duration) * 0.035);
        drawCover(ctx!, scene.image, width, height, scale);
        const fade = Math.min(1, local / 0.35, (scene.duration - local) / 0.35);
        // Founder format: cinematic artwork with restrained editorial text integrated into the scene.
        ctx!.fillStyle = "rgba(0,0,0,0.18)"; ctx!.fillRect(0, 0, width, height);
        ctx!.globalAlpha = Math.max(0, fade);
        ctx!.textAlign = "left";
        ctx!.shadowColor = "rgba(0,0,0,0.82)";
        ctx!.shadowBlur = 18;
        ctx!.shadowOffsetY = 3;
        ctx!.fillStyle = "#EAE4DB";
        ctx!.font = "bold 25px Arial";
        ctx!.fillText(scene.speaker === "mini" ? "MINI KAR" : "KAR", 96, 1120);
        if (scene.slide.on_image_text) {
          ctx!.font = "italic 31px Georgia";
          const statementLines = wrapText(ctx!, scene.slide.on_image_text, 760).slice(0, 2);
          statementLines.forEach((line, i) => ctx!.fillText(line, 96, 1180 + i * 42));
        }
        const activeWords = scene.segment!.words.filter(word => elapsed >= scene.start + word.start - scene.segment!.start);
        const visible = activeWords.slice(-8).map(word => word.text).join(" ");
        ctx!.font = "bold 48px Arial";
        const lines = wrapText(ctx!, visible, 760).slice(-3);
        lines.forEach((line, i) => ctx!.fillText(line, 96, 1320 + i * 62));
        ctx!.shadowBlur = 0;
        ctx!.shadowOffsetY = 0;
        ctx!.globalAlpha = 1;
        ctx!.fillStyle = "#EAE4DB"; ctx!.font = "bold 20px Arial"; ctx!.fillText("THOUGHTS OF CEE", 72, 100);
        if (elapsed < timeline) requestAnimationFrame(frame);
      }
      function wrapText(context: CanvasRenderingContext2D, text: string, maxWidth: number) {
        const parts = text.split(" "); const lines: string[] = []; let line = "";
        for (const part of parts) { const test = line ? line + " " + part : part; if (context.measureText(test).width > maxWidth && line) { lines.push(line); line = part; } else line = test; }
        if (line) lines.push(line); return lines;
      }

      const startedAt = performance.now();
      recorder.start(1000);
      requestAnimationFrame(frame);
      setProgress("Rendering the 9:16 private MP4 preview in your browser… Keep this tab open.");
      await new Promise(resolve => setTimeout(resolve, (timeline + 0.8) * 1000));
      recorder.stop();
      const blob = await finished;
      stream.getTracks().forEach(track => track.stop());
      await audioContext.close(); audioContext = null;
      if (!blob.type.toLowerCase().startsWith("video/mp4")) throw new Error(`The browser returned ${blob.type || "an unknown video format"} instead of MP4. The file was not uploaded.`);
      if (blob.size > 48 * 1024 * 1024) throw new Error("The MP4 preview exceeded the 48 MB private storage limit. Reduce the render bitrate before retrying.");
      setProgress("Saving the private video to the production vault…");
      const initResponse = await fetch("/api/studio/production/video-upload", { method: "POST" });
      const initText = await initResponse.text();
      let init: any;
      try { init = JSON.parse(initText); } catch { throw new Error(`Could not start private upload (HTTP ${initResponse.status}): ${initText.slice(0, 180)}`); }
      if (!initResponse.ok || !init?.token || !init?.path) throw new Error(init.error || "A secure private upload link could not be created.");
      setProgress("Uploading directly to private storage…");
      const supabase = createClient();
      const { error: uploadError } = await supabase.storage.from("studio-production").uploadToSignedUrl(init.path, init.token, blob, { contentType: "video/mp4", upsert: true });
      if (uploadError) throw new Error(`Private storage upload failed: ${uploadError.message}`);
      setProgress("Confirming private video and saving the production record…");
      const response = await fetch("/api/studio/production/video-upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ size_bytes: blob.size, format: "mp4" }) });
      const responseText = await response.text();
      let result: any;
      try { result = JSON.parse(responseText); } catch { throw new Error(`Could not confirm private upload (HTTP ${response.status}): ${responseText.slice(0, 180)}`); }
      if (!response.ok || !result?.video_url) throw new Error(result.error || "The private video could not be confirmed.");
      onReady({ previewUrl: result.video_url, downloadUrl: result.video_download_url });
      setProgress("Private MP4 preview saved. It has not been published.");
    } catch (cause) {
      if (audioContext) await audioContext.close().catch(() => {});
      setError(cause instanceof Error ? cause.message : "Video assembly failed.");
      setProgress("");
    } finally { setBusy(false); }
  }

  return <div className="mt-5">
    <button onClick={render} disabled={busy} className="bg-black px-5 py-4 text-[10px] font-bold uppercase tracking-[.14em] text-[#EAE4DB] disabled:opacity-50">
      {busy ? "Rendering private preview…" : "Render private video preview"}
    </button>
    {progress && <p className="mt-3 text-xs text-[#514941]" role="status">{progress}</p>}
    {error && <p className="mt-3 text-sm text-red-800" role="alert">{error}</p>}
    <p className="mt-3 text-[10px] leading-5 text-[#6B625A]">Founder hybrid cinematic/editorial format · 1080×1920 · 30 fps · private MP4 (H.264/AAC) preview · matched voice gain + peak control · no paid generation</p>
  </div>;
}
