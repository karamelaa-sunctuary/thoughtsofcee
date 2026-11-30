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
    if (/\\s/.test(char)) {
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

export async function GET() {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });

  const { data: job, error } = await founder.supabase
    .from("studio_production_jobs")
    .select("id,task_id,project_id,manifest,status,created_at")
    .eq("user_id", founder.userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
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
    const assetId = String(slide?.artwork?.asset_id || "");
    let artworkUrl: string | null = null;
    if (assetId) {
      const { data: asset } = await founder.supabase.from("studio_assets")
        .select("storage_path").eq("id", assetId).eq("project_id", job.project_id).maybeSingle();
      if (asset?.storage_path) {
        const { data } = await founder.supabase.storage.from("studio-assets").createSignedUrl(asset.storage_path, 3600);
        artworkUrl = data?.signedUrl || null;
      }
    }
    return {
      slide_number: Number(slide.slide_number || slide.number || 0),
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
