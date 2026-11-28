"use client";

import { useState } from "react";
import Link from "next/link";

type Result = {
  ok: boolean;
  status?: string;
  error?: string;
  message?: string;
  voice?: { name?: string };
};

export default function StudioVoicePage() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  async function verifyConnection() {
    setLoading(true);
    setResult(null);
    try {
      const response = await fetch("/api/studio/voice/test", { method: "GET", cache: "no-store" });
      const data = await response.json();
      setResult(data);
    } catch {
      setResult({ ok: false, error: "The Studio could not complete the verification request." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#EAE4DB] px-5 py-10 text-black sm:px-10">
      <div className="mx-auto max-w-3xl">
        <Link href="/studio" className="text-[10px] font-bold uppercase tracking-[.18em] text-[#765D4B] underline underline-offset-4">← Founder Studio</Link>
        <p className="mt-12 text-[10px] font-bold uppercase tracking-[.22em] text-[#765D4B]">Production tools · Voice</p>
        <h1 className="mt-3 text-6xl leading-[.9] [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">FOUNDER VOICE.</h1>
        <p className="mt-6 max-w-xl text-sm leading-7 text-[#514941]">Connect the voice you have already cloned in ElevenLabs. This first check is read-only: it verifies the API key and voice access without generating audio or consuming text-to-speech credits.</p>

        <section className="mt-10 border border-[#CFC4B7] bg-[#F5F0E9] p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#765D4B]">Configured voice</p>
              <h2 className="mt-2 text-2xl font-semibold">Founder Voice</h2>
              <p className="mt-2 text-xs text-[#6B625A]">Voice ID: ZPmYkS72hZYIeQT1Ibmd</p>
            </div>
            <span className="border border-[#CFC4B7] px-3 py-2 text-[9px] font-bold uppercase tracking-[.15em]">Not yet verified</span>
          </div>
          <button onClick={verifyConnection} disabled={loading} className="mt-7 bg-black px-5 py-4 text-[10px] font-bold uppercase tracking-[.16em] text-[#EAE4DB] disabled:opacity-50">
            {loading ? "Checking connection…" : "Verify ElevenLabs connection"}
          </button>
          {result && (
            <div className={`mt-6 border p-4 ${result.ok ? "border-[#8B9A79] bg-[#EEF0E8]" : "border-[#B78A78] bg-[#F3EAE5]"}`} role="status">
              <p className="text-[10px] font-bold uppercase tracking-[.16em]">{result.ok ? "Connection verified" : "Not connected"}</p>
              <p className="mt-2 text-sm">{result.ok ? `${result.voice?.name ?? "Founder Voice"} is accessible to Studio.` : result.error}</p>
              {result.message && <p className="mt-2 text-xs text-[#514941]">{result.message}</p>}
            </div>
          )}
        </section>

        <p className="mt-7 text-xs leading-6 text-[#6B625A]">No voice cloning, publishing or audio generation happens on this page. Kar and Mini Kar voice profiles remain separate until you assign their voice IDs.</p>
      </div>
    </main>
  );
}
