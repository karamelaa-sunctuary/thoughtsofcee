import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_ARCHIVE_BYTES = 8 * 1024 * 1024;
const MAX_TOTAL_TEXT_BYTES = 3 * 1024 * 1024;
const MAX_FILE_BYTES = 600 * 1024;
const MAX_ENTRIES = 30;
const ALLOWED_EXTENSIONS = new Set([".md", ".csv", ".json", ".txt"]);

type ImportedFile = { name: string; content: string; size_bytes: number };
type ManifestItem = Record<string, unknown> & {
  id?: string;
  title?: string;
  file?: string;
  review_status?: "pending" | "approved" | "changes_requested";
  founder_note?: string;
};

function crc32(data: Buffer) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function extractTextZip(buffer: Buffer): ImportedFile[] {
  let eocd = -1;
  const searchStart = Math.max(0, buffer.length - 65_557);
  for (let i = buffer.length - 22; i >= searchStart; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("This does not look like a valid ZIP archive.");
  if (buffer.readUInt16LE(eocd + 4) !== 0 || buffer.readUInt16LE(eocd + 6) !== 0) {
    throw new Error("Multi-disk ZIP archives are not supported.");
  }
  const entries = buffer.readUInt16LE(eocd + 10);
  const centralSize = buffer.readUInt32LE(eocd + 12);
  const centralOffset = buffer.readUInt32LE(eocd + 16);
  if (!entries || entries > MAX_ENTRIES) throw new Error("The ZIP must contain between 1 and 30 files.");
  if (centralOffset + centralSize > eocd) throw new Error("The ZIP directory is invalid or truncated.");

  const decoder = new TextDecoder("utf-8", { fatal: true });
  const files: ImportedFile[] = [];
  const seen = new Set<string>();
  let totalBytes = 0;
  let cursor = centralOffset;

  for (let index = 0; index < entries; index += 1) {
    if (cursor + 46 > buffer.length || buffer.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error("The ZIP directory contains an invalid entry.");
    }
    const flags = buffer.readUInt16LE(cursor + 8);
    const method = buffer.readUInt16LE(cursor + 10);
    const expectedCrc = buffer.readUInt32LE(cursor + 16);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const nameStart = cursor + 46;
    const nameEnd = nameStart + nameLength;
    if (nameEnd + extraLength + commentLength > buffer.length) throw new Error("The ZIP contains a truncated filename.");
    const rawName = decoder.decode(buffer.subarray(nameStart, nameEnd));
    cursor = nameEnd + extraLength + commentLength;

    if (rawName.endsWith("/")) continue;
    if ((flags & 0x0001) !== 0) throw new Error("Password-protected ZIP files are not supported.");
    if ((flags & 0x0040) !== 0) throw new Error("Strongly encrypted ZIP files are not supported.");
    if (method !== 0 && method !== 8) throw new Error("Use a standard ZIP archive (stored or deflate compression).");
    if (rawName.startsWith("/") || rawName.includes("\\") || rawName.split("/").some((part) => part === ".." || part === ".")) {
      throw new Error("The ZIP contains an unsafe file path.");
    }
    const parts = rawName.split("/");
    if (parts.length > 2 || parts.some((part) => !part)) throw new Error("Place the files in one folder, not nested subfolders.");
    const name = parts[parts.length - 1];
    const extension = name.includes(".") ? name.slice(name.lastIndexOf(".")).toLowerCase() : "";
    if (!ALLOWED_EXTENSIONS.has(extension)) throw new Error("Only Markdown, CSV, JSON and TXT files can be imported. Unsupported file: " + name);
    if (seen.has(name)) throw new Error("The ZIP contains duplicate filenames: " + name);
    if (uncompressedSize > MAX_FILE_BYTES || totalBytes + uncompressedSize > MAX_TOTAL_TEXT_BYTES) {
      throw new Error("The expanded text files exceed the 3 MB import limit.");
    }
    if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new Error("A ZIP file entry has an invalid local header.");
    }
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buffer.length) throw new Error("A ZIP file entry is truncated.");
    const compressed = buffer.subarray(dataStart, dataEnd);
    let contentBytes: Buffer;
    try {
      contentBytes = method === 0 ? Buffer.from(compressed) : inflateRawSync(compressed, { maxOutputLength: MAX_FILE_BYTES });
    } catch {
      throw new Error("A ZIP file could not be decompressed safely.");
    }
    if (contentBytes.length !== uncompressedSize || crc32(contentBytes) !== expectedCrc) {
      throw new Error("A ZIP file failed its integrity check: " + name);
    }
    let content: string;
    try { content = decoder.decode(contentBytes); }
    catch { throw new Error("All imported files must be UTF-8 text. Unsupported file: " + name); }
    seen.add(name);
    totalBytes += contentBytes.length;
    files.push({ name, content, size_bytes: contentBytes.length });
  }

  if (!files.some((file) => file.name === "08_STUDIO_UPLOAD_MANIFEST.json")) {
    throw new Error("The ZIP is missing 08_STUDIO_UPLOAD_MANIFEST.json.");
  }
  return files;
}

export async function GET(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });
  const url = new URL(request.url);
  const projectId = url.searchParams.get("project_id");
  let query = founder.supabase.from("studio_launch_kit_imports")
    .select("id,project_id,archive_name,archive_sha256,manifest,files,item_count,status,created_at")
    .eq("user_id", founder.userId)
    .order("created_at", { ascending: false }).limit(20);
  if (projectId) query = query.eq("project_id", projectId);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "Imported Launch Kits could not be loaded." }, { status: 503 });
  return NextResponse.json({ ok: true, imports: data ?? [] });
}

