"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Word = { text: string; start: number; end: number };
type Slide = {
  slide_number: number;
  dialogue: string;
  on_image_text: string;
  artwork_url: string | null;
  artwork_name: string;
  artwork_asset_id?: string | null;
};
type Review = {
  job_id: string;
  title: string;
  slides: Slide[];
  audio_url: string | null;
  words: Word[];
  voice_status: string;
  mini_kar_audio_url: string | null;
  mini_kar_words: Word[];
  mini_kar_voice?: { name?: string; status?: string } | null;
  video_url?: string | null;
  video_download_url?: string | null;
  video_mime_type?: string;
  video_versions?: Array<{ version?: number; title?: string; mime_type?: string; rendered_at?: string; storage_path?: string; signed_url?: string | null; editor_state?: any }>;
  editor_state?: any;
  founder_review_status?: string;
  founder_review_note?: string;
};
type Asset = { id: string; file_name: string; mime_type: string; signed_url: string | null; character_name?: string | null };
type SceneTextLayer = {
  id: string; text: string; x: number; y: number; width: number; rotation: number;
  fontFamily: string; fontSize: number; fontColor: string; fontWeight: "normal" | "bold";
  textAlign: "left" | "center" | "right"; opacity: number;
};
type SceneEdit = {
  slide_number: number; asset_id: string | null; screen_text: string; text_layers: SceneTextLayer[]; caption_text: string; duration_seconds: number;
  zoom: number; position_x: number; position_y: number; image_fit: "cover" | "contain"; show_speaker: boolean; show_caption: boolean;
  text_x: number; text_y: number; text_rotation: number; speaker_x: number; speaker_y: number;
};
type EditorState = {
  version: number; title: string; title_x: number; title_y: number; brand_x: number; brand_y: number; caption_x: number; caption_y: number;
  fontFamily: string; fontSize: number; fontWeight: "normal" | "bold";
  fontColor: string; textAlign: "left" | "center" | "right"; textPosition: "top" | "center" | "bottom";
  textAnimation: "none" | "fade" | "typewriter"; overlayOpacity: number; showBrand: boolean;
  showDialogueCaptions: boolean; karVolume: number; miniVolume: number; musicVolume: number;
  musicFadeIn: number; musicFadeOut: number;
  soundtrack: { storage_path: string; title: string; mime_type: string; rights_confirmed: boolean; signed_url?: string | null } | null;
  slides: SceneEdit[];
};
type Clip = { start: number; end: number; words: Word[] };
type TimelineScene = { slide: Slide; edit: SceneEdit; image: HTMLImageElement; clip: Clip | null; speaker: "kar" | "mini" | "none"; start: number; duration: number };
type CanvasLayer = "title" | "sceneText" | "speaker" | "brand" | "caption";
async function readApiResponse(response: Response, operation: string) {
  const raw = await response.text();
  let result: any;
  try { result = raw ? JSON.parse(raw) : {}; }
  catch {
    const detail = raw.replace(/\s+/g, " ").slice(0, 180);
    throw new Error(operation + " failed (HTTP " + response.status + "). " + (detail || "The server returned an unreadable response."));
  }
  if (!response.ok) throw new Error(result?.error || (operation + " failed (HTTP " + response.status + ")."));
  return result;
}


const FONT_OPTIONS = ["Arial", "Georgia", "Impact", "Courier New", "Trebuchet MS", "Times New Roman"];
const DEFAULTS = {
  fontFamily: "Arial", fontSize: 62, fontWeight: "bold" as const, fontColor: "#FFFFFF",
  textAlign: "center" as const, textPosition: "center" as const, textAnimation: "typewriter" as const,
  overlayOpacity: 0.32, showBrand: true, showDialogueCaptions: true,
  karVolume: 0.85, miniVolume: 0.85, musicVolume: 0.18, musicFadeIn: 1.2, musicFadeOut: 2,
};

function defaultState(review: Review): EditorState {
  const saved = review.editor_state || {};
  const baseSlides: SceneEdit[] = review.slides.map((slide) => {
    const previous = Array.isArray(saved.slides) ? saved.slides.find((item: any) => Number(item.slide_number) === slide.slide_number) : null;
    const legacyText = typeof previous?.screen_text === "string" ? previous.screen_text : slide.on_image_text;
    const textLayers: SceneTextLayer[] = Array.isArray(previous?.text_layers)
      ? previous.text_layers.slice(0, 30).map((layer: any, index: number) => ({
          id: typeof layer?.id === "string" ? layer.id : "scene-" + slide.slide_number + "-text-" + index,
          text: typeof layer?.text === "string" ? layer.text.slice(0, 500) : "",
          x: Number.isFinite(Number(layer?.x)) ? Math.max(0, Math.min(100, Number(layer.x))) : 50,
          y: Number.isFinite(Number(layer?.y)) ? Math.max(0, Math.min(100, Number(layer.y))) : 50,
          width: Number.isFinite(Number(layer?.width)) ? Math.max(20, Math.min(100, Number(layer.width))) : 82,
          rotation: Number.isFinite(Number(layer?.rotation)) ? Math.max(-45, Math.min(45, Number(layer.rotation))) : 0,
          fontFamily: FONT_OPTIONS.includes(layer?.fontFamily) ? layer.fontFamily : DEFAULTS.fontFamily,
          fontSize: Number.isFinite(Number(layer?.fontSize)) ? Math.max(16, Math.min(220, Number(layer.fontSize))) : DEFAULTS.fontSize,
          fontColor: /^#[0-9a-f]{6}$/i.test(layer?.fontColor || "") ? layer.fontColor : DEFAULTS.fontColor,
          fontWeight: layer?.fontWeight === "normal" ? "normal" : "bold",
          textAlign: ["left", "center", "right"].includes(layer?.textAlign) ? layer.textAlign : "center",
          opacity: Number.isFinite(Number(layer?.opacity)) ? Math.max(0.1, Math.min(1, Number(layer.opacity))) : 1,
        }))
      : (legacyText.trim() ? [{
          id: "scene-" + slide.slide_number + "-main", text: legacyText.slice(0, 500),
          x: Number(previous?.text_x ?? 50), y: Number(previous?.text_y ?? 50), width: 82,
          rotation: Number(previous?.text_rotation ?? 0), fontFamily: DEFAULTS.fontFamily,
          fontSize: DEFAULTS.fontSize, fontColor: DEFAULTS.fontColor, fontWeight: DEFAULTS.fontWeight,
          textAlign: DEFAULTS.textAlign, opacity: 1,
        }] : []);
    return {
      slide_number: slide.slide_number,
      asset_id: previous?.asset_id || slide.artwork_asset_id || null,
      screen_text: legacyText,
      text_layers: textLayers,
      caption_text: typeof previous?.caption_text === "string" ? previous.caption_text : slide.dialogue.replace(/^(Mini\s+Kar|Kar)\s*:\s*/i, ""),
      duration_seconds: Number(previous?.duration_seconds || 5),
      zoom: Number(previous?.zoom || 1.04),
      position_x: Number(previous?.position_x ?? 50),
      position_y: Number(previous?.position_y ?? 50),
      image_fit: previous?.image_fit === "contain" ? "contain" : "cover",
      show_speaker: previous?.show_speaker !== false,
      show_caption: previous?.show_caption !== false,
      text_x: Number(previous?.text_x ?? 50),
      text_y: Number(previous?.text_y ?? (saved.textPosition === "top" ? 25 : saved.textPosition === "bottom" ? 75 : 50)),
      text_rotation: Number(previous?.text_rotation ?? 0),
      speaker_x: Number(previous?.speaker_x ?? 18),
      speaker_y: Number(previous?.speaker_y ?? 88),
    };
  });
  const orderedSavedSlides = Array.isArray(saved.slides) && saved.slides.length
    ? saved.slides.map((item: any) => baseSlides.find((slide) => slide.slide_number === Number(item.slide_number))).filter((slide: SceneEdit | undefined): slide is SceneEdit => Boolean(slide))
    : baseSlides;
  return {
    version: 1,
    title: typeof saved.title === "string" ? saved.title : review.title,
    title_x: Number(saved.title_x ?? 50), title_y: Number(saved.title_y ?? 8),
    brand_x: Number(saved.brand_x ?? 50), brand_y: Number(saved.brand_y ?? 5),
    caption_x: Number(saved.caption_x ?? 50), caption_y: Number(saved.caption_y ?? 91),
    fontFamily: FONT_OPTIONS.includes(saved.fontFamily) ? saved.fontFamily : DEFAULTS.fontFamily,
    fontSize: Number(saved.fontSize || DEFAULTS.fontSize),
    fontWeight: saved.fontWeight === "normal" ? "normal" : "bold",
    fontColor: /^#[0-9a-f]{6}$/i.test(saved.fontColor || "") ? saved.fontColor : DEFAULTS.fontColor,
    textAlign: ["left", "center", "right"].includes(saved.textAlign) ? saved.textAlign : DEFAULTS.textAlign,
    textPosition: ["top", "center", "bottom"].includes(saved.textPosition) ? saved.textPosition : DEFAULTS.textPosition,
    textAnimation: ["none", "fade", "typewriter"].includes(saved.textAnimation) ? saved.textAnimation : DEFAULTS.textAnimation,
    overlayOpacity: Number(saved.overlayOpacity ?? DEFAULTS.overlayOpacity),
    showBrand: saved.showBrand !== false,
    showDialogueCaptions: saved.showDialogueCaptions !== false,
    karVolume: Number(saved.karVolume ?? DEFAULTS.karVolume),
    miniVolume: Number(saved.miniVolume ?? DEFAULTS.miniVolume),
    musicVolume: Number(saved.musicVolume ?? DEFAULTS.musicVolume),
    musicFadeIn: Number(saved.musicFadeIn ?? DEFAULTS.musicFadeIn),
    musicFadeOut: Number(saved.musicFadeOut ?? DEFAULTS.musicFadeOut),
    soundtrack: saved.soundtrack?.storage_path ? saved.soundtrack : null,
    slides: orderedSavedSlides,

  };
}

