import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";
import { bufferGraphQL, safeErrorMessage } from "@/lib/studio/buffer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LocalPost = { id: string; status: string; external_post_id: string | null; metadata: Record<string, any> | null };
type BufferPost = { id: string; status: string; dueAt?: string | null; externalLink?: string | null; notificationStatus?: string | null };

export async function POST() {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified Founder identity required." }, { status: 401 });

  const { data: localPosts, error } = await founder.supabase.from("social_posts")
    .select("id,status,external_post_id,metadata")
    .eq("user_id", founder.userId)
    .in("status", ["scheduled", "published", "failed"])
    .limit(100);
  if (error) return NextResponse.json({ error: "Publishing records could not be loaded." }, { status: 503 });

  const groups = new Map<string, { organizationId: string; channelIds: Set<string>; posts: LocalPost[] }>();
  for (const row of (localPosts ?? []) as LocalPost[]) {
    const organizationId = String(row.metadata?.buffer_organization_id ?? "");
    const channelId = String(row.metadata?.buffer_channel_id ?? "");
    if (!organizationId || !channelId || !row.external_post_id) continue;
    const key = organizationId;
    if (!groups.has(key)) groups.set(key, { organizationId, channelIds: new Set(), posts: [] });
    const group = groups.get(key)!;
    group.channelIds.add(channelId);
    group.posts.push(row);
  }

  let updated = 0;
  try {
    for (const group of groups.values()) {
      const ids = Array.from(group.channelIds);
      const query = `query FounderStudioBufferPostStatus {
        posts(first: 100, input: {
          organizationId: ${JSON.stringify(group.organizationId)},
          filter: { channelIds: [${ids.map((id) => JSON.stringify(id)).join(",")}] }
        }) {
          edges { node { id status dueAt externalLink notificationStatus } }
        }
      }`;
      const data = await bufferGraphQL<{ posts?: { edges?: Array<{ node: BufferPost }> } }>(query);
      const byId = new Map((data.posts?.edges ?? []).map((edge) => [edge.node.id, edge.node]));
      for (const local of group.posts) {
        const remote = byId.get(local.external_post_id!);
        if (!remote) continue;
        let nextStatus = local.status;
        let publishedAt: string | null = null;
        let errorMessage: string | null = null;
        if (remote.status === "error") {
          nextStatus = "failed";
          errorMessage = "Buffer reports that this post could not be delivered.";
        } else if (remote.status === "sent" && (local.metadata?.scheduling_type === "notification"
          ? remote.notificationStatus === "markedAsPublished"
          : true)) {
          nextStatus = "published";
          publishedAt = new Date().toISOString();
        } else if (remote.status === "scheduled" || remote.status === "sent") {
          nextStatus = "scheduled";
        }
        if (nextStatus === local.status && !errorMessage) continue;
        const { error: updateError } = await founder.supabase.from("social_posts").update({
          status: nextStatus,
          ...(publishedAt ? { published_at: publishedAt } : {}),
          ...(errorMessage ? { error_message: errorMessage } : {}),
          metadata: { ...(local.metadata ?? {}), buffer_status: remote.status, buffer_external_link: remote.externalLink ?? null, buffer_last_synced_at: new Date().toISOString() },
          updated_at: new Date().toISOString(),
        }).eq("id", local.id).eq("user_id", founder.userId);
        if (!updateError) updated += 1;
      }
    }
    return NextResponse.json({ ok: true, updated, checked: localPosts?.length ?? 0 });
  } catch (error) {
    return NextResponse.json({ error: safeErrorMessage(error) }, { status: 503 });
  }
}
