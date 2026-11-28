"use client";

import { useState } from "react";

type Word = { text: string; start: number; end: number };
type Slide = { slide_number: number; dialogue: string; on_image_text: string; artwork_url: string | null; artwork_name: string };
type Character = { name: string; file_name: string; image_url: string | null };
type Characters = { kar: Character | null; mini_kar: Character | null };
type Props = {
  slides: Slide[];
  characters: Characters;
  karAudioUrl: string;
  miniAudioUrl: string | null;
  karWords: Word[];
  miniWords: Word[];
  onReady: (url: string) => void;
};

type Segment = { start: number; end: number; words: Word[] };

function tokens(value: string) {
  return value.toLowerCase().match(/[a-z0-9’']+/g) || [];
}

function findSegment(dialogue: string, words: Word[], cursor: number): Segment | null {
  const expected = tokens(dialogue.replace(/^Mini\s+Kar\s*:\s*/i, "").replace(/^Kar\s*:\s*/i, ""));
  if (!expected.length) return null;
  const actual = words.map(word => tokens(word.text)[0] || "");
  for (let start = cursor; start <= actual.length - expected.length; start++) {
    let matched = true;
    for (let i = 0; i < expected.length; i++) {
      if (actual[start + i] !== expected[i]) { matched = false; break; }
    }
    if (matched) {
      const selected = words.slice(start, start + expected.length);
      return { start: selected[0].start, end: selected[selected.length - 1].end, words: selected };
    }
  }
  return null;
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

export default function ProductionRenderer({ slides, characters, karAudioUrl, miniAudioUrl, karWords, miniWords, onReady }: Props) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  async function render() {
    if (busy) return;
    setBusy(true); setError(""); setProgress("Preparing approved scene artwork, character portraits and voice tracks…");
    let audioContext: AudioContext | null = null;
    try {
      if (!slides.length || slides.some(slide => !slide.artwork_url)) throw new Error("All seven approved artworks must be available before rendering.");
      if (!characters.kar?.image_url || !characters.mini_kar?.image_url) throw new Error("Both approved Kar and Mini Kar character references must be available before rendering.");
      if (!miniAudioUrl || !karAudioUrl || !karWords.length || !miniWords.length) throw new Error("Both private voice tracks and their word timings are required.");
      const images = await Promise.all(slides.map(slide => new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image(); image.crossOrigin = "anonymous";
        image.onload = () => resolve(image); image.onerror = () => reject(new Error("An approved artwork could not be loaded."));
        image.src = slide.artwork_url!;
      })));
      const [karPortrait, miniPortrait] = await Promise.all([characters.kar, characters.mini_kar].map(character => new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image(); image.crossOrigin = "anonymous";
        image.onload = () => resolve(image); image.onerror = () => reject(new Error(`${character?.name || "Character"} reference could not be loaded.`));
        image.src = character!.image_url!;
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
        const scene = { slide, image: images[index], characterImage: isMini ? miniPortrait : karPortrait, segment, speaker: isMini ? "mini" : "kar", start: timeline, duration };
        timeline += duration + (index === slides.length - 1 ? 0 : 1.35);
        return scene;
      });
      if (scenes.some(scene => !scene.segment)) throw new Error("The approved slide dialogue could not be matched to the word timings. No video was recorded.");

      const width = 1080, height = 1920, fps = 30;
      const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("Canvas rendering is unavailable in this browser.");
      const canvasStream = canvas.captureStream(fps);
      const destination = audioContext.createMediaStreamDestination();
      const stream = new MediaStream([...canvasStream.getVideoTracks(), ...destination.stream.getAudioTracks()]);
      const mimeType = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find(type => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw new Error("This browser does not support WebM video recording. Please use a current Chrome or Edge browser.");
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5_000_000, audioBitsPerSecond: 160_000 });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      const finished = new Promise<Blob>((resolve, reject) => {
        recorder.onerror = () => reject(new Error("Browser video recording failed."));
        recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
      });

      await audioContext.resume();
      const startAt = audioContext.currentTime + 0.5;
      for (const scene of scenes) {
        const buffer = scene.speaker === "mini" ? miniBuffer : karBuffer;
        const source = audioContext.createBufferSource();
        source.buffer = buffer;
        source.connect(destination);
        source.start(startAt + scene.start, scene.segment!.start, scene.segment!.end - scene.segment!.start + 0.04);
      }

      function frame(now: number) {
        const elapsed = Math.max(0, (now - startedAt) / 1000);
        const scene = scenes.find(item => elapsed >= item.start && elapsed < item.start + item.duration) || scenes[scenes.length - 1];
        const local = Math.min(scene.duration, Math.max(0, elapsed - scene.start));
        const scale = 1.015 + Math.min(0.035, local / Math.max(1, scene.duration) * 0.035);
        drawCover(ctx!, scene.image, width, height, scale);
        // Deliberate editorial character portrait panel: the speaking character is visible in every scene.
        const portraitW = 430, portraitH = 560, portraitX = 560, portraitY = 650;
        ctx!.save();
        ctx!.shadowColor = "rgba(0,0,0,0.35)"; ctx!.shadowBlur = 34; ctx!.shadowOffsetY = 14;
        ctx!.fillStyle = "#EAE4DB";
        ctx!.beginPath(); ctx!.roundRect(portraitX - 8, portraitY - 8, portraitW + 16, portraitH + 16, 22); ctx!.fill();
        ctx!.shadowColor = "transparent";
        ctx!.beginPath(); ctx!.roundRect(portraitX, portraitY, portraitW, portraitH, 16); ctx!.clip();
        drawCover(ctx!, scene.characterImage, portraitW, portraitH, 1);
        ctx!.restore();
        const fade = Math.min(1, local / 0.35, (scene.duration - local) / 0.35);
        ctx!.fillStyle = "rgba(0,0,0,0.28)"; ctx!.fillRect(0, 0, width, height);
        ctx!.fillStyle = "rgba(0,0,0,0.48)"; ctx!.fillRect(72, 1420, 936, 390);
        ctx!.textAlign = "left"; ctx!.fillStyle = "#EAE4DB"; ctx!.globalAlpha = Math.max(0, fade);
        ctx!.font = "bold 30px Arial"; ctx!.fillText(scene.speaker === "mini" ? "MINI KAR" : "KAR", 120, 1500);
        const activeWords = scene.segment!.words.filter(word => elapsed >= scene.start + word.start - scene.segment!.start);
        const visible = activeWords.slice(-7).map(word => word.text).join(" ");
        ctx!.font = "bold 48px Arial";
        const lines = wrapText(ctx!, visible, 840);
        lines.slice(-3).forEach((line, i) => ctx!.fillText(line, 120, 1600 + i * 62));
        if (scene.slide.on_image_text) {
          ctx!.globalAlpha = 0.9; ctx!.font = "italic 30px Georgia";
          ctx!.fillText(scene.slide.on_image_text.slice(0, 72), 120, 1740);
        }
        ctx!.globalAlpha = 1;
        ctx!.fillStyle = "#EAE4DB"; ctx!.font = "bold 22px Arial"; ctx!.fillText("THOUGHTS OF CEE", 72, 100);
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
      setProgress("Rendering the 9:16 private preview in your browser… Keep this tab open.");
      await new Promise(resolve => setTimeout(resolve, (timeline + 0.8) * 1000));
      recorder.stop();
      const blob = await finished;
      stream.getTracks().forEach(track => track.stop());
      await audioContext.close(); audioContext = null;
      if (blob.size > 48 * 1024 * 1024) throw new Error("The preview exceeded the private storage limit. Reduce the render bitrate before retrying.");
      setProgress("Saving the private video to the production vault…");
      const form = new FormData(); form.append("video", blob, "private-preview.webm");
      const response = await fetch("/api/studio/production/video-upload", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "The private video could not be saved.");
      onReady(result.video_url);
      setProgress("Private preview saved. It has not been published.");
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
    <p className="mt-3 text-[10px] leading-5 text-[#6B625A]">Browser-based rendering · 1080×1920 · 30 fps · WebM · no paid render service or new voice generation</p>
  </div>;
}
