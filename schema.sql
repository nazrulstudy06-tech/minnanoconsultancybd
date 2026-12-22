-- Minnano Consultancy BD: Supabase schema
-- Run the entire script in Supabase Dashboard > SQL Editor.
-- Security model:
--   * Anyone can submit a student registration.
--   * Only an authenticated user whose profiles.role = 'admin' can read/delete registrations
--     and create/update/delete courses, stories and gallery entries.
--   * Public visitors can only read published courses/stories and gallery entries.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'student' check (role in ('student','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  email text,
  interest text not null,
  message text,
  created_at timestamptz not null default now()
);

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  level text,
  description text not null,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  content text not null,
  image_url text,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.gallery (
  id uuid primary key default gen_random_uuid(),
  image_url text not null,
  caption text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.students enable row level security;
alter table public.courses enable row level security;
alter table public.stories enable row level security;
alter table public.gallery enable row level security;

-- Helper checks the current user's profile role. Security definer avoids RLS recursion.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

drop policy if exists "profile owner can read own profile" on public.profiles;
create policy "profile owner can read own profile"
on public.profiles for select to authenticated
using (id = auth.uid() or public.is_admin());

drop policy if exists "public can submit registrations" on public.students;
create policy "public can submit registrations"
on public.students for insert to anon, authenticated
with check (
  char_length(trim(name)) between 2 and 100
  and char_length(trim(phone)) between 5 and 30
  and char_length(trim(interest)) between 2 and 100
  and (email is null or char_length(email) <= 150)
  and (message is null or char_length(message) <= 1500)
);

drop policy if exists "admins can read registrations" on public.students;
create policy "admins can read registrations"
on public.students for select to authenticated
using (public.is_admin());

drop policy if exists "admins can delete registrations" on public.students;
create policy "admins can delete registrations"
on public.students for delete to authenticated
using (public.is_admin());

drop policy if exists "public can read published courses" on public.courses;
create policy "public can read published courses"
on public.courses for select to anon, authenticated
using (published = true or public.is_admin());

drop policy if exists "admins can add courses" on public.courses;
create policy "admins can add courses"
on public.courses for insert to authenticated
with check (public.is_admin());

drop policy if exists "admins can update courses" on public.courses;
create policy "admins can update courses"
on public.courses for update to authenticated
using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins can delete courses" on public.courses;
create policy "admins can delete courses"
on public.courses for delete to authenticated
using (public.is_admin());

drop policy if exists "public can read published stories" on public.stories;
create policy "public can read published stories"
on public.stories for select to anon, authenticated
using (published = true or public.is_admin());

drop policy if exists "admins can add stories" on public.stories;
create policy "admins can add stories"
on public.stories for insert to authenticated
with check (public.is_admin());

drop policy if exists "admins can update stories" on public.stories;
create policy "admins can update stories"
on public.stories for update to authenticated
using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins can delete stories" on public.stories;
create policy "admins can delete stories"
on public.stories for delete to authenticated
using (public.is_admin());

drop policy if exists "public can read gallery" on public.gallery;
create policy "public can read gallery"
on public.gallery for select to anon, authenticated
using (true);

drop policy if exists "admins can add gallery" on public.gallery;
create policy "admins can add gallery"
on public.gallery for insert to authenticated
with check (public.is_admin());

drop policy if exists "admins can delete gallery" on public.gallery;
create policy "admins can delete gallery"
on public.gallery for delete to authenticated
using (public.is_admin());

-- NOTE: profiles rows are created manually for the first admin in SETUP.txt.
-- Do not enable public sign-up for admin accounts.
