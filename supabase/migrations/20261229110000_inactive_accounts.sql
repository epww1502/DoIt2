-- 안 쓰는 계정 정리: 6개월 동안 한 번도 열지 않은 계정을 지운다. 지우기 30일 전에 알림을 보낸다.
--
-- 저절로 지우지 않는다. 알림만 저절로 보내고(inactive-accounts 함수), 지우는 것은 운영자가 직접 한다:
--   select * from cleanup.candidates();                      지울 수 있는 계정 (보기만 한다)
--   select cleanup.delete_accounts(array['id', ...]::uuid[]); 그중 고른 것만. 직전에 백업한다
--   insert into cleanup.keep (user_id) values ('id');         지우지 않을 계정 (테스트·심사용)
--
-- 지울 수 있는 계정: 6개월 동안 안 썼고, 알린 지 30일이 지났고, 알린 뒤로도 안 썼고,
-- 다른 사람과 같이 쓰는 공간이 없고, cleanup.keep에 없는 것.
-- 사진은 백업에 없어서 7일 뒤에 지운다 (그 전에 backup.restore_user로 되살리면 사진도 그대로 있다).

-- API에 열려 있지 않은 스키마. 앱도 service_role도 볼 수 없고, 아래 public 함수로만 쓴다
create schema cleanup;
revoke all on schema cleanup from public, anon, authenticated, service_role;

-- 지우지 않을 계정. 이 저장소는 공개라 id는 여기에 적지 않고 서버에서 직접 넣는다
create table cleanup.keep (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);

-- 곧 지워진다고 알린 계정
create table cleanup.warnings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  warned_at timestamptz not null default now()
);

-- 지운 계정의 사진 폴더. 7일 뒤에 지운다. 계정이 지워져도 남아야 해서 외래 키를 두지 않는다
create table cleanup.photo_folders (
  bucket text not null,
  folder text not null,
  user_id uuid not null,
  space_id uuid,
  deleted_at timestamptz not null default now(),
  primary key (bucket, folder)
);

alter table cleanup.keep enable row level security;
alter table cleanup.warnings enable row level security;
alter table cleanup.photo_folders enable row level security;

-- 마지막으로 쓴 때. 앱을 열면 로그인 세션이 갱신된다 (public.user_activity와 같은 방법).
-- 헷갈리면 늦은 쪽으로 본다: 되살린 계정은 되살린 때(updated_at)부터 다시 센다
create function cleanup.last_used (target uuid)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select greatest(
    u.created_at, u.updated_at, u.last_sign_in_at,
    (select max(greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'utc'))
     from auth.sessions s where s.user_id = u.id)
  )
  from auth.users u where u.id = target
$$;

