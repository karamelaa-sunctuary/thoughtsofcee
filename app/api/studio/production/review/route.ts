import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function alignedWords(alignment: any) {
  const chars: string[] = Array.isArray(alignment?.characters) ? alignment.characters : [];
  const starts: number[] = Array.isArray(alignment?.character_start_times_seconds) ? alignment.character_start_times_seconds : [];
  const ends: number[] = Array.isArray(alignment?.character_end_times_seconds) ? alignment.character_end_times_seconds : [];
  const words: { text: string; start: number; end: number }[] = [];
  let text = "", start = 0, end = 0;
  chars.forEach((char, i) => {
    if (/\s/.test(char)) {
      if (text) words.push({ text, start, end });
      text = "";
      return;
    }
    if (!text) start = Number(starts[i] || 0);
    text += char;
    end = Number(ends[i] || starts[i] || end);
  });
  if (text) words.push({ text, start, end });
  return words;
}

const FONT_FAMILIES = ["Arial", "Georgia", "Impact", "Courier New", "Trebuchet MS", "Times New Roman"] as const;
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export async function PATCH(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });
  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid editor settings." }, { status: 400 }); }
  const jobId = typeof body?.job_id === "string" ? body.job_id : "";
  const input = body?.editor_state;
  if (!/^[0-9a-f-]{36}$/i.test(jobId) || !input || typeof input !== "object" || !Array.isArray(input.slides) || input.slides.length > 20) {
    return NextResponse.json({ error: "A valid private production and editor project are required." }, { status: 400 });
  }
  const fontFamily = FONT_FAMILIES.includes(input.fontFamily) ? input.fontFamily : "Arial";
  const color = (value: unknown, fallback: string) => typeof value === "string" && HEX_COLOR.test(value) ? value : fallback;
  const number = (value: unknown, min: number, max: number, fallback: number) => {
    const n = Number(value); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  };
  const slides = input.slides.map((slide: any, index: number) => ({
    slide_number: number(slide?.slide_number, 1, 20, index + 1),
    asset_id: typeof slide?.asset_id === "string" && /^[0-9a-f-]{36}$/i.test(slide.asset_id) ? slide.asset_id : null,
    screen_text: typeof slide?.screen_text === "string" ? slide.screen_text.slice(0, 500) : "",
    text_layers: Array.isArray(slide?.text_layers) ? slide.text_layers.slice(0, 30).map((layer: any, layerIndex: number) => ({
      id: typeof layer?.id === "string" ? layer.id.slice(0, 80) : "scene-" + (slide?.slide_number || index + 1) + "-text-" + layerIndex,
      text: typeof layer?.text === "string" ? layer.text.slice(0, 500) : "",
      x: number(layer?.x, 0, 100, 50),
      y: number(layer?.y, 0, 100, 50),
      width: number(layer?.width, 20, 100, 82),
      rotation: number(layer?.rotation, -45, 45, 0),
      fontFamily: FONT_FAMILIES.includes(layer?.fontFamily) ? layer.fontFamily : "Arial",
      fontSize: number(layer?.fontSize, 16, 220, 62),
      fontColor: color(layer?.fontColor, "#FFFFFF"),
      fontWeight: layer?.fontWeight === "normal" ? "normal" : "bold",
      textAlign: ["left", "center", "right"].includes(layer?.textAlign) ? layer.textAlign : "center",
      opacity: number(layer?.opacity, 0.1, 1, 1),
    })) : [],
    caption_text: typeof slide?.caption_text === "string" ? slide.caption_text.slice(0, 500) : "",
    duration_seconds: number(slide?.duration_seconds, 2, 30, 5),
    zoom: number(slide?.zoom, 1, 1.6, 1.04),
    position_x: number(slide?.position_x, 0, 100, 50),
    position_y: number(slide?.position_y, 0, 100, 50),
    image_fit: slide?.image_fit === "contain" ? "contain" : "cover",
    show_speaker: slide?.show_speaker !== false,
    show_caption: slide?.show_caption !== false,
    text_x: number(slide?.text_x, 0, 100, 50),
    text_y: number(slide?.text_y, 0, 100, 50),
    text_rotation: number(slide?.text_rotation, -45, 45, 0),
    speaker_x: number(slide?.speaker_x, 0, 100, 18),
    speaker_y: number(slide?.speaker_y, 0, 100, 88),
  }));
  const assetIds = Array.from(new Set(slides.map((slide: any) => slide.asset_id).filter(Boolean)));
  if (assetIds.length) {
    const { data: ownedAssets, error: assetError } = await founder.supabase.from("studio_assets")
      .select("id").eq("user_id", founder.userId).eq("approval_status", "approved").in("id", assetIds);
    if (assetError || (ownedAssets ?? []).length !== assetIds.length) {
      return NextResponse.json({ error: "Only your approved Creative Library images can be used in a saved edit." }, { status: 400 });
    }
  }
  const soundtrackPath = typeof input.soundtrack?.storage_path === "string" ? input.soundtrack.storage_path : "";
  if (soundtrackPath && (!soundtrackPath.startsWith(founder.userId + "/") || !soundtrackPath.toLowerCase().endsWith(".mp3") || input.soundtrack.rights_confirmed !== true)) {
    return NextResponse.json({ error: "The soundtrack must be an MP3 uploaded to your private production vault with usage rights confirmed." }, { status: 400 });
  }
  const soundtrack = soundtrackPath
    ? { storage_path: soundtrackPath, title: String(input.soundtrack.title || "Founder soundtrack").slice(0, 120), mime_type: "audio/mpeg", rights_confirmed: true }
    : null;
  const editorState = {
    version: 1,
    title: typeof input.title === "string" ? input.title.slice(0, 120) : "Thoughts of Cee",
    title_x: number(input.title_x, 0, 100, 50),
    title_y: number(input.title_y, 0, 100, 8),
    brand_x: number(input.brand_x, 0, 100, 50),
    brand_y: number(input.brand_y, 0, 100, 5),
    caption_x: number(input.caption_x, 0, 100, 50),
    caption_y: number(input.caption_y, 0, 100, 91),
    fontFamily,
    fontSize: number(input.fontSize, 28, 104, 62),
    fontWeight: input.fontWeight === "normal" ? "normal" : "bold",
    fontColor: color(input.fontColor, "#FFFFFF"),
    textAlign: ["left", "center", "right"].includes(input.textAlign) ? input.textAlign : "center",
    textPosition: ["top", "center", "bottom"].includes(input.textPosition) ? input.textPosition : "center",
    textAnimation: ["none", "fade", "typewriter"].includes(input.textAnimation) ? input.textAnimation : "typewriter",
    overlayOpacity: number(input.overlayOpacity, 0, 0.85, 0.32),
    showBrand: input.showBrand !== false,
    showDialogueCaptions: input.showDialogueCaptions !== false,
    karVolume: number(input.karVolume, 0, 1.5, 0.85),
    miniVolume: number(input.miniVolume, 0, 1.5, 0.85),
    musicVolume: number(input.musicVolume, 0, 1, 0.18),
    musicFadeIn: number(input.musicFadeIn, 0, 8, 1.2),
    musicFadeOut: number(input.musicFadeOut, 0, 12, 2),
    soundtrack,
    slides,
    updated_at: new Date().toISOString(),
  };
  const { data: job, error: jobError } = await founder.supabase.from("studio_production_jobs")
    .select("id,manifest").eq("id", jobId).eq("user_id", founder.userId).maybeSingle();
  if (jobError || !job || job.manifest?.publication_status !== "private") {
    return NextResponse.json({ error: "The private production could not be found." }, { status: 404 });
  }
  const manifest = { ...(job.manifest || {}), editor_state: editorState, publication_status: "private" };
  const { error: saveError } = await founder.supabase.from("studio_production_jobs")
    .update({ manifest, updated_at: new Date().toISOString() }).eq("id", jobId).eq("user_id", founder.userId);
  if (saveError) return NextResponse.json({ error: "Editor settings could not be saved." }, { status: 503 });
  return NextResponse.json({ ok: true, saved: true, editor_state: editorState });
}