export async function POST(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });

  let form: FormData;
  try { form = await request.formData(); }
  catch { return NextResponse.json({ error: "Choose a ZIP archive to import." }, { status: 400 }); }

  const archive = form.get("file");
  const projectId = typeof form.get("project_id") === "string" ? String(form.get("project_id")).trim() : "";
  if (!(archive instanceof File) || !archive.name.toLowerCase().endsWith(".zip") || archive.size < 1 || archive.size > MAX_ARCHIVE_BYTES) {
    return NextResponse.json({ error: "Choose a ZIP file no larger than 8 MB." }, { status: 400 });
  }
  if (!projectId) return NextResponse.json({ error: "Choose a project for this Launch Kit." }, { status: 400 });

  const { data: project, error: projectError } = await founder.supabase.from("projects")
    .select("id").eq("id", projectId).eq("user_id", founder.userId).maybeSingle();
  if (projectError || !project) return NextResponse.json({ error: "That project is not available to this Founder account." }, { status: 404 });

  let files: ImportedFile[];
  try { files = extractTextZip(Buffer.from(await archive.arrayBuffer())); }
  catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "The ZIP could not be read." }, { status: 400 });
  }

  const manifestFile = files.find((file) => file.name === "08_STUDIO_UPLOAD_MANIFEST.json");
  let sourceManifest: Record<string, unknown>;
  try {
    sourceManifest = JSON.parse(manifestFile?.content ?? "") as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "The Launch Kit manifest is not valid JSON." }, { status: 400 });
  }
  if (!Array.isArray(sourceManifest.items) || sourceManifest.items.length > 100) {
    return NextResponse.json({ error: "The manifest must contain no more than 100 review items." }, { status: 400 });
  }
  const fileNames = new Set(files.map((file) => file.name));
  let manifestItems: ManifestItem[];
  try {
    manifestItems = (sourceManifest.items as ManifestItem[]).map((item, index) => {
      if (!item || typeof item !== "object" || typeof item.id !== "string" || typeof item.title !== "string" ||
        typeof item.file !== "string" || !fileNames.has(item.file)) {
        throw new Error("Manifest item " + (index + 1) + " has missing or invalid details, or refers to a file that is not in the ZIP.");
      }
      return { ...item, source_status: item.status ?? null, review_status: "pending" as const, founder_note: "" };
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "The manifest contains an invalid item." }, { status: 400 });
  }
  const safeManifest = {
    ...sourceManifest,
    items: manifestItems,
    global_status: "DRAFT_FOR_FOUNDER_REVIEW",
    publishing_authorized: false,
    import_note: "Imported into Founder Studio. Importing is not approval and does not create or schedule social posts.",
  };
  const archiveBytes = Buffer.from(await archive.arrayBuffer());
  const archiveSha = createHash("sha256").update(archiveBytes).digest("hex");
  const { data, error } = await founder.supabase.from("studio_launch_kit_imports").insert({
    user_id: founder.userId,
    project_id: projectId,
    archive_name: archive.name.replace(/[\\/]/g, "_").slice(0, 180),
    archive_sha256: archiveSha,
    manifest: safeManifest,
    files,
    item_count: manifestItems.length,
    status: "draft",
  }).select("id,project_id,archive_name,item_count,status,created_at,manifest,files").single();

  if (error || !data) {
    if (error?.code === "23505") return NextResponse.json({ error: "This exact ZIP has already been imported into this project." }, { status: 409 });
    console.error("[launch-kit-import] save failed", { code: error?.code });
    return NextResponse.json({ error: "The ZIP was read, but its private draft could not be saved." }, { status: 503 });
  }
  return NextResponse.json({ ok: true, import: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });
  let body: { import_id?: unknown; item_id?: unknown; decision?: unknown; note?: unknown };
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "A review decision is required." }, { status: 400 }); }
  const importId = typeof body.import_id === "string" ? body.import_id.trim() : "";
  const itemId = typeof body.item_id === "string" ? body.item_id.trim() : "";
  const decision = body.decision;
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 1200) : "";
  if (!importId || !itemId || !["approved", "changes_requested"].includes(String(decision))) {
    return NextResponse.json({ error: "Choose an imported item and a valid review decision." }, { status: 400 });
  }
  const { data: existing, error: readError } = await founder.supabase.from("studio_launch_kit_imports")
    .select("id,manifest").eq("id", importId).eq("user_id", founder.userId).maybeSingle();
  if (readError || !existing) return NextResponse.json({ error: "Launch Kit import not found." }, { status: 404 });
  const manifest = existing.manifest as Record<string, unknown>;
  const items = Array.isArray(manifest.items) ? manifest.items as ManifestItem[] : [];
  let found = false;
  const updatedItems = items.map((item) => {
    if (item.id !== itemId) return item;
    found = true;
    return { ...item, review_status: decision, founder_note: note, founder_reviewed_at: new Date().toISOString() };
  });
  if (!found) return NextResponse.json({ error: "That item is not part of this Launch Kit." }, { status: 404 });
  const nextManifest = {
    ...manifest,
    items: updatedItems,
    global_status: updatedItems.every((item) => item.review_status === "approved") ? "FOUNDER_REVIEWED" : "DRAFT_FOR_FOUNDER_REVIEW",
    publishing_authorized: false,
  };
  const { data, error } = await founder.supabase.from("studio_launch_kit_imports")
    .update({ manifest: nextManifest, status: "in_review" })
    .eq("id", importId).eq("user_id", founder.userId)
    .select("id,manifest,status").maybeSingle();
  if (error || !data) return NextResponse.json({ error: "The review decision could not be saved." }, { status: 503 });
  return NextResponse.json({ ok: true, import: data });
}
