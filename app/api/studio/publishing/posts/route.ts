import { NextResponse } from "next/server";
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
  return NextResponse.json({ items: data ?? [], publishingEnabled: false });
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

  if (!PLATFORMS.has(platform) || !channelId || !organizationId || !caption || caption.length > 5000) {
    return NextResponse.json({ error: "Choose a supported platform, connected channel, organisation and caption (up to 5,000 characters)." }, { status: 400 });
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
    const data = await bufferGraphQL<{ channels?: Array<{ id: string; service: string; name: string; type?: string | null; hasActiveMemberDevice?: boolean | null }> }>(
      `query FounderStudioVerifyChannel {
        channels(input: { organizationId: ${JSON.stringify(organizationId)} }) { id service name type hasActiveMemberDevice }
      }`,
    );
    const channel = data.channels?.find((item) => item.id === channelId && item.service.toLowerCase() === platform);
    if (!channel) return NextResponse.json({ error: "That channel is not connected to this Buffer organisation." }, { status: 400 });
    if (((platform === "instagram" && channel.type === "profile") || (platform === "facebook" && channel.type === "group")) && channel.hasActiveMemberDevice === false) {
      return NextResponse.json({ error: "This channel requires reminder publishing, but Buffer reports no active member device. Set up Buffer mobile notifications before preparing posts." }, { status: 409 });
    }
    channelName = channel.name;
    channelType = channel.type ?? null;
    schedulingType = (platform === "instagram" && channel.type === "profile") || (platform === "facebook" && channel.type === "group") ? "notification" : "automatic";
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error) }, { status: 503 });
  }

  const now = new Date().toISOString();
  const { data: post, error: postError } = await founder.supabase.from("social_posts").insert({
    user_id: founder.userId, platform, caption, scheduled_at: scheduledAt.toISOString(),
    status: "pending_approval", media: [],
    metadata: {
      provider: "buffer", buffer_channel_id: channelId, buffer_organization_id: organizationId,
      founder_approval_required: true, publishing_state: "awaiting_founder_approval",
      created_from: "founder_studio", content_type: "text",
      buffer_channel_name: channel.name, buffer_channel_type: channel.type ?? null,
      scheduling_type: schedulingType,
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
  return NextResponse.json({ ok: true, id: post.id, status: "pending_approval", published: false }, { status: 201 });
}