function tokens(value: string) {
  return (value.toLowerCase().replace(/[’‘]/g, "'").match(/[a-z0-9]+(?:'[a-z0-9]+)?/g) || []).map((token) => token.replace(/'/g, ""));
}
function editDistance(a: string[], b: string[]) {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    previous = current;
  }
  return previous[b.length];
}
function findClip(dialogue: string, words: Word[], cursor: number): Clip | null {
  const expected = tokens(dialogue.replace(/^Mini\s+Kar\s*:\s*/i, "").replace(/^Kar\s*:\s*/i, ""));
  if (!expected.length) return null;
  const actual = words.map((word) => tokens(word.text)[0] || "");
  let best: { start: number; end: number; score: number } | null = null;
  const tolerance = Math.max(2, Math.ceil(expected.length * 0.12));
  for (let start = cursor; start < actual.length; start++) {
    for (let length = Math.max(1, expected.length - tolerance); length <= expected.length + tolerance && start + length <= actual.length; length++) {
      const candidate = actual.slice(start, start + length);
      const score = 1 - editDistance(expected, candidate) / Math.max(expected.length, candidate.length);
      if (!best || score > best.score) best = { start, end: start + length, score };
      if (score === 1) break;
    }
    if (best?.score === 1) break;
  }
  if (!best || best.score < 0.78) return null;
  const selected = words.slice(best.start, best.end);
  return selected.length ? { start: selected[0].start, end: selected[selected.length - 1].end, words: selected } : null;
}
function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("An approved image could not be loaded. Refresh the preview and try again."));
    image.src = src;
  });
}
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? line + " " + word : word;
    if (ctx.measureText(next).width > maxWidth && line) { lines.push(line); line = word; }
    else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
function drawSceneImage(ctx: CanvasRenderingContext2D, image: HTMLImageElement, edit: SceneEdit, width: number, height: number) {
  const scaleBase = edit.image_fit === "contain" ? Math.min(width / image.width, height / image.height) : Math.max(width / image.width, height / image.height);
  const scale = scaleBase * edit.zoom;
  const drawWidth = image.width * scale, drawHeight = image.height * scale;
  const extraX = width - drawWidth, extraY = height - drawHeight;
  const x = extraX * (edit.position_x / 100), y = extraY * (edit.position_y / 100);
  ctx.fillStyle = "#171411";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, x, y, drawWidth, drawHeight);
}

