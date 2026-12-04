import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";
import { bufferGraphQL, safeErrorMessage } from "@/lib/studio/buffer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PLATFORMS = new Set(["instagram", "facebook", "tiktok"]);
const MAX_CAPTION = 5000;

export async function GET() {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified Founder identity required." }, { status: 401 });
  const { data, error } = await founder.supabase.from("social_posts")
    .select("id,platform,caption,scheduled_at,status,media,metadata,created_at,updated_at")
    .eq("user_id", founder.userId)
    .order("created_at", { ascending: false })
    .limit(100);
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
  const caption = typeof body?.caption === "string" ? body.caption.trim() : "";
  const scheduledAt = typeof body?.scheduledAt === "string" ? new Date(body.scheduledAt) : null;
  const media = Array.isArray(body?.media) ? body.media : [];

  if (!PLATFORMS.has(platform) || !channelId || !caption || caption.length > MAX_CAPTION) {
    return NextResponse.json({ error: "Choose a supported platform, connected channel and caption (up to 5,000 characters)." }, { status: 400 });
  }
  if (!scheduledAt || Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() < Date.now() + 5 * 60_000) {
    return NextResponse.json({ error: "Choose a publishing time at least five minutes in the future." }, { status: 400 });
  }
  if (media.length > 10 || media.some((item: any) => !["image", "video"].includes(item?.type) || typeof item?.url !== "string" || !item.url.startsWith("https://"))) {
    return NextResponse.json({ error: "Media must use HTTPS URLs and be an image or video." }, { status: 400 });
  }

  try {
    const orgId = String(body?.organizationId ?? "");
    if (!orgId || !/^[A-Za-z0-9_:-]+$/.test(orgId)) {
      return NextResponse.json({ error: "Choose a valid Buffer organisation." }, { status: 400 });
    }
    const data = await bufferGraphQL<{ channels?: Array<{ id: string; service: string; name: string }> }>(
      `query FounderStudioVerifyChannel {
        channels(input: { organizationId: ${JSON.stringify(orgId)} }) { id service name }
      }`,
    );
    const channel = data.channels?.find((item) => item.id === channelId && item.service.toLowerCase() === platform);
    if (!channel) return NextResponse.json({ error: "That channel is not connected to this Buffer organization." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error) }, { status: 503 });
  }

  const now = new Date().toISOString();
  const { data: post, error: postError } = await founder.supabase.from("social_posts").insert({
    user_id: founder.userId,
    platform,
    caption,
    scheduled_at: scheduledAt.toISOString(),
    status: "pending_approval",
    media,
    metadata: {
      provider: "buffer",
      buffer_channel_id: channelId,
      buffer_organization_id: String(body?.organizationId ?? ""),
      founder_approval_required: true,
      publishing_state: "awaiting_founder_approval",
      created_from: "founder_studio",
    },
    created_at: now,
    updated_at: now,
  }).select("id").single();

  if (postError || !post) return NextResponse.json({ error: "The private post could not be saved for approval." }, { status: 503 });
  const { error: approvalError } = await founder.supabase.from("approvals").insert({
    user_id: founder.userId,
    social_post_id: post.id,
    status: "pending",
    created_at: now,
  });
  if (approvalError) {
    await founder.supabase.from("social_posts").delete().eq("id", post.id).eq("user_id", founder.userId);
    return NextResponse.json({ error: "The approval record could not be created. No post was queued." }, { status: 503 });
  }

  return NextResponse.json({ ok: true, id: post.id, status: "pending_approval", published: false }, { status: 201 });
}
