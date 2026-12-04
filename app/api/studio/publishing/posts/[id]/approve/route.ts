import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";
import { bufferGraphQL, safeErrorMessage } from "@/lib/studio/buffer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    const channelData = await bufferGraphQL<{ channels?: Array<{ id: string; service: string; type?: string | null; hasActiveMemberDevice?: boolean | null }> }>(
      `query FounderStudioVerifyScheduleChannel {
        channels(input: { organizationId: ${JSON.stringify(organizationId)} }) {
          id service type hasActiveMemberDevice
        }
      }`,
    );
    const channel = channelData.channels?.find((item) => item.id === channelId && item.service.toLowerCase() === platform);
    if (!channel) return NextResponse.json({ error: "The connected Buffer channel could not be verified. Nothing was scheduled." }, { status: 409 });
    if ((platform === "instagram" && channel.type === "profile") || (platform === "facebook" && channel.type === "group")) {
      schedulingType = "notification";
      if (channel.hasActiveMemberDevice === false) {
        return NextResponse.json({ error: "This channel requires reminder publishing, but Buffer reports no active member device. Set up Buffer mobile notifications before scheduling." }, { status: 409 });
      }
    }
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error) }, { status: 503 });
  }

  const now = new Date().toISOString();
  const { data: updatedApproval, error: approvalUpdateError } = await founder.supabase.from("approvals")
    .update({ status: "approved", reviewed_at: now })
    .eq("id", approval.id).eq("user_id", founder.userId).eq("status", "pending")
    .select("id").maybeSingle();
  if (approvalUpdateError || !updatedApproval) return NextResponse.json({ error: "Approval was already processed or could not be recorded." }, { status: 409 });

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
      },
    });
    const created = result.createPost?.post;
    if (!created?.id) {
      const reason = result.createPost?.message || "Buffer did not confirm the schedule.";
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
