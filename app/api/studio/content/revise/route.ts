import { NextResponse } from "next/server";
import { getFounderContext } from "@/lib/supabase/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MODEL = "gemini-3.1-flash-lite";
const PROVIDER = "google";
const LIMIT = 0.05;
const IN_RATE = 0.25;
const OUT_RATE = 1.5;
const MAX_INPUT = 40000;
const PROJECTS = [
  "d1f3b614-504e-4b77-8b0f-3635a0138712",
  "4dbf44af-bbc0-4595-b732-aaa79dc95d8c",
];

type Obj = Record<string, unknown>;
type Result = { output: Obj; promptTokens: number; outputTokens: number; costUsd: number };
const usd = (input: number, output: number) => (input * IN_RATE + output * OUT_RATE) / 1_000_000;
const agentId = (role: string, userId: string) => role + "-" + userId.replace(/-/g, "").slice(0, 12);

function parseObject(raw: string): Obj {
  const clean = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const parsed = JSON.parse(clean);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Agent returned invalid structured output.");
  return parsed as Obj;
}

async function generate(args: {
  key: string; instruction: string; input: unknown; maxOutput: number;
  taskId: string; projectId: string; db: any;
}): Promise<Result> {
  const endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" + MODEL;
  const serialized = JSON.stringify(args.input);
  const countResponse = await fetch(endpoint + ":countTokens", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": args.key },
    body: JSON.stringify({
      generateContentRequest: {
        model: "models/" + MODEL,
        systemInstruction: { parts: [{ text: args.instruction }] },
        contents: [{ role: "user", parts: [{ text: serialized }] }],
      },
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(30000),
  });
  const countData = await countResponse.json().catch(() => null);
  if (!countResponse.ok) {
    const detail = typeof countData?.error?.message === "string" ? countData.error.message.slice(0, 400) : "No provider detail returned.";
    throw new Error("Gemini token preflight failed (HTTP " + countResponse.status + "): " + detail);
  }
  const estimatedInput = Number(countData?.totalTokens);
  if (!Number.isInteger(estimatedInput) || estimatedInput < 1) throw new Error("Gemini token preflight returned no valid count.");
  if (estimatedInput > MAX_INPUT) throw new Error("This revision step exceeds the safe 40,000-token input limit.");

  const reserve = usd(estimatedInput, args.maxOutput);
  const reservation = await args.db.rpc("studio_content_budget_reserve", {
    p_task_id: args.taskId, p_project_id: args.projectId, p_amount_usd: reserve, p_limit_usd: LIMIT,
  });
  if (reservation.error || reservation.data !== true) {
    throw new Error("The remaining US$0.05 task budget cannot cover this step. No generation was started.");
  }

  const response = await fetch(endpoint + ":generateContent", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": args.key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: args.instruction }] },
      contents: [{ role: "user", parts: [{ text: serialized }] }],
      generationConfig: { temperature: 0.45, maxOutputTokens: args.maxOutput, responseMimeType: "application/json" },
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(90000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error("Gemini revision generation failed; reserved budget remains held for safety.");
  const text = Array.isArray(data?.candidates?.[0]?.content?.parts)
    ? data.candidates[0].content.parts.map((part: { text?: string }) => part.text || "").join("")
    : "";
  const promptTokens = Number(data?.usageMetadata?.promptTokenCount);
  const outputTokens = (Number(data?.usageMetadata?.candidatesTokenCount) || 0)
    + (Number(data?.usageMetadata?.thoughtsTokenCount) || 0);
  if (!text.trim() || !Number.isInteger(promptTokens) || promptTokens < 1) {
    throw new Error("Gemini response or usage metadata missing; reserved budget remains held.");
  }
  const costUsd = usd(promptTokens, outputTokens);
  const settlement = await args.db.rpc("studio_content_budget_settle", {
    p_task_id: args.taskId, p_reserved_usd: reserve, p_actual_usd: costUsd,
  });
  if (settlement.error) throw new Error("Budget settlement failed; remaining generation stopped.");
  return { output: parseObject(text), promptTokens, outputTokens, costUsd };
}

export async function POST(request: Request) {
  const founder = await getFounderContext();
  if (!founder) return NextResponse.json({ error: "Verified founder identity required." }, { status: 401 });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return NextResponse.json({ error: "Gemini API is not configured." }, { status: 503 });

  let body: Obj;
  try { body = await request.json() as Obj; }
  catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }

  const taskId = typeof body.task_id === "string" ? body.task_id : "";
  if (!/^[0-9a-f-]{36}$/i.test(taskId)) return NextResponse.json({ error: "A valid task_id is required." }, { status: 400 });
  const rationale = typeof body.rationale === "string" ? body.rationale.trim().slice(0, 4000) : "";
  if (!rationale) return NextResponse.json({ error: "Revision instructions are required." }, { status: 400 });

  const review = await founder.supabase.rpc("studio_content_review_get", { p_task_id: taskId });
  if (review.error || !review.data?.task) return NextResponse.json({ error: "Review package not found." }, { status: 404 });
  const task = review.data.task as Obj;
  const projectId = typeof task.project_id === "string" ? task.project_id : "";
  if (!PROJECTS.includes(projectId)) return NextResponse.json({ error: "Project not in pilot scope." }, { status: 403 });
  if (task.status !== "changes_requested") return NextResponse.json({ error: "This task is not waiting for revisions." }, { status: 409 });

  const profiles = await founder.supabase.rpc("studio_agent_profile_list");
  if (profiles.error || !Array.isArray(profiles.data)) return NextResponse.json({ error: "Agent registry unavailable." }, { status: 503 });
  const scriptwriter = profiles.data.find((profile: Obj) => profile.id === agentId("story-scriptwriter", founder.userId));
  const producerProfile = profiles.data.find((profile: Obj) => profile.id === agentId("creative-producer", founder.userId));
  const valid = (profile: Obj | undefined) => !!profile
    && profile.enabled === true && profile.execution_mode === "on_demand"
    && profile.provider === PROVIDER && profile.model === MODEL
    && profile.autonomy_tier === "bounded"
    && Array.isArray(profile.project_scope) && profile.project_scope.includes(projectId)
    && Array.isArray(profile.tool_allowlist) && profile.tool_allowlist.length === 0
    && Number((profile.execution_limits as Obj)?.max_cost_usd) === LIMIT;
  if (!valid(scriptwriter) || !valid(producerProfile)) return NextResponse.json({ error: "Content agents are not configured within the approved cap." }, { status: 409 });

  const started = await founder.supabase.rpc("studio_content_revision_start", { p_task_id: taskId });
  if (started.error || started.data !== true) {
    return NextResponse.json({ error: started.error?.message || "Revision could not start. Check remaining budget and revision limit." }, { status: 409 });
  }

  const save = async (id: string, runNumber: number, result: Result) => {
    const saved = await founder.supabase.rpc("studio_content_record_run", {
      p_task_id: taskId, p_project_id: projectId, p_agent_id: id, p_run_number: runNumber,
      p_provider: PROVIDER, p_model: MODEL, p_status: "succeeded", p_output: result.output,
      p_prompt_tokens: result.promptTokens, p_output_tokens: result.outputTokens, p_cost_usd: result.costUsd,
    });
    if (saved.error) throw new Error("Revision run audit could not be saved.");
  };
  const fail = async (message: string) => founder.supabase.rpc("studio_content_task_finish", {
    p_task_id: taskId, p_project_id: projectId, p_status: "failed", p_output: { error: message, revision: true },
  });

  try {
    const previousPackage = review.data.package as Obj;
    const previousRuns = Array.isArray(review.data.runs) ? review.data.runs as Obj[] : [];
    const nextRun = (id: string) => Math.max(0, ...previousRuns.filter(run => run.agent_id === id).map(run => Number(run.run_number) || 0)) + 1;
    const [memory, instructions, decisions, project] = await Promise.all([
      founder.supabase.rpc("studio_memory_list", { p_status: "approved" }),
      founder.supabase.rpc("studio_instruction_list", { p_scope: "project" }),
      founder.supabase.from("founder_decisions").select("decision,rationale,created_at").eq("task_id", taskId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      founder.supabase.from("projects").select("title").eq("id", projectId).maybeSingle(),
    ]);
    const context = {
      project: project.data?.title || "Approved project",
      memory: Array.isArray(memory.data) ? memory.data.filter((item: Obj) => item.status === "approved").slice(0, 8) : [],
      instructions: Array.isArray(instructions.data) ? instructions.data.filter((item: Obj) =>
        item.status === "approved" && (item.scope_ref === projectId || item.scope === "global")).slice(0, 6) : [],
    };
    const brief = String(task.objective || "");
    const priorScript = (previousPackage.scriptwriter || {}) as Obj;
    const brain = await generate({
      key, taskId, projectId, db: founder.supabase, maxOutput: 1800,
      instruction: "You are The Brain. Revise the existing work order only as needed to satisfy the Founder revision notes. Preserve all accepted creative decisions. Return JSON keys objective, scriptwriter_brief, producer_brief, founder_constraints.",
      input: { project: context.project, original_brief: brief, previous_work_order: previousPackage.brain_work_order, previous_script: priorScript, founder_revision_notes: rationale, context },
    });
    await save("brain", nextRun("brain"), brain);

    const story = await generate({
      key, taskId, projectId, db: founder.supabase, maxOutput: 4500,
      instruction: String(scriptwriter.system_instruction) + "\nYou are revising an existing draft. Preserve everything not identified for change. Address every Founder revision note. Return the complete revised script as JSON.",
      input: { original_brief: brief, founder_revision_notes: rationale, revised_work_order: brain.output.scriptwriter_brief || brain.output, previous_script: priorScript, context },
    });
    await save(String(scriptwriter.id), nextRun(String(scriptwriter.id)), story);

    const producer = await generate({
      key, taskId, projectId, db: founder.supabase, maxOutput: 3000,
      instruction: String(producerProfile.system_instruction) + "\nReview this revised draft against the Founder notes and original creative brief. Return the complete Producer review as JSON. Flag unresolved issues honestly.",
      input: { original_brief: brief, founder_revision_notes: rationale, work_order: brain.output.producer_brief || brain.output, revised_script: story.output, previous_producer_review: previousPackage.creative_producer, context },
    });
    await save(String(producerProfile.id), nextRun(String(producerProfile.id)), producer);

    const totalCost = Number((brain.costUsd + story.costUsd + producer.costUsd).toFixed(6));
    const packageOutput = {
      task_id: taskId, project_id: projectId,
      brain_work_order: brain.output, scriptwriter: story.output, creative_producer: producer.output,
      publication_status: "not_published", founder_approval_required: true,
      revision: { notes: rationale, revised_at: new Date().toISOString() },
      budget: { limit_usd: LIMIT, actual_usd: totalCost, cumulative_task_cost_usd: Number(task.budget_actual_usd || 0) + totalCost },
    };
    const finished = await founder.supabase.rpc("studio_content_task_finish", {
      p_task_id: taskId, p_project_id: projectId, p_status: "awaiting_founder", p_output: packageOutput,
    });
    if (finished.error) throw new Error("Revised Founder review package could not be saved.");
    return NextResponse.json({ ok: true, task_id: taskId, status: "awaiting_founder", package: packageOutput });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Revision failed.";
    await fail(message);
    console.error("[content-revision]", { taskId, message });
    return NextResponse.json({ error: message, task_id: taskId, status: "failed" }, { status: 502 });
  }
}
