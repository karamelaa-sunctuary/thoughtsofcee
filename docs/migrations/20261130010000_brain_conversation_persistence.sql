-- Founder-only Brain conversation persistence.
-- Add this migration to the connected Supabase Preview project before enabling
-- the persistent chat UI. This file is committed to the feature branch only.

create table if not exists private.brain_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table if not exists private.brain_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 12000),
  model text,
  usage jsonb not null default '{}'::jsonb check (jsonb_typeof(usage) = 'object'),
  created_at timestamptz not null default now(),
  constraint brain_messages_conversation_owner_fk
    foreign key (conversation_id, user_id)
    references private.brain_conversations(id, user_id) on delete cascade
);

create index if not exists brain_conversations_owner_updated_idx
  on private.brain_conversations(user_id, updated_at desc);
create index if not exists brain_messages_conversation_created_idx
  on private.brain_messages(conversation_id, user_id, created_at);

alter table private.brain_conversations enable row level security;
alter table private.brain_messages enable row level security;
revoke all on private.brain_conversations from public, anon, authenticated;
revoke all on private.brain_messages from public, anon, authenticated;

create or replace function public.studio_brain_conversation_list(p_limit integer default 20)
returns jsonb
language plpgsql
stable
security definer
set search_path = 'pg_catalog', 'public', 'private', 'auth'
as $function$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(c) order by c.updated_at desc)
    from (
      select id, title, created_at, updated_at
      from private.brain_conversations
      where user_id = v_user
      order by updated_at desc
      limit greatest(1, least(coalesce(p_limit, 20), 30))
    ) c
  ), '[]'::jsonb);
end;
$function$;

create or replace function public.studio_brain_conversation_create(p_title text)
returns uuid
language plpgsql
security definer
set search_path = 'pg_catalog', 'public', 'private', 'auth'
as $function$
declare
  v_user uuid := auth.uid();
  v_id uuid;
  v_title text := left(regexp_replace(trim(coalesce(p_title, 'New conversation')), '[[:cntrl:]]', ' ', 'g'), 120);
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if char_length(v_title) < 1 then v_title := 'New conversation'; end if;
  insert into private.brain_conversations(user_id, title)
  values (v_user, v_title)
  returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.studio_brain_conversation_get(p_conversation_id uuid, p_limit integer default 40)
returns jsonb
language plpgsql
stable
security definer
set search_path = 'pg_catalog', 'public', 'private', 'auth'
as $function$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if not exists (
    select 1 from private.brain_conversations
    where id = p_conversation_id and user_id = v_user
  ) then raise exception 'Conversation not found'; end if;

  return coalesce((
    select jsonb_agg(to_jsonb(m) order by m.created_at asc)
    from (
      select id, role, content, model, usage, created_at
      from private.brain_messages
      where conversation_id = p_conversation_id and user_id = v_user
      order by created_at desc
      limit greatest(1, least(coalesce(p_limit, 40), 40))
    ) m
  ), '[]'::jsonb);
end;
$function$;

create or replace function public.studio_brain_turn_save(
  p_conversation_id uuid,
  p_user_content text,
  p_assistant_content text,
  p_model text,
  p_usage jsonb default '{}'::jsonb
)
returns boolean
language plpgsql
security definer
set search_path = 'pg_catalog', 'public', 'private', 'auth'
as $function$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if char_length(trim(coalesce(p_user_content, ''))) not between 1 and 3500 then
    raise exception 'Invalid user message';
  end if;
  if char_length(trim(coalesce(p_assistant_content, ''))) not between 1 and 12000 then
    raise exception 'Invalid assistant response';
  end if;

  perform 1 from private.brain_conversations
  where id = p_conversation_id and user_id = v_user
  for update;
  if not found then raise exception 'Conversation not found'; end if;

  insert into private.brain_messages(conversation_id, user_id, role, content)
  values (p_conversation_id, v_user, 'user', trim(p_user_content));

  insert into private.brain_messages(conversation_id, user_id, role, content, model, usage)
  values (
    p_conversation_id, v_user, 'assistant', trim(p_assistant_content),
    left(coalesce(p_model, ''), 100), coalesce(p_usage, '{}'::jsonb)
  );

  update private.brain_conversations
  set updated_at = now()
  where id = p_conversation_id and user_id = v_user;

  return true;
end;
$function$;

revoke all on function public.studio_brain_conversation_list(integer) from public, anon;
revoke all on function public.studio_brain_conversation_create(text) from public, anon;
revoke all on function public.studio_brain_conversation_get(uuid, integer) from public, anon;
revoke all on function public.studio_brain_turn_save(uuid, text, text, text, jsonb) from public, anon;
grant execute on function public.studio_brain_conversation_list(integer) to authenticated;
grant execute on function public.studio_brain_conversation_create(text) to authenticated;
grant execute on function public.studio_brain_conversation_get(uuid, integer) to authenticated;
grant execute on function public.studio_brain_turn_save(uuid, text, text, text, jsonb) to authenticated;
