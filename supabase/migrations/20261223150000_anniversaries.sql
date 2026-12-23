-- 기념일: 공간마다 사귄 날·생일·정기 모임 같은 날을 같이 챙긴다 (같은 공간 사람 누구나 보고 고친다).
-- 반복(rules)과 알림 시점(remind)은 앱이 읽는 jsonb로 둔다. 알림은 서버가 아니라 폰마다 예약한다.

create table public.anniversaries (
  id uuid primary key,
  space_id uuid not null references public.spaces (id) on delete cascade,
  kind text not null check (kind in ('couple', 'wedding', 'birthday', 'trip', 'meet', 'custom')),
  title text not null check (char_length(title) between 1 and 20),
  date date not null,
  rules jsonb not null default '[]' check (jsonb_typeof(rules) = 'array' and pg_column_size(rules) < 2000),
  remind jsonb not null default '[]' check (jsonb_typeof(remind) = 'array' and pg_column_size(remind) < 200),
  pinned boolean not null default false,
  created_by uuid default auth.uid () references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index anniversaries_space_id_idx on public.anniversaries (space_id);
create index anniversaries_created_by_idx on public.anniversaries (created_by);

create trigger anniversaries_touch_updated_at
before update on public.anniversaries
for each row execute function public.touch_updated_at ();

alter table public.anniversaries enable row level security;

create policy "members read anniversaries" on public.anniversaries
for select to authenticated
using (space_id in (select public.my_space_ids ()));

create policy "members add anniversaries" on public.anniversaries
for insert to authenticated
with check (
  created_by = (select auth.uid ())
  and space_id in (select public.my_space_ids ())
);

create policy "members update anniversaries" on public.anniversaries
for update to authenticated
using (space_id in (select public.my_space_ids ()))
with check (space_id in (select public.my_space_ids ()));

create policy "members delete anniversaries" on public.anniversaries
for delete to authenticated
using (space_id in (select public.my_space_ids ()));

-- 실시간. 지우기 이벤트에는 id만 와서 앱이 id로 지운다
alter publication supabase_realtime add table public.anniversaries;
