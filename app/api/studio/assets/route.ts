import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "studio-assets";
const MAX_BYTES = 15 * 1024 * 1024;
const MIME_EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

function safeText(value: FormDataEntryValue | null, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function GET(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });

  const url = new URL(request.url);
  const projectId = url.searchParams.get("project_id");
  const { data: projects, error: projectError } = await founder.supabase
    .from("projects").select("id,title").order("title");
  if (projectError) return NextResponse.json({ error: "Projects could not be loaded." }, { status: 503 });

  let query = founder.supabase.from("studio_assets")
    .select("id,project_id,storage_path,file_name,mime_type,size_bytes,asset_type,character_name,campaign,slide_number,prompt,approval_status,created_at")
    .order("created_at", { ascending: false }).limit(100);
  if (projectId) query = query.eq("project_id", projectId);
  const { data: assets, error } = await query;
  if (error) return NextResponse.json({ error: "Asset records could not be loaded." }, { status: 503 });

  const withUrls = await Promise.all((assets ?? []).map(async (asset) => {
    const { data } = await founder.supabase.storage.from(BUCKET).createSignedUrl(asset.storage_path, 3600);
    return { ...asset, signed_url: data?.signedUrl ?? null };
  }));
  return NextResponse.json({ ok: true, projects: projects ?? [], assets: withUrls });
}

export async function POST(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });

  let form: FormData;
  try { form = await request.formData(); }
  catch { return NextResponse.json({ error: "A multipart form upload is required." }, { status: 400 }); }

  const file = form.get("file");
  const projectId = safeText(form.get("project_id"), 80);
  const assetType = safeText(form.get("asset_type"), 32) || "other";
  const characterName = safeText(form.get("character_name"), 60);
  const campaign = safeText(form.get("campaign"), 120);
  const slideRaw = safeText(form.get("slide_number"), 3);
  const prompt = safeText(form.get("prompt"), 2000);

  if (!(file instanceof File) || file.size < 1 || file.size > MAX_BYTES || !MIME_EXTENSIONS[file.type]) {
    return NextResponse.json({ error: "Choose a PNG, JPEG or WebP image no larger than 15 MB." }, { status: 400 });
  }
  if (!projectId) return NextResponse.json({ error: "Choose a project for this asset." }, { status: 400 });
  if (!["character_reference", "slide_artwork", "brand_asset", "other"].includes(assetType)) {
    return NextResponse.json({ error: "Invalid asset type." }, { status: 400 });
  }
  const slideNumber = slideRaw ? Number(slideRaw) : null;
  if (slideNumber !== null && (!Number.isInteger(slideNumber) || slideNumber < 1 || slideNumber > 30)) {
    return NextResponse.json({ error: "Slide number must be between 1 and 30." }, { status: 400 });
  }

  const { data: project, error: projectError } = await founder.supabase
    .from("projects").select("id").eq("id", projectId).maybeSingle();
  if (projectError || !project) return NextResponse.json({ error: "That project is not available to this account." }, { status: 404 });

  const extension = MIME_EXTENSIONS[file.type];
  const storagePath = `${founder.userId}/${projectId}/${randomUUID()}.${extension}`;
  const bytes = await file.arrayBuffer();
  const { error: uploadError } = await founder.supabase.storage.from(BUCKET).upload(storagePath, bytes, {
    contentType: file.type,
    cacheControl: "3600",
    upsert: false,
  });
  if (uploadError) {
    console.error("[studio-assets] upload failed", { code: uploadError.name });
    return NextResponse.json({ error: "The image could not be uploaded. Please try again." }, { status: 502 });
  }

  const { data: asset, error: insertError } = await founder.supabase.from("studio_assets").insert({
    user_id: founder.userId,
    project_id: projectId,
    storage_path: storagePath,
    file_name: file.name.replace(/[\\/\\\\]/g, "_").slice(0, 180) || `asset.${extension}`,
    mime_type: file.type,
    size_bytes: file.size,
    asset_type: assetType,
    character_name: characterName || null,
    campaign: campaign || null,
    slide_number: slideNumber,
    prompt: prompt || null,
  }).select("id,project_id,storage_path,file_name,mime_type,size_bytes,asset_type,character_name,campaign,slide_number,prompt,approval_status,created_at").single();

  if (insertError || !asset) {
    await founder.supabase.storage.from(BUCKET).remove([storagePath]);
    console.error("[studio-assets] metadata insert failed", { code: insertError?.code });
    return NextResponse.json({ error: "The image uploaded but its asset record could not be saved. The temporary file was cleaned up." }, { status: 503 });
  }

  const { data: signed } = await founder.supabase.storage.from(BUCKET).createSignedUrl(storagePath, 3600);
  return NextResponse.json({ ok: true, asset: { ...asset, signed_url: signed?.signedUrl ?? null } }, { status: 201 });
}

export async function PATCH(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });

  let body: { asset_id?: unknown; approval_status?: unknown };
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "A JSON decision is required." }, { status: 400 }); }

  const assetId = typeof body.asset_id === "string" ? body.asset_id.trim() : "";
  const approvalStatus = body.approval_status;
  if (!assetId || !["approved", "rejected"].includes(String(approvalStatus))) {
    return NextResponse.json({ error: "Choose an asset and a valid approval decision." }, { status: 400 });
  }

  const { data, error } = await founder.supabase
    .from("studio_assets")
    .update({ approval_status: approvalStatus })
    .eq("id", assetId)
    .eq("user_id", founder.userId)
    .select("id,approval_status")
    .maybeSingle();

  if (error) return NextResponse.json({ error: "The asset decision could not be saved." }, { status: 503 });
  if (!data) return NextResponse.json({ error: "Asset not found or not accessible to this Founder." }, { status: 404 });

  return NextResponse.json({ ok: true, asset: data });
}
