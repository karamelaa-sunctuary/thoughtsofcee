"use client";

import { useCallback, useEffect, useState } from "react";
import StudioSupabaseSignIn from "../assets/StudioSupabaseSignIn";

type Channel = { id: string; name: string; platform: string; type?: string | null; hasActiveMemberDevice?: boolean | null; isDisconnected?: boolean; isLocked?: boolean; isQueuePaused?: boolean; defaultToReminders?: boolean };
type Org = { organization: { id: string; name: string }; channels: Channel[] };
type QueueItem = { id: string; platform: string; caption: string; scheduled_at: string; status: string; metadata?: Record<string, any>; media_preview?: Array<{ id: string; file_name: string; url: string | null }>; video_preview?: string | null };
type ApprovedAsset = { id: string; file_name: string; mime_type: string; size_bytes: number; asset_type: string; character_name?: string | null; campaign?: string | null; signed_url: string | null };
type ApprovedVideo = { id: string; task_id?: string | null; title: string; mime_type: string; size_bytes: number; signed_url: string | null; script_caption?: string | null; caption_source?: string | null };

export default function PublishingDesk() {
  const [organizations, setOrganizations] = useState<Org[]>([]);
  const [items, setItems] = useState<QueueItem[]>([]);
  const [assets, setAssets] = useState<ApprovedAsset[]>([]);
  const [videos, setVideos] = useState<ApprovedVideo[]>([]);
  const [selectedVideoJobId, setSelectedVideoJobId] = useState("");
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
  const [organizationId, setOrganizationId] = useState("");
  const [channelId, setChannelId] = useState("");
  const [platform, setPlatform] = useState("instagram");
  const [caption, setCaption] = useState("");
  const [captionSource, setCaptionSource] = useState<"minions" | "edited" | "manual" | "missing">("manual");
  const [contentTitle, setContentTitle] = useState("");
  const [selectedContentPieceId, setSelectedContentPieceId] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [isAiGeneratedTikTok, setIsAiGeneratedTikTok] = useState(true);
  const [bufferCheck, setBufferCheck] = useState<{ status: "checking" | "connected" | "attention" | "error"; message: string; channels: Channel[]; organizationCount: number }>({ status: "checking", message: "Checking the Buffer API connection…", channels: [], organizationCount: 0 });

  const load = useCallback(async () => {
    const [channelsResponse, postsResponse, assetsResponse] = await Promise.all([
      fetch("/api/studio/publishing/buffer/channels", { cache: "no-store" }),
      fetch("/api/studio/publishing/posts", { cache: "no-store" }),
      fetch("/api/studio/publishing/assets", { cache: "no-store" }),
    ]);
    const channels = await channelsResponse.json();
    const posts = await postsResponse.json();
    const approvedAssets = await assetsResponse.json();
    if (channelsResponse.status === 401 || postsResponse.status === 401) setNeedsAuth(true);
    if (channels.ok) {
      setNeedsAuth(false);
      const nextOrganizations: Org[] = channels.organizations ?? [];
      setOrganizations(nextOrganizations);
      const allChannels = nextOrganizations.flatMap((org) => org.channels ?? []);
      const usableChannels = allChannels.filter((channel) => !channel.isDisconnected && !channel.isLocked && !channel.isQueuePaused);
      const blockedCount = allChannels.filter((channel) => channel.isDisconnected || channel.isLocked || channel.isQueuePaused).length;
      setBufferCheck({
        status: allChannels.length === 0 || blockedCount === allChannels.length ? "attention" : "connected",
        message: allChannels.length === 0
          ? "Buffer API authentication worked, but no connected channels were returned."
          : blockedCount === allChannels.length
            ? "Buffer authenticated, but all returned channels are disconnected, locked or paused."
            : "Buffer API authentication succeeded. " + usableChannels.length + " channel(s) are ready for Founder-approved scheduling.",
        channels: allChannels,
        organizationCount: nextOrganizations.length,
      });
      const preferredOrg = nextOrganizations.find((org) => (org.channels ?? []).some((channel) => usableChannels.some((usable) => usable.id === channel.id))) || nextOrganizations[0];
      if (preferredOrg) {
        setOrganizationId(preferredOrg.organization.id);
        const first = preferredOrg.channels?.find((channel) => usableChannels.some((usable) => usable.id === channel.id));
        if (first) { setChannelId(first.id); setPlatform(first.platform.toLowerCase()); }
        else setChannelId("");
      }
    } else {
      const reason = channels.error ?? "Could not read Buffer channels.";
      setBufferCheck({ status: "error", message: reason, channels: [], organizationCount: 0 });
      setMessage(reason);
    }
    if (postsResponse.ok) setItems(posts.items ?? []);
    else setMessage(posts.error ?? "Could not load publishing queue.");
    if (assetsResponse.ok) { setAssets(approvedAssets.assets ?? []); setVideos(approvedAssets.videos ?? []); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const channels = organizations.find((org) => org.organization.id === organizationId)?.channels ?? [];
  const filtered = channels.filter((channel) => channel.platform.toLowerCase() === platform);
  const contentPieces = Array.from(new Map(items.filter((item) => item.metadata?.content_piece_id && item.metadata?.content_piece_title).map((item) => [item.metadata!.content_piece_id, { id: String(item.metadata!.content_piece_id), title: String(item.metadata!.content_piece_title) }] as const)).values());
  const now = new Date();
  const monthPosts = items.filter((item) => { const date = new Date(item.scheduled_at); return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth(); });
  const monthlyPieces = new Set(monthPosts.map((item) => item.metadata?.content_piece_id).filter(Boolean)).size;

  async function createPost(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/studio/publishing/posts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId, channelId, platform, caption, scheduledAt, assetIds: selectedAssetIds, videoJobId: selectedVideoJobId || undefined, contentTitle, contentPieceId: selectedContentPieceId || undefined, isAiGeneratedTikTok }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save post.");
      setCaption(""); setCaptionSource("manual"); setContentTitle(""); setSelectedContentPieceId(""); setSelectedAssetIds([]); setSelectedVideoJobId(""); setMessage("Saved privately. It is awaiting your final approval and has not been sent to Buffer.");
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save post."); }
    finally { setBusy(false); }
  }

  async function syncStatuses() {
    setSyncing(true); setMessage("");
    try {
      const response = await fetch("/api/studio/publishing/sync", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not sync Buffer statuses.");
      setMessage(`Buffer status check complete. ${result.updated} local records updated.`);
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not sync Buffer statuses."); }
    finally { setSyncing(false); }
  }

  async function approve(id: string) {
    const item = items.find((entry) => entry.id === id);
    const reminder = item?.metadata?.scheduling_type === "notification";
    if (!window.confirm(reminder
      ? "Approve this exact caption and schedule a Buffer reminder? A person must publish manually from the Buffer mobile notification."
      : "Approve this exact caption and schedule it in Buffer for automatic publishing at the selected time?")) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/studio/publishing/posts/${id}/approve`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not schedule post.");
      setMessage(result.message ?? "Founder approval recorded. Buffer accepted the scheduled post; it has not published yet.");
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not schedule post."); }
    finally { setBusy(false); }
  }

  return <main className="mx-auto w-full max-w-6xl space-y-6 p-5 md:p-8">
    <header className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-[.2em] text-neutral-500">Founder Desk · Publishing</p>
      <h1 className="text-3xl font-semibold tracking-tight">Publishing Desk</h1>
      <p className="max-w-2xl text-sm text-neutral-600">Prepare platform-specific posts using approved Creative Library images or final Founder-approved production videos, review the exact caption, media and schedule, then approve. Nothing is sent to Buffer until you approve it.</p>
    </header>
    <div className="rounded-2xl border border-neutral-200 bg-white p-5 text-sm text-neutral-700">
      <div className="flex items-center justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">Monthly content target</p><p className="mt-1 text-2xl font-semibold tabular-nums">{monthlyPieces} / 20</p><p className="text-xs text-neutral-500">Unique content pieces planned this month. Platform adaptations share one piece ID.</p></div><div className="h-2 w-32 overflow-hidden rounded-full bg-neutral-100"><div className="h-full bg-neutral-900" style={{ width: `${Math.min(100, monthlyPieces / 20 * 100)}%` }} /></div></div>
    </div>
    <div className="rounded-2xl border border-neutral-200 bg-white p-5 text-sm text-neutral-700">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">Buffer API connection</p><p className="mt-1 font-semibold">{bufferCheck.status === "checking" ? "Checking connection…" : bufferCheck.status === "connected" ? "Authenticated and connected" : bufferCheck.status === "attention" ? "Connected · attention needed" : "Connection unavailable"}</p><p className="mt-1 text-xs text-neutral-500">{bufferCheck.message}</p></div>
        <button type="button" onClick={() => void load()} disabled={busy || bufferCheck.status === "checking"} className="rounded-full border border-neutral-300 px-3 py-2 text-xs font-medium disabled:opacity-40">Recheck Buffer</button>
      </div>
      {bufferCheck.channels.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{bufferCheck.channels.map((channel) => {
        const blocked = channel.isDisconnected || channel.isLocked || channel.isQueuePaused;
        const reason = channel.isDisconnected ? "Disconnected" : channel.isLocked ? "Locked" : channel.isQueuePaused ? "Queue paused" : channel.defaultToReminders ? "Reminder publishing" : "Automatic publishing";
        return <span key={channel.id} className={"rounded-full border px-3 py-1.5 text-[10px] font-medium " + (blocked ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800")}>{channel.platform} · {channel.name} · {reason}</span>;
      })}</div>}
      <p className="mt-3 text-[10px] text-neutral-500">This check only reads Buffer organizations and channels. It does not create, schedule or publish a post.</p>
    </div>
    <div className="rounded-2xl border border-neutral-200 bg-white p-5 text-sm text-neutral-700">
      <strong>Founder-approved media only.</strong> Images stay in the private Creative Library until you approve a post. At approval, selected approved images are copied into a separate public delivery bucket so Buffer can fetch them reliably. Unapproved assets are never copied.
    </div>
    {message && <p role="status" className="rounded-xl border border-neutral-200 p-3 text-sm">{message}</p>}
    {needsAuth && <StudioSupabaseSignIn onSignedIn={() => { setNeedsAuth(false); setMessage("Founder account verified. Loading your publishing queue."); void load(); }} />}
    <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <form onSubmit={createPost} className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Prepare a post</h2>
        <label className="block space-y-1 text-sm">Content piece
          <select className="w-full rounded-lg border p-2" value={selectedContentPieceId} onChange={(e) => { const id = e.target.value; setSelectedContentPieceId(id); const piece = contentPieces.find((entry) => entry.id === id); setContentTitle(piece?.title ?? ""); }}>
            <option value="">Create a new content piece</option>
            {contentPieces.map((piece) => <option key={piece.id} value={piece.id}>Adapt existing: {piece.title}</option>)}
          </select>
        </label>
        <label className="block space-y-1 text-sm">Content title
          <input required maxLength={120} className="w-full rounded-lg border p-2" value={contentTitle} onChange={(e) => setContentTitle(e.target.value)} placeholder="e.g. Give Them Some Grace" disabled={!!selectedContentPieceId} />
        </label>
        <label className="block space-y-1 text-sm">Buffer organisation
          <select className="w-full rounded-lg border p-2" value={organizationId} onChange={(e) => { setOrganizationId(e.target.value); setChannelId(""); }}>
            <option value="">Choose organisation</option>
            {organizations.map((org) => <option key={org.organization.id} value={org.organization.id}>{org.organization.name}</option>)}
          </select>
        </label>
        <label className="block space-y-1 text-sm">Platform
          <select className="w-full rounded-lg border p-2" value={platform} onChange={(e) => { setPlatform(e.target.value); setChannelId(""); }}>
            <option value="instagram">Instagram</option><option value="facebook">Facebook</option><option value="tiktok">TikTok</option>
          </select>
        </label>
        <label className="block space-y-1 text-sm">Connected channel
          <select className="w-full rounded-lg border p-2" required value={channelId} onChange={(e) => setChannelId(e.target.value)}>
            <option value="">Choose channel</option>
            {filtered.map((channel) => { const blocked = channel.isDisconnected || channel.isLocked || channel.isQueuePaused; const reason = channel.isDisconnected ? " · disconnected" : channel.isLocked ? " · locked" : channel.isQueuePaused ? " · queue paused" : channel.defaultToReminders ? " · reminder" : " · automatic"; return <option key={channel.id} value={channel.id} disabled={!!blocked}>{channel.name}{reason}</option>; })}
          </select>
        </label>
        <fieldset className="space-y-2"><legend className="text-sm font-medium">Approved Creative Library images (optional, up to 10)</legend>
          {assets.length === 0 ? <p className="text-xs text-neutral-500">No approved images available. Approve artwork in the Creative Library first.</p> : <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{assets.map((asset) => <label key={asset.id} className={`cursor-pointer rounded-lg border p-2 text-xs ${selectedAssetIds.includes(asset.id) ? "border-black bg-neutral-100" : "border-neutral-200"}`}>
            <input type="checkbox" checked={selectedAssetIds.includes(asset.id)} disabled={!selectedAssetIds.includes(asset.id) && selectedAssetIds.length >= 10} onChange={(event) => { setSelectedVideoJobId(""); setSelectedAssetIds((current) => event.target.checked ? [...current, asset.id] : current.filter((id) => id !== asset.id)); }} />
            {asset.signed_url && <img src={asset.signed_url} alt={asset.character_name || asset.file_name} className="mt-2 aspect-square w-full rounded object-cover" />}
            <span className="mt-1 block truncate">{asset.character_name || asset.file_name}</span>
          </label>)}</div>}
        </fieldset>
        <fieldset className="space-y-2"><legend className="text-sm font-medium">Final Founder-approved production video (optional)</legend>
          {videos.length === 0 ? <p className="text-xs text-neutral-500">No final-approved videos available. A video must first be approved in Production Room.</p> : <div className="space-y-2">{videos.map((video) => <label key={video.id} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-2 text-xs ${selectedVideoJobId === video.id ? "border-black bg-neutral-100" : "border-neutral-200"}`}>
            <input type="radio" name="production-video" checked={selectedVideoJobId === video.id} onChange={() => {
              setSelectedVideoJobId(video.id);
              setSelectedAssetIds([]);
              setContentTitle(video.title);
              setSelectedContentPieceId("");
              if (video.script_caption) {
                setCaption(video.script_caption);
                setCaptionSource("minions");
              } else {
                setCaption("");
                setCaptionSource("missing");
              }
            }} />
            <span className="min-w-0 flex-1"><span className="block truncate font-medium">{video.title}</span><span className="text-neutral-500">{video.mime_type} · {(video.size_bytes / 1024 / 1024).toFixed(1)} MB</span></span>
            {video.signed_url && <video src={video.signed_url} className="h-14 w-14 rounded object-cover" muted playsInline />}
          </label>)}</div>}
        </fieldset>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="publishing-caption" className="block text-sm font-medium">Caption</label>
            {selectedVideoJobId && captionSource === "minions" && <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-800">MINION-GENERATED · READY TO EDIT</span>}
            {selectedVideoJobId && captionSource === "edited" && <span className="rounded-full border border-[#D8CEC4] bg-[#F7F3EE] px-2.5 py-1 text-[10px] font-semibold text-[#765D4B]">MINION DRAFT · EDITED BY YOU</span>}
            {selectedVideoJobId && captionSource === "missing" && <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-800">NO SCRIPT CAPTION FOUND</span>}
          </div>
          {selectedVideoJobId && captionSource !== "missing" && captionSource !== "manual" && <p className="text-xs text-neutral-500">Prepared by the Content Team and saved with the approved script. Edit it for {platform} before saving the post.</p>}
          {selectedVideoJobId && captionSource === "missing" && <p className="text-xs text-amber-800">This production has no saved Content Team caption. Open Content Team to create or complete its caption before preparing this post.</p>}
          <textarea id="publishing-caption" required maxLength={5000} rows={8} className="w-full rounded-lg border p-3" value={caption} onChange={(e) => {
            setCaption(e.target.value);
            if (selectedVideoJobId && (captionSource === "minions" || captionSource === "edited")) setCaptionSource("edited");
            else if (!selectedVideoJobId) setCaptionSource("manual");
          }} placeholder={selectedVideoJobId ? "The approved Content Team caption will appear here…" : "Select an approved production video to load its Content Team caption, or write your post copy…"} />
        </div>
        <label className="block space-y-1 text-sm">Schedule date and time
          <input required type="datetime-local" className="w-full rounded-lg border p-2" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
        </label>
        {platform === "tiktok" && !!selectedVideoJobId && <label className="flex items-start gap-2 rounded-lg border border-neutral-200 bg-neutral-50 p-3 text-xs"><input type="checkbox" checked={isAiGeneratedTikTok} onChange={(event) => setIsAiGeneratedTikTok(event.target.checked)} className="mt-0.5"/><span><strong>Disclose AI-generated video on TikTok</strong><span className="mt-1 block text-neutral-500">Selected by default for AI-produced Studio videos. Turn this off only if the video does not contain AI-generated media.</span></span></label>}
        <button disabled={busy || !organizationId || !channelId || !caption.trim() || !contentTitle.trim() || !scheduledAt || bufferCheck.status !== "connected"} className="rounded-full bg-black px-5 py-3 text-sm font-semibold text-white disabled:opacity-40">{busy ? "Working…" : "Save for Founder approval"}</button>
      </form>
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">Publishing queue</h2><button type="button" onClick={() => void syncStatuses()} disabled={syncing || busy} className="rounded-full border border-neutral-300 px-3 py-2 text-xs font-medium disabled:opacity-40">{syncing ? "Checking…" : "Sync Buffer status"}</button></div>
        {items.length === 0 && <p className="rounded-xl border border-dashed p-5 text-sm text-neutral-500">No posts in the queue yet.</p>}
        {items.map((item) => <article key={item.id} className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-4">
          <div className="flex items-center justify-between gap-3"><div><span className="text-xs font-semibold uppercase tracking-wider">{item.platform}</span><p className="mt-1 text-sm font-medium">{item.metadata?.content_piece_title || "Untitled content piece"}</p></div><span className="rounded-full bg-neutral-100 px-3 py-1 text-xs">{item.status.replaceAll("_", " ")}</span></div>
          <p className="whitespace-pre-wrap text-sm">{item.caption}</p>
          {!!item.media_preview?.length && <div className="grid grid-cols-3 gap-2">{item.media_preview.map((media) => media.url && <img key={media.id} src={media.url} alt={media.file_name} className="aspect-square w-full rounded-lg object-cover" />)}</div>}
          {item.video_preview && <video src={item.video_preview} controls playsInline className="w-full max-w-xs rounded-lg" />}
          <p className="text-xs text-neutral-500">{new Date(item.scheduled_at).toLocaleString()}</p>
          {item.status === "pending_approval" && <button disabled={busy} onClick={() => void approve(item.id)} className="rounded-full bg-black px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">Approve & schedule</button>}
          {item.status === "scheduled" && <p className="text-xs text-emerald-700">Scheduled in Buffer. {item.metadata?.scheduling_type === "notification" ? "A reminder will be sent; manual publishing is still required." : "Automatic publishing is scheduled."}</p>}
          {item.metadata?.buffer_external_link && <a className="text-xs underline" href={item.metadata.buffer_external_link} target="_blank" rel="noreferrer">Open published post</a>}
        </article>)}
      </section>
    </section>
  </main>;
}
