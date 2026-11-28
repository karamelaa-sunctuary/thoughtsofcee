alter table private.agent_profiles
  add column if not exists provider text,
  add column if not exists model text,
  add column if not exists system_instruction text,
  add column if not exists tool_allowlist jsonb not null default '[]'::jsonb,
  add column if not exists project_scope jsonb not null default '[]'::jsonb,
  add column if not exists data_access jsonb not null default '["public","internal"]'::jsonb,
  add column if not exists execution_limits jsonb not null default '{"max_run_seconds":120,"max_tokens":6000,"max_cost_usd":0,"max_retries":1,"max_concurrency":1,"max_delegation_depth":1}'::jsonb,
  add column if not exists autonomy_tier text not null default 'bounded';
alter table private.agent_profiles
  add constraint agent_profiles_autonomy_tier_check check (autonomy_tier in ('bounded')),
  add constraint agent_profiles_tool_allowlist_array_check check (jsonb_typeof(tool_allowlist) = 'array'),
  add constraint agent_profiles_project_scope_array_check check (jsonb_typeof(project_scope) = 'array'),
  add constraint agent_profiles_data_access_array_check check (jsonb_typeof(data_access) = 'array'),
  add constraint agent_profiles_execution_limits_object_check check (jsonb_typeof(execution_limits) = 'object');
alter table private.agent_tasks
  add column if not exists permission_tier text not null default 'green',
  add column if not exists project_id uuid,
  add column if not exists task_limits jsonb not null default '{}'::jsonb,
  add constraint agent_tasks_permission_tier_check check (permission_tier in ('green','amber','red')),
  add constraint agent_tasks_task_limits_object_check check (jsonb_typeof(task_limits) = 'object');
create index if not exists agent_profiles_user_enabled_idx on private.agent_profiles(user_id, enabled, execution_mode);
create index if not exists agent_tasks_user_project_status_idx on private.agent_tasks(user_id, project_id, status);
comment on column private.agent_profiles.autonomy_tier is 'Founder-approved autonomy policy. Currently only bounded is permitted.';
comment on column private.agent_profiles.tool_allowlist is 'Server-enforced list of tool identifiers; model output cannot add tools.';
comment on column private.agent_profiles.execution_limits is 'Hard ceilings for time, tokens, cost, retries, concurrency and delegation depth.';
comment on column private.agent_tasks.permission_tier is 'GREEN autonomous, AMBER controlled allowance/approval, RED founder approval.';
comment on column private.agent_tasks.project_id is 'Optional project scope for this task; ownership is validated by the server.';

-- Authenticated, owner-scoped RPC surface for the private agent registry.
create or replace function public.studio_agent_profile_list()
returns jsonb language sql stable set search_path = '' as $function$
 select coalesce(jsonb_agg(to_jsonb(a) order by a.display_name), '[]'::jsonb)
 from private.agent_profiles a where a.user_id = (select auth.uid());
$function$;

