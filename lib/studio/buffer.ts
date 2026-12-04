const BUFFER_ENDPOINT = "https://api.buffer.com";

export async function bufferGraphQL<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  const key = process.env.BUFFER_API_KEY;
  if (!key) throw new Error("BUFFER_NOT_CONFIGURED");
  const response = await fetch(BUFFER_ENDPOINT, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? "BUFFER_AUTH_FAILED" : "BUFFER_REQUEST_FAILED");
  const payload = await response.json();
  if (payload?.errors?.length) throw new Error("BUFFER_QUERY_FAILED");
  if (!payload?.data) throw new Error("BUFFER_EMPTY_RESPONSE");
  return payload.data as T;
}

export function safeErrorMessage(error: unknown) {
  const code = error instanceof Error ? error.message : "";
  if (code === "BUFFER_NOT_CONFIGURED") return "Buffer API key is missing from this environment.";
  if (code === "BUFFER_AUTH_FAILED") return "Buffer rejected the API key. Check its validity and permissions.";
  if (code === "BUFFER_QUERY_FAILED") return "Buffer rejected the request. Check the selected channel and post format.";
  return "The publishing provider could not complete the request.";
}