export default function ProductionTimelineEditor({ review }: { review: Review }) {
  const initial = useMemo(() => defaultState(review), [review]);
  const [settings, setSettings] = useState<EditorState>(initial);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [selected, setSelected] = useState(0);
  const [panel, setPanel] = useState<"scene" | "type" | "sound">("scene");
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState(0);
  const [rightsConfirmed, setRightsConfirmed] = useState(Boolean(initial.soundtrack?.rights_confirmed));
  const [musicUploading, setMusicUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(review.video_url || null);
  const [reviewStatus, setReviewStatus] = useState(review.founder_review_status || "awaiting_review");
  const [reviewNote, setReviewNote] = useState(review.founder_review_note || "");
  const [revisionInstructions, setRevisionInstructions] = useState("");
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [previewingVersion, setPreviewingVersion] = useState<number | null>(null);
  const [selectedLayer, setSelectedLayer] = useState<CanvasLayer>("sceneText");
  const [editingLayer, setEditingLayer] = useState<CanvasLayer | null>(null);
  const [selectedTextLayerId, setSelectedTextLayerId] = useState<string | null>(null);
  const [editingTextLayerId, setEditingTextLayerId] = useState<string | null>(null);
  const dragRef = useRef<{ layer: CanvasLayer; pointerId: number; textId?: string } | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const orderedSlides = useMemo(() => settings.slides.map((edit) => review.slides.find((slide) => slide.slide_number === edit.slide_number)).filter((slide): slide is Slide => Boolean(slide)), [settings.slides, review.slides]);
  const selectedSlide = orderedSlides[selected] ?? review.slides[0]!;
  const selectedEdit = settings.slides[selected] ?? settings.slides[0]!;

  useEffect(() => {
    let active = true;
    fetch("/api/studio/publishing/assets", { cache: "no-store" }).then((response) => response.json())
      .then((data) => { if (active) setAssets(Array.isArray(data.assets) ? data.assets : []); })
      .catch(() => { if (active) setAssets([]); });
    return () => { active = false; };
  }, []);

  const updateGlobal = (patch: Partial<EditorState>) => setSettings((current) => ({ ...current, ...patch }));
  const updateScene = (index: number, patch: Partial<SceneEdit>) => setSettings((current) => ({
    ...current, slides: current.slides.map((scene, i) => i === index ? { ...scene, ...patch } : scene),
  }));
  const updateTextLayer = (id: string, patch: Partial<SceneTextLayer>) => setSettings((current) => ({
    ...current,
    slides: current.slides.map((scene, i) => {
      if (i !== selected) return scene;
      const nextLayers = scene.text_layers.map((layer) => layer.id === id ? { ...layer, ...patch } : layer);
      return { ...scene, text_layers: nextLayers, screen_text: nextLayers[0]?.text || "" };
    }),
  }));
  function addTextLayer() {
    if (selectedEdit.text_layers.length >= 30) { setError("A scene can contain up to 30 text boxes."); return; }
    const layer: SceneTextLayer = {
      id: crypto.randomUUID(), text: "Write your note here.", x: 50, y: 50,
      width: 84, rotation: 0, fontFamily: settings.fontFamily, fontSize: settings.fontSize,
      fontColor: settings.fontColor, fontWeight: settings.fontWeight, textAlign: settings.textAlign, opacity: 1,
    };
    updateScene(selected, { text_layers: [...selectedEdit.text_layers, layer], screen_text: selectedEdit.text_layers[0]?.text || layer.text });
    setSelectedTextLayerId(layer.id); setSelectedLayer("sceneText"); setEditingTextLayerId(layer.id); setEditingLayer(null); setPanel("type");
  }
  function duplicateTextLayer() {
    const source = selectedEdit.text_layers.find((layer) => layer.id === selectedTextLayerId);
    if (!source || selectedEdit.text_layers.length >= 30) return;
    const copy: SceneTextLayer = { ...source, id: crypto.randomUUID(), x: Math.min(92, source.x + 5), y: Math.min(92, source.y + 5) };
    updateScene(selected, { text_layers: [...selectedEdit.text_layers, copy] });
    setSelectedTextLayerId(copy.id); setEditingTextLayerId(null);
  }
  function deleteTextLayer() {
    if (!selectedTextLayerId) return;
    const next = selectedEdit.text_layers.filter((layer) => layer.id !== selectedTextLayerId);
    updateScene(selected, { text_layers: next, screen_text: next[0]?.text || "" });
    setSelectedTextLayerId(next[0]?.id || null); setEditingTextLayerId(null);
  }
  function beginCanvasDrag(event: React.PointerEvent<HTMLElement>, layer: CanvasLayer, textId?: string) {
    if (busy || editingLayer) return;
    event.preventDefault();
    event.stopPropagation();
    setSelectedLayer(layer);
    dragRef.current = { layer, pointerId: event.pointerId, textId };
    if (textId) setSelectedTextLayerId(textId);
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function moveCanvasLayer(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    const bounds = previewRef.current?.getBoundingClientRect();
    if (!drag || drag.pointerId !== event.pointerId || !bounds || !bounds.width || !bounds.height) return;
    const x = Math.max(3, Math.min(97, ((event.clientX - bounds.left) / bounds.width) * 100));
    const y = Math.max(3, Math.min(97, ((event.clientY - bounds.top) / bounds.height) * 100));
    if (drag.layer === "sceneText" && drag.textId) updateTextLayer(drag.textId, { x, y });
    else if (drag.layer === "speaker") updateScene(selected, { speaker_x: x, speaker_y: y });
    else if (drag.layer === "title") updateGlobal({ title_x: x, title_y: y });
    else if (drag.layer === "brand") updateGlobal({ brand_x: x, brand_y: y });
    else updateGlobal({ caption_x: x, caption_y: y });
  }
  function endCanvasDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
  }
  const resetCanvasLayout = () => {
    updateGlobal({ title_x: 50, title_y: 8, brand_x: 50, brand_y: 5, caption_x: 50, caption_y: 91 });
    updateScene(selected, { text_x: 50, text_y: settings.textPosition === "top" ? 25 : settings.textPosition === "bottom" ? 75 : 50, text_rotation: 0, speaker_x: 18, speaker_y: 88 });
    setSelectedLayer("sceneText");
  };
  const imageFor = (index: number) => {
    const edit = settings.slides[index];
    const sourceSlide = review.slides.find((slide) => slide.slide_number === edit?.slide_number);
    if (edit?.asset_id) {
      const selectedAsset = assets.find((asset) => asset.id === edit.asset_id);
      if (selectedAsset?.signed_url) return selectedAsset.signed_url;
    }
    return sourceSlide?.artwork_url || null;
  };
  const moveScene = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= settings.slides.length) return;
    setSettings((current) => {
      const next = [...current.slides];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return { ...current, slides: next };
    });
    setSelected(target);
  };

  async function saveDraft() {
    setSaving(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/studio/production/review", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ job_id: review.job_id, editor_state: settings }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Editor settings could not be saved.");
      setMessage("Your edit is saved privately. The original storyboard and source media remain unchanged.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Editor settings could not be saved."); }
    finally { setSaving(false); }
  }

  async function submitFounderDecision(action: "approve_final" | "request_revision") {
    if (decisionBusy || !review.video_url) return;
    if (action === "request_revision" && !revisionInstructions.trim()) {
      setError("Add revision instructions before requesting changes.");
      return;
    }
    setDecisionBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/studio/production/founder-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job_id: review.job_id,
          action,
          note: action === "request_revision" ? revisionInstructions.trim() : "",
        }),
      });
      const result = await readApiResponse(response, action === "approve_final" ? "Approving the private video" : "Requesting revisions");
      setReviewStatus(result.status);
      setReviewNote(action === "request_revision" ? revisionInstructions.trim() : "");
      setMessage(result.message || (action === "approve_final" ? "Approved privately." : "Revision requested."));
      if (action === "request_revision") setRevisionInstructions("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The Founder decision could not be saved.");
    } finally {
      setDecisionBusy(false);
    }
  }

  function loadSavedVersionForEditing(version: NonNullable<Review["video_versions"]>[number]) {
    if (!version.editor_state || !Array.isArray(version.editor_state.slides)) {
      setError("This older render has no saved editable layout. You can preview it, but its original text and layout settings cannot be restored automatically.");
      return;
    }
    setSettings(defaultState({ ...review, editor_state: version.editor_state }));
    setPreviewUrl(version.signed_url || review.video_url || null);
    setPreviewingVersion(Number(version.version || 0) || null);
    setSelected(0);
    setPanel("scene");
    setSelectedTextLayerId(null);
    setEditingTextLayerId(null);
    setSelectedLayer("sceneText");
    setEditingLayer(null);
    setError("");
    setMessage("Loaded the saved edit settings from version " + String(version.version || "earlier") + ". Your original render is preserved. Save the edit, then render a new private version to create an updated cut.");
  }

  async function uploadSoundtrack(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!rightsConfirmed) { setError("Please confirm that you own or have permission to use this soundtrack."); event.target.value = ""; return; }
    setMusicUploading(true); setError(""); setMessage("");
    try {
      const form = new FormData();
      form.append("audio", file); form.append("job_id", review.job_id); form.append("rights_confirmed", "true");
      const response = await fetch("/api/studio/production/soundtrack", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok || !result.soundtrack) throw new Error(result.error || "Soundtrack upload failed.");
      updateGlobal({ soundtrack: result.soundtrack });
      setMessage("Soundtrack uploaded to your private production vault.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Soundtrack upload failed."); }
    finally { setMusicUploading(false); event.target.value = ""; }
  }

  async function render() {
    if (busy) return;
    setBusy(true); setError(""); setMessage(""); setProgress(0);
    let audioContext: AudioContext | null = null;
    let stream: MediaStream | null = null;
    let recorder: MediaRecorder | null = null;
    let interval: number | null = null;

    try {
      if (!orderedSlides.length || orderedSlides.some((slide, index) => !imageFor(index))) throw new Error("Every scene needs an approved image before rendering.");
      const hasMiniDialogue = orderedSlides.some((slide) => /^Mini\s+Kar\s*:/i.test(slide.dialogue));
      if (review.voice_status !== "rendered_private" || !review.audio_url || !review.words?.length) throw new Error("Kar's private voice track and timing data are not ready.");
      if (hasMiniDialogue && (!review.mini_kar_audio_url || review.mini_kar_voice?.status !== "rendered_private" || !review.mini_kar_words?.length)) {
        throw new Error("This production includes Mini Kar dialogue. Her Jessica voice track and word timings must be rendered privately before the two-character film can be assembled.");
      }
      const images = await Promise.all(orderedSlides.map((_, index) => loadImage(imageFor(index)!)));
      const [karResponse, miniResponse, musicResponse] = await Promise.all([
        fetch(review.audio_url),
        hasMiniDialogue && review.mini_kar_audio_url ? fetch(review.mini_kar_audio_url) : Promise.resolve(null),
        settings.soundtrack?.signed_url ? fetch(settings.soundtrack.signed_url) : Promise.resolve(null),
      ]);
      if (!karResponse.ok || (miniResponse && !miniResponse.ok) || (musicResponse && !musicResponse.ok)) throw new Error("A private audio track could not be downloaded for the render.");
      const karBufferBytes = await karResponse.arrayBuffer();
      const miniBufferBytes = miniResponse ? await miniResponse.arrayBuffer() : null;
      const musicBufferBytes = musicResponse ? await musicResponse.arrayBuffer() : null;
      audioContext = new AudioContext();
      const karBuffer = await audioContext.decodeAudioData(karBufferBytes);
      const miniBuffer = miniBufferBytes ? await audioContext.decodeAudioData(miniBufferBytes) : null;
      const musicBuffer = musicBufferBytes ? await audioContext.decodeAudioData(musicBufferBytes) : null;

      let karCursor = 0, miniCursor = 0, timeline = 0;
      const hasMiniVoiceTrack = Boolean(review.mini_kar_audio_url && review.mini_kar_voice?.status === "rendered_private");
      const clipsBySlide = new Map<number, { clip: Clip | null; speaker: "kar" | "mini" | "none" }>();
      for (const slide of review.slides) {
        const isMini = /^Mini\s+Kar\s*:/i.test(slide.dialogue);
        const isKar = /^Kar\s*:/i.test(slide.dialogue);
        const hasDialogue = Boolean(slide.dialogue.trim());
        if (hasDialogue && !isMini && !isKar && hasMiniVoiceTrack) {
          throw new Error("Scene " + slide.slide_number + " must be labelled Kar: or Mini Kar: because this production has both character voice tracks.");
        }
        // A single-track production has one unambiguous speaker: Kar. Do not alter the approved dialogue text.
        const speaker: "kar" | "mini" | "none" = isMini ? "mini" : isKar || (hasDialogue && !hasMiniVoiceTrack) ? "kar" : "none";
        const words = speaker === "mini" ? review.mini_kar_words : review.words;
        const clip = speaker === "none" ? null : findClip(slide.dialogue, words || [], speaker === "mini" ? miniCursor : karCursor);
        if (clip && speaker === "mini") miniCursor += clip.words.length;
        if (clip && speaker === "kar") karCursor += clip.words.length;
        if (speaker !== "none" && !clip) throw new Error("Could not match the private narration to Scene " + slide.slide_number + ". The spoken source text and approved script need to be checked before rendering.");
        clipsBySlide.set(slide.slide_number, { clip, speaker });
      }
      const scenes: TimelineScene[] = settings.slides.map((edit, index) => {
        const slide = review.slides.find((item) => item.slide_number === edit.slide_number);
        if (!slide) throw new Error("A scene in the edit no longer exists in the approved storyboard.");
        const aligned = clipsBySlide.get(slide.slide_number)!;
        const { clip, speaker } = aligned;
        const spokenDuration = clip ? clip.end - clip.start : 0;
        const duration = Math.max(Number(edit.duration_seconds || 5), spokenDuration + 0.25);
        const scene: TimelineScene = { slide, edit, image: images[index], clip, speaker, start: timeline, duration };
        timeline += duration + (index === settings.slides.length - 1 ? 0 : 0.18);
        return scene;
      });
      const totalDuration = timeline;
      if (!Number.isFinite(totalDuration) || totalDuration < 1 || totalDuration > 360) throw new Error("The assembled video must be between 1 second and 6 minutes.");
      const canvas = canvasRef.current;
      if (!canvas) throw new Error("The video canvas is not available.");
      const width = 1080, height = 1920, fps = 30;
      canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas rendering is unavailable in this browser.");
      const canvasStream = canvas.captureStream(fps);
      const destination = audioContext.createMediaStreamDestination();
      const karGain = audioContext.createGain();
      const miniGain = audioContext.createGain();
      const master = audioContext.createGain();
      const compressor = audioContext.createDynamicsCompressor();
      karGain.gain.value = settings.karVolume;
      miniGain.gain.value = settings.miniVolume;
      master.gain.value = 0.92;
      compressor.threshold.value = -18;
      compressor.knee.value = 10;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.24;
      karGain.connect(master); miniGain.connect(master); master.connect(compressor); compressor.connect(destination);

      const startAt = audioContext.currentTime + 0.45;
      for (const scene of scenes) {
        if (!scene.clip || scene.speaker === "none") continue;
        const source = audioContext.createBufferSource();
        source.buffer = scene.speaker === "mini" ? miniBuffer! : karBuffer;
        source.connect(scene.speaker === "mini" ? miniGain : karGain);
        const clipDuration = Math.min(source.buffer.duration - scene.clip.start, scene.clip.end - scene.clip.start + 0.04);
        source.start(startAt + scene.start, scene.clip.start, Math.max(0.05, clipDuration));
      }
      if (musicBuffer) {
        const musicSource = audioContext.createBufferSource();
        const musicGain = audioContext.createGain();
        musicSource.buffer = musicBuffer;
        musicSource.loop = true;
        musicGain.gain.setValueAtTime(0, startAt);
        musicGain.gain.linearRampToValueAtTime(settings.musicVolume, startAt + Math.max(0.05, settings.musicFadeIn));
        const fadeIn = Math.min(settings.musicFadeIn, totalDuration / 2);
        const fadeOut = Math.min(settings.musicFadeOut, totalDuration / 2);
        const fadeAt = Math.max(startAt + fadeIn, startAt + totalDuration - fadeOut);
        musicGain.gain.setValueAtTime(settings.musicVolume, fadeAt);
        musicGain.gain.linearRampToValueAtTime(0, startAt + totalDuration);
        musicSource.connect(musicGain); musicGain.connect(compressor);
        musicSource.start(startAt); musicSource.stop(startAt + totalDuration + 0.05);
      }

      const mediaStream = new MediaStream([...canvasStream.getVideoTracks(), ...destination.stream.getAudioTracks()]);
      stream = mediaStream;
      const mimeType = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((type) => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw new Error("This browser cannot record the WebM format accepted by the private production vault. Please use the latest Chrome or Edge.");
      const chunks: BlobPart[] = [];
      recorder = new MediaRecorder(mediaStream, { mimeType, videoBitsPerSecond: 2800000, audioBitsPerSecond: 160000 });
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      const finished = new Promise<Blob>((resolve, reject) => {
        recorder!.onerror = () => reject(new Error("Browser video rendering failed."));
        recorder!.onstop = () => resolve(new Blob(chunks, { type: recorder!.mimeType || mimeType }));
      });
      await audioContext.resume();
      const started = performance.now();
      function drawFrame() {
        const elapsed = Math.max(0, (performance.now() - started) / 1000);
        let activeIndex = scenes.findIndex((scene) => elapsed >= scene.start && elapsed < scene.start + scene.duration);
        if (activeIndex < 0) {
          const nextIndex = scenes.findIndex((scene) => elapsed < scene.start);
          activeIndex = nextIndex > 0 ? nextIndex - 1 : scenes.length - 1;
        }
        const scene = scenes[activeIndex];
        const local = Math.min(scene.duration, Math.max(0, elapsed - scene.start));
        drawSceneImage(ctx!, scene.image, scene.edit, width, height);

        if (settings.overlayOpacity > 0) {
          const gradient = ctx!.createLinearGradient(0, 0, 0, height);
          gradient.addColorStop(0, "rgba(0,0,0," + (settings.overlayOpacity * 0.45) + ")");
          gradient.addColorStop(0.5, "rgba(0,0,0," + (settings.overlayOpacity * 0.15) + ")");
          gradient.addColorStop(1, "rgba(0,0,0," + settings.overlayOpacity + ")");
          ctx!.fillStyle = gradient; ctx!.fillRect(0, 0, width, height);
        }
        ctx!.shadowColor = "rgba(0,0,0,.65)"; ctx!.shadowBlur = 18; ctx!.shadowOffsetY = 3;
        if (settings.title.trim()) {
          ctx!.textAlign = "center"; ctx!.fillStyle = settings.fontColor;
          ctx!.font = settings.fontWeight + " " + Math.max(24, Math.round(settings.fontSize * 0.56)) + "px " + settings.fontFamily;
          ctx!.fillText(settings.title.toUpperCase().slice(0, 54), settings.title_x / 100 * width, settings.title_y / 100 * height);
        }
        for (const textLayer of scene.edit.text_layers || []) {
          let layerText = textLayer.text || "";
          if (settings.textAnimation === "typewriter") {
            const revealDuration = Math.min(scene.duration * 0.72, Math.max(0.8, layerText.length * 0.038));
            layerText = layerText.slice(0, Math.floor(layerText.length * Math.min(1, local / revealDuration)));
          }
          const maxWidth = width * (textLayer.width / 100);
          const lines = wrapText(ctx!, layerText, maxWidth).slice(0, 12);
          const lineHeight = textLayer.fontSize * 1.18;
          const blockHeight = lines.length * lineHeight;
          ctx!.save();
          ctx!.translate(textLayer.x / 100 * width, textLayer.y / 100 * height);
          ctx!.rotate((textLayer.rotation || 0) * Math.PI / 180);
          ctx!.textAlign = textLayer.textAlign;
          ctx!.textBaseline = "middle";
          ctx!.fillStyle = textLayer.fontColor;
          ctx!.globalAlpha = textLayer.opacity;
          ctx!.font = textLayer.fontWeight + " " + textLayer.fontSize + "px " + textLayer.fontFamily;
          if (settings.textAnimation === "fade") ctx!.globalAlpha *= Math.min(1, local / 0.65);
          lines.forEach((line, index) => ctx!.fillText(line, 0, -blockHeight / 2 + (index + 0.5) * lineHeight, maxWidth));
          ctx!.restore();
        }

        if (scene.edit.show_speaker && scene.speaker !== "none") {
          ctx!.textAlign = "center"; ctx!.font = "bold 26px Arial";
          ctx!.fillStyle = "#EAE4DB";
          ctx!.fillText(scene.speaker === "mini" ? "MINI KAR" : "KAR", scene.edit.speaker_x / 100 * width, scene.edit.speaker_y / 100 * height);
        }
        if (settings.showDialogueCaptions && scene.edit.show_caption && scene.clip) {
          const visibleWords = scene.clip.words.filter((word) => elapsed >= scene.start + (word.start - scene.clip!.start)).slice(-7);
          const originalCaption = scene.slide.dialogue.replace(/^(Mini\s+Kar|Kar)\s*:\s*/i, "");
          const editedCaption = scene.edit.caption_text.trim();
          const caption = editedCaption && editedCaption !== originalCaption
            ? editedCaption.slice(0, Math.floor(editedCaption.length * Math.min(1, local / Math.max(0.8, scene.duration * 0.75))))
            : visibleWords.map((word) => word.text).join(" ");
          ctx!.font = "bold 36px " + settings.fontFamily;
          ctx!.textAlign = "center"; ctx!.fillStyle = settings.fontColor;
          const captionLines = wrapText(ctx!, caption, 860).slice(-2);
          captionLines.forEach((line, i) => ctx!.fillText(line, settings.caption_x / 100 * width, settings.caption_y / 100 * height + i * 42));
        }
        if (settings.showBrand) {
          ctx!.textAlign = "center"; ctx!.font = "bold 20px Arial"; ctx!.fillStyle = "#EAE4DB";
          ctx!.fillText("THOUGHTS OF CEE", settings.brand_x / 100 * width, settings.brand_y / 100 * height);
        }
        ctx!.shadowBlur = 0; ctx!.shadowOffsetY = 0;
      }

      recorder.start(1000);
      let lastProgress = -1;
      interval = window.setInterval(() => {
        drawFrame();
        const elapsed = Math.max(0, (performance.now() - started) / 1000);
        const percent = Math.min(99, Math.floor(elapsed / totalDuration * 100));
        if (percent !== lastProgress) { lastProgress = percent; setProgress(percent); }
        if (elapsed >= totalDuration) {
          if (interval !== null) window.clearInterval(interval);
          interval = null;
          recorder?.stop();
        }
      }, 1000 / fps);
      drawFrame();
      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error("Rendering took too long. Keep the editor tab open and try again.")), (totalDuration + 30) * 1000);
        finished.then(() => { window.clearTimeout(timeout); resolve(); }).catch((cause) => { window.clearTimeout(timeout); reject(cause); });
      });
      const blob = await finished;
      if (!blob.type.toLowerCase().startsWith("video/webm")) throw new Error("The browser did not return a WebM file accepted by the private production vault.");
      if (blob.size > 45 * 1024 * 1024) throw new Error("This render is larger than the current private vault upload limit. Reduce scene duration or use a lower-complexity soundtrack.");
      setProgress(100);
      setMessage("Saving a new private version. Your previous video will be retained.");
      const draftResponse = await fetch("/api/studio/production/review", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ job_id: review.job_id, editor_state: settings }),
      });
      await readApiResponse(draftResponse, "Saving your editor settings");

      // Do not proxy rendered video through a Vercel function; request bodies are much smaller than media files.
      // Create a one-use upload token, send the binary directly to private Supabase Storage, then finalize the manifest.
      const uploadMimeType = blob.type.toLowerCase().split(";")[0] || "video/webm";
      const prepareResponse = await fetch("/api/studio/production/video-save", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "prepare", job_id: review.job_id, mime_type: uploadMimeType, size_bytes: blob.size }),
      });
      const prepared = await readApiResponse(prepareResponse, "Preparing the private video upload");
      if (!prepared.path || !prepared.token) throw new Error("The secure upload link was incomplete.");

      const supabase = createClient();
      const { error: uploadError } = await supabase.storage.from("studio-production")
        .uploadToSignedUrl(prepared.path, prepared.token, blob, { contentType: uploadMimeType, upsert: false });
      if (uploadError) throw new Error("The private storage upload failed: " + uploadError.message);

      setMessage("Video uploaded privately. Finalizing your new version…");
      const completeResponse = await fetch("/api/studio/production/video-save", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "complete", job_id: review.job_id, path: prepared.path,
          mime_type: uploadMimeType, size_bytes: blob.size, title: settings.title || review.title,
        }),
      });
      const saved = await readApiResponse(completeResponse, "Finalizing your private video");
      if (!saved.video_url) throw new Error(saved.error || "The private video was saved, but its preview link is unavailable.");
      setPreviewUrl(saved.video_url);
      setPreviewingVersion(null);
      setReviewStatus("awaiting_review");
      setReviewNote("");
      setMessage("Private version " + String(saved.video_version || "") + " saved. It is waiting for your Founder review and has not been published.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Video render failed.");
    } finally {
      if (interval !== null) window.clearInterval(interval);
      stream?.getTracks().forEach((track) => track.stop());
      recorder?.state === "recording" && recorder.stop();
      if (audioContext) await audioContext.close().catch(() => {});

      setBusy(false);
    }
  }

  if (!review.slides.length) return <p className="rounded-xl border p-5 text-sm">No scenes are available in this production.</p>;
  const selectedAssetId = selectedEdit?.asset_id || "";
  const hasMiniVoiceTrack = Boolean(review.mini_kar_audio_url && review.mini_kar_voice?.status === "rendered_private");
  const speaker = /^Mini\s+Kar\s*:/i.test(selectedSlide?.dialogue || "") ? "Mini Kar" : /^Kar\s*:/i.test(selectedSlide?.dialogue || "") || (Boolean(selectedSlide?.dialogue.trim()) && !hasMiniVoiceTrack) ? "Kar" : selectedSlide?.dialogue.trim() ? "Needs voice label" : "No dialogue";
  const imageUrl = imageFor(selected);
  const selectedTextLayer = selectedEdit?.text_layers?.find((layer) => layer.id === selectedTextLayerId) || null;

  return <main className="space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#D8CEC2] bg-white p-4">
      <div><p className="text-[10px] font-bold uppercase tracking-[.17em] text-[#765D4B]">NON-DESTRUCTIVE EDITOR · PRIVATE PROJECT</p><h2 className="mt-1 text-2xl font-black">Video Editor</h2><p className="mt-1 text-xs text-[#75685D]">Edit scenes, photos, typography, timing and the two character voices. Source assets remain untouched.</p></div>
      <div className="flex gap-2"><button onClick={() => void saveDraft()} disabled={saving || busy} className="rounded-full border border-[#BFB3A6] px-4 py-2 text-xs font-bold disabled:opacity-40">{saving ? "Saving…" : "Save edit"}</button><button onClick={() => void render()} disabled={busy || saving} className="rounded-full bg-black px-4 py-2 text-xs font-bold text-white disabled:opacity-40">{busy ? "Rendering…" : "Render new version"}</button></div>
    </header>

    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
    {message && <p role="status" className="rounded-xl border border-[#D8CEC2] bg-[#F5F0E9] p-3 text-sm text-[#514941]">{message}</p>}
    {busy && <div className="rounded-xl border border-[#D8CEC2] bg-white p-4"><div className="h-2 overflow-hidden rounded-full bg-[#EAE4DB]"><div className="h-full bg-black transition-all" style={{ width: progress + "%" }} /></div><p className="mt-2 text-xs text-[#75685D]">Rendering and saving privately · {progress}% · keep this tab open</p></div>}

    {review.video_url && <section className="rounded-xl border border-[#D8CEC2] bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Founder review · private approval</p>
          <h3 className="mt-1 text-lg font-bold">{reviewStatus === "approved_private" ? "Approved privately" : reviewStatus === "revision_requested" ? "Revision requested" : "Ready for your decision"}</h3>
          <p className="mt-1 text-xs text-[#75685D]">Approval records your decision only. This video remains private and is not published.</p>
        </div>
        <span className={"rounded-full px-3 py-2 text-[10px] font-bold " + (reviewStatus === "approved_private" ? "bg-[#E5EEE4] text-[#2F5D38]" : "bg-[#F5F0E9] text-[#765D4B]")}>{reviewStatus.replace(/_/g, " ").toUpperCase()}</span>
      </div>
      {reviewNote && <p className="mt-3 rounded-lg bg-[#F5F0E9] p-3 text-xs leading-5">Latest Founder note: {reviewNote}</p>}
      {previewingVersion !== null && <p className="mt-3 rounded-lg bg-[#FFF6E8] p-3 text-xs text-[#75511F]">You are previewing an earlier saved version. Approval below always applies to the latest saved render, not this comparison preview.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => void submitFounderDecision("approve_final")} disabled={decisionBusy || reviewStatus === "approved_private"} className="rounded-full bg-black px-4 py-2.5 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">{decisionBusy ? "Saving decision…" : reviewStatus === "approved_private" ? "Approved privately ✓" : "Approve final (keep private)"}</button>
      </div>
      <div className="mt-4 border-t border-[#E5DDD4] pt-4">
        <label className="block text-xs font-semibold">Request changes instead
          <textarea value={revisionInstructions} onChange={(event) => setRevisionInstructions(event.target.value)} rows={2} maxLength={4000} placeholder="Write what you want corrected…" className="mt-2 w-full rounded-lg border border-[#D8CEC2] p-3 text-sm"/>
        </label>
        <button type="button" onClick={() => void submitFounderDecision("request_revision")} disabled={decisionBusy || !revisionInstructions.trim()} className="mt-2 rounded-full border border-[#BFB3A6] px-4 py-2.5 text-xs font-bold disabled:opacity-40">Request revision</button>
      </div>
    </section>}

    <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
      <div className="space-y-3">
        <div className="flex items-center justify-between"><h3 className="text-sm font-bold uppercase tracking-wider">Canvas preview · 9:16</h3><span className="text-[10px] text-[#75685D]">Scene {selected + 1} of {review.slides.length}</span></div>
        <div ref={previewRef} onPointerMove={moveCanvasLayer} onPointerUp={endCanvasDrag} onPointerCancel={endCanvasDrag} className="relative mx-auto w-full max-w-[330px] overflow-hidden rounded-xl border border-[#CFC4B7] bg-black shadow-xl select-none" style={{ aspectRatio: "9 / 16", containerType: "inline-size", touchAction: "none" }}>
          {imageUrl ? <img src={imageUrl} alt={selectedSlide?.artwork_name || "Selected approved artwork"} draggable={false} className="absolute inset-0 h-full w-full" style={{ objectFit: selectedEdit.image_fit, objectPosition: selectedEdit.position_x + "% " + selectedEdit.position_y + "%", transform: "scale(" + selectedEdit.zoom + ")" }} /> : <div className="flex h-full items-center justify-center text-sm text-white">Choose an approved image</div>}
          <div className="pointer-events-none absolute inset-0" style={{ background: "linear-gradient(180deg,rgba(0,0,0," + (settings.overlayOpacity * .4) + "),transparent 40%,rgba(0,0,0," + settings.overlayOpacity + "))" }} />
          {settings.title.trim() && (editingLayer === "title"
            ? <textarea autoFocus value={settings.title} onPointerDown={(event) => event.stopPropagation()} onChange={(event) => updateGlobal({ title: event.target.value })} onBlur={() => setEditingLayer(null)} onKeyDown={(event) => { if (event.key === "Escape") setEditingLayer(null); }} className="absolute z-20 min-h-[34px] max-w-[90%] min-w-[45%] resize rounded border border-white bg-black/70 px-2 py-1 text-center text-[12px] font-bold tracking-wide text-white outline-none" style={{ left: settings.title_x + "%", top: settings.title_y + "%", transform: "translate(-50%,-50%)" }} />
            : <div onDoubleClick={(event) => { event.stopPropagation(); setSelectedLayer("title"); setEditingLayer("title"); }} onPointerDown={(event) => beginCanvasDrag(event, "title")} className={"absolute z-10 max-w-[90%] cursor-move rounded px-2 py-1 text-center text-[12px] font-bold tracking-wide text-white " + (selectedLayer === "title" ? "ring-2 ring-white ring-offset-2 ring-offset-black/30" : "")} style={{ left: settings.title_x + "%", top: settings.title_y + "%", transform: "translate(-50%,-50%)", touchAction: "none" }}>{settings.title.toUpperCase()}</div>)}
          {selectedEdit.text_layers.map((layer) => editingTextLayerId === layer.id
            ? <textarea key={layer.id} autoFocus value={layer.text} onPointerDown={(event) => event.stopPropagation()} onChange={(event) => updateTextLayer(layer.id, { text: event.target.value })} onBlur={() => setEditingTextLayerId(null)} onKeyDown={(event) => { if (event.key === "Escape") setEditingTextLayerId(null); }} className="absolute z-20 resize rounded border border-white bg-black/70 px-2 py-1 outline-none" style={{ left: layer.x + "%", top: layer.y + "%", width: layer.width + "%", minHeight: "44px", transform: "translate(-50%,-50%) rotate(" + layer.rotation + "deg)", color: layer.fontColor, fontFamily: layer.fontFamily, fontSize: "clamp(12px, " + (layer.fontSize / 10.8) + "cqw, 38px)", fontWeight: layer.fontWeight, textAlign: layer.textAlign, opacity: layer.opacity, touchAction: "auto" }} />
            : <div key={layer.id} onDoubleClick={(event) => { event.stopPropagation(); setSelectedLayer("sceneText"); setSelectedTextLayerId(layer.id); setEditingTextLayerId(layer.id); setEditingLayer(null); }} onPointerDown={(event) => beginCanvasDrag(event, "sceneText", layer.id)} className={"absolute z-10 cursor-move whitespace-pre-wrap rounded px-2 py-1 leading-tight " + (selectedTextLayerId === layer.id ? "ring-2 ring-white ring-offset-2 ring-offset-black/30" : "")} style={{ left: layer.x + "%", top: layer.y + "%", width: layer.width + "%", transform: "translate(-50%,-50%) rotate(" + layer.rotation + "deg)", color: layer.fontColor, fontFamily: layer.fontFamily, fontSize: "clamp(12px, " + (layer.fontSize / 10.8) + "cqw, 38px)", fontWeight: layer.fontWeight, textAlign: layer.textAlign, opacity: layer.opacity, touchAction: "none" }}>{layer.text}</div>)}
          {selectedEdit.text_layers.length === 0 && <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded bg-black/35 px-3 py-2 text-center text-[10px] text-white/90">No text on this scene yet. Add text in Typography.</div>}
          {selectedEdit.show_speaker && speaker !== "No dialogue" && (editingLayer === "speaker"
            ? <textarea autoFocus value={speaker} onPointerDown={(event) => event.stopPropagation()} onChange={() => {}} onBlur={() => setEditingLayer(null)} className="absolute z-20 w-[42%] resize-none rounded border border-white bg-black/70 px-2 py-1 text-center text-[9px] font-bold tracking-widest text-white" style={{ left: selectedEdit.speaker_x + "%", top: selectedEdit.speaker_y + "%", transform: "translate(-50%,-50%)" }} />
            : <div onDoubleClick={(event) => { event.stopPropagation(); setSelectedLayer("speaker"); setEditingLayer("speaker"); }} onPointerDown={(event) => beginCanvasDrag(event, "speaker")} className={"absolute z-10 cursor-move rounded px-2 py-1 text-[9px] font-bold tracking-widest text-white " + (selectedLayer === "speaker" ? "ring-2 ring-white ring-offset-2 ring-offset-black/30" : "")} style={{ left: selectedEdit.speaker_x + "%", top: selectedEdit.speaker_y + "%", transform: "translate(-50%,-50%)", touchAction: "none" }}>{speaker.toUpperCase()}</div>)}
          {settings.showDialogueCaptions && selectedEdit.show_caption && selectedEdit.caption_text.trim() && (editingLayer === "caption"
            ? <textarea autoFocus value={selectedEdit.caption_text} onPointerDown={(event) => event.stopPropagation()} onChange={(event) => updateScene(selected, { caption_text: event.target.value })} onBlur={() => setEditingLayer(null)} onKeyDown={(event) => { if (event.key === "Escape") setEditingLayer(null); }} className="absolute z-20 w-[88%] resize rounded border border-white bg-black/70 px-2 py-1 text-center text-[10px] font-bold text-white" style={{ left: settings.caption_x + "%", top: settings.caption_y + "%", transform: "translate(-50%,-50%)" }} />
            : <div onDoubleClick={(event) => { event.stopPropagation(); setSelectedLayer("caption"); setEditingLayer("caption"); }} onPointerDown={(event) => beginCanvasDrag(event, "caption")} className={"absolute z-10 w-[88%] cursor-move rounded px-2 py-1 text-center text-[10px] font-bold text-white " + (selectedLayer === "caption" ? "ring-2 ring-white ring-offset-2 ring-offset-black/30" : "")} style={{ left: settings.caption_x + "%", top: settings.caption_y + "%", transform: "translate(-50%,-50%)", touchAction: "none" }}>{selectedEdit.caption_text}</div>)}
          {settings.showBrand && (editingLayer === "brand"
            ? <textarea autoFocus value="THOUGHTS OF CEE" onPointerDown={(event) => event.stopPropagation()} onChange={() => {}} onBlur={() => setEditingLayer(null)} className="absolute z-20 w-[55%] resize-none rounded border border-white bg-black/70 px-2 py-1 text-center text-[9px] font-bold tracking-widest text-white" style={{ left: settings.brand_x + "%", top: settings.brand_y + "%", transform: "translate(-50%,-50%)" }} />
            : <div onDoubleClick={(event) => { event.stopPropagation(); setSelectedLayer("brand"); setEditingLayer("brand"); }} onPointerDown={(event) => beginCanvasDrag(event, "brand")} className={"absolute z-10 cursor-move rounded px-2 py-1 text-[9px] font-bold tracking-widest text-white " + (selectedLayer === "brand" ? "ring-2 ring-white ring-offset-2 ring-offset-black/30" : "")} style={{ left: settings.brand_x + "%", top: settings.brand_y + "%", transform: "translate(-50%,-50%)", touchAction: "none" }}>THOUGHTS OF CEE</div>)}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#D8CEC2] bg-white p-3">
          <p className="text-[10px] text-[#75685D]">Select a text box, drag to move, double-click to edit. Each text box is independent.</p>
          <div className="flex flex-wrap items-center gap-3">
            {selectedLayer === "speaker" && <button type="button" onClick={() => updateScene(selected, { show_speaker: false })} disabled={busy} className="text-[10px] font-bold text-[#8B3327] underline disabled:opacity-40">Remove character badge</button>}
            {selectedLayer === "caption" && <button type="button" onClick={() => updateScene(selected, { show_caption: false })} disabled={busy} className="text-[10px] font-bold text-[#8B3327] underline disabled:opacity-40">Remove dialogue caption</button>}
            <button type="button" onClick={resetCanvasLayout} disabled={busy} className="text-[10px] font-bold underline disabled:opacity-40">Reset layout</button>
          </div>
        </div>
        <p className="mx-auto max-w-[330px] text-center text-[10px] text-[#75685D]">Canvas edits are saved with your private project and applied to the rendered video. Drag the text, title, label, captions or brand mark to place them exactly.</p>
        {previewUrl && <div className="rounded-xl border border-[#D8CEC2] bg-white p-4"><div className="flex items-center justify-between gap-2"><h3 className="text-sm font-bold">Latest private video version</h3><span className="rounded-full bg-[#EAE4DB] px-2 py-1 text-[9px] font-bold">NOT PUBLISHED</span></div><video key={previewUrl} controls playsInline src={previewUrl} className="mt-3 max-h-[65vh] w-full rounded-lg bg-black"/><a href={previewUrl} download className="mt-3 inline-block text-xs font-bold underline">Download private render</a></div>}
      </div>

      <aside className="space-y-4">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#E4DCD2] p-1">
          <button onClick={() => setPanel("scene")} className={"rounded-lg px-2 py-2 text-xs font-bold " + (panel === "scene" ? "bg-white" : "text-[#75685D]")}>Scene</button>
          <button onClick={() => setPanel("type")} className={"rounded-lg px-2 py-2 text-xs font-bold " + (panel === "type" ? "bg-white" : "text-[#75685D]")}>Typography</button>
          <button onClick={() => setPanel("sound")} className={"rounded-lg px-2 py-2 text-xs font-bold " + (panel === "sound" ? "bg-white" : "text-[#75685D]")}>Sound</button>
        </div>

        {panel === "scene" && <section className="space-y-3 rounded-xl border border-[#D8CEC2] bg-white p-4">
          <h3 className="font-bold">Scene {selectedSlide.slide_number}</h3>
          <label className="block text-xs font-semibold">Replace photo / artwork
            <select value={selectedAssetId} onChange={(event) => updateScene(selected, { asset_id: event.target.value || null })} className="mt-1 w-full rounded-lg border border-[#D8CEC2] bg-[#F5F0E9] p-2">
              <option value="">Use original storyboard artwork</option>
              {assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.character_name ? asset.character_name + " · " : ""}{asset.file_name}</option>)}
            </select>
          </label>
          <label className="block text-xs font-semibold">Image framing
            <select value={selectedEdit.image_fit} onChange={(event) => updateScene(selected, { image_fit: event.target.value === "contain" ? "contain" : "cover" })} className="mt-1 w-full rounded-lg border border-[#D8CEC2] p-2"><option value="cover">Fill frame · crop</option><option value="contain">Fit entire image</option></select>
          </label>
          <label className="block text-xs font-semibold">Zoom · {selectedEdit.zoom.toFixed(2)}×
            <input type="range" min="1" max="1.6" step="0.01" value={selectedEdit.zoom} onChange={(event) => updateScene(selected, { zoom: Number(event.target.value) })} className="mt-2 w-full"/>
          </label>
          <label className="block text-xs font-semibold">Horizontal framing · {selectedEdit.position_x}%
            <input type="range" min="0" max="100" value={selectedEdit.position_x} onChange={(event) => updateScene(selected, { position_x: Number(event.target.value) })} className="mt-2 w-full"/>
          </label>
          <label className="block text-xs font-semibold">Vertical framing · {selectedEdit.position_y}%
            <input type="range" min="0" max="100" value={selectedEdit.position_y} onChange={(event) => updateScene(selected, { position_y: Number(event.target.value) })} className="mt-2 w-full"/>
          </label>
          <label className="block text-xs font-semibold">Scene duration · {selectedEdit.duration_seconds.toFixed(1)} sec
            <input type="range" min="2" max="20" step="0.5" value={selectedEdit.duration_seconds} onChange={(event) => updateScene(selected, { duration_seconds: Number(event.target.value) })} className="mt-2 w-full"/>
          </label>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={selectedEdit.show_speaker} onChange={(event) => updateScene(selected, { show_speaker: event.target.checked })}/> Show character badge</label>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={selectedEdit.show_caption} onChange={(event) => updateScene(selected, { show_caption: event.target.checked })}/> Show this scene's spoken caption</label>
        </section>}

        {panel === "type" && <section className="space-y-3 rounded-xl border border-[#D8CEC2] bg-white p-4">
          <h3 className="font-bold">Text & typography</h3>
          <label className="block text-xs font-semibold">Video title
            <input value={settings.title} onChange={(event) => updateGlobal({ title: event.target.value })} maxLength={54} className="mt-1 w-full rounded-lg border border-[#D8CEC2] p-2"/>
          </label>
          <label className="block text-xs font-semibold">Dialogue caption · editable
            <textarea rows={3} value={selectedEdit.caption_text} onChange={(event) => updateScene(selected, { caption_text: event.target.value })} maxLength={500} className="mt-1 w-full rounded-lg border border-[#D8CEC2] p-2 text-sm"/>
          </label>
          <p className="text-[10px] leading-4 text-[#8A7A6B]">You can change both on-screen writing and captions. Editing captions does not rewrite the recorded voice. Changing spoken words requires a new recording in that character's voice.</p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold">Scene text boxes · {selectedEdit.text_layers.length}/30</span>
            <button type="button" onClick={addTextLayer} disabled={busy || selectedEdit.text_layers.length >= 30} className="rounded-lg bg-black px-3 py-2 text-xs font-bold text-white disabled:opacity-40">＋ Add text box</button>
          </div>
          <div className="space-y-1">
            {selectedEdit.text_layers.map((layer, index) => <button key={layer.id} type="button" onClick={() => { setSelectedTextLayerId(layer.id); setSelectedLayer("sceneText"); setEditingTextLayerId(null); }} className={"block w-full truncate rounded-lg border px-3 py-2 text-left text-xs " + (selectedTextLayerId === layer.id ? "border-black bg-[#F5F0E9]" : "border-[#E3DAD0]")}>{index + 1}. {layer.text || "Untitled text box"}</button>)}
          </div>
          {selectedTextLayer ? <>
            <label className="block text-xs font-semibold">Text content
              <textarea rows={4} value={selectedTextLayer.text} onChange={(event) => updateTextLayer(selectedTextLayer.id, { text: event.target.value })} className="mt-1 w-full rounded-lg border border-[#D8CEC2] p-2 text-sm"/>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={duplicateTextLayer} disabled={busy || selectedEdit.text_layers.length >= 30} className="rounded border border-[#D8CEC2] px-2 py-2 text-xs font-bold disabled:opacity-40">Duplicate</button>
              <button type="button" onClick={deleteTextLayer} disabled={busy} className="rounded border border-red-200 px-2 py-2 text-xs font-bold text-red-800">Delete text box</button>
            </div>
            <label className="block text-xs font-semibold">Font
              <select value={selectedTextLayer.fontFamily} onChange={(event) => updateTextLayer(selectedTextLayer.id, { fontFamily: event.target.value })} className="mt-1 w-full rounded-lg border border-[#D8CEC2] p-2">{FONT_OPTIONS.map((font) => <option key={font}>{font}</option>)}</select>
            </label>
            <label className="block text-xs font-semibold">Font size · {selectedTextLayer.fontSize}px
              <input type="range" min="16" max="220" value={selectedTextLayer.fontSize} onChange={(event) => updateTextLayer(selectedTextLayer.id, { fontSize: Number(event.target.value) })} className="mt-2 w-full"/>
            </label>
            <label className="flex items-center justify-between gap-3 text-xs font-semibold">Text colour <input type="color" value={selectedTextLayer.fontColor} onChange={(event) => updateTextLayer(selectedTextLayer.id, { fontColor: event.target.value })}/></label>
            <label className="block text-xs font-semibold">Font weight
              <select value={selectedTextLayer.fontWeight} onChange={(event) => updateTextLayer(selectedTextLayer.id, { fontWeight: event.target.value === "normal" ? "normal" : "bold" })} className="mt-1 w-full rounded-lg border border-[#D8CEC2] p-2"><option value="bold">Bold</option><option value="normal">Regular</option></select>
            </label>
            <label className="block text-xs font-semibold">Alignment
              <select value={selectedTextLayer.textAlign} onChange={(event) => updateTextLayer(selectedTextLayer.id, { textAlign: event.target.value as SceneTextLayer["textAlign"] })} className="mt-1 w-full rounded-lg border border-[#D8CEC2] p-2"><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select>
            </label>
            <label className="block text-xs font-semibold">Width · {selectedTextLayer.width}%
              <input type="range" min="20" max="100" value={selectedTextLayer.width} onChange={(event) => updateTextLayer(selectedTextLayer.id, { width: Number(event.target.value) })} className="mt-2 w-full"/>
            </label>
            <label className="block text-xs font-semibold">Horizontal position · {Math.round(selectedTextLayer.x)}%
              <input type="range" min="0" max="100" value={selectedTextLayer.x} onChange={(event) => updateTextLayer(selectedTextLayer.id, { x: Number(event.target.value) })} className="mt-2 w-full"/>
            </label>
            <label className="block text-xs font-semibold">Vertical position · {Math.round(selectedTextLayer.y)}%
              <input type="range" min="0" max="100" value={selectedTextLayer.y} onChange={(event) => updateTextLayer(selectedTextLayer.id, { y: Number(event.target.value) })} className="mt-2 w-full"/>
            </label>
            <label className="block text-xs font-semibold">Rotation · {selectedTextLayer.rotation}°
              <input type="range" min="-45" max="45" value={selectedTextLayer.rotation} onChange={(event) => updateTextLayer(selectedTextLayer.id, { rotation: Number(event.target.value) })} className="mt-2 w-full"/>
            </label>
            <label className="block text-xs font-semibold">Opacity · {Math.round(selectedTextLayer.opacity * 100)}%
              <input type="range" min="10" max="100" value={Math.round(selectedTextLayer.opacity * 100)} onChange={(event) => updateTextLayer(selectedTextLayer.id, { opacity: Number(event.target.value) / 100 })} className="mt-2 w-full"/>
            </label>
          </> : <p className="rounded-lg bg-[#F5F0E9] p-3 text-xs text-[#75685D]">Add a text box or select one above to edit its content and styling. Double-click a box on the canvas to type directly.</p>}
          <label className="block text-xs font-semibold">Caption font
            <select value={settings.fontFamily} onChange={(event) => updateGlobal({ fontFamily: event.target.value })} className="mt-1 w-full rounded-lg border border-[#D8CEC2] p-2">{FONT_OPTIONS.map((font) => <option key={font}>{font}</option>)}</select>
          </label>
          <label className="block text-xs font-semibold">Caption size · {settings.fontSize}px
            <input type="range" min="28" max="104" value={settings.fontSize} onChange={(event) => updateGlobal({ fontSize: Number(event.target.value) })} className="mt-2 w-full"/>
          </label>
          <label className="block text-xs font-semibold">Text animation
            <select value={settings.textAnimation} onChange={(event) => updateGlobal({ textAnimation: event.target.value as EditorState["textAnimation"] })} className="mt-1 w-full rounded-lg border border-[#D8CEC2] p-2"><option value="typewriter">Typewriter</option><option value="fade">Fade</option><option value="none">None</option></select>
          </label>
          <label className="block text-xs font-semibold">Overlay darkness · {Math.round(settings.overlayOpacity * 100)}%
            <input type="range" min="0" max="0.85" step="0.01" value={settings.overlayOpacity} onChange={(event) => updateGlobal({ overlayOpacity: Number(event.target.value) })} className="mt-2 w-full"/>
          </label>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={settings.showBrand} onChange={(event) => updateGlobal({ showBrand: event.target.checked })}/> Show Thoughts of Cee mark</label>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={settings.showDialogueCaptions} onChange={(event) => updateGlobal({ showDialogueCaptions: event.target.checked })}/> Show spoken dialogue captions</label>
        </section>}

        {panel === "sound" && <section className="space-y-3 rounded-xl border border-[#D8CEC2] bg-white p-4">
          <h3 className="font-bold">Kar & Mini Kar voice mix</h3>
          <div className="rounded-lg bg-[#F5F0E9] p-3"><div className="flex justify-between gap-2 text-xs font-bold"><span>Kar · Founder voice</span><span className="text-[#765D4B]">{review.voice_status === "rendered_private" ? "READY" : "MISSING"}</span></div>
            {review.audio_url ? <audio controls preload="none" src={review.audio_url} className="mt-2 w-full"/> : <p className="mt-2 text-xs text-red-700">Kar's private narration is not available.</p>}
            <label className="mt-3 block text-xs font-semibold">Kar volume · {Math.round(settings.karVolume * 100)}%
              <input type="range" min="0" max="1.5" step="0.01" value={settings.karVolume} onChange={(event) => updateGlobal({ karVolume: Number(event.target.value) })} className="mt-2 w-full"/>
            </label>
          </div>
          <div className="rounded-lg bg-[#F5F0E9] p-3"><div className="flex justify-between gap-2 text-xs font-bold"><span>Mini Kar · Jessica</span><span className="text-[#765D4B]">{review.mini_kar_audio_url && review.mini_kar_voice?.status === "rendered_private" ? "READY" : "NOT RENDERED"}</span></div>
            {review.mini_kar_audio_url ? <audio controls preload="none" src={review.mini_kar_audio_url} className="mt-2 w-full"/> : <p className="mt-2 text-xs text-[#75685D]">This production has no ready Mini Kar voice track. A two-character render is locked when Mini Kar has dialogue.</p>}
            <label className="mt-3 block text-xs font-semibold">Mini Kar volume · {Math.round(settings.miniVolume * 100)}%
              <input type="range" min="0" max="1.5" step="0.01" value={settings.miniVolume} onChange={(event) => updateGlobal({ miniVolume: Number(event.target.value) })} className="mt-2 w-full"/>
            </label>
          </div>
          <div className="space-y-2 rounded-lg border border-[#D8CEC2] p-3">
            <h4 className="text-xs font-bold">Background soundtrack</h4>
            {settings.soundtrack?.signed_url ? <div><p className="text-xs">{settings.soundtrack.title}</p><audio controls preload="none" src={settings.soundtrack.signed_url} className="mt-2 w-full"/></div> : <p className="text-xs text-[#75685D]">No soundtrack selected. You can add a licensed MP3.</p>}
            <label className="flex items-start gap-2 text-[11px] leading-4"><input type="checkbox" checked={rightsConfirmed} onChange={(event) => setRightsConfirmed(event.target.checked)} className="mt-0.5"/> I own this music or have permission to use it in this production and on its intended platforms.</label>
            <label className="block text-xs font-semibold">Upload soundtrack (MP3, up to 15 MB)
              <input type="file" accept=".mp3,audio/mpeg" disabled={musicUploading || !rightsConfirmed} onChange={(event) => void uploadSoundtrack(event)} className="mt-2 block w-full text-xs"/>
            </label>
            {musicUploading && <p className="text-xs text-[#765D4B]">Uploading privately…</p>}
            {settings.soundtrack && <button type="button" onClick={() => updateGlobal({ soundtrack: null })} className="text-xs font-bold underline">Remove soundtrack from this edit</button>}
            <label className="block text-xs font-semibold">Music volume · {Math.round(settings.musicVolume * 100)}%
              <input type="range" min="0" max="1" step="0.01" value={settings.musicVolume} onChange={(event) => updateGlobal({ musicVolume: Number(event.target.value) })} className="mt-2 w-full"/>
            </label>
            <label className="block text-xs font-semibold">Fade in · {settings.musicFadeIn.toFixed(1)} sec
              <input type="range" min="0" max="8" step="0.2" value={settings.musicFadeIn} onChange={(event) => updateGlobal({ musicFadeIn: Number(event.target.value) })} className="mt-2 w-full"/>
            </label>
            <label className="block text-xs font-semibold">Fade out · {settings.musicFadeOut.toFixed(1)} sec
              <input type="range" min="0" max="12" step="0.2" value={settings.musicFadeOut} onChange={(event) => updateGlobal({ musicFadeOut: Number(event.target.value) })} className="mt-2 w-full"/>
            </label>
          </div>
        </section>}
      </aside>
    </section>

    <section className="rounded-xl border border-[#D8CEC2] bg-white p-4">
      <div className="mb-3 flex items-center justify-between gap-3"><div><h3 className="font-bold">Scene timeline</h3><p className="mt-1 text-[10px] text-[#75685D]">Move scenes, pick a scene to edit it, and set its duration.</p></div><span className="text-[10px] text-[#75685D]">{settings.slides.length} scenes</span></div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        {orderedSlides.map((slide, index) => <div key={slide.slide_number} className={"overflow-hidden rounded-lg border " + (selected === index ? "border-black ring-1 ring-black" : "border-[#D8CEC2]")}>
          <button onClick={() => setSelected(index)} className="block w-full text-left"><div className="aspect-[9/12] bg-[#EAE4DB]">{imageFor(index) && <img src={imageFor(index)!} alt={"Scene " + slide.slide_number} className="h-full w-full object-cover"/>}</div><div className="p-2"><p className="text-[10px] font-bold">SCENE {String(slide.slide_number).padStart(2, "0")}</p><p className="mt-1 truncate text-[10px] text-[#75685D]">{settings.slides[index].text_layers?.length ? settings.slides[index].text_layers[0].text : "No on-screen text"}</p><p className="mt-1 text-[10px]">{settings.slides[index].duration_seconds.toFixed(1)} sec</p></div></button>
          <div className="flex border-t border-[#D8CEC2]"><button disabled={index === 0 || busy} onClick={() => moveScene(index, -1)} className="flex-1 py-2 text-xs disabled:opacity-30">←</button><button disabled={index === review.slides.length - 1 || busy} onClick={() => moveScene(index, 1)} className="flex-1 border-l border-[#D8CEC2] py-2 text-xs disabled:opacity-30">→</button></div>
        </div>)}
      </div>
    </section>
    {Array.isArray(review.video_versions) && review.video_versions.length > 0 && <section className="rounded-xl border border-[#D8CEC2] bg-white p-4">
      <h3 className="font-bold">Earlier saved versions</h3>
      <p className="mt-1 text-xs text-[#75685D]">Preview old renders or restore their saved editing settings. Restoring settings never overwrites the old video; rendering creates another private version.</p>
      <ul className="mt-3 space-y-3">{review.video_versions.map((version, index) => <li key={String(version.version || index)} className="rounded-lg border border-[#E3DAD0] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold">Version {version.version || (review.video_versions!.length - index)} · {version.title || "Private render"}</span>
          <span className="text-[10px] text-[#75685D]">{version.rendered_at ? new Date(version.rendered_at).toLocaleString() : version.mime_type || "Saved render"}</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {version.signed_url && <button type="button" onClick={() => { setPreviewUrl(version.signed_url!); setPreviewingVersion(Number(version.version || 0) || null); }} className="rounded-full border border-[#BFB3A6] px-3 py-2 text-[10px] font-bold">Preview earlier version</button>}
          {version.editor_state?.slides?.length
            ? <button type="button" onClick={() => loadSavedVersionForEditing(version)} disabled={busy || saving} className="rounded-full bg-[#765D4B] px-3 py-2 text-[10px] font-bold text-white disabled:opacity-40">Load this version to edit</button>
            : <span className="self-center text-[10px] text-[#8A7A6B]">Original layout settings not archived</span>}
        </div>
      </li>)}</ul>
    </section>}
    <canvas ref={canvasRef} className="hidden" />
  </main>;
}
