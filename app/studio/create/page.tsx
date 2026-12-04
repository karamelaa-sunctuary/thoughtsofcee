"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

type Layer = {
  id: string;
  type: "text" | "image" | "shape";
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fill?: string;
  src?: string;
  align?: "left" | "center" | "right";
  opacity?: number;
  lineHeight?: number;
  shadow?: boolean;
  fit?: "cover" | "contain";
  shape?: "rectangle" | "circle";
};
type Draft = { name: string; width: number; height: number; background: string; layers: Layer[] };
type Gesture = { id: string; mode: "move" | "resize" | "rotate"; startX: number; startY: number; x: number; y: number; width: number; height: number; rotation: number; ratio: number };
type Project = { id: string; title: string };

const FORMATS = [
  { name: "Instagram portrait", width: 1080, height: 1350 },
  { name: "Instagram square", width: 1080, height: 1080 },
  { name: "Instagram story / Reel", width: 1080, height: 1920 },
  { name: "Landscape video", width: 1920, height: 1080 },
  { name: "Pinterest pin", width: 1000, height: 1500 },
];
const FONTS = ["Impact", "Manrope", "Special Elite", "Cormorant Garamond", "Inter", "Arial", "Helvetica", "Georgia", "Times New Roman", "Trebuchet MS", "Verdana", "Courier New", "Palatino Linotype"];
const COLORS = ["#EAE4DB", "#F8F5F0", "#000000", "#292522", "#765D4B", "#CFC4B7", "#FFFFFF"];

const clone = (draft: Draft): Draft => JSON.parse(JSON.stringify(draft));

