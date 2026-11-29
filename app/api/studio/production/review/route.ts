import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const JOB_ID = "557f1bad-ccfe-4f0d-a764-6480b3218040";
const TASK_ID = "2ef3eab0-32fa-4e9a-8d1b-a113251e6689";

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

export async function GET() {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });

  const { data: job, error } = await founder.supabase
    .from("studio_production_jobs")
    .select("id,project_id,manifest,status")
    .eq("id", JOB_ID)
    .eq("user_id", founder.userId)
    .single();
  if (error || !job || job.manifest?.voice?.status !== "rendered_private") {
    return NextResponse.json({ error: "Private narration is not available for review." }, { status: 404 });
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
  const karCharacter = characters.find((character: any) => character.name === "Kar AI" && character.image_url) || null;
  const miniKarCharacter = characters.find((character: any) => character.name === "Mini Kar" && character.image_url) || null;

  const voice = job.manifest.voice;
  const slides = Array.isArray(job.manifest?.slides) ? job.manifest.slides : [];
  const slideCards = await Promise.all(slides.map(async (slide: any) => {
    const assetId = String(slide?.artwork?.asset_id || "");
    let artworkUrl: string | null = null;
    if (assetId) {
      const { data: asset } = await founder.supabase.from("studio_assets").select("storage_path").eq("id", assetId).maybeSingle();
      if (asset?.storage_path) {
        const { data } = await founder.supabase.storage.from("studio-assets").createSignedUrl(asset.storage_path, 3600);
        artworkUrl = data?.signedUrl || null;
      }
    }
    return { slide_number: Number(slide.slide_number || slide.number || 0), dialogue: String(slide.dialogue || ""), on_image_text: String(slide.on_image_text || ""), artwork_url: artworkUrl, artwork_name: String(slide?.artwork?.file_name || "") };
  }));
  // The six approved Kar + Mini Kar duo scenes, in the approved Asset Library order.
  const duoArtworkIds = [
    "0e4c8be2-2c55-4298-87fe-dfa260ac8dba", // Wistful Moments in a Cozy Reading Nook
    "ccb0ccd3-29da-4a7c-9ea9-d69ffc142b14", // Rainy Window Mother-Daughter Portrait
    "575e69e0-1409-473e-a78e-b7902b156e68", // Rainy Window Kinship
    "d2f6f4e3-2c5f-40db-b360-8abc9b638e70", // Rainy Window Comfort
    "9d198bae-eb72-48dd-95c2-057bce7c55f8", // Embraced by the Dusk Tide
    "46d7d9ec-9cd5-4201-9364-31e781a1473c", // Autumn Walk Through Golden Woods
  ];
  const { data: duoAssets } = await founder.supabase
    .from("studio_assets")
    .select("id,file_name,storage_path,approval_status")
    .eq("project_id", job.project_id)
    .eq("asset_type", "slide_artwork")
    .eq("approval_status", "approved")
    .in("id", duoArtworkIds);
  const duoArtworkById = new Map<string, { file_name: string; url: string }>();
  await Promise.all((duoAssets || []).map(async (asset: any) => {
    const { data } = await founder.supabase.storage.from("studio-assets").createSignedUrl(asset.storage_path, 3600);
    if (data?.signedUrl) duoArtworkById.set(String(asset.id), { file_name: String(asset.file_name), url: data.signedUrl });
  }));
  // Use the six duo artworks for scenes 1–6. Keep the approved closing artwork for scene 7.
  duoArtworkIds.slice(0, 6).forEach((id, index) => {
    const duo = duoArtworkById.get(id);
    if (duo && slideCards[index]) {
      slideCards[index] = { ...slideCards[index], artwork_url: duo.url, artwork_name: duo.file_name };
    }
  });

  const storage = founder.supabase.storage.from("studio-production");
  const [audio, alignmentFile, review] = await Promise.all([
    storage.createSignedUrl(String(voice.audio_path), 3600),
    storage.download(String(voice.alignment_path)),
    founder.supabase.rpc("studio_content_review_get", { p_task_id: TASK_ID }),
  ]);
  if (audio.error || !audio.data?.signedUrl || alignmentFile.error || !alignmentFile.data) {
    return NextResponse.json({ error: "Private narration or timing data could not be loaded." }, { status: 503 });
  }
  let alignment: any;
  try { alignment = JSON.parse(await alignmentFile.data.text()); } catch {
    return NextResponse.json({ error: "Narration timing data is unreadable." }, { status: 503 });
  }

  const scriptCaption = typeof review.data?.package?.scriptwriter?.caption === "string"
    ? review.data.package.scriptwriter.caption
    : null;

  const dialogueSlides = Array.isArray(job.manifest?.slides) ? job.manifest.slides : [];
  const miniKarDialogue = dialogueSlides.flatMap((slide: any) => {
    const raw = typeof slide?.dialogue === "string" ? slide.dialogue.trim() : "";
    const normalized = raw.toLowerCase();
    if (!normalized.startsWith("mini kar:")) return [];
    const text = raw.slice("Mini Kar:".length).trim().replace(/^['"]|['"]$/g, "");
    return text ? [{
      slide_number: Number(slide.slide_number || slide.number || 0),
      text,
      on_image_text: typeof slide.on_image_text === "string" ? slide.on_image_text : null,
    }] : [];
  });

  const miniVoice = job.manifest?.mini_kar_voice;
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
    job_id: JOB_ID,
    title: String(job.manifest?.title || "Private production"),
    slides: slideCards,
    characters: { kar: karCharacter, mini_kar: miniKarCharacter },
    aspect_ratio: "9:16",
    video_url: videoUrl,
    video_download_url: videoDownloadUrl,
    video_mime_type: videoMimeType,
    video_status: String(job.manifest?.video?.status || "not_assembled"),
    founder_review_status: String(job.manifest?.founder_review?.status || "awaiting_review"),
    founder_review_note: String(job.manifest?.founder_review?.note || ""),
    status: "rendered_private",
    audio_url: audio.data.signedUrl,
    duration_seconds: Math.max(0, ...((alignment.character_end_times_seconds || []).map((n: number) => Number(n) || 0))),
    words: alignedWords(alignment),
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
    video_assembled: false,
  });
}
