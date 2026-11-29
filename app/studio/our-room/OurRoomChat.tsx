"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowUp, LoaderCircle, MessageCircle, Plus, Sparkles, WandSparkles } from "lucide-react";

type Message = { role: "user" | "assistant"; content: string; createdAt: number };
const KEY = "toc-our-room-conversation-v1";
const welcome: Message = {
  role: "assistant",
  content: "Hey! I'm glad you're here. ☕\n\nYou don't need to arrive with a plan or a perfectly written brief. Tell me what's on your mind — an idea, a problem, a half-formed thought, anything. I'll help you untangle it and figure out the next step.\n\nIf it needs the minions, we'll work out who should help and prepare the handoff together. Nothing gets run, published or paid for without your say-so.",
  createdAt: 0,
};
const starters = [
  { label: "I have an idea…", prompt: "I have an idea I'd like to explore. Help me think it through." },
  { label: "Help me decide", prompt: "I have a decision to make. Help me look at the options and trade-offs." },
  { label: "Let's make something", prompt: "I want to create something. Help me shape the idea and decide what we need." },
  { label: "Where were we?", prompt: "Help me review the current Studio priorities and what we should pick up next." },
];

export default function OurRoomChat() {
  const [messages, setMessages] = useState<Message[]>([welcome]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length) setMessages(parsed);
      }
    } catch { /* Keep the welcome conversation if local history cannot be read. */ }
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) {
      try { localStorage.setItem(KEY, JSON.stringify(messages.slice(-100))); } catch { /* Browser storage may be unavailable. */ }
    }
  }, [messages, ready]);

  const canSend = useMemo(() => Boolean(draft.trim()) && !busy, [draft, busy]);

  async function send(text?: string) {
    const content = (text ?? draft).trim();
    if (!content || busy) return;
    const proceed = window.confirm("This message will use the Studio Gemini API and may incur separate usage charges outside your AED 30 ChatGPT subscription. Continue?");
    if (!proceed) return;
    const next = [...messages, { role: "user" as const, content, createdAt: Date.now() }];
    setMessages(next);
    setDraft("");
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/studio/brain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.slice(-12).map(({ role, content }) => ({ role, content })) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || "I couldn't get a reply just now.");
      const note = data.memory === "connected" ? "\n\n_Approved Studio memory was available for this chat._" : "\n\n_Our approved shared Studio memory wasn't available for this reply._";
      setMessages([...next, { role: "assistant", content: data.reply + note, createdAt: Date.now() }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally { setBusy(false); }
  }

  function newConversation() {
    if (busy) return;
    setMessages([{ ...welcome, createdAt: Date.now() }]);
    setDraft("");
    setError("");
  }

  return <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_250px]">
    <section className="studio-panel flex min-h-[68vh] flex-col bg-[#F5F0E9]">
      <div className="flex items-center justify-between gap-3 border-b border-[#CFC4B7] px-4 py-4 sm:px-6">
        <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#292522] text-[#EAE4DB]"><MessageCircle size={18}/></span><div><p className="text-sm font-semibold">A conversation with your Studio companion</p><p className="mt-0.5 text-[10px] text-[#765D4B]">No formal brief needed · Pick up whenever you like</p></div></div>
        <button onClick={newConversation} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-[#CFC4B7] px-3 py-2 text-[9px] font-bold uppercase tracking-[.12em] text-[#514941] hover:bg-white disabled:opacity-40"><Plus size={13}/> New chat</button>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
        {messages.map((message, index) => <div key={message.createdAt + "-" + index} className={message.role === "user" ? "ml-auto max-w-[88%] rounded-2xl rounded-br-sm bg-[#292522] px-4 py-3 text-sm leading-6 text-[#F5F0E9]" : "mr-auto max-w-[94%] rounded-2xl rounded-bl-sm border border-[#D8CEC3] bg-white px-4 py-3 text-sm leading-6 text-[#292522]"}>
          <p className="mb-2 text-[9px] font-bold uppercase tracking-[.14em] opacity-55">{message.role === "user" ? "You" : "Studio companion"}</p>
          <div className="whitespace-pre-wrap">{message.content.split(/(\*\*[^*]+\*\*)/g).map((part, i) => part.startsWith("**") ? <strong key={i}>{part.slice(2,-2)}</strong> : part)}</div>
        </div>)}
        {busy && <div className="flex items-center gap-2 text-xs text-[#765D4B]"><LoaderCircle size={15} className="animate-spin"/> Thinking it through with you…</div>}
        {error && <div role="alert" className="rounded-xl border border-[#B98B69] bg-white p-3 text-xs text-[#765D4B]">{error} <button onClick={() => void send(messages[messages.length-1]?.content)} className="ml-2 font-bold underline">Try again</button></div>}
      </div>
      <div className="border-t border-[#CFC4B7] p-4 sm:p-5">
        {messages.length <= 1 && <div className="mb-4 flex flex-wrap gap-2">{starters.map(item=><button key={item.label} onClick={()=>void send(item.prompt)} disabled={busy} className="rounded-full border border-[#CFC4B7] bg-white px-3 py-2 text-[10px] text-[#514941] transition hover:border-[#765D4B]">{item.label}</button>)}</div>}
        <form onSubmit={e=>{e.preventDefault();void send();}} className="flex items-end gap-2 rounded-xl border border-[#CFC4B7] bg-white p-2 focus-within:border-[#765D4B]">
          <textarea value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();void send();}}} rows={2} maxLength={4000} disabled={busy} placeholder="Just say what's on your mind…" className="min-h-[58px] flex-1 resize-y border-0 bg-transparent p-2 text-sm leading-6 outline-none placeholder:text-[#A49A90] disabled:opacity-50"/>
          <button type="submit" disabled={!canSend} aria-label="Send message" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#292522] text-[#EAE4DB] transition hover:bg-[#765D4B] disabled:opacity-30"><ArrowUp size={18}/></button>
        </form>
        <p className="mt-2 px-1 text-[9px] text-[#8A7A6B]">Enter to send · Shift + Enter for a new line · Saved in this browser on this device. Each AI reply asks before using Gemini, which may incur separate API charges.</p>
      </div>
    </section>
    <aside className="space-y-3">
      <div className="studio-card rounded-2xl bg-[#292522] p-5 text-[#EAE4DB]">
        <Sparkles size={19} className="text-[#D1B9A2]"/>
        <p className="mt-5 text-[9px] font-bold uppercase tracking-[.2em] text-[#D1B9A2]">No need to prepare</p>
        <h2 className="mt-2 font-serif text-2xl italic leading-tight">Messy thoughts welcome.</h2>
        <p className="mt-3 text-xs leading-6 text-[#E0D7CD]">Start with a voice note in words, a question, a screenshot or a tiny idea. We'll work out the shape together.</p>
      </div>
      <div className="studio-card rounded-2xl bg-[#F5F0E9] p-5">
        <div className="flex items-center gap-2"><WandSparkles size={17} className="text-[#765D4B]"/><p className="text-[9px] font-bold uppercase tracking-[.16em]">When the minions are needed</p></div>
        <p className="mt-3 text-xs leading-6 text-[#6B625A]">We'll turn the conversation into a clear task, choose the right specialist and show you what will happen before any task is run.</p>
        <a href="/studio/content-team" className="mt-4 inline-flex text-[9px] font-bold uppercase tracking-[.13em] text-[#765D4B] underline underline-offset-4">Visit the workroom →</a>
      </div>
      <div className="studio-card rounded-2xl bg-[#F5F0E9] p-5">
        <p className="text-[9px] font-bold uppercase tracking-[.16em] text-[#765D4B]">Your say always comes first</p>
        <p className="mt-2 text-xs leading-6 text-[#6B625A]">No automatic spending, publishing, external messages or production changes from a chat.</p>
      </div>
    </aside>
  </div>;
}
