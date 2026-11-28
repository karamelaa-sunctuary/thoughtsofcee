"use client";

import { useState } from "react";

export default function StudioSupabaseSignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(action: "send" | "verify") {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/studio/auth/otp", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, email, token }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Sign-in failed.");
      if (action === "send") { setSent(true); setNotice("Check your inbox for the sign-in code."); }
      else { onSignedIn(); }
    } catch (e) { setError(e instanceof Error ? e.message : "Sign-in failed."); }
    finally { setBusy(false); }
  }

  return <div className="mt-5 border border-[#CFC4B7] bg-[#F5F0E9] p-5">
    <p className="text-[9px] font-bold uppercase tracking-[.2em] text-[#765D4B]">One-time account verification</p>
    <h3 className="mt-2 text-xl [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">SIGN IN TO SAVE YOUR FILES</h3>
    <p className="mt-2 text-xs leading-5 text-[#6B625A]">Studio access and your Supabase account are separate. Verify the email attached to your existing Founder account to access its private projects and assets.</p>
    <label className="mt-4 block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Founder account email</label>
    <input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} className="mt-2 w-full border border-[#CFC4B7] bg-white p-3 text-sm" placeholder="you@example.com"/>
    {sent && <>
      <label className="mt-4 block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Email verification code</label>
      <input inputMode="numeric" autoComplete="one-time-code" value={token} onChange={e=>setToken(e.target.value)} className="mt-2 w-full border border-[#CFC4B7] bg-white p-3 text-sm tracking-[.2em]" placeholder="Enter your code"/>
    </>}
    {error && <p role="alert" className="mt-3 text-xs text-red-800">{error}</p>}
    {notice && <p className="mt-3 text-xs text-[#765D4B]">{notice}</p>}
    {!sent ? <button type="button" disabled={busy||!email} onClick={()=>void submit("send")} className="mt-4 w-full bg-black px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-[#EAE4DB] disabled:opacity-50">{busy?"Sending…":"Send sign-in code"}</button>
      : <div className="mt-4 flex gap-2"><button type="button" disabled={busy||!token} onClick={()=>void submit("verify")} className="flex-1 bg-black px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-[#EAE4DB] disabled:opacity-50">{busy?"Verifying…":"Verify & continue"}</button><button type="button" disabled={busy} onClick={()=>{setSent(false);setToken("");}} className="border border-[#CFC4B7] px-3 py-3 text-[10px] uppercase">Change email</button></div>}
  </div>;
}
