import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FOUNDING_PROJECTS = [
  {
    title: "Thoughts of Cee",
    description: "Grow Thoughts of Cee into a sustainable creative business rooted in honest writing, emotional connection and a compassionate community.",
    project_type: "business",
    status: "draft",
    metadata: { category: "brand_business", stage: "active_build", objective: "Build the brand, audience, content engine and business model.", priority: "high", departments: ["Creative", "Brand", "Content", "Growth"], founder_approved_brief: true }
  },
  {
    title: "Karamelaa AI",
    description: "Build the shared Brain and agent organisation that coordinates research, planning and approved execution across the Founder Studio.",
    project_type: "software",
    status: "draft",
    metadata: { category: "technology", stage: "active_build", objective: "Build the shared Brain, agent departments, memory and Founder Studio.", priority: "high", departments: ["AI & Engineering", "Product", "Operations"], founder_approved_brief: true }
  },
  {
    title: "The Dream Farm",
    description: "Develop a long-term plan for the dream farm, including land research, property requirements, infrastructure, growing spaces, animals and a sustainable lifestyle.",
    project_type: "personal_vision",
    status: "draft",
    metadata: { category: "long_term_vision", stage: "vision", objective: "Turn the dream farm into a researched, costed and achievable long-term plan.", priority: "medium", departments: ["Research", "Finance", "Planning"], founder_approved_brief: true }
  },
  {
    title: "Family Wealth & Legacy",
    description: "Build a disciplined long-term financial and business foundation to create security, freedom and meaningful opportunities for the family, including caring for Dad.",
    project_type: "personal_vision",
    status: "draft",
    metadata: { category: "long_term_vision", stage: "vision", objective: "Build lasting wealth and generational security for the family.", priority: "high", departments: ["Strategy", "Finance", "Research"], founder_approved_brief: true }
  }
] as const;

export async function GET() {
  try {
    const founder = await getFounderContext();
    if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });
    const { data, error } = await founder.supabase
      .from("projects")
      .select("id,title,description,project_type,status,thumbnail_path,metadata,created_at,updated_at")
      .order("created_at", { ascending: true });
    if (error) {
      console.error("[studio-projects] list failed", error.code);
      return NextResponse.json({ error: "Projects could not be loaded." }, { status: 503 });
    }
    return NextResponse.json({ ok: true, items: data ?? [] });
  } catch {
    return NextResponse.json({ error: "Project service is unavailable." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const founder = await getFounderContext();
    if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });
    let body: unknown;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "A JSON object is required." }, { status: 400 });
    const input = body as Record<string, unknown>;

    if (input.action === "seed_founding_projects") {
      const { data: existing, error: listError } = await founder.supabase.from("projects").select("title");
      if (listError) return NextResponse.json({ error: "Existing projects could not be checked." }, { status: 503 });
      const titles = new Set((existing ?? []).map((item) => item.title));
      const missing = FOUNDING_PROJECTS.filter((project) => !titles.has(project.title));
      if (missing.length) {
        const { error } = await founder.supabase.from("projects").insert(missing.map((project) => ({ ...project, user_id: founder.userId })));
        if (error) {
          console.error("[studio-projects] seed failed", error.code);
          return NextResponse.json({ error: "Founding projects could not be created." }, { status: 503 });
        }
      }
      const { data, error } = await founder.supabase.from("projects").select("id,title,description,project_type,status,thumbnail_path,metadata,created_at,updated_at").order("created_at", { ascending: true });
      if (error) return NextResponse.json({ error: "Projects were created but could not be reloaded." }, { status: 503 });
      return NextResponse.json({ ok: true, created: missing.length, items: data ?? [] }, { status: 201 });
    }

    const title = typeof input.title === "string" ? input.title.trim() : "";
    const description = typeof input.description === "string" ? input.description.trim() : "";
    if (!title || title.length > 160 || description.length > 4000) return NextResponse.json({ error: "A title (max 160 characters) and description (max 4,000 characters) are required." }, { status: 400 });
    const { data, error } = await founder.supabase.from("projects").insert({
      user_id: founder.userId, title, description: description || null,
      project_type: "business", status: "draft",
      metadata: { category: "custom", stage: "planning", priority: "normal", founder_created: true }
    }).select("id,title,description,project_type,status,thumbnail_path,metadata,created_at,updated_at").single();
    if (error) return NextResponse.json({ error: "Project could not be created." }, { status: 503 });
    return NextResponse.json({ ok: true, item: data }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Project service is unavailable." }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  try {
    const founder = await getFounderContext();
    if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });
    let body: unknown;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "A JSON object is required." }, { status: 400 });
    const input = body as Record<string, unknown>;
    const id = typeof input.id === "string" ? input.id : "";
    const patch: Record<string, unknown> = {};
    if (typeof input.title === "string" && input.title.trim() && input.title.length <= 160) patch.title = input.title.trim();
    if (typeof input.description === "string" && input.description.length <= 4000) patch.description = input.description.trim();
    if (input.status === "draft" || input.status === "in_review" || input.status === "approved" || input.status === "archived") patch.status = input.status;
    if (!id || Object.keys(patch).length === 0) return NextResponse.json({ error: "A project id and at least one valid field are required." }, { status: 400 });
    patch.updated_at = new Date().toISOString();
    const { data, error } = await founder.supabase.from("projects").update(patch).eq("id", id).select("id,title,description,project_type,status,thumbnail_path,metadata,created_at,updated_at").maybeSingle();
    if (error || !data) return NextResponse.json({ error: "Project could not be updated." }, { status: 503 });
    return NextResponse.json({ ok: true, item: data });
  } catch {
    return NextResponse.json({ error: "Project service is unavailable." }, { status: 503 });
  }
}
