create table if not exists public.studio_launch_kit_handoffs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  import_id uuid not null references public.studio_launch_kit_imports(id) on delete cascade,
  item_id text not null check (char_length(item_id) between 1 and 120),
  item_title text not null check (char_length(item_title) between 1 and 240),
  status text not null default 'processing' check (status in ('processing','awaiting_founder','failed')),
  content_task_id uuid,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (import_id, item_id)
);
alter table public.studio_launch_kit_handoffs enable row level security;
create policy "Founder owns Launch Kit handoffs"
on public.studio_launch_kit_handoffs for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.studio_launch_kit_handoffs to authenticated;
create index studio_launch_kit_handoffs_user_created_idx
on public.studio_launch_kit_handoffs(user_id, created_at desc);
