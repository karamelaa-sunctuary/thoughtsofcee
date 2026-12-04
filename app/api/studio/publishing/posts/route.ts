import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getFounderContext } from "@/lib/supabase/founder";
import { bufferGraphQL, safeErrorMessage } from "@/lib/studio/buffer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PLATFORMS = new Set(["instagram", "facebook", "tiktok"]);

export async function GET() {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified Founder identity required." }, { status: 401 });
  const { data, error } = await founder.supabase.from("social_posts")
    .select("id,platform,caption,scheduled_at,status,media,metadata,created_at,updated_at,external_post_id,error_message,published_at")
    .eq("user_id", founder.userId)
    .order("created_at", { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: "Publishing queue could not be loaded." }, { status: 503 });
  const items = await Promise.all((data ?? []).map(async (post) => {
    const assetIds = Array.isArray(post.metadata?.asset_ids) ? post.metadata.asset_ids.filter((value: unknown): value is string => typeof value === "string") : [];
    const videoJobId = typeof post.metadata?.video_job_id === "string" ? post.metadata.video_job_id : "";
    if (!assetIds.length && !videoJobId) return { ...post, media_preview: [], video_preview: null };
    let previews: Array<{ id: string; file_name: string; url: string | null }> = [];
    if (assetIds.length) {
      const { data: assets } = await founder.supabase.from("studio_assets")
        .select("id,storage_path,file_name,character_name").eq("user_id", founder.userId).in("id", assetIds);
      previews = await Promise.all((assets ?? []).map(async (asset) => {
        const { data: signed } = await founder.supabase.storage.from("studio-assets").createSignedUrl(asset.storage_path, 3600);
        return { id: asset.id, file_name: asset.character_name || asset.file_name, url: signed?.signedUrl ?? null };
      }));
    }
    let videoPreview = null;
    if (videoJobId) {
      const { data: job } = await founder.supabase.from("studio_production_jobs").select("manifest")
        .eq("id", videoJobId).eq("user_id", founder.userId).maybeSingle();
      const savedPath = typeof post.metadata?.video_storage_path === "string" ? post.metadata.video_storage_path : "";
      const videoPath = savedPath || (typeof job?.manifest?.video?.storage_path === "string" ? job.manifest.video.storage_path : "");
      if (videoPath) {
        const { data: signedVideo } = await founder.supabase.storage.from("studio-production").createSignedUrl(videoPath, 3600);
        videoPreview = signedVideo?.signedUrl ?? null;
      }
    }
    return { ...post, media_preview: previews, video_preview: videoPreview };
  }));
  return NextResponse.json({ items, publishingEnabled: Boolean(process.env.BUFFER_API_KEY) });
}

