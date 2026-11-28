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