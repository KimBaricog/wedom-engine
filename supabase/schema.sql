-- Wedom Engine cloud storage. Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
-- Safe to run again (it only adds what is missing).
--
-- projects          one row per project: its scene as JSON, plus the list of its images and sounds
-- project-assets    a private storage bucket with the image and sound files, in <user id>/<project id>/<asset id>
-- Row level security: every user can read and change only their own rows and files.

create table if not exists public.projects (
  id            uuid primary key,                       -- the same id the project has in the browser
  owner         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null default 'Untitled',
  updated_ms    bigint not null,                         -- last edit, in milliseconds since 1970 (used to sync)
  object_count  integer not null default 0,
  size          bigint not null default 0,               -- bytes, as counted by the editor
  scene         jsonb not null default '{}'::jsonb,      -- { objects, folders, world }
  assets        jsonb not null default '{}'::jsonb,      -- { assetId: { id, name, kind: 'image' | 'sound' } }
  deleted       boolean not null default false,          -- kept as a marker so other computers delete it too
  created_at    timestamptz not null default now()
);

create index if not exists projects_owner_idx on public.projects (owner);

alter table public.projects enable row level security;

-- Newer Supabase projects do not open new tables to the API automatically. Signed-in users get access;
-- the policies below still limit each of them to their own rows. Signed-out visitors get nothing.
grant select, insert, update, delete on public.projects to authenticated;
revoke all on public.projects from anon;

drop policy if exists "Users read their own projects" on public.projects;
create policy "Users read their own projects" on public.projects
  for select to authenticated using (owner = (select auth.uid()));

drop policy if exists "Users add their own projects" on public.projects;
create policy "Users add their own projects" on public.projects
  for insert to authenticated with check (owner = (select auth.uid()));

drop policy if exists "Users change their own projects" on public.projects;
create policy "Users change their own projects" on public.projects
  for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

drop policy if exists "Users delete their own projects" on public.projects;
create policy "Users delete their own projects" on public.projects
  for delete to authenticated using (owner = (select auth.uid()));

-- Image and sound files. Private: only reachable through the signed-in user's session.
-- 50 MB per file (the most the free plan allows).
insert into storage.buckets (id, name, public, file_size_limit)
values ('project-assets', 'project-assets', false, 52428800)
on conflict (id) do nothing;

drop policy if exists "Users read their own asset files" on storage.objects;
create policy "Users read their own asset files" on storage.objects
  for select to authenticated
  using (bucket_id = 'project-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users add their own asset files" on storage.objects;
create policy "Users add their own asset files" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'project-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users change their own asset files" on storage.objects;
create policy "Users change their own asset files" on storage.objects
  for update to authenticated
  using (bucket_id = 'project-assets' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'project-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users delete their own asset files" on storage.objects;
create policy "Users delete their own asset files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'project-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);
