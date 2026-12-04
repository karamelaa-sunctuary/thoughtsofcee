import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUFFER_ENDPOINT = "https://api.buffer.com";

async function bufferQuery<T>(query: string): Promise<T> {
  const apiKey = process.env.BUFFER_API_KEY;
  if (!apiKey) throw new Error("BUFFER_NOT_CONFIGURED");

  const response = await fetch(BUFFER_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query }),
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error("BUFFER_AUTH_FAILED");
    }
    throw new Error("BUFFER_REQUEST_FAILED");
  }

  const payload = await response.json();
  if (Array.isArray(payload?.errors) && payload.errors.length) {
    throw new Error("BUFFER_QUERY_FAILED");
  }
  if (!payload?.data) throw new Error("BUFFER_EMPTY_RESPONSE");
  return payload.data as T;
}

export async function GET() {
  const founder = await getFounderContext();
  if (!founder) {
    return NextResponse.json({ ok: false, error: "Verified Founder identity required." }, { status: 401 });
  }

  if (!process.env.BUFFER_API_KEY) {
    return NextResponse.json({ ok: false, configured: false, error: "Buffer API key is not configured in this environment." }, { status: 503 });
  }

  try {
    const account = await bufferQuery<{
      account?: { organizations?: Array<{ id: string; name: string }> };
    }>(`query FounderStudioBufferOrganizations {
      account {
        organizations {
          id
          name
        }
      }
    }`);

    const organizations = account.account?.organizations ?? [];
    const results = await Promise.all(organizations.map(async (organization) => {
      const data = await bufferQuery<{
        channels?: Array<{
          id: string;
          name: string;
          service: string;
          type?: string | null;
          metadata?: { defaultToReminders?: boolean | null } | null;
        }>;
      }>(`query FounderStudioBufferChannels {
        channels(input: { organizationId: "${organization.id}" }) {
          id
          name
          service
          type
          metadata {
            defaultToReminders
          }
        }
      }`);

      return {
        organization: { id: organization.id, name: organization.name },
        channels: (data.channels ?? []).map((channel) => ({
          id: channel.id,
          name: channel.name,
          platform: channel.service,
          type: channel.type ?? null,
          defaultToReminders: channel.metadata?.defaultToReminders ?? null,
        })),
      };
    }));

    return NextResponse.json({
      ok: true,
      provider: "buffer",
      mode: "read_only",
      organizations: results,
      publishingEnabled: false,
      message: "Connected channels retrieved. No posts have been created, scheduled, or published.",
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "BUFFER_UNKNOWN_ERROR";
    const status = code === "BUFFER_AUTH_FAILED" ? 502 : 503;
    return NextResponse.json({
      ok: false,
      provider: "buffer",
      mode: "read_only",
      error: code === "BUFFER_AUTH_FAILED"
        ? "Buffer rejected the API key. Check the key and its permissions."
        : code === "BUFFER_NOT_CONFIGURED"
          ? "Buffer API key is not configured."
          : "Founder Studio could not retrieve Buffer channels.",
    }, { status });
  }
}
