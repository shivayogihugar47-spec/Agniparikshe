-- Orders belong to a user, but Row Level Security is never turned on.
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id),
  total numeric not null,
  created_at timestamptz default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id),
  display_name text
);

alter table public.profiles enable row level security;

-- This policy lets everyone read every profile.
create policy "profiles are readable by everyone"
  on public.profiles
  for select
  using (true);
