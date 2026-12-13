-- Row Level Security is enabled on every table, with owner-based policies.
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) not null,
  total numeric not null,
  created_at timestamptz default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id),
  display_name text
);

alter table public.orders enable row level security;
alter table public.profiles enable row level security;

create policy "owners can read their own orders"
  on public.orders
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "users can read their own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);
