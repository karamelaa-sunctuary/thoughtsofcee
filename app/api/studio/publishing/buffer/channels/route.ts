import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";
import { bufferGraphQL, safeErrorMessage } from "@/lib/studio/buffer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type BufferChannel = {
  id: string;
  name: string;
  service: string;
  type?: string | null;
  hasActiveMemberDevice?: boolean | null;
  isDisconnected?: boolean;
  isLocked?: boolean;
  isQueuePaused?: boolean;
  metadata?: { defaultToReminders?: boolean | null } | null;
};

export async function GET() {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ ok: false, error: "Verified Founder identity required." }, { status: 401 });
  if (!process.env.BUFFER_API_KEY) {
    return NextResponse.json({ ok: false, configured: false, error: "Buffer API key is not configured in this environment." }, { status: 503 });
  }

  try {
    const account = await bufferGraphQL<{ account?: { organizations?: Array<{ id: string; name: string }> } }>(
      "query FounderStudioBufferOrganizations { account { organizations { id name } } }",
    );
    const organizations = account.account?.organizations ?? [];
    const results = await Promise.all(organizations.map(async (organization) => {
      const query =
        "query FounderStudioBufferChannels { channels(input: { organizationId: " +
        JSON.stringify(organization.id) +
        " }) { id name service type hasActiveMemberDevice isDisconnected isLocked isQueuePaused " +
        "metadata { ... on InstagramMetadata { defaultToReminders } ... on TiktokMetadata { defaultToReminders } ... on YoutubeMetadata { defaultToReminders } } } }";
      const data = await bufferGraphQL<{ channels?: BufferChannel[] }>(query);
      return {
        organization: { id: organization.id, name: organization.name },
        channels: (data.channels ?? []).map((channel) => ({
          id: channel.id,
          name: channel.name,
          platform: channel.service,
          type: channel.type ?? null,
          hasActiveMemberDevice: channel.hasActiveMemberDevice ?? null,
          isDisconnected: channel.isDisconnected === true,
          isLocked: channel.isLocked === true,
          isQueuePaused: channel.isQueuePaused === true,
          defaultToReminders: channel.metadata?.defaultToReminders ?? false,
        })),
      };
    }));
    const channelCount = results.reduce((total, item) => total + item.channels.length, 0);
    return NextResponse.json({
      ok: true,
      provider: "buffer",
      mode: "connected",
      publishingEnabled: true,
      verifiedAt: new Date().toISOString(),
      organizationCount: results.length,
      channelCount,
      organizations: results,
      message: channelCount
        ? "Buffer API authentication succeeded. Connected channels were retrieved. Posts still require Founder approval before scheduling."
        : "Buffer API authentication succeeded, but no channels are connected to the available organizations.",
    });
  } catch (error) {
    return NextResponse.json({
      ok: false,
      provider: "buffer",
      mode: "unavailable",
      publishingEnabled: false,
      error: safeErrorMessage(error),
    }, { status: 503 });
  }
}