export async function GET(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });

  const requestedJobId = new URL(request.url).searchParams.get("job_id");
  let jobQuery = founder.supabase.from("studio_production_jobs")
    .select("id,task_id,project_id,manifest,status,created_at")
    .eq("user_id", founder.userId);
  if (requestedJobId && /^[0-9a-f-]{36}$/i.test(requestedJobId)) jobQuery = jobQuery.eq("id", requestedJobId);
  const { data: job, error } = await jobQuery.order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error || !job || !job.task_id || job.manifest?.publication_status !== "private") {
    return NextResponse.json({ error: "The latest private production is not available for review." }, { status: 404 });
  }

  const { data: characterAssets } = await founder.supabase
    .from("studio_assets")
    .select("id,file_name,storage_path,character_name,approval_status")
    .eq("project_id", job.project_id)
    .eq("asset_type", "character_reference")
    .eq("approval_status", "approved")
    .in("character_name", ["Kar AI", "Mini Kar"]);
  const characters = await Promise.all((characterAssets || []).map(async (asset: any) => {
    const { data } = await founder.supabase.storage.from("studio-assets").createSignedUrl(asset.storage_path, 3600);
    return { name: String(asset.character_name), file_name: String(asset.file_name), image_url: data?.signedUrl || null };
  }));

  const slides = Array.isArray(job.manifest?.slides) ? job.manifest.slides : [];
  const slideCards = await Promise.all(slides.map(async (slide: any) => {
    const editedSlide = Array.isArray(job.manifest?.editor_state?.slides)
      ? job.manifest.editor_state.slides.find((item: any) => Number(item.slide_number) === Number(slide.slide_number || slide.number || 0))
      : null;
    const assetId = String(editedSlide?.asset_id || slide?.artwork?.asset_id || "");
    let artworkUrl: string | null = null;
    if (assetId) {
      const { data: asset } = await founder.supabase.from("studio_assets")
        .select("storage_path").eq("id", assetId).eq("user_id", founder.userId).eq("approval_status", "approved").maybeSingle();
      if (asset?.storage_path) {
        const { data } = await founder.supabase.storage.from("studio-assets").createSignedUrl(asset.storage_path, 3600);
        artworkUrl = data?.signedUrl || null;
      }
    }
    return {
      slide_number: Number(slide.slide_number || slide.number || 0),
      artwork_asset_id: assetId || null,
      dialogue: String(slide.dialogue || ""),
      on_image_text: String(slide.on_image_text || ""),
      artwork_url: artworkUrl,
      artwork_name: String(slide?.artwork?.file_name || ""),
    };
  }));

  const storage = founder.supabase.storage.from("studio-production");
  const voice = job.manifest?.voice || null;
  let audioUrl: string | null = null;
  let words: { text: string; start: number; end: number }[] = [];
  let duration = 0;
  if (voice?.status === "rendered_private" && voice.audio_path && voice.alignment_path) {
    const [audio, alignmentFile] = await Promise.all([
      storage.createSignedUrl(String(voice.audio_path), 3600),
      storage.download(String(voice.alignment_path)),
    ]);
    if (!audio.error && audio.data?.signedUrl && !alignmentFile.error && alignmentFile.data) {
      try {
        const alignment = JSON.parse(await alignmentFile.data.text());
        audioUrl = audio.data.signedUrl;
        words = alignedWords(alignment);
        duration = Math.max(0, ...((alignment.character_end_times_seconds || []).map((n: number) => Number(n) || 0)));
      } catch {
        audioUrl = null;
        words = [];
        duration = 0;
      }
    }
  }

  const { data: review } = await founder.supabase.rpc("studio_content_review_get", { p_task_id: job.task_id });
  const scriptCaption = typeof review?.package?.scriptwriter?.caption === "string"
    ? review.package.scriptwriter.caption
    : null;
  const miniKarDialogue = slides.flatMap((slide: any) => {
    const raw = typeof slide?.dialogue === "string" ? slide.dialogue.trim() : "";
    if (!raw.toLowerCase().startsWith("mini kar:")) return [];
    const text = raw.slice("Mini Kar:".length).trim().replace(/^['"]|['"]$/g, "");
    return text ? [{ slide_number: Number(slide.slide_number || slide.number || 0), text, on_image_text: typeof slide.on_image_text === "string" ? slide.on_image_text : null }] : [];
  });

  const miniVoice = job.manifest?.mini_kar_voice || null;
  let miniKarAudioUrl: string | null = null;
  let miniKarWords: { text: string; start: number; end: number }[] = [];
  let miniKarDuration = 0;
  if (miniVoice?.status === "rendered_private" && miniVoice.audio_path && miniVoice.alignment_path) {
    const [miniAudio, miniAlignmentFile] = await Promise.all([
      storage.createSignedUrl(String(miniVoice.audio_path), 3600),
      storage.download(String(miniVoice.alignment_path)),
    ]);
    if (!miniAudio.error && miniAudio.data?.signedUrl && !miniAlignmentFile.error && miniAlignmentFile.data) {
      try {
        const miniAlignment = JSON.parse(await miniAlignmentFile.data.text());
        miniKarAudioUrl = miniAudio.data.signedUrl;
        miniKarWords = alignedWords(miniAlignment);
        miniKarDuration = Math.max(0, ...((miniAlignment.character_end_times_seconds || []).map((n: number) => Number(n) || 0)));
      } catch {
        miniKarAudioUrl = null;
      }
    }
  }

  let videoUrl: string | null = null;
  let videoDownloadUrl: string | null = null;
  const videoPath = typeof job.manifest?.video?.storage_path === "string" ? job.manifest.video.storage_path : null;
  const videoMimeType = typeof job.manifest?.video?.mime_type === "string" ? job.manifest.video.mime_type : "video/webm";
  const videoExtension = videoMimeType === "video/mp4" ? "mp4" : "webm";
  if (videoPath && job.manifest?.video?.status === "rendered_private") {
    const [{ data: videoSigned }, { data: videoDownload }] = await Promise.all([
      storage.createSignedUrl(videoPath, 3600),
      storage.createSignedUrl(videoPath, 3600, { download: `thoughts-of-cee-private-preview.${videoExtension}` }),
    ]);
    videoUrl = videoSigned?.signedUrl || null;
    videoDownloadUrl = videoDownload?.signedUrl || null;
  }

  const editorState = job.manifest?.editor_state && typeof job.manifest.editor_state === "object" ? { ...job.manifest.editor_state } : null;
  if (editorState?.soundtrack?.storage_path) {
    const { data: musicSigned } = await storage.createSignedUrl(String(editorState.soundtrack.storage_path), 3600);
    editorState.soundtrack = { ...editorState.soundtrack, signed_url: musicSigned?.signedUrl || null };
  }
  const storedVideoVersions = Array.isArray(job.manifest?.video_versions) ? job.manifest.video_versions.slice(-10).reverse() : [];
  const videoVersions = await Promise.all(storedVideoVersions.map(async (version: any) => {
    const signedVersionPromise = typeof version?.storage_path === "string"
      ? storage.createSignedUrl(version.storage_path, 3600)
      : Promise.resolve({ data: null });
    const versionEditorState = version?.editor_state && typeof version.editor_state === "object"
      ? { ...version.editor_state }
      : null;
    const soundtrackPath = typeof versionEditorState?.soundtrack?.storage_path === "string"
      ? versionEditorState.soundtrack.storage_path
      : null;
    const soundtrackPromise = soundtrackPath
      ? storage.createSignedUrl(soundtrackPath, 3600)
      : Promise.resolve({ data: null });
    const [{ data: signedVersion }, { data: signedMusic }] = await Promise.all([signedVersionPromise, soundtrackPromise]);
    if (versionEditorState?.soundtrack && soundtrackPath) {
      versionEditorState.soundtrack = { ...versionEditorState.soundtrack, signed_url: signedMusic?.signedUrl || null };
    }
    return {
      ...version,
      signed_url: signedVersion?.signedUrl || null,
      editor_state: versionEditorState,
    };
  }));

  return NextResponse.json({
    ok: true,
    job_id: job.id,
    task_id: job.task_id,
    title: String(job.manifest?.title || "Private production"),
    slides: slideCards,
    characters: {
      kar: characters.find((character: any) => character.name === "Kar AI" && character.image_url) || null,
      mini_kar: characters.find((character: any) => character.name === "Mini Kar" && character.image_url) || null,
    },
    aspect_ratio: "9:16",
    video_url: videoUrl,
    video_download_url: videoDownloadUrl,
    video_mime_type: videoMimeType,
    video_versions: videoVersions,
    editor_state: editorState,
    video_status: String(job.manifest?.video?.status || "not_assembled"),
    founder_review_status: String(job.manifest?.founder_review?.status || "awaiting_review"),
    founder_review_note: String(job.manifest?.founder_review?.note || ""),
    production_status: String(job.status || "unknown"),
    voice_status: String(voice?.status || "not_rendered"),
    voice_style: String(voice?.voice_style || voice?.voice || ""),
    audio_url: audioUrl,
    duration_seconds: duration,
    words,
    script_caption: scriptCaption,
    mini_kar_dialogue: miniKarDialogue,
    mini_kar_voice: miniVoice ? { name: miniVoice.name, status: miniVoice.status, character_count: miniVoice.character_count || null } : null,
    mini_kar_audio_url: miniKarAudioUrl,
    mini_kar_words: miniKarWords,
    mini_kar_duration_seconds: miniKarDuration,
    narration_scope: miniVoice?.status === "rendered_private"
      ? "Separate private narration tracks for Kar and Mini Kar, with independent word timing."
      : "Kar dialogue is narrated; Mini Kar dialogue remains on-screen text until her separate voice is rendered.",
    published: false,
    video_assembled: Boolean(videoUrl),
  });
}