export async function POST(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified Founder identity required." }, { status: 401 });
  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid post details." }, { status: 400 }); }

  const platform = String(body?.platform ?? "").toLowerCase();
  const channelId = typeof body?.channelId === "string" ? body.channelId.trim() : "";
  const organizationId = typeof body?.organizationId === "string" ? body.organizationId.trim() : "";
  const caption = typeof body?.caption === "string" ? body.caption.trim() : "";
  const scheduledAt = typeof body?.scheduledAt === "string" ? new Date(body.scheduledAt) : null;
  const assetIds = Array.isArray(body?.assetIds) ? body.assetIds.filter((id: unknown): id is string => typeof id === "string") : [];
  const videoJobId = typeof body?.videoJobId === "string" ? body.videoJobId.trim() : "";
  const contentTitle = typeof body?.contentTitle === "string" ? body.contentTitle.trim().slice(0, 120) : "";
  const requestedContentPieceId = typeof body?.contentPieceId === "string" ? body.contentPieceId.trim() : "";
  const isAiGeneratedTikTok = body?.isAiGeneratedTikTok === true;

  if (!PLATFORMS.has(platform) || !channelId || !organizationId || !caption || caption.length > 5000 || assetIds.length > 10 || assetIds.some((id: string) => !/^[0-9a-f-]{36}$/i.test(id)) || (videoJobId && !/^[0-9a-f-]{36}$/i.test(videoJobId)) || (videoJobId && assetIds.length > 0) || !contentTitle || (requestedContentPieceId && !/^[0-9a-f-]{36}$/i.test(requestedContentPieceId))) {
    return NextResponse.json({ error: "Choose a supported platform, connected channel, organisation and caption (up to 5,000 characters)." }, { status: 400 });
  }
  if ((platform === "instagram" || platform === "tiktok") && !videoJobId && assetIds.length === 0) {
    return NextResponse.json({ error: "Instagram and TikTok posts need an approved image or video." }, { status: 400 });
  }
  if (!/^[A-Za-z0-9_:-]+$/.test(organizationId) || !/^[A-Za-z0-9_:-]+$/.test(channelId)) {
    return NextResponse.json({ error: "The selected Buffer destination is invalid." }, { status: 400 });
  }
  if (!scheduledAt || Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() < Date.now() + 5 * 60_000) {
    return NextResponse.json({ error: "Choose a publishing time at least five minutes in the future." }, { status: 400 });
  }

  let channelName = "";
  let channelType: string | null = null;
  let schedulingType: "automatic" | "notification" = "automatic";
  try {
    const data = await bufferGraphQL<{ channels?: Array<{
      id: string; service: string; name: string; type?: string | null;
      hasActiveMemberDevice?: boolean | null; isDisconnected?: boolean; isLocked?: boolean; isQueuePaused?: boolean;
      metadata?: { defaultToReminders?: boolean | null } | null;
    }> }>(
      `query FounderStudioVerifyChannel {
        channels(input: { organizationId: ${JSON.stringify(organizationId)} }) {
          id service name type hasActiveMemberDevice isDisconnected isLocked isQueuePaused
          metadata { ... on InstagramMetadata { defaultToReminders } ... on TiktokMetadata { defaultToReminders } }
        }
      }`,
    );
    const channel = data.channels?.find((item) => item.id === channelId && item.service.toLowerCase() === platform);
    if (!channel) return NextResponse.json({ error: "That channel is not connected to this Buffer organisation." }, { status: 400 });
    if (channel.isDisconnected) return NextResponse.json({ error: "This channel is disconnected in Buffer. Reconnect it before preparing posts." }, { status: 409 });
    if (channel.isLocked) return NextResponse.json({ error: "This channel is locked by the Buffer organisation plan and cannot accept posts." }, { status: 409 });
    if (channel.isQueuePaused) return NextResponse.json({ error: "This channel's Buffer queue is paused. Resume it in Buffer before preparing posts." }, { status: 409 });
    channelName = channel.name;
    channelType = channel.type ?? null;
    const requiresReminder = (platform === "instagram" && channel.type === "profile") || (platform === "facebook" && channel.type === "group");
    const prefersReminder = (platform === "instagram" || platform === "tiktok") && channel.metadata?.defaultToReminders === true;
    schedulingType = requiresReminder || prefersReminder ? "notification" : "automatic";
    if (schedulingType === "notification" && channel.hasActiveMemberDevice === false) {
      return NextResponse.json({ error: "This channel is set to reminder publishing, but Buffer reports no active member device. Install and sign in to the Buffer mobile app before preparing posts." }, { status: 409 });
    }
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error) }, { status: 503 });
  }

  let approvedAssets: Array<{ id: string; file_name: string; mime_type: string; size_bytes: number }> = [];
  if (assetIds.length) {
    const { data, error } = await founder.supabase.from("studio_assets")
      .select("id,file_name,mime_type,size_bytes")
      .eq("user_id", founder.userId).eq("approval_status", "approved").in("id", assetIds);
    if (error || !data || data.length !== assetIds.length) {
      return NextResponse.json({ error: "Every selected image must be an approved asset in your Creative Library." }, { status: 400 });
    }
    approvedAssets = data;
  }

  let contentPieceId = randomUUID();
  if (requestedContentPieceId) {
    const { data: existingPiece, error: pieceError } = await founder.supabase.from("social_posts")
      .select("id,metadata").eq("user_id", founder.userId)
      .eq("metadata->>content_piece_id", requestedContentPieceId).limit(1).maybeSingle();
    if (pieceError || !existingPiece || existingPiece.metadata?.content_piece_title !== contentTitle) return NextResponse.json({ error: "Choose an existing content piece and keep its title unchanged, or start a new piece." }, { status: 404 });
    contentPieceId = requestedContentPieceId;
  }

  let approvedVideo: { id: string; title: string; mime_type: string; size_bytes: number; storage_path: string; version: number } | null = null;
  if (videoJobId) {
    const { data: job, error: jobError } = await founder.supabase.from("studio_production_jobs")
      .select("id,manifest").eq("id", videoJobId).eq("user_id", founder.userId)
      .eq("manifest->founder_review->>status", "approved_private")
      .eq("manifest->video->>status", "rendered_private").maybeSingle();
    const mimeType = typeof job?.manifest?.video?.mime_type === "string" ? job.manifest.video.mime_type : "";
    const sizeBytes = Number(job?.manifest?.video?.size_bytes || job?.manifest?.video?.bytes || 0);
    if (jobError || !job || !["video/webm", "video/mp4"].includes(mimeType) || !job.manifest?.video?.storage_path || sizeBytes > 50 * 1024 * 1024) {
      return NextResponse.json({ error: "Choose a final Founder-approved video under 50 MB from Production." }, { status: 400 });
    }
    approvedVideo = { id: job.id, title: String(job.manifest?.title || job.manifest?.video?.title || "Approved production video"), mime_type: mimeType, size_bytes: sizeBytes, storage_path: String(job.manifest.video.storage_path), version: Number(job.manifest.video.version || 0) };
  }

  const now = new Date().toISOString();
  const { data: post, error: postError } = await founder.supabase.from("social_posts").insert({
    user_id: founder.userId, platform, caption, scheduled_at: scheduledAt.toISOString(),
    status: "pending_approval", media: approvedVideo
      ? [{ asset_id: approvedVideo.id, type: "video", file_name: approvedVideo.title, mime_type: approvedVideo.mime_type, size_bytes: approvedVideo.size_bytes }]
      : approvedAssets.map((asset) => ({ asset_id: asset.id, type: "image", file_name: asset.file_name, mime_type: asset.mime_type, size_bytes: asset.size_bytes })),
    metadata: {
      provider: "buffer", buffer_channel_id: channelId, buffer_organization_id: organizationId,
      founder_approval_required: true, publishing_state: "awaiting_founder_approval",
      created_from: "founder_studio", content_type: approvedVideo ? "video" : approvedAssets.length ? "image" : "text",
      buffer_channel_name: channelName, buffer_channel_type: channelType,
      scheduling_type: schedulingType,
      asset_ids: approvedAssets.map((asset) => asset.id),
      video_job_id: approvedVideo?.id ?? null,
      video_storage_path: approvedVideo?.storage_path ?? null,
      video_version: approvedVideo?.version ?? null,
      video_mime_type: approvedVideo?.mime_type ?? null,
      video_size_bytes: approvedVideo?.size_bytes ?? null,
      tiktok_is_ai_generated: platform === "tiktok" && Boolean(approvedVideo) ? isAiGeneratedTikTok : false,
      content_piece_id: contentPieceId, content_piece_title: contentTitle,
    },
    created_at: now, updated_at: now,
  }).select("id").single();
  if (postError || !post) return NextResponse.json({ error: "The private post could not be saved for approval." }, { status: 503 });

  const { error: approvalError } = await founder.supabase.from("approvals").insert({
    user_id: founder.userId, social_post_id: post.id, status: "pending", created_at: now,
  });
  if (approvalError) {
    await founder.supabase.from("social_posts").delete().eq("id", post.id).eq("user_id", founder.userId);
    return NextResponse.json({ error: "The approval record could not be created. No post was queued." }, { status: 503 });
  }
  return NextResponse.json({ ok: true, id: post.id, contentPieceId, status: "pending_approval", published: false }, { status: 201 });
}
