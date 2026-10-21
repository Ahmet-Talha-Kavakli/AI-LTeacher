create table if not exists public.user_achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  code text not null,
  metadata jsonb not null default '{}'::jsonb,
  unlocked_at timestamptz not null default now()
);
