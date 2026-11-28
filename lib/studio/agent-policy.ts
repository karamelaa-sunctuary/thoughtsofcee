export type PermissionTier = "green" | "amber" | "red";
export type AgentPolicyProfile = {
  id: string; enabled: boolean;
  execution_mode: "on_demand" | "scheduled" | "event_triggered" | "disabled";
  autonomy_tier: "bounded"; capabilities: unknown; tool_allowlist: unknown;
  project_scope: unknown; data_access: unknown; execution_limits: unknown;
};
export type PolicyDecision = { allowed: boolean; tier: PermissionTier; requiresFounderApproval: boolean; reason: string };
const RED_ACTIONS = new Set(["publish","send_external","contact_external","spend","purchase","deploy_production","production_write","security_change","change_policy","delete_irreversible","consequential_decision"]);
const AMBER_ACTIONS = new Set(["create_task","reassign_task","edit_working_file","paid_tool","extended_data_access","change_schedule","change_operating_config"]);
const strings = (v: unknown): string[] => Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
const object = (v: unknown): Record<string, unknown> => v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {};
/** Server-side decision point. Call immediately before every tool/action handler. */
export function evaluateAgentPermission(input: {
 profile: AgentPolicyProfile; action: string; capability?: string; tool?: string;
 projectId?: string | null; founderApproved?: boolean;
 allowance?: { action: string; maxCostUsd?: number; maxTokens?: number; maxRunSeconds?: number } | null;
 requestedCostUsd?: number; requestedTokens?: number; requestedRunSeconds?: number;
}): PolicyDecision {
 const { profile, action } = input;
 const tier: PermissionTier = RED_ACTIONS.has(action) ? "red" : AMBER_ACTIONS.has(action) ? "amber" : "green";
 const deny = (reason: string, requiresFounderApproval = false): PolicyDecision => ({allowed:false,tier,requiresFounderApproval,reason});
 if (!profile.enabled || profile.execution_mode === "disabled") return deny("Agent is disabled; execution is not permitted.");
 if (profile.autonomy_tier !== "bounded") return deny("Unrecognised autonomy policy; fail closed.");
 if (tier === "red") return input.founderApproved
  ? {allowed:true,tier,requiresFounderApproval:false,reason:"Explicit Founder approval supplied."}
  : deny("Founder approval is required before this action can execute.",true);
 if (tier === "amber") {
  const a = input.allowance;
  if (!a || a.action !== action) return deny("A matching pre-approved allowance or action-specific Founder approval is required.",true);
  if (input.requestedCostUsd !== undefined && (a.maxCostUsd === undefined || input.requestedCostUsd > a.maxCostUsd)) return deny("Requested cost exceeds approved allowance.");
  if (input.requestedTokens !== undefined && (a.maxTokens === undefined || input.requestedTokens > a.maxTokens)) return deny("Requested tokens exceed approved allowance.");
  if (input.requestedRunSeconds !== undefined && (a.maxRunSeconds === undefined || input.requestedRunSeconds > a.maxRunSeconds)) return deny("Requested duration exceeds approved allowance.");
 }
 if (input.capability && !strings(profile.capabilities).includes(input.capability)) return deny("Required capability is not registered.");
 if (input.tool && !strings(profile.tool_allowlist).includes(input.tool)) return deny("Tool is not in the server-approved allowlist.");
 if (input.projectId) { const scope = strings(profile.project_scope); if (!scope.includes("*") && !scope.includes(input.projectId)) return deny("Task is outside approved project scope."); }
 const limits = object(profile.execution_limits);
 if (input.requestedCostUsd !== undefined && input.requestedCostUsd > (typeof limits.max_cost_usd === "number" ? limits.max_cost_usd : 0)) return deny("Requested cost exceeds agent limit.");
 if (input.requestedTokens !== undefined && typeof limits.max_tokens === "number" && input.requestedTokens > limits.max_tokens) return deny("Requested tokens exceed agent limit.");
 if (input.requestedRunSeconds !== undefined && typeof limits.max_run_seconds === "number" && input.requestedRunSeconds > limits.max_run_seconds) return deny("Requested duration exceeds agent limit.");
 return {allowed:true,tier,requiresFounderApproval:false,reason:"Action is within registered bounded-autonomy permissions."};
}
export const isRedAction = (action: string) => RED_ACTIONS.has(action);