function drawDesign(
  canvas: HTMLCanvasElement,
  draft: Draft,
  cache: Map<string, HTMLImageElement>,
  video: HTMLVideoElement | null,
  selectedId: string | null,
  showGrid: boolean,
  editingTextId: string | null,
  onImageReady?: () => void,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  if (canvas.width !== draft.width) canvas.width = draft.width;
  if (canvas.height !== draft.height) canvas.height = draft.height;
  ctx.clearRect(0, 0, draft.width, draft.height);
  if (video && video.readyState >= 2 && video.videoWidth > 0) {
    const scale = Math.max(draft.width / video.videoWidth, draft.height / video.videoHeight);
    const w = video.videoWidth * scale, h = video.videoHeight * scale;
    ctx.drawImage(video, (draft.width - w) / 2, (draft.height - h) / 2, w, h);
  } else {
    ctx.fillStyle = draft.background;
    ctx.fillRect(0, 0, draft.width, draft.height);
  }

  if (showGrid) {
    ctx.save();
    ctx.strokeStyle = "rgba(80,70,60,.13)";
    ctx.lineWidth = 1;
    const step = 90;
    for (let x = step; x < draft.width; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, draft.height); ctx.stroke(); }
    for (let y = step; y < draft.height; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(draft.width, y); ctx.stroke(); }
    ctx.restore();
  }

  for (const layer of draft.layers) {
    if (layer.id === editingTextId) continue;
    ctx.save();
    ctx.translate(layer.x + layer.width / 2, layer.y + layer.height / 2);
    ctx.rotate((layer.rotation || 0) * Math.PI / 180);
    ctx.globalAlpha = layer.opacity ?? 1;
    if (layer.type === "image" && layer.src) {
      let image = cache.get(layer.id);
      if (!image || image.src !== layer.src) {
        image = new Image();
        image.onload = () => { cache.set(layer.id, image!); onImageReady?.(); };
        image.src = layer.src;
        cache.set(layer.id, image);
      }
      if (image.complete && image.naturalWidth) {
        const scale = layer.fit === "contain"
          ? Math.min(layer.width / image.naturalWidth, layer.height / image.naturalHeight)
          : Math.max(layer.width / image.naturalWidth, layer.height / image.naturalHeight);
        const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
        ctx.beginPath();
        ctx.rect(-layer.width / 2, -layer.height / 2, layer.width, layer.height);
        ctx.clip();
        ctx.drawImage(image, -w / 2, -h / 2, w, h);
      }
    } else if (layer.type === "shape") {
      ctx.fillStyle = layer.fill || "#765D4B";
      if (layer.shape === "circle") {
        ctx.beginPath();
        ctx.ellipse(0, 0, layer.width / 2, layer.height / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-layer.width / 2, -layer.height / 2, layer.width, layer.height);
      }
    } else if (layer.type === "text") {
      ctx.fillStyle = layer.fill || "#000000";
      ctx.font = "700 " + (layer.fontSize || 80) + "px " + (layer.fontFamily || "Impact");
      ctx.textBaseline = "top";
      ctx.textAlign = layer.align || "left";
      if (layer.shadow) { ctx.shadowColor = "rgba(0,0,0,.22)"; ctx.shadowBlur = 12; ctx.shadowOffsetX = 3; ctx.shadowOffsetY = 4; }
      const lines = (layer.text || "").split("\n");
      const lineHeight = (layer.fontSize || 80) * (layer.lineHeight || 1.08);
      const x = layer.align === "center" ? 0 : layer.align === "right" ? layer.width / 2 : -layer.width / 2;
      lines.forEach((line, index) => ctx.fillText(line, x, -layer.height / 2 + index * lineHeight, layer.width));
    }
    ctx.restore();
  }

  if (selectedId) {
    const layer = draft.layers.find((item) => item.id === selectedId);
    if (layer) {
      ctx.save();
      ctx.translate(layer.x + layer.width / 2, layer.y + layer.height / 2);
      ctx.rotate((layer.rotation || 0) * Math.PI / 180);
      ctx.strokeStyle = "#765D4B";
      ctx.lineWidth = Math.max(2, draft.width / 540);
      ctx.setLineDash([10, 7]);
      ctx.strokeRect(-layer.width / 2, -layer.height / 2, layer.width, layer.height);
      ctx.setLineDash([]);
      const handle = Math.max(12, draft.width / 65);
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = "#765D4B";
      [[-layer.width / 2, -layer.height / 2], [layer.width / 2, -layer.height / 2], [-layer.width / 2, layer.height / 2], [layer.width / 2, layer.height / 2]].forEach(([x, y]) => {
        ctx.beginPath(); ctx.arc(x, y, handle / 2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      });
      ctx.beginPath(); ctx.moveTo(0, -layer.height / 2); ctx.lineTo(0, -layer.height / 2 - handle * 2.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -layer.height / 2 - handle * 2.5, handle / 2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }
}

function filename(value: string) {
  return value.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "thoughts-of-cee-design";
}

export default function StudioCreatePage() {
  const [draft, setDraft] = useState<Draft>({ name: "Untitled design", width: 1080, height: 1350, background: "#EAE4DB", layers: [] });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(48);
  const [saved, setSaved] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoName, setVideoName] = useState("");
  const [videoDuration, setVideoDuration] = useState(0);
  const [videoStart, setVideoStart] = useState(0);
  const [videoEnd, setVideoEnd] = useState(0);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("");
  const [savingToLibrary, setSavingToLibrary] = useState(false);
  const [imagePrompt, setImagePrompt] = useState("A quiet, cinematic editorial photograph for Thoughts of Cee");
  const [promptCopied, setPromptCopied] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const imageFileRef = useRef<HTMLInputElement>(null);
  const videoFileRef = useRef<HTMLInputElement>(null);
  const imageCache = useRef<Map<string, HTMLImageElement>>(new Map());
  const gesture = useRef<Gesture | null>(null);
  const undoStack = useRef<Draft[]>([]);
  const redoStack = useRef<Draft[]>([]);
  const selected = draft.layers.find((layer) => layer.id === selectedId) ?? null;

  const remember = useCallback(() => {
    undoStack.current.push(clone(draft));
    if (undoStack.current.length > 60) undoStack.current.shift();
    redoStack.current = [];
  }, [draft]);

  const changeDraft = (updater: (current: Draft) => Draft) => {
    setDraft((current) => updater(current));
    setSaved(false);
  };

  useEffect(() => {
    try {
      const raw = localStorage.getItem("toc-studio-editor-v3");
      if (raw) {
        const parsed = JSON.parse(raw) as Draft;
        if (parsed && Array.isArray(parsed.layers)) setDraft(parsed);
      }
    } catch { /* Start with a clean design if a browser draft cannot be read. */ }
    setHydrated(true);
    fetch("/api/studio/assets", { cache: "no-store" })
      .then((response) => response.json())
      .then((payload) => {
        if (Array.isArray(payload.projects)) {
          const list = payload.projects as Project[];
          setProjects(list);
          if (list[0]?.id) setProjectId(list[0].id);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let raf = 0;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const draw = () => drawDesign(canvas, draft, imageCache.current, videoRef.current, selectedId, showGrid, editingTextId, () => setDraft((current) => ({ ...current })));
    draw();
    if (videoUrl && videoPlaying) {
      const frame = () => {
        draw();
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    }
    return () => { if (raf) cancelAnimationFrame(raf); };
  }, [draft, selectedId, showGrid, editingTextId, videoUrl, videoPlaying]);

  const pointFromEvent = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * draft.width / rect.width, y: (event.clientY - rect.top) * draft.height / rect.height };
  };
  const localPoint = (point: { x: number; y: number }, layer: Layer) => {
    const cx = layer.x + layer.width / 2, cy = layer.y + layer.height / 2;
    const angle = -(layer.rotation || 0) * Math.PI / 180;
    const dx = point.x - cx, dy = point.y - cy;
    return { x: dx * Math.cos(angle) - dy * Math.sin(angle), y: dx * Math.sin(angle) + dy * Math.cos(angle) };
  };
  const onCanvasDoubleClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const point = { x: (event.clientX - rect.left) * draft.width / rect.width, y: (event.clientY - rect.top) * draft.height / rect.height };
    const layer = [...draft.layers].reverse().find((item) => {
      const p = localPoint(point, item);
      return Math.abs(p.x) <= item.width / 2 && Math.abs(p.y) <= item.height / 2;
    });
    if (layer?.type === "text") {
      remember();
      setSelectedId(layer.id);
      setEditingTextId(layer.id);
    }
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (editingTextId) return;
    const point = pointFromEvent(event);
    const layer = [...draft.layers].reverse().find((item) => {
      const p = localPoint(point, item);
      const handle = Math.max(22, draft.width / 45);
      const rotateY = -item.height / 2 - handle * 2.5;
      return Math.abs(p.x) <= item.width / 2 && Math.abs(p.y) <= item.height / 2
        || Math.abs(p.x) <= handle && Math.abs(p.y - rotateY) <= handle
        || Math.abs(p.x - item.width / 2) <= handle && Math.abs(p.y - item.height / 2) <= handle;
    });
    if (!layer) { setSelectedId(null); return; }
    setSelectedId(layer.id);
    const p = localPoint(point, layer);
    const handle = Math.max(22, draft.width / 45);
    const rotateY = -layer.height / 2 - handle * 2.5;
    let mode: Gesture["mode"] = "move";
    if (Math.abs(p.x) <= handle && Math.abs(p.y - rotateY) <= handle) mode = "rotate";
    else if (Math.abs(p.x - layer.width / 2) <= handle && Math.abs(p.y - layer.height / 2) <= handle) mode = "resize";
    remember();
    gesture.current = { id: layer.id, mode, startX: point.x, startY: point.y, x: layer.x, y: layer.y, width: layer.width, height: layer.height, rotation: layer.rotation || 0, ratio: layer.width / Math.max(1, layer.height) };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const active = gesture.current;
    if (!active) return;
    const point = pointFromEvent(event), dx = point.x - active.startX, dy = point.y - active.startY;
    changeDraft((current) => ({
      ...current,
      layers: current.layers.map((layer) => {
        if (layer.id !== active.id) return layer;
        if (active.mode === "move") {
          const x = Math.max(0, Math.min(current.width - layer.width, active.x + dx));
          const y = Math.max(0, Math.min(current.height - layer.height, active.y + dy));
          const snap = 18;
          const sx = Math.abs(x + layer.width / 2 - current.width / 2) < snap ? (current.width - layer.width) / 2 : x;
          const sy = Math.abs(y + layer.height / 2 - current.height / 2) < snap ? (current.height - layer.height) / 2 : y;
          return { ...layer, x: sx, y: sy };
        }
        if (active.mode === "resize") {
          const width = Math.max(60, active.width + dx);
          return { ...layer, width, height: Math.max(50, width / active.ratio) };
        }
        const cx = active.x + active.width / 2, cy = active.y + active.height / 2;
        const startAngle = Math.atan2(active.startY - cy, active.startX - cx);
        const currentAngle = Math.atan2(point.y - cy, point.x - cx);
        return { ...layer, rotation: active.rotation + (currentAngle - startAngle) * 180 / Math.PI };
      }),
    }));
  };
  const onPointerUp = () => { gesture.current = null; };

  const addText = () => {
    remember();
    const layer: Layer = { id: crypto.randomUUID(), type: "text", x: 110, y: 220, width: 860, height: 250, rotation: 0, text: "Write your note here.", fontFamily: "Impact", fontSize: 92, fill: "#000000", align: "left", opacity: 1, lineHeight: 1.08, shadow: false };
    changeDraft((current) => ({ ...current, layers: [...current.layers, layer] }));
    setSelectedId(layer.id);
    setEditingTextId(layer.id);
  };

  const addImage = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setError("Choose an image file."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result);
      const image = new Image();
      image.onload = () => {
        remember();
        const scale = Math.min(760 / image.naturalWidth, 900 / image.naturalHeight, 1);
        const width = Math.round(image.naturalWidth * scale), height = Math.round(image.naturalHeight * scale);
        const layer: Layer = { id: crypto.randomUUID(), type: "image", x: (draft.width - width) / 2, y: (draft.height - height) / 2, width, height, rotation: 0, src, fit: "cover", opacity: 1 };
        imageCache.current.set(layer.id, image);
        changeDraft((current) => ({ ...current, layers: [...current.layers, layer] }));
        setSelectedId(layer.id);
      };
      image.onerror = () => setError("That image could not be opened.");
      image.src = src;
    };
    reader.onerror = () => setError("That image could not be read.");
    reader.readAsDataURL(file);
  };

  const addShape = () => {
    remember();
    const layer: Layer = { id: crypto.randomUUID(), type: "shape", shape: "rectangle", x: 180, y: 250, width: 420, height: 220, rotation: 0, fill: "#765D4B", opacity: 0.9 };
    changeDraft((current) => ({ ...current, layers: [...current.layers, layer] }));
    setSelectedId(layer.id);
  };

  const addVideo = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("video/")) { setError("Choose an MP4 or WebM video file."); return; }
    const url = URL.createObjectURL(file);
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl(url);
    setVideoName(file.name);
    setVideoStart(0);
    setVideoEnd(0);
    setMessage("Video loaded. Play it to preview your design over the footage. The video file itself must be re-selected after a page reload.");
    setError("");
  };

  const updateSelected = (patch: Partial<Layer>) => {
    if (!selectedId) return;
    remember();
    changeDraft((current) => ({ ...current, layers: current.layers.map((layer) => layer.id === selectedId ? { ...layer, ...patch } : layer) }));
  };
  const editTextDirectly = (text: string) => {
    if (!editingTextId) return;
    changeDraft((current) => ({ ...current, layers: current.layers.map((layer) => layer.id === editingTextId ? { ...layer, text } : layer) }));
  };
  const removeSelected = () => {
    if (!selectedId) return;
    remember();
    changeDraft((current) => ({ ...current, layers: current.layers.filter((layer) => layer.id !== selectedId) }));
    setSelectedId(null); setEditingTextId(null);
  };
  const moveLayer = (delta: number) => {
    if (!selectedId) return;
    const index = draft.layers.findIndex((layer) => layer.id === selectedId);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= draft.layers.length) return;
    remember();
    changeDraft((current) => {
      const layers = [...current.layers];
      const [layer] = layers.splice(index, 1);
      layers.splice(target, 0, layer);
      return { ...current, layers };
    });
  };

  const undo = () => {
    const previous = undoStack.current.pop();
    if (!previous) return;
    redoStack.current.push(clone(draft));
    setDraft(previous); setSelectedId(null); setEditingTextId(null); setSaved(false);
  };
  const redo = () => {
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current.push(clone(draft));
    setDraft(next); setSelectedId(null); setEditingTextId(null); setSaved(false);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") { event.preventDefault(); event.shiftKey ? redo() : undo(); }
      if ((event.key === "Delete" || event.key === "Backspace") && selectedId) removeSelected();
      if (event.key === "Escape") { setSelectedId(null); setEditingTextId(null); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const saveDraft = () => {
    try { localStorage.setItem("toc-studio-editor-v3", JSON.stringify(draft)); setSaved(true); setMessage("Draft saved in this browser. Uploaded images are included; re-select any video after reopening."); }
    catch { setError("This design is too large for browser storage. Export it as a PNG or save it to the Creative Library."); }
  };

  const makeCleanCanvas = () => {
    const output = document.createElement("canvas");
    drawDesign(output, draft, imageCache.current, videoRef.current, null, false, null);
    return output;
  };
  const exportPng = () => {
    const canvas = makeCleanCanvas();
    const anchor = document.createElement("a");
    anchor.download = filename(draft.name) + ".png";
    anchor.href = canvas.toDataURL("image/png");
    anchor.click();
    setMessage("PNG exported. The selected-layer handles and alignment grid are not included.");
  };

  const saveToLibrary = async () => {
    if (!projectId) { setError("Choose a project before saving this design to your Creative Library."); return; }
    setSavingToLibrary(true); setError(""); setMessage("");
    try {
      const canvas = makeCleanCanvas();
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("The PNG could not be created.");
      const form = new FormData();
      form.append("file", new File([blob], filename(draft.name) + ".png", { type: "image/png" }));
      form.append("project_id", projectId);
      form.append("asset_type", "other");
      form.append("campaign", "Founder-created design");
      form.append("prompt", "Created manually in the Thoughts of Cee Creative Studio");
      const response = await fetch("/api/studio/assets", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "The design could not be saved to your Creative Library.");
      setMessage("Your design has been saved as a private Creative Library image.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The design could not be saved.");
    } finally { setSavingToLibrary(false); }
  };

  const exportVideo = async () => {
    const video = videoRef.current;
    if (!video || !videoUrl) { setError("Upload a background video first."); return; }
    if (!("MediaRecorder" in window) || !HTMLCanvasElement.prototype.captureStream) { setError("Video export is not supported by this browser. Use a recent version of Chrome or Edge."); return; }
    const end = Math.min(videoEnd > videoStart ? videoEnd : video.duration, video.duration);
    if (!Number.isFinite(end) || end <= videoStart) { setError("Choose a valid video trim range."); return; }
    setBusy(true); setProgress(0); setError(""); setMessage("");
    let canvasStream: MediaStream | null = null;
    let sourceStream: MediaStream | null = null;
    let frame = 0;
    try {
      const output = document.createElement("canvas");
      output.width = draft.width; output.height = draft.height;
      const canvasContext = output.getContext("2d");
      if (!canvasContext) throw new Error("The video canvas could not be created.");
      canvasStream = output.captureStream(30);
      const mediaVideo = video as HTMLVideoElement & { captureStream?: () => MediaStream; mozCaptureStream?: () => MediaStream };
      sourceStream = mediaVideo.captureStream?.() || mediaVideo.mozCaptureStream?.() || null;
      const audioTracks = sourceStream?.getAudioTracks() ?? [];
      const combined = new MediaStream([...canvasStream.getVideoTracks(), ...audioTracks]);
      const mimeType = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((type) => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw new Error("This browser cannot create a WebM video. Try Chrome or Edge.");
      const recorder = new MediaRecorder(combined, { mimeType });
      const chunks: Blob[] = [];
      const finished = new Promise<Blob>((resolve, reject) => {
        recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
        recorder.onerror = () => reject(new Error("Video rendering failed in the browser."));
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      });
      video.pause();
      video.currentTime = Math.max(0, videoStart);
      await new Promise<void>((resolve) => {
        if (Math.abs(video.currentTime - videoStart) < 0.05) resolve();
        else video.addEventListener("seeked", () => resolve(), { once: true });
      });
      await video.play();
      const startTime = videoStart;
      recorder.start(500);
      const tick = () => {
        if (canvasContext) drawDesign(output, draft, imageCache.current, video, null, false, null);
        const elapsed = Math.max(0, video.currentTime - startTime);
        setProgress(Math.min(99, Math.round(elapsed / (end - startTime) * 100)));
        if (video.currentTime >= end || video.ended) {
          if (recorder.state === "recording") recorder.stop();
          return;
        }
        frame = requestAnimationFrame(tick);
      };
      tick();
      const blob = await finished;
      if (!blob.size) throw new Error("The rendered video was empty.");
      const anchor = document.createElement("a");
      const url = URL.createObjectURL(blob);
      anchor.href = url;
      anchor.download = filename(draft.name) + ".webm";
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      setProgress(100);
      setMessage(audioTracks.length ? "Your edited video was exported with its source audio." : "Your video was exported. This browser did not expose an audio track, so the downloaded WebM may be silent.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Video export failed.");
    } finally {
      if (frame) cancelAnimationFrame(frame);
      video.pause();
      canvasStream?.getTracks().forEach((track) => track.stop());
      sourceStream?.getTracks().forEach((track) => track.stop());
      setBusy(false);
    }
  };

  const setFormat = (value: string) => {
    const format = FORMATS.find((item) => item.name === value);
    if (!format) return;
    remember();
    changeDraft((current) => ({ ...current, width: format.width, height: format.height }));
    setZoom(Math.min(52, Math.round(560 / format.width * 100)));
  };

  const scale = zoom / 100;
  const editing = draft.layers.find((layer) => layer.id === editingTextId && layer.type === "text") ?? null;

  return (
    <main className="min-h-screen bg-[#EAE4DB] text-[#292522]">
      <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-[#CFC4B7] bg-[#EAE4DB]/95 px-5 py-4 backdrop-blur">
        <div className="flex items-center gap-4"><Link href="/studio" className="text-xs font-bold uppercase tracking-widest text-[#765D4B]">← Studio</Link><span className="h-5 w-px bg-[#CFC4B7]" /><div><p className="text-[10px] font-bold uppercase tracking-[.22em]">Thoughts of Cee</p><p className="text-[9px] uppercase tracking-[.18em] text-[#765D4B]">Manual Creative Studio · Independent editor</p></div></div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={undo} disabled={!undoStack.current.length || busy} className="border border-[#CFC4B7] px-3 py-2 text-xs disabled:opacity-35">↶ Undo</button>
          <button onClick={redo} disabled={!redoStack.current.length || busy} className="border border-[#CFC4B7] px-3 py-2 text-xs disabled:opacity-35">↷ Redo</button>
          <button onClick={saveDraft} className="border border-[#292522] px-3 py-2 text-xs font-bold uppercase tracking-wider">{saved ? "Saved ✓" : "Save draft"}</button>
          <button onClick={exportPng} disabled={busy} className="bg-black px-3 py-2 text-xs font-bold uppercase tracking-wider text-[#EAE4DB]">Export PNG ↓</button>
          {videoUrl && <button onClick={() => void exportVideo()} disabled={busy} className="bg-[#765D4B] px-3 py-2 text-xs font-bold uppercase tracking-wider text-white">{busy ? "Rendering " + progress + "%" : "Export video ↓"}</button>}
        </div>
      </header>

      <div className="border-b border-[#CFC4B7] bg-[#F5F0E9] px-5 py-3">
        <p className="text-sm font-semibold">Create anything yourself — no Minion brief or approved production required.</p>
        <p className="mt-1 text-xs text-[#75685D]">Start with a blank canvas, write notes, add photos and shapes, or place editable text over a video.</p>
      </div>

      <div className="grid min-h-[calc(100vh-145px)] grid-cols-1 lg:grid-cols-[235px_minmax(0,1fr)_290px]">
        <aside className="border-b border-[#CFC4B7] p-5 lg:border-b-0 lg:border-r">
          <p className="mb-4 text-[10px] font-bold uppercase tracking-[.2em] text-[#765D4B]">Add to your design</p>
          <button onClick={addText} disabled={busy} className="mb-2 w-full border border-[#CFC4B7] bg-[#F5F0E9] p-3 text-left text-sm font-semibold">＋ Write a note / add text</button>
          <button onClick={() => imageFileRef.current?.click()} disabled={busy} className="mb-2 w-full border border-[#CFC4B7] bg-[#F5F0E9] p-3 text-left text-sm font-semibold">＋ Upload photo</button>
          <input ref={imageFileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(event) => { addImage(event.target.files?.[0]); event.currentTarget.value = ""; }} />
          <button onClick={() => videoFileRef.current?.click()} disabled={busy} className="mb-2 w-full border border-[#CFC4B7] bg-[#F5F0E9] p-3 text-left text-sm font-semibold">＋ Add video background</button>
          <input ref={videoFileRef} type="file" accept="video/mp4,video/webm,video/quicktime" className="hidden" onChange={(event) => { addVideo(event.target.files?.[0]); event.currentTarget.value = ""; }} />
          <button onClick={addShape} disabled={busy} className="mb-2 w-full border border-[#CFC4B7] bg-[#F5F0E9] p-3 text-left text-sm font-semibold">＋ Add shape</button>
          <button onClick={() => { remember(); setDraft({ name: "Untitled design", width: 1080, height: 1350, background: "#EAE4DB", layers: [] }); setSelectedId(null); setEditingTextId(null); setSaved(false); }} className="mb-2 w-full border border-dashed border-[#A99B8D] p-3 text-left text-xs font-semibold text-[#765D4B]">＋ Start a new blank design</button>

          <div className="mt-7 border-t border-[#CFC4B7] pt-5">
            <p className="mb-3 text-[10px] font-bold uppercase tracking-[.2em] text-[#765D4B]">Layers · {draft.layers.length}</p>
            {draft.layers.length === 0 ? <p className="text-xs leading-5 text-[#765D4B]">Add a text note, photo or shape. Nothing needs to come from the Minions.</p> : [...draft.layers].reverse().map((layer) => <button key={layer.id} onClick={() => { setSelectedId(layer.id); setEditingTextId(null); }} className={"mb-1 block w-full truncate border px-3 py-2 text-left text-xs " + (selectedId === layer.id ? "border-black bg-[#DCD2C6]" : "border-[#CFC4B7] bg-[#F5F0E9]")}>{layer.type === "text" ? "T  " + (layer.text || "Text").slice(0, 24) : layer.type === "shape" ? "◧  Shape" : "▧  Photo"}</button>)}
            {selected && <div className="mt-3 grid grid-cols-2 gap-2"><button onClick={() => moveLayer(-1)} className="border border-[#CFC4B7] px-2 py-2 text-[10px]">Send backward</button><button onClick={() => moveLayer(1)} className="border border-[#CFC4B7] px-2 py-2 text-[10px]">Bring forward</button></div>}
          </div>

          <div className="mt-7 border-t border-[#CFC4B7] pt-5">
            <p className="mb-3 text-[10px] font-bold uppercase tracking-[.2em] text-[#765D4B]">AI image brief</p>
            <textarea value={imagePrompt} onChange={(event) => { setImagePrompt(event.target.value); setPromptCopied(false); }} rows={4} className="w-full border border-[#CFC4B7] bg-[#F5F0E9] p-3 text-xs leading-5" />
            <button onClick={() => { navigator.clipboard.writeText(imagePrompt); setPromptCopied(true); }} className="mt-2 w-full border border-[#CFC4B7] px-3 py-2 text-[10px] font-bold uppercase tracking-wider">{promptCopied ? "Prompt copied ✓" : "Copy image brief"}</button>
            <p className="mt-2 text-[10px] leading-5 text-[#765D4B]">Use this brief with the image-generation workflow; your manual design remains independent of it.</p>
          </div>

          <div className="mt-7 border-t border-[#CFC4B7] pt-5">
            <p className="mb-3 text-[10px] font-bold uppercase tracking-[.2em] text-[#765D4B]">Canvas</p>
            <label className="mb-2 block text-xs">Format</label>
            <select value={FORMATS.find((item) => item.width === draft.width && item.height === draft.height)?.name || "Instagram portrait"} onChange={(event) => setFormat(event.target.value)} className="w-full border border-[#CFC4B7] bg-[#F5F0E9] px-2 py-2 text-xs">{FORMATS.map((item) => <option key={item.name}>{item.name}</option>)}</select>
            <label className="mb-2 mt-4 block text-xs">Background colour</label>
            <div className="flex flex-wrap gap-2">{COLORS.map((color) => <button key={color} aria-label={"Background " + color} onClick={() => { remember(); changeDraft((current) => ({ ...current, background: color })); }} className="h-7 w-7 border border-[#9E9388]" style={{ backgroundColor: color }} />)}</div>
            <label className="mt-4 flex items-center gap-2 text-xs"><input type="checkbox" checked={showGrid} onChange={(event) => setShowGrid(event.target.checked)} /> Show alignment grid</label>
          </div>
        </aside>

        <section className="flex min-h-[650px] flex-col items-center justify-center overflow-hidden bg-[#D8D0C7] p-5">
          <div className="mb-4 flex w-full max-w-[760px] items-center justify-between text-[10px] font-bold uppercase tracking-widest text-[#655B52]"><span>{draft.width} × {draft.height} px</span><span>{zoom}%</span></div>
          {videoUrl && <div className="mb-4 w-full max-w-[760px] rounded-xl border border-[#BEB3A8] bg-[#EAE4DB] p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><span className="truncate text-xs font-semibold">{videoName}</span><button onClick={() => { if (videoUrl) URL.revokeObjectURL(videoUrl); setVideoUrl(null); setVideoName(""); setVideoPlaying(false); }} className="text-[10px] font-bold underline">Remove video</button></div>
            <video ref={videoRef} src={videoUrl} controls playsInline onPlay={() => setVideoPlaying(true)} onPause={() => setVideoPlaying(false)} onLoadedMetadata={(event) => { const duration = event.currentTarget.duration; setVideoDuration(duration); setVideoEnd(duration); }} className="max-h-44 w-full rounded-lg bg-black" />
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="text-[10px]">Start · {videoStart.toFixed(1)}s<input type="range" min="0" max={Math.max(0, videoDuration - 0.2)} step="0.1" value={Math.min(videoStart, Math.max(0, videoDuration - 0.2))} onChange={(event) => setVideoStart(Number(event.target.value))} className="mt-1 w-full" /></label>
              <label className="text-[10px]">End · {videoEnd.toFixed(1)}s<input type="range" min={Math.max(0.2, videoStart + 0.1)} max={Math.max(0.2, videoDuration)} step="0.1" value={Math.min(videoDuration || videoEnd, Math.max(videoStart + 0.1, videoEnd))} onChange={(event) => setVideoEnd(Number(event.target.value))} className="mt-1 w-full" /></label>
            </div>
            <p className="mt-2 text-[10px] text-[#75685D]">The video is the moving background. Add text, photos and shapes above it, then export as WebM.</p>
          </div>}

          <div className="relative shadow-[0_14px_45px_rgba(35,28,22,.18)]" style={{ width: "min(100%, " + (draft.width * scale) + "px)" }}>
            <canvas ref={canvasRef} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onDoubleClick={onCanvasDoubleClick} className="block h-auto w-full touch-none" style={{ aspectRatio: draft.width + "/" + draft.height, background: draft.background, cursor: gesture.current ? "grabbing" : "default" }} />
            {editing && <textarea autoFocus value={editing.text || ""} onChange={(event) => editTextDirectly(event.target.value)} onBlur={() => setEditingTextId(null)} onKeyDown={(event) => { if (event.key === "Escape") setEditingTextId(null); }} className="absolute z-20 resize rounded border-2 border-[#765D4B] bg-[#F8F5F0]/95 p-2 outline-none" style={{ left: editing.x / draft.width * 100 + "%", top: editing.y / draft.height * 100 + "%", width: editing.width / draft.width * 100 + "%", height: editing.height / draft.height * 100 + "%", transform: "rotate(" + editing.rotation + "deg)", transformOrigin: "center center", fontFamily: editing.fontFamily, fontSize: "clamp(12px, " + (editing.fontSize || 80) * scale + "px, 80px)", fontWeight: 700, color: editing.fill || "#000000", textAlign: editing.align || "left", lineHeight: editing.lineHeight || 1.08 }} />}
          </div>
          <div className="mt-5 flex items-center gap-3"><button onClick={() => setZoom((value) => Math.max(20, value - 5))} className="border border-[#BEB3A8] bg-[#EAE4DB] px-3 py-1 text-sm">−</button><input aria-label="Canvas zoom" type="range" min="20" max="75" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /><button onClick={() => setZoom((value) => Math.min(75, value + 5))} className="border border-[#BEB3A8] bg-[#EAE4DB] px-3 py-1 text-sm">＋</button></div>
          <p className="mt-3 text-center text-[10px] text-[#655B52]">Drag to move · bottom-right handle to resize · top handle to rotate · double-click text to type directly</p>
          {busy && <div className="mt-4 w-full max-w-[760px]"><div className="h-2 overflow-hidden rounded-full bg-[#BEB3A8]"><div className="h-full bg-[#765D4B]" style={{ width: progress + "%" }} /></div><p className="mt-2 text-center text-xs">Rendering video · {progress}%</p></div>}
          {(error || message) && <div role={error ? "alert" : "status"} className={"mt-4 w-full max-w-[760px] rounded-lg border p-3 text-xs " + (error ? "border-red-300 bg-red-50 text-red-900" : "border-[#CFC4B7] bg-[#F5F0E9] text-[#514941]")}>{error || message}</div>}
        </section>

        <aside className="border-t border-[#CFC4B7] p-5 lg:border-t-0 lg:border-l">
          <p className="mb-4 text-[10px] font-bold uppercase tracking-[.2em] text-[#765D4B]">Design details</p>
          <label className="mb-2 block text-xs font-semibold">Design name</label>
          <input value={draft.name} onChange={(event) => changeDraft((current) => ({ ...current, name: event.target.value }))} className="mb-5 w-full border border-[#CFC4B7] bg-[#F5F0E9] px-3 py-2 text-sm outline-none focus:border-black" />
          {selected ? <>
            <p className="mb-4 border-b border-[#CFC4B7] pb-3 text-xs font-bold uppercase tracking-widest">{selected.type} selected</p>
            {selected.type === "text" ? <>
              <label className="mb-2 block text-xs">Your writing</label>
              <textarea rows={6} value={selected.text || ""} onFocus={() => setEditingTextId(null)} onChange={(event) => { const text = event.target.value; changeDraft((current) => ({ ...current, layers: current.layers.map((layer) => layer.id === selected.id ? { ...layer, text } : layer) })); }} className="mb-4 w-full border border-[#CFC4B7] bg-[#F5F0E9] p-3 text-sm" />
              <button onClick={() => { remember(); setEditingTextId(selected.id); }} className="mb-4 w-full border border-[#765D4B] px-3 py-2 text-xs font-bold">Edit directly on canvas</button>
              <label className="mb-2 block text-xs">Typeface</label>
              <select value={selected.fontFamily || "Impact"} onChange={(event) => updateSelected({ fontFamily: event.target.value })} className="mb-4 w-full border border-[#CFC4B7] bg-[#F5F0E9] p-2 text-sm">{FONTS.map((font) => <option key={font}>{font}</option>)}</select>
              <label className="mb-2 block text-xs">Font size · {selected.fontSize}</label>
              <input type="range" min="20" max="220" value={selected.fontSize || 92} onChange={(event) => updateSelected({ fontSize: Number(event.target.value) })} className="mb-4 w-full" />
              <label className="mb-2 block text-xs">Text colour</label>
              <div className="mb-3 flex flex-wrap gap-2">{["#000000", "#292522", "#765D4B", "#8B6F5C", "#FFFFFF", "#B65C48", "#66745B", "#D2A85A"].map((color) => <button key={color} aria-label={"Text colour " + color} onClick={() => updateSelected({ fill: color })} className={"h-7 w-7 border " + (selected.fill === color ? "border-black ring-2 ring-black ring-offset-2" : "border-[#B9AA9A]")} style={{ backgroundColor: color }} />)}</div>
              <div className="mb-5 flex items-center gap-2"><input type="color" value={selected.fill || "#000000"} onChange={(event) => updateSelected({ fill: event.target.value })} className="h-9 w-12" /><input value={selected.fill || "#000000"} onChange={(event) => updateSelected({ fill: event.target.value })} className="min-w-0 flex-1 border border-[#CFC4B7] bg-[#F5F0E9] px-2 py-2 text-xs uppercase" /></div>
              <label className="mb-2 block text-xs">Text alignment</label>
              <div className="mb-4 grid grid-cols-3 gap-1">{(["left", "center", "right"] as const).map((align) => <button key={align} onClick={() => updateSelected({ align })} className={"border px-2 py-2 text-xs capitalize " + ((selected.align || "left") === align ? "border-black bg-[#DCD2C6]" : "border-[#CFC4B7]")}>{align}</button>)}</div>
              <label className="mb-2 block text-xs">Line spacing · {Math.round((selected.lineHeight || 1.08) * 100)}%</label>
              <input type="range" min="85" max="180" value={Math.round((selected.lineHeight || 1.08) * 100)} onChange={(event) => updateSelected({ lineHeight: Number(event.target.value) / 100 })} className="mb-4 w-full" />
              <label className="mb-2 block text-xs">Text opacity · {Math.round((selected.opacity ?? 1) * 100)}%</label>
              <input type="range" min="10" max="100" value={Math.round((selected.opacity ?? 1) * 100)} onChange={(event) => updateSelected({ opacity: Number(event.target.value) / 100 })} className="mb-4 w-full" />
              <label className="mb-5 flex items-center gap-2 text-xs"><input type="checkbox" checked={!!selected.shadow} onChange={(event) => updateSelected({ shadow: event.target.checked })} /> Soft text shadow</label>
            </> : selected.type === "image" ? <>
              <p className="mb-3 text-xs leading-5 text-[#765D4B]">Move, resize and rotate this photo on the canvas. Choose how it fills its frame.</p>
              <label className="mb-2 block text-xs">Image fit</label>
              <select value={selected.fit || "cover"} onChange={(event) => updateSelected({ fit: event.target.value as "cover" | "contain" })} className="mb-4 w-full border border-[#CFC4B7] bg-[#F5F0E9] p-2 text-xs"><option value="cover">Fill frame / crop</option><option value="contain">Fit entire photo</option></select>
              <label className="mb-2 block text-xs">Width · {Math.round(selected.width)} px</label>
              <input type="range" min="60" max={draft.width * 1.5} value={Math.round(selected.width)} onChange={(event) => { const width = Number(event.target.value); updateSelected({ width, height: width / Math.max(0.01, selected.width / selected.height) }); }} className="mb-4 w-full" />
              <label className="mb-2 block text-xs">Opacity · {Math.round((selected.opacity ?? 1) * 100)}%</label>
              <input type="range" min="10" max="100" value={Math.round((selected.opacity ?? 1) * 100)} onChange={(event) => updateSelected({ opacity: Number(event.target.value) / 100 })} className="mb-4 w-full" />
            </> : <>
              <label className="mb-2 block text-xs">Shape</label>
              <select value={selected.shape || "rectangle"} onChange={(event) => updateSelected({ shape: event.target.value as "rectangle" | "circle" })} className="mb-4 w-full border border-[#CFC4B7] bg-[#F5F0E9] p-2 text-xs"><option value="rectangle">Rectangle</option><option value="circle">Ellipse</option></select>
              <label className="mb-2 block text-xs">Fill colour</label><input type="color" value={selected.fill || "#765D4B"} onChange={(event) => updateSelected({ fill: event.target.value })} className="mb-4 h-9 w-14" />
              <label className="mb-2 block text-xs">Opacity · {Math.round((selected.opacity ?? 1) * 100)}%</label><input type="range" min="10" max="100" value={Math.round((selected.opacity ?? 1) * 100)} onChange={(event) => updateSelected({ opacity: Number(event.target.value) / 100 })} className="mb-4 w-full" />
            </>}
            <label className="mb-2 block text-xs">Rotation · {Math.round(selected.rotation)}°</label>
            <input type="range" min="-180" max="180" value={Math.round(selected.rotation)} onChange={(event) => updateSelected({ rotation: Number(event.target.value) })} className="mb-5 w-full" />
            <div className="mb-5 grid grid-cols-2 gap-2"><button onClick={() => updateSelected({ x: (draft.width - selected.width) / 2 })} className="border border-[#CFC4B7] px-2 py-2 text-xs">Center horizontally</button><button onClick={() => updateSelected({ y: (draft.height - selected.height) / 2 })} className="border border-[#CFC4B7] px-2 py-2 text-xs">Center vertically</button></div>
            <button onClick={removeSelected} className="w-full border border-[#9C6558] px-3 py-3 text-xs font-bold uppercase tracking-wider text-[#8B3327]">Delete layer</button>
          </> : <p className="text-xs leading-6 text-[#765D4B]">Select a text, photo or shape layer on the canvas or in the layer list. Double-click text on the canvas to type directly.</p>}

          <div className="mt-8 border-t border-[#CFC4B7] pt-5">
            <p className="mb-3 text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">Save a finished photo</p>
            {projects.length > 0 ? <>
              <select value={projectId} onChange={(event) => setProjectId(event.target.value)} className="mb-2 w-full border border-[#CFC4B7] bg-[#F5F0E9] p-2 text-xs">{projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}</select>
              <button onClick={() => void saveToLibrary()} disabled={savingToLibrary || busy} className="w-full bg-[#292522] px-3 py-3 text-xs font-bold uppercase tracking-wider text-white disabled:opacity-40">{savingToLibrary ? "Saving…" : "Save PNG to Creative Library"}</button>
            </> : <p className="text-[10px] leading-5 text-[#765D4B]">No Studio project is available for cloud saving. You can still save a local draft or export a PNG.</p>}
          </div>
          <div className="mt-6 border-t border-[#CFC4B7] pt-5"><p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">Draft storage</p><p className="mt-2 text-[10px] leading-5 text-[#6B625A]">Save draft keeps this design in this browser. Save PNG to Creative Library stores a private photo in your Studio project. Video source files are not embedded in browser drafts; re-select them after reopening.</p></div>
        </aside>
      </div>
      {!hydrated && <div className="sr-only">Loading your draft</div>}
    </main>
  );
}