create or replace function public.studio_agent_profile_seed()
returns jsonb language plpgsql set search_path = '' as $function$
declare v_user_id uuid := (select auth.uid()); v_count integer := 0;
begin
 if v_user_id is null then raise exception 'Founder authentication required' using errcode = '28000'; end if;
 insert into private.agent_profiles (id,user_id,display_name,role,constitution_version,capabilities,enabled,execution_mode,provider,model,system_instruction,tool_allowlist,project_scope,data_access,execution_limits,autonomy_tier)
 values
 ('research-specialist',v_user_id,'Research Specialist','Research','bounded-v1','["research","source_synthesis","evidence_review"]'::jsonb,false,'disabled',null,null,'Research assigned questions using approved sources. Separate evidence, inference, and unknowns. Never contact people or spend money.','[]'::jsonb,'[]'::jsonb,'["public","internal"]'::jsonb,'{"max_run_seconds":120,"max_tokens":6000,"max_cost_usd":0,"max_retries":1,"max_concurrency":1,"max_delegation_depth":1}'::jsonb,'bounded'),
 ('strategy-specialist',v_user_id,'Strategy Specialist','Strategy','bounded-v1','["strategic_analysis","planning","decision_briefs"]'::jsonb,false,'disabled',null,null,'Develop strategic options, trade-offs, dependencies, and acceptance criteria. Challenge assumptions and label uncertainty.','[]'::jsonb,'[]'::jsonb,'["public","internal"]'::jsonb,'{"max_run_seconds":120,"max_tokens":6000,"max_cost_usd":0,"max_retries":1,"max_concurrency":1,"max_delegation_depth":1}'::jsonb,'bounded'),
 ('creative-specialist',v_user_id,'Creative Specialist','Creative','bounded-v1','["concept_development","creative_briefs","brand_ideation"]'::jsonb,false,'disabled',null,null,'Develop original concepts and creative briefs consistent with approved project identity. Draft only; never publish or order production.','[]'::jsonb,'[]'::jsonb,'["public","internal"]'::jsonb,'{"max_run_seconds":120,"max_tokens":6000,"max_cost_usd":0,"max_retries":1,"max_concurrency":1,"max_delegation_depth":1}'::jsonb,'bounded'),
 ('engineering-specialist',v_user_id,'Engineering Specialist','Engineering','bounded-v1','["technical_analysis","code_review","implementation_plans"]'::jsonb,false,'disabled',null,null,'Analyse architecture and code, prepare implementation plans and code proposals. Never deploy or alter production infrastructure/security.','[]'::jsonb,'[]'::jsonb,'["public","internal"]'::jsonb,'{"max_run_seconds":120,"max_tokens":6000,"max_cost_usd":0,"max_retries":1,"max_concurrency":1,"max_delegation_depth":1}'::jsonb,'bounded'),
 ('growth-specialist',v_user_id,'Growth Specialist','Growth','bounded-v1','["audience_analysis","content_strategy","growth_experiments"]'::jsonb,false,'disabled',null,null,'Prepare evidence-grounded audience, content, and growth recommendations. No external posting, messaging, campaigns, or spend.','[]'::jsonb,'[]'::jsonb,'["public","internal"]'::jsonb,'{"max_run_seconds":120,"max_tokens":6000,"max_cost_usd":0,"max_retries":1,"max_concurrency":1,"max_delegation_depth":1}'::jsonb,'bounded'),
 ('operations-specialist',v_user_id,'Operations Specialist','Operations','bounded-v1','["workflow_design","project_coordination","process_analysis"]'::jsonb,false,'disabled',null,null,'Design internal workflows, task briefs, dependencies, and operational checks. No external commitments or permanent policy changes.','[]'::jsonb,'[]'::jsonb,'["public","internal"]'::jsonb,'{"max_run_seconds":120,"max_tokens":6000,"max_cost_usd":0,"max_retries":1,"max_concurrency":1,"max_delegation_depth":1}'::jsonb,'bounded')
 on conflict (id) do nothing;
 get diagnostics v_count = row_count;
 insert into private.department_events(user_id,event_type,actor_type,actor_id,entity_type,entity_id,details) values(v_user_id,'agent_registry.seeded','founder',v_user_id::text,'agent_registry','bounded-v1',jsonb_build_object('inserted_profiles',v_count,'autonomy_policy','bounded','execution_enabled',false));
 return public.studio_agent_profile_list();
end;
$function$;
revoke all on function public.studio_agent_profile_list() from public, anon;
revoke all on function public.studio_agent_profile_seed() from public, anon;
grant execute on function public.studio_agent_profile_list() to authenticated;
grant execute on function public.studio_agent_profile_seed() to authenticated;


-- Enforce project ownership for task-to-project links.
alter table public.projects add constraint projects_id_user_unique unique (id,user_id);
alter table private.agent_tasks add constraint agent_tasks_project_same_owner_fk foreign key (project_id,user_id) references public.projects(id,user_id) on delete restrict;
create index if not exists agent_tasks_project_owner_idx on private.agent_tasks(project_id,user_id);

-- The registry seed uses a per-owner suffix in profile IDs to avoid cross-user collisions.
-- Latest function definition is applied through the owner_scoped_agent_seeding_and_project_index migration.
