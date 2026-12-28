-- 기념일 편지: 그날 아침 9시(한국 시각)에 열린다. 그 전에는 쓴 사람만 읽을 수 있다.
-- anniversaries에 칸을 더하지 않고 표를 따로 둔다 (기념일은 공간 사람 누구나 모든 칸을 읽는다).
-- 여는 날(day)은 편지에 적어 둔다: 상대가 기념일 날짜를 오늘로 바꿔서 미리 열 수 없게.
-- 쓰던 편지(임시 저장)는 서버에 올리지 않는다. 실시간에도 넣지 않는다 (편지가 있다는 것도 미리 알 수 없게).

create table public.anniversary_letters (
  id uuid primary key,
  space_id uuid not null references public.spaces (id) on delete cascade,
  anniversary_id uuid not null references public.anniversaries (id) on delete cascade,
  author uuid not null default auth.uid () references auth.users (id) on delete cascade,
  -- 어느 기념일의 언제인지: '1주년'
  day date not null,
  label text not null check (char_length(label) between 1 and 60),
  opens_at timestamptz not null
    generated always as ((day + time '09:00') at time zone 'Asia/Seoul') stored,
  -- 앱은 1,000자까지. 나중에 늘릴 수 있게 넉넉히 둔다
  body text not null check (char_length(body) between 1 and 4000),
  paper text not null default 'line' check (char_length(paper) between 1 and 20),
  -- letters/{쓴 사람}/{파일}: 사진도 편지가 열려야 볼 수 있다
  photo_path text,
  -- 보낼 때의 이름 (나중에 공간을 나가도 편지에는 그대로 남게)
  to_name text not null check (char_length(to_name) between 1 and 40),
  from_name text check (char_length(from_name) between 1 and 40),
  -- 도착 알림을 보낸 때 (letters 함수가 적는다)
  notified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (anniversary_id, author, day),
  constraint letter_photo_is_mine check (photo_path like 'letters/' || author::text || '/%')
);

create index anniversary_letters_space_id_idx on public.anniversary_letters (space_id);
create index anniversary_letters_author_idx on public.anniversary_letters (author);
create index anniversary_letters_photo_path_idx on public.anniversary_letters (photo_path);
create index anniversary_letters_waiting_idx on public.anniversary_letters (opens_at)
where notified_at is null;

create trigger anniversary_letters_touch_updated_at
before update on public.anniversary_letters
for each row execute function public.touch_updated_at ();

alter table public.anniversary_letters enable row level security;

create policy "read my letters and opened letters" on public.anniversary_letters
for select to authenticated
using (
  author = (select auth.uid ())
  or (opens_at <= now() and space_id in (select public.my_space_ids ()))
);

-- 오늘(한국 날짜)부터. 오늘 9시가 지났으면 보내는 대로 열린다
create policy "write my letters" on public.anniversary_letters
for insert to authenticated
with check (
  author = (select auth.uid ())
  and space_id in (select public.my_space_ids ())
  and exists (
    select 1 from public.anniversaries a
    where a.id = anniversary_id and a.space_id = anniversary_letters.space_id
  )
  and day >= (now() at time zone 'Asia/Seoul')::date
);

-- 열린 편지는 고칠 수 없다
create policy "edit my sealed letters" on public.anniversary_letters
for update to authenticated
using (author = (select auth.uid ()) and opens_at > now())
with check (
  author = (select auth.uid ())
  and space_id in (select public.my_space_ids ())
  and day >= (now() at time zone 'Asia/Seoul')::date
);

create policy "delete my letters" on public.anniversary_letters
for delete to authenticated
using (author = (select auth.uid ()));

-- 정한 칸만 쓸 수 있다 (누구의 편지인지, 어느 공간인지, 알림을 보냈는지는 앱이 바꾸지 못한다)
revoke all on public.anniversary_letters from anon, authenticated;
grant select, delete on public.anniversary_letters to authenticated;
grant insert (id, space_id, anniversary_id, day, label, body, paper, photo_path, to_name, from_name)
  on public.anniversary_letters to authenticated;
grant update (day, label, body, paper, photo_path, to_name, from_name)
  on public.anniversary_letters to authenticated;

-- 공간을 나가면 (내보내져도) 아직 열리지 않은 편지는 보내지 않는다
create function public.drop_sealed_letters () returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.anniversary_letters
  where space_id = old.space_id and author = old.user_id and opens_at > now();
  return null;
end;
$$;
revoke execute on function public.drop_sealed_letters () from public, anon, authenticated;

create trigger space_members_drop_sealed_letters
after delete on public.space_members
for each row execute function public.drop_sealed_letters ();

-- 편지 사진: photos 버킷의 letters/{내 user_id}/ 에만 올린다. 다른 사람은 편지가 열린 뒤에만 본다
create policy "own letter photo upload" on storage.objects for insert to authenticated
with check (
  bucket_id = 'photos'
  and (storage.foldername (name))[1] = 'letters'
  and (storage.foldername (name))[2] = (select auth.uid ())::text
);
create policy "own letter photo delete" on storage.objects for delete to authenticated
using (
  bucket_id = 'photos'
  and (storage.foldername (name))[1] = 'letters'
  and (storage.foldername (name))[2] = (select auth.uid ())::text
);
create policy "read letter photos with the letter" on storage.objects for select to authenticated
using (
  bucket_id = 'photos'
  and (storage.foldername (name))[1] = 'letters'
  and (
    (storage.foldername (name))[2] = (select auth.uid ())::text
    -- 편지 표의 읽기 규칙이 그대로 걸린다
    or exists (select 1 from public.anniversary_letters l where l.photo_path = name)
  )
);

-- 알림함: 편지가 왔어요. 편지를 지우면 알림도 사라진다
alter table public.notifications
  add column letter_id uuid references public.anniversary_letters (id) on delete cascade;
create index notifications_letter_id_idx on public.notifications (letter_id);
alter table public.notifications drop constraint notifications_detail_check;
alter table public.notifications add constraint notifications_detail_check
check (detail in ('photos', 'liked', 'wanted', 'dates', 'letter'));

-- 열린 편지를 한 번씩만 집어 간다 (letters 함수가 서비스 키로 부른다. 겹쳐 불러도 두 번 보내지 않는다)
create function public.claim_opened_letters (p_limit integer default 50)
returns table (id uuid, space_id uuid, author uuid, label text)
language sql
security definer
set search_path = ''
as $$
  update public.anniversary_letters l
  set notified_at = now()
  where l.id in (
    select w.id from public.anniversary_letters w
    where w.notified_at is null and w.opens_at <= now()
    order by w.opens_at
    limit least(greatest(p_limit, 1), 200)
    for update skip locked
  )
  returning l.id, l.space_id, l.author, l.label;
$$;
revoke execute on function public.claim_opened_letters (integer) from public, anon, authenticated;
grant execute on function public.claim_opened_letters (integer) to service_role;

-- 편지에 붙지 않은 사진 (고치다 바꾼 것, 기념일과 같이 지워진 편지의 것). 하루 지난 것만
create function public.loose_letter_photos ()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select o.name from storage.objects o
  where o.bucket_id = 'photos'
    and o.name like 'letters/%'
    and o.created_at < now() - interval '1 day'
    and not exists (
      select 1 from public.anniversary_letters l where l.photo_path = o.name
    )
  limit 100;
$$;
revoke execute on function public.loose_letter_photos () from public, anon, authenticated;
grant execute on function public.loose_letter_photos () to service_role;