-- 정리해도 되는 계정인지: 남겨 둘 목록에 없고, 다른 사람이 있는 공간에 들어가 있지 않다
create function cleanup.may_remove (target uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select not exists (select 1 from cleanup.keep k where k.user_id = target)
    and not exists (
      select 1 from public.space_members m
      join public.space_members o on o.space_id = m.space_id and o.user_id <> m.user_id
      where m.user_id = target
    )
$$;

-- 지금 지울 수 있는 계정 (보기만 한다). 담은 것은 수만 보인다
create function cleanup.candidates ()
returns table (
  user_id uuid, nickname text, joined_kst timestamp, last_used_kst timestamp,
  warned_kst timestamp, items bigint
)
language sql
stable
set search_path = ''
as $$
  select u.id, p.nickname,
    (u.created_at at time zone 'Asia/Seoul')::timestamp(0),
    (l.at at time zone 'Asia/Seoul')::timestamp(0),
    (w.warned_at at time zone 'Asia/Seoul')::timestamp(0),
    (select count(*) from public.bucket_items i
     join public.space_members m on m.space_id = i.space_id
     where m.user_id = u.id)
  from cleanup.warnings w
  join auth.users u on u.id = w.user_id
  cross join lateral (select cleanup.last_used(u.id) as at) l
  left join public.profiles p on p.user_id = u.id
  where w.warned_at < now() - interval '30 days'
    and l.at < w.warned_at
    and l.at < now() - interval '6 months'
    and cleanup.may_remove(u.id)
  order by l.at
$$;

-- 고른 계정을 지운다. 지울 수 없는 계정이 하나라도 섞여 있으면 아무것도 지우지 않는다.
-- backup_forget은 부르지 않는다: 7일 동안 되살릴 수 있게
create function cleanup.delete_accounts (targets uuid[])
returns integer
language plpgsql
set search_path = ''
as $$
declare
  removed integer;
begin
  if exists (
    select 1 from unnest(targets) t(id)
    where t.id is null or t.id not in (select c.user_id from cleanup.candidates() c)
  ) then
    raise exception 'not_a_candidate';
  end if;

  perform backup.take('cleanup');

  insert into cleanup.photo_folders (bucket, folder, user_id, space_id)
  select 'photos', m.space_id::text, m.user_id, m.space_id
    from public.space_members m where m.user_id = any (targets)
  union all
  select 'photos', prefix || t.id, t.id, null
    from unnest(targets) t(id), unnest(array['avatars/', 'letters/']) prefix
  union all
  select 'shared', s.id::text, s.created_by, null
    from public.shared_memories s where s.created_by = any (targets)
  on conflict (bucket, folder) do update set deleted_at = now();

  -- 혼자 있는 공간만 남아 있다 (candidates가 걸렀다). 항목과 기념일은 공간과 함께 지워진다
  delete from public.spaces s
  where s.id in (select m.space_id from public.space_members m where m.user_id = any (targets));
  delete from auth.users u where u.id = any (targets);
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke execute on all functions in schema cleanup from public, anon, authenticated, service_role;

-- 알릴 계정을 골라 '알렸다'고 적고 돌려준다. 한 번 알린 계정은 다시 쓰기 전까지 또 나오지 않는다.
-- delete_on: 이 날 전에 열면 그대로 남는다 (한국 날짜)
create function public.claim_inactive_accounts ()
returns table (user_id uuid, delete_on date)
language sql
security definer
set search_path = ''
as $$
  with idle as (
    select u.id, cleanup.last_used(u.id) as at
    from auth.users u
    where u.created_at < now() - interval '5 months'
  ),
  claimed as (
    insert into cleanup.warnings as w (user_id)
    select i.id from idle i
    where i.at < now() - interval '5 months' and cleanup.may_remove(i.id)
    order by i.at
    limit 200
    on conflict on constraint warnings_pkey do update set warned_at = now()
      where w.warned_at <= cleanup.last_used(w.user_id)
    returning w.user_id, w.warned_at
  )
  select c.user_id,
    (greatest(i.at + interval '6 months', c.warned_at + interval '30 days')
      at time zone 'Asia/Seoul')::date + 1
  from claimed c join idle i on i.id = c.user_id
$$;

-- 알림을 보내지 못했으면 다음 날 다시 고르게 되돌린다
create function public.release_inactive_accounts (targets uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  delete from cleanup.warnings w where w.user_id = any (targets)
$$;

-- 7일이 지난 사진 폴더. 그사이 되살린 계정·공간의 것은 목록에서 빼고 지우지 않는다
create function public.expired_photo_folders ()
returns table (bucket text, folder text)
language sql
security definer
set search_path = ''
as $$
  delete from cleanup.photo_folders f
  where exists (select 1 from auth.users u where u.id = f.user_id)
     or exists (select 1 from public.spaces s where s.id = f.space_id);
  select f.bucket, f.folder from cleanup.photo_folders f
  where f.deleted_at < now() - interval '7 days'
  order by f.deleted_at limit 100;
$$;

create function public.photo_folder_removed (bucket text, folder text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from cleanup.photo_folders f
  where f.bucket = photo_folder_removed.bucket and f.folder = photo_folder_removed.folder
$$;

revoke execute on function
  public.claim_inactive_accounts (), public.release_inactive_accounts (uuid[]),
  public.expired_photo_folders (), public.photo_folder_removed (text, text)
  from public, anon, authenticated;
grant execute on function
  public.claim_inactive_accounts (), public.release_inactive_accounts (uuid[]),
  public.expired_photo_folders (), public.photo_folder_removed (text, text)
  to service_role;
