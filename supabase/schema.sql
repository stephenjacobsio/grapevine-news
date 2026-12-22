-- Run once in your Supabase project's SQL Editor. Safe to run again.
-- The publishable (anon) browser key is safe only because RLS restricts each
-- user's access to their own reading records. Do not use a service-role key.
create table if not exists public.reading_items (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('bookmarks', 'favorites', 'favoritePublishers', 'history')),
  item_key text not null check (char_length(item_key) between 1 and 2048),
  payload jsonb not null check (octet_length(payload::text) <= 20000),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, item_key)
);

alter table public.reading_items enable row level security;

revoke all on public.reading_items from anon;
grant select, insert, update, delete on public.reading_items to authenticated;

drop policy if exists "Read own reading items" on public.reading_items;
create policy "Read own reading items" on public.reading_items
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Insert own reading items" on public.reading_items;
create policy "Insert own reading items" on public.reading_items
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Update own reading items" on public.reading_items;
create policy "Update own reading items" on public.reading_items
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Delete own reading items" on public.reading_items;
create policy "Delete own reading items" on public.reading_items
  for delete to authenticated using ((select auth.uid()) = user_id);
