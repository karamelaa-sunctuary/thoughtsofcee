import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getFounderContext } from "@/lib/supabase/founder";
import { bufferGraphQL, safeErrorMessage } from "@/lib/studio/buffer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified Founder identity required." }, { status: 401 });
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid post identifier." }, { status: 400 });

  const { data: post, error: postError } = await founder.supabase.from("social_posts")
    .select("id,platform,caption,scheduled_at,status,metadata")
    .eq("id", id).eq("user_id", founder.userId).maybeSingle();
  if (postError || !post) return NextResponse.json({ error: "Post not found." }, { status: 404 });
  if (post.status !== "pending_approval" || post.metadata?.founder_approval_required !== true) {
    return NextResponse.json({ error: "This post is not awaiting Founder approval." }, { status: 409 });
  }
  const dueAt = new Date(post.scheduled_at);
  if (!Number.isFinite(dueAt.getTime()) || dueAt.getTime() < Date.now() + 5 * 60_000) {
    return NextResponse.json({ error: "The scheduled time has passed or is too close. Revise the schedule before approving." }, { status: 400 });
  }

  const { data: approval, error: approvalReadError } = await founder.supabase.from("approvals")
    .select("id,status").eq("social_post_id", id).eq("user_id", founder.userId).maybeSingle();
  if (approvalReadError || !approval || approval.status !== "pending") {
    return NextResponse.json({ error: "A pending Founder approval record is required." }, { status: 409 });
  }

  const channelId = String(post.metadata?.buffer_channel_id ?? "");
  const organizationId = String(post.metadata?.buffer_organization_id ?? "");
  const platform = String(post.platform).toLowerCase();
  if (!channelId || !organizationId || !["instagram", "facebook", "tiktok"].includes(platform)) {
    return NextResponse.json({ error: "The Buffer destination is incomplete." }, { status: 400 });
  }

  let schedulingType: "automatic" | "notification" = "automatic";
  try {
    const channelData = await bufferGraphQL<{ channels?: Array<{
      id: string; service: string; type?: string | null; hasActiveMemberDevice?: boolean | null;
      isDisconnected?: boolean; isLocked?: boolean; isQueuePaused?: boolean;
      metadata?: { defaultToReminders?: boolean | null } | null;
    }> }>(
      `query FounderStudioVerifyScheduleChannel {
        channels(input: { organizationId: ${JSON.stringify(organizationId)} }) {
          id service type hasActiveMemberDevice isDisconnected isLocked isQueuePaused
          metadata { ... on InstagramMetadata { defaultToReminders } ... on TiktokMetadata { defaultToReminders } }
        }
      }`,
    );
    const channel = channelData.channels?.find((item) => item.id === channelId && item.service.toLowerCase() === platform);
    if (!channel) return NextResponse.json({ error: "The connected Buffer channel could not be verified. Nothing was scheduled." }, { status: 409 });
    if (channel.isDisconnected) return NextResponse.json({ error: "The selected channel is disconnected in Buffer. Nothing was scheduled." }, { status: 409 });
    if (channel.isLocked) return NextResponse.json({ error: "The selected channel is locked in Buffer. Nothing was scheduled." }, { status: 409 });
    if (channel.isQueuePaused) return NextResponse.json({ error: "The Buffer queue for this channel is paused. Resume it before scheduling." }, { status: 409 });
    const requiresReminder = (platform === "instagram" && channel.type === "profile") || (platform === "facebook" && channel.type === "group");
    const prefersReminder = (platform === "instagram" || platform === "tiktok") && channel.metadata?.defaultToReminders === true;
    schedulingType = requiresReminder || prefersReminder ? "notification" : "automatic";
    if (schedulingType === "notification" && channel.hasActiveMemberDevice === false) {
      return NextResponse.json({ error: "Buffer reminder publishing requires the Buffer mobile app on an active member device." }, { status: 409 });
    }
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error) }, { status: 503 });
  }

  const assetIds = Array.isArray(post.metadata?.asset_ids) ? post.metadata.asset_ids.filter((value: unknown): value is string => typeof value === "string") : [];
  const bufferAssets: Array<{ image: { url: string } } | { video: { url: string } }> = [];
  const publishedPaths: string[] = [];
  if (assetIds.length) {
    const { data: assets, error: assetError } = await founder.supabase.from("studio_assets")
      .select("id,storage_path,file_name,mime_type,size_bytes,approval_status")
      .eq("user_id", founder.userId).eq("approval_status", "approved").in("id", assetIds);
    if (assetError || !assets || assets.length !== assetIds.length) {
      return NextResponse.json({ error: "One or more selected images are no longer approved or available." }, { status: 409 });
    }
    const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
    for (const asset of assets) {
      const extension = extensions[asset.mime_type];
      if (!extension || asset.size_bytes > 15 * 1024 * 1024) {
        return NextResponse.json({ error: "A selected image uses an unsupported format or exceeds 15 MB." }, { status: 400 });
      }
      const { data: file, error: downloadError } = await founder.supabase.storage.from("studio-assets").download(asset.storage_path);
      if (downloadError || !file) {
        for (const path of publishedPaths) await founder.supabase.storage.from("studio-social-publishing").remove([path]);
        return NextResponse.json({ error: "An approved image could not be read from the private Creative Library." }, { status: 503 });
      }
      const publicPath = `${founder.userId}/${id}/${randomUUID()}.${extension}`;
      const { error: uploadError } = await founder.supabase.storage.from("studio-social-publishing").upload(publicPath, file, {
        contentType: asset.mime_type, cacheControl: "31536000", upsert: false,
      });
      if (uploadError) {
        for (const path of publishedPaths) await founder.supabase.storage.from("studio-social-publishing").remove([path]);
        return NextResponse.json({ error: "An approved image could not be prepared for Buffer. Nothing was scheduled." }, { status: 503 });
      }
      publishedPaths.push(publicPath);
      const { data: publicData } = founder.supabase.storage.from("studio-social-publishing").getPublicUrl(publicPath);
      if (!publicData.publicUrl.startsWith("https://")) {
        for (const path of publishedPaths) await founder.supabase.storage.from("studio-social-publishing").remove([path]);
        return NextResponse.json({ error: "A public media URL could not be created. Nothing was scheduled." }, { status: 503 });
      }
      bufferAssets.push({ image: { url: publicData.publicUrl } });
    }
  }

  const videoJobId = typeof post.metadata?.video_job_id === "string" ? post.metadata.video_job_id : "";
  if (videoJobId) {
    const { data: job, error: jobError } = await founder.supabase.from("studio_production_jobs")
      .select("id,manifest").eq("id", videoJobId).eq("user_id", founder.userId)
      .eq("manifest->founder_review->>status", "approved_private")
      .eq("manifest->video->>status", "rendered_private").maybeSingle();
    const mimeType = typeof job?.manifest?.video?.mime_type === "string" ? job.manifest.video.mime_type : "";
    const sizeBytes = Number(job?.manifest?.video?.size_bytes || job?.manifest?.video?.bytes || 0);
    const storagePath = typeof job?.manifest?.video?.storage_path === "string" ? job.manifest.video.storage_path : "";
    const requestedVideoPath = typeof post.metadata?.video_storage_path === "string" ? post.metadata.video_storage_path : "";
    const requestedVideoVersion = Number(post.metadata?.video_version || 0);
    const currentVideoVersion = Number(job?.manifest?.video?.version || 0);
    const extension = mimeType === "video/webm" ? "webm" : mimeType === "video/mp4" ? "mp4" : "";
    if (jobError || !job || !storagePath || !extension || sizeBytes > 50 * 1024 * 1024
      || (requestedVideoPath && requestedVideoPath !== storagePath)
      || (requestedVideoVersion && requestedVideoVersion !== currentVideoVersion)) {
      for (const path of publishedPaths) await founder.supabase.storage.from("studio-social-publishing").remove([path]);
      return NextResponse.json({ error: "The selected production video is no longer Founder-approved or available." }, { status: 409 });
    }
    const { data: file, error: downloadError } = await founder.supabase.storage.from("studio-production").download(storagePath);
    if (downloadError || !file) {
      for (const path of publishedPaths) await founder.supabase.storage.from("studio-social-publishing").remove([path]);
      return NextResponse.json({ error: "The approved private video could not be read." }, { status: 503 });
    }
    const publicPath = `${founder.userId}/${id}/${randomUUID()}.${extension}`;
    const { error: uploadError } = await founder.supabase.storage.from("studio-social-publishing").upload(publicPath, file, {
      contentType: mimeType, cacheControl: "31536000", upsert: false,
    });
    if (uploadError) {
      for (const path of publishedPaths) await founder.supabase.storage.from("studio-social-publishing").remove([path]);
      return NextResponse.json({ error: "The approved video could not be prepared for Buffer. Nothing was scheduled." }, { status: 503 });
    }
    publishedPaths.push(publicPath);
    const { data: publicData } = founder.supabase.storage.from("studio-social-publishing").getPublicUrl(publicPath);
    if (!publicData.publicUrl.startsWith("https://")) {
      for (const path of publishedPaths) await founder.supabase.storage.from("studio-social-publishing").remove([path]);
      return NextResponse.json({ error: "A public video URL could not be created. Nothing was scheduled." }, { status: 503 });
    }
    bufferAssets.push({ video: { url: publicData.publicUrl } });
  }

  const now = new Date().toISOString();
  const { data: updatedApproval, error: approvalUpdateError } = await founder.supabase.from("approvals")
    .update({ status: "approved", reviewed_at: now })
    .eq("id", approval.id).eq("user_id", founder.userId).eq("status", "pending")
    .select("id").maybeSingle();
  if (approvalUpdateError || !updatedApproval) {
    for (const path of publishedPaths) await founder.supabase.storage.from("studio-social-publishing").remove([path]);
    return NextResponse.json({ error: "Approval was already processed or could not be recorded." }, { status: 409 });
  }

  const hasVideo = Boolean(post.metadata?.video_job_id);
  const platformMetadata: Record<string, any> = {};
  if (platform === "instagram") platformMetadata.instagram = { type: hasVideo ? "reel" : "post", shouldShareToFeed: true };
  if (platform === "facebook") platformMetadata.facebook = { type: hasVideo ? "reel" : "post" };
  if (platform === "tiktok" && hasVideo) platformMetadata.tiktok = { isAiGenerated: post.metadata?.tiktok_is_ai_generated === true };

  const query = `mutation FounderApprovedSchedule($input: CreatePostInput!) {
    createPost(input: $input) {
      ... on PostActionSuccess { post { id text dueAt status } }
      ... on MutationError { message }
    }
  }`;
  try {
    const result = await bufferGraphQL<{ createPost?: { post?: { id: string; status?: string; dueAt?: string }; message?: string } }>(query, {
      input: {
        text: post.caption, channelId, schedulingType,
        mode: "customScheduled", dueAt: dueAt.toISOString(),
        ...(bufferAssets.length ? { assets: bufferAssets } : {}),
        ...(Object.keys(platformMetadata).length ? { metadata: platformMetadata } : {}),
      },
    });
    const created = result.createPost?.post;
    if (!created?.id) {
      const reason = result.createPost?.message || "Buffer did not confirm the schedule.";
      for (const path of publishedPaths) await founder.supabase.storage.from("studio-social-publishing").remove([path]);
      await founder.supabase.from("approvals").update({ status: "pending", reviewed_at: null })
        .eq("id", approval.id).eq("user_id", founder.userId).eq("status", "approved");
      await founder.supabase.from("social_posts").update({
        status: "pending_approval",
        metadata: { ...(post.metadata ?? {}), publishing_state: "schedule_rejected", schedule_error: reason },
        error_message: reason, updated_at: now,
      }).eq("id", id).eq("user_id", founder.userId);
      return NextResponse.json({ error: reason, scheduled: false }, { status: 502 });
    }

    const metadata = {
      ...(post.metadata ?? {}), founder_approval_required: true,
      founder_approved_at: now, founder_approved_by: founder.userId,
      publishing_state: "scheduled_in_buffer", buffer_post_id: created.id,
      buffer_status: created.status ?? "scheduled", scheduling_type: schedulingType,
      published_media_paths: publishedPaths,
    };
    const { error: saveError } = await founder.supabase.from("social_posts").update({
      status: "scheduled", external_post_id: created.id, metadata, error_message: null, updated_at: now,
    }).eq("id", id).eq("user_id", founder.userId);
    if (saveError) {
      return NextResponse.json({ ok: true, scheduled: true, warning: "Buffer accepted the approved post, but Founder Studio could not update its local status. Check Buffer before retrying.", bufferPostId: created.id }, { status: 202 });
    }
    return NextResponse.json({
      ok: true, scheduled: true, published: false, bufferPostId: created.id,
      schedulingType, dueAt: created.dueAt ?? dueAt.toISOString(),
      message: schedulingType === "notification"
        ? "Buffer scheduled a reminder. A person must publish manually from the Buffer mobile notification."
        : "Buffer scheduled the post for automatic publishing.",
    });
  } catch (error) {
    await founder.supabase.from("social_posts").update({
      metadata: { ...(post.metadata ?? {}), publishing_state: "schedule_result_unknown", schedule_error_at: new Date().toISOString() },
      error_message: "Scheduling result uncertain. Check Buffer before retrying.", updated_at: new Date().toISOString(),
    }).eq("id", id).eq("user_id", founder.userId);
    return NextResponse.json({
      error: safeErrorMessage(error), manualCheckRequired: true,
      message: "Founder approval remains recorded to prevent duplicate scheduling. Check Buffer before retrying.",
    }, { status: 503 });
  }
}
