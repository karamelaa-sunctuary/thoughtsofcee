import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const supabase = await createClient();
  let body: { action?: unknown; email?: unknown; token?: unknown };
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }

  const action = body.action;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  if (action === "send") {
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
    if (error) {
      console.error("[studio-auth] OTP request failed", { code: error.status });
      return NextResponse.json({ error: "We could not send a sign-in code. Check the email address and try again." }, { status: 400 });
    }
    return NextResponse.json({ ok: true, message: "A sign-in code has been sent if this email belongs to an existing account." });
  }

  if (action === "verify") {
    const token = typeof body.token === "string" ? body.token.trim() : "";
    if (!/^\d{6,8}$/.test(token)) return NextResponse.json({ error: "Enter the numeric code from your email." }, { status: 400 });
    const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
    if (error) {
      console.error("[studio-auth] OTP verification failed", { code: error.status });
      return NextResponse.json({ error: "That code could not be verified. Check it or request a new one." }, { status: 400 });
    }
    const { data } = await supabase.auth.getClaims();
    if (!data?.claims?.sub) return NextResponse.json({ error: "Sign-in could not be confirmed. Please try again." }, { status: 401 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
