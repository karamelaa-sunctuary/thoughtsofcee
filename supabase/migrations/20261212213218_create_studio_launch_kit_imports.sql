create table if not exists public.studio_launch_kit_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  archive_name text not null check (char_length(archive_name) between 1 and 180),
  archive_sha256 text not null check (archive_sha256 ~ '^[a-f0-9]{64}$'),
  manifest jsonb not null check (jsonb_typeof(manifest) = 'object'),
  files jsonb not null check (jsonb_typeof(files) = 'array'),
  item_count integer not null default 0 check (item_count between 0 and 100),
  status text not null default 'draft' check (status in ('draft', 'in_review', 'archived')),
  created_at timestamptz not null default now(),
  unique (user_id, archive_sha256)
);

create index if not exists studio_launch_kit_imports_owner_created_idx
  on public.studio_launch_kit_imports (user_id, created_at desc);

alter table public.studio_launch_kit_imports enable row level security;
grant select, insert, update, delete on public.studio_launch_kit_imports to authenticated;

drop policy if exists "Founder reads own launch kit imports" on public.studio_launch_kit_imports;
create policy "Founder reads own launch kit imports"
  on public.studio_launch_kit_imports for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Founder imports launch kits into own projects" on public.studio_launch_kit_imports;
create policy "Founder imports launch kits into own projects"
  on public.studio_launch_kit_imports for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid()))
  );

drop policy if exists "Founder updates own launch kit reviews" on public.studio_launch_kit_imports;
create policy "Founder updates own launch kit reviews"
  on public.studio_launch_kit_imports for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid()))
  );

drop policy if exists "Founder deletes own launch kit imports" on public.studio_launch_kit_imports;
create policy "Founder deletes own launch kit imports"
  on public.studio_launch_kit_imports for delete to authenticated
  using ((select auth.uid()) = user_id);
