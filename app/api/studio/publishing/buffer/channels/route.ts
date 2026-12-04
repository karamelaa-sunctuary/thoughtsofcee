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
      `query FounderStudioBufferOrganizations { account { organizations { id name } } }`,
    );
    const organizations = account.account?.organizations ?? [];
    const results = await Promise.all(organizations.map(async (organization) => {
      const data = await bufferGraphQL<{ channels?: BufferChannel[] }>(
        `query FounderStudioBufferChannels {
          channels(input: { organizationId: ${JSON.stringify(organization.id)} }) {
            id name service type hasActiveMemberDevice
            metadata {
              ... on InstagramMetadata { defaultToReminders }
              ... on TiktokMetadata { defaultToReminders }
              ... on YoutubeMetadata { defaultToReminders }
            }
          }
        }`,
      );
      return {
        organization: { id: organization.id, name: organization.name },
        channels: (data.channels ?? []).map((channel) => ({
          id: channel.id, name: channel.name, platform: channel.service,
          type: channel.type ?? null,
          hasActiveMemberDevice: channel.hasActiveMemberDevice ?? null,
          defaultToReminders: channel.metadata?.defaultToReminders ?? null,
        })),
      };
    }));
    return NextResponse.json({
      ok: true, provider: "buffer", mode: "read_only", organizations: results,
      publishingEnabled: false,
      message: "Connected channels retrieved. No posts have been created, scheduled, or published.",
    });
  } catch (error) {
    return NextResponse.json({ ok: false, provider: "buffer", mode: "read_only", error: safeErrorMessage(error) }, { status: 503 });
  }
}
