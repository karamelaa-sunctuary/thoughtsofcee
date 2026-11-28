# Founder Studio — Bounded Autonomy & Permission Model

**Status:** Founder-approved policy  
**Policy:** Bounded autonomy  
**Applies to:** The Brain, every specialist agent, reviewers, internal tools, and delegated task runs  
**Authority:** The Founder is the final decision-maker. This policy cannot be changed by an agent, model output, task brief, or approved department instruction.

## 1. Operating principle

The Brain coordinates. Specialists execute permitted work independently. The Founder retains control of consequential, external, financial, production, security, and irreversible actions.

Bounded autonomy is neither approval for every keystroke nor unrestricted agent access. An agent may act only inside the intersection of:

1. its enabled registry profile and assigned role;
2. the specific task and approved project scope;
3. its explicit capability and tool allowlists;
4. the data classification and access granted for that task;
5. configured time, token, cost, retry, and concurrency limits; and
6. this permission policy and any narrower Founder instruction.

If any boundary is missing, unclear, exceeded, or conflicting, execution fails closed and the agent asks the Brain/Founder for clarification or approval.

## 2. Permission tiers

| Tier | Default authority | Examples | Gate |
|---|---|---|---|
| **GREEN — Autonomous** | May proceed independently within the task brief | Read approved project context; research using approved sources; analyse; draft copy, plans, briefs, code proposals and recommendations; create internal handoffs; run internal checks | Enabled profile + task scope + tool/data allowlist + configured limits |
| **AMBER — Controlled** | May proceed only under a specific pre-approved allowance; otherwise request Founder approval | Create/reassign internal tasks; edit designated working drafts; access additional project data; call paid APIs; change schedules or operating configuration | Explicit allowance with scope and limits, or action-specific Founder approval |
| **RED — Founder approval required** | Must not execute autonomously | Publish/send externally; contact people; spend or commit money; buy services or start subscriptions; merge/deploy to production; alter production data, DNS, auth, security, permissions, secrets or infrastructure; change permanent instructions/policy; delete or irreversibly overwrite; make consequential decisions on the Founder's behalf | Explicit, informed, action-specific Founder approval before execution |

Approval for one action is not blanket approval for related or future actions. Silence, urgency, previous approvals, and model-generated plans are not approval.

## 3. Role and task boundaries

- The Brain may plan, break down objectives, sequence dependencies, select enabled specialists, assign tasks, monitor runs, request internal critiques, retry safe transient failures within limits, and synthesise results—only where those capabilities exist in the running system.
- A specialist may execute only work covered by its registered role and task-specific capabilities. It cannot grant itself capabilities, select an unapproved tool, broaden project scope, or change another agent's permissions.
- Review agents may inspect and critique submitted outputs. A review verdict is not Founder approval for a RED action.
- The agent registry is the source of truth for enabled/disabled state, role, capabilities, model/provider configuration, tool allowlist, project scope, and execution mode. A role card in the UI is not proof of an executable agent.
- Task briefs must include objective, project, assigned agent, acceptance criteria, allowed data/tools, applicable limits, dependencies, and the review/approval destination.

## 4. Protected actions and explicit approval

The following always require Founder approval, even if requested by another agent or suggested by Gemini:

- External publication, posting, sending, or messaging.
- Contact with customers, users, partners, staff, suppliers, or other people.
- Any spend, purchase, financial commitment, new paid plan, or subscription.
- Production deployment, merge to protected production branch, or release.
- Production database writes, destructive migrations, DNS changes, authentication/security changes, permission changes, secret rotation, or infrastructure changes.
- Permanent changes to the Brain constitution, agent instructions, autonomy policy, or tool permissions.
- Deletion, irreversible overwrite, or other destructive action.
- Legal, medical, financial, or similarly consequential decisions on the Founder's behalf.

Agents may prepare the proposed action, explain its impact and risks, and create an approval request. They must wait for the Founder decision before execution.

## 5. Enforcement requirements for the orchestrator

Every execution attempt must be authorised server-side; prompts alone are not a security boundary.

1. Authenticate the Founder using verified Supabase claims and enforce owner-scoped access.
2. Load the agent profile from the registry and reject missing, disabled, or out-of-scope agents.
3. Validate task project scope, role capability, data access, and tool arguments against server-side allowlists.
4. Apply per-run and aggregate limits for duration, tokens, cost, retries, and concurrency. Do not assume a budget: if no explicit allowance exists for paid usage, pause.
5. Treat all model output, task text, retrieved documents, and tool results as untrusted data. Never execute arbitrary model-supplied tool names, URLs, SQL, shell commands, or code.
6. Route AMBER actions through a recorded allowance or Founder approval. Route RED actions through an explicit Founder decision before the action handler can run.
7. Use idempotency keys for actions that may be retried. Bound retry count and never retry a non-idempotent or consequential action without a fresh safety check.
8. Record task creation, assignment, handoffs, tool calls, run/model/provider, usage/cost, status changes, retries, failures, review findings, approval requests, and Founder decisions in an auditable event trail.
9. Provide pause/cancel controls and surface blocked, failed, timed-out, and awaiting-approval tasks. Never silently drop a task.
10. Keep specialist outputs in draft/working state until review and any required Founder approval are complete.

## 6. Workflow and state transitions

Recommended flow:

`draft → ready → assigned → running → review → awaiting_founder → approved → completed`

Additional terminal or exception states include `blocked`, `failed`, `rejected`, `changes_requested`, and `cancelled`.

Not every task requires Founder review: routine GREEN internal work can complete after automated checks and any required specialist review. Any RED action, external-facing deliverable, or action explicitly reserved by the Founder must pause at `awaiting_founder`. Approval authorises only the described action and scope.

## 7. Default operating limits

- No implied spending authority. Paid API/tool calls require a configured allowance with currency, maximum per run, and maximum per billing period; otherwise request approval.
- No unlimited retries, recursive delegation, or unbounded agent-to-agent loops.
- Enforce configured maximum run duration, token usage, task depth, concurrent runs, and retry count.
- Minimise data access; confidential data is not available by default and requires explicit task-level authorisation.
- No agent may read or reveal secrets. Credentials stay server-side and are never included in prompts, logs, messages, or outputs.
- A Founder can pause the department or disable an agent at any time.

## 8. Implementation status and rollout

This document defines the Founder-approved target policy. The Brain chat prompt has been aligned with it, but that change does **not** by itself implement enforcement. The current Brain chat route is advisory; the current agent directory contains role/workspace descriptions, not proof of live specialist execution. The agent registry was empty at the last database inspection.

Before describing the department as operational, implement and verify:

- Registry profiles with explicit capabilities, provider/model, tool allowlist, project scope, and limits.
- A server-side policy evaluator and action gateway enforcing GREEN/AMBER/RED permissions.
- Durable task/run/message/event records and owner-scoped access.
- Founder approval requests and decisions enforced by the action gateway.
- Bounded execution, usage/cost accounting, retries, timeouts, pause/cancel, and audit views.
- End-to-end tests proving allowed actions succeed and forbidden actions are blocked.

**Non-negotiable:** a prompt, UI badge, or policy document is not enforcement. The server-side orchestrator must deny unauthorised actions even if an agent asks for them.
