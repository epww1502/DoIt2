-- 매일 밤 백업: 실수로 지운 계정과 목록을 되살리려고 데이터를 서버 안에 복사해 두고 7일이 지나면 지운다.
-- 사진 파일은 들어가지 않는다 (경로만 남는다). 서버가 통째로 없어지면 백업도 같이 없어진다.
--
-- - backup.take('이유')          지금 한 번 복사한다. 계정을 정리하기 직전에도 부른다
-- - backup.restore_user(...)     계정 하나를 되살린다
-- - public.backup_forget(id)     백업에서 그 사람을 지운다. 본인이 계정을 지웠거나 지워 달라고 했을 때
--                                (delete-account 함수가 부른다. 운영자가 정리할 때는 부르지 않는다)
--
-- 예약 작업은 delete-account를 다시 배포한 뒤에 따로 켠다 (다음 마이그레이션).

-- API에 열려 있지 않은 스키마. 앱(anon, authenticated)과 service_role은 볼 수 없다
create schema backup;
revoke all on schema backup from public, anon, authenticated, service_role;

create table backup.snapshots (
  id bigint generated always as identity primary key,
  taken_at timestamptz not null default now(),
  reason text not null
);

-- 원래 테이블을 외래 키로 가리키지 않는다 (원본을 지울 때 백업까지 지워지면 안 된다)
create table backup.rows (
  id bigint generated always as identity primary key,
  snapshot_id bigint not null references backup.snapshots (id) on delete cascade,
  tbl text not null,
  data jsonb not null
);
create index rows_lookup_idx on backup.rows (snapshot_id, tbl, (data ->> 'id'));

alter table backup.snapshots enable row level security;
alter table backup.rows enable row level security;

-- 백업할 테이블. 새 테이블은 저절로 들어가고, 뺄 것만 적는다:
-- 알림과 기기 토큰, 관리자 PIN, 사용·오류 기록, 끄면 바로 지운다고 한 공유 링크, 이 앱의 것이 아닌 goit_*
create function backup.table_names ()
returns setof name
language sql
stable
set search_path = ''
as $$
  select c.relname
  from pg_catalog.pg_class c
  where c.relnamespace = 'public'::regnamespace
    and c.relkind = 'r'
    and c.relname not like 'goit\_%'
    and c.relname <> all (array[
      'notifications', 'push_tokens', 'app_admins', 'code_attempts',
      'app_errors', 'app_steps', 'ai_events', 'ai_usage',
      'shared_lists', 'shared_memories'
    ])
  order by c.relname
$$;

create function backup.take (reason text)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  snap bigint;
  t name;
begin
  -- backup_forget과 겹치면 방금 지운 사람이 다시 복사될 수 있어서 하나씩 한다
  perform pg_advisory_xact_lock(hashtext('doit2.backup'));

  insert into backup.snapshots (reason) values (take.reason) returning id into snap;

  -- 로그인 계정은 되살리는 데 필요한 것만 (비밀번호와 토큰은 빼고)
  insert into backup.rows (snapshot_id, tbl, data)
  select snap, 'auth.users', jsonb_build_object(
    'id', u.id, 'email', u.email, 'created_at', u.created_at, 'is_anonymous', u.is_anonymous,
    'raw_app_meta_data', u.raw_app_meta_data, 'raw_user_meta_data', u.raw_user_meta_data
  )
  from auth.users u;

  for t in select backup.table_names() loop
    execute format(
      'insert into backup.rows (snapshot_id, tbl, data) select $1, $2, to_jsonb(x) from public.%I x', t
    ) using snap, t;
  end loop;

  -- 다음 밤까지 두면 7일을 넘기는 것을 지운다 (10분은 예약 작업이 조금 늦게 도는 만큼)
  delete from backup.snapshots s where s.taken_at < now() - interval '6 days 10 minutes';
  return snap;
end;
$$;

-- 백업에서 한 사람을 지운다. 앱에서 계정을 지울 때와 같은 기준이다:
-- 혼자 쓰는 공간은 통째로, 함께 쓰는 공간에서는 그 사람 것만 지우고 담은 사람은 비운다.
-- delete-account가 계정을 지우기 전과 후에 한 번씩 부른다. 여러 번 불러도 괜찮다
create function public.backup_forget (target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  gone text[];
  fk record;
  removed bigint;
  total bigint;
begin
  perform pg_advisory_xact_lock(hashtext('doit2.backup'));

  -- 그 사람이 있던 공간 중 지금 다른 멤버가 없는 공간
  select coalesce(array_agg(distinct s.id), '{}') into gone
  from (
    select m.space_id::text as id from public.space_members m where m.user_id = target
    union
    select r.data ->> 'space_id' from backup.rows r
    where r.tbl = 'space_members' and r.data ->> 'user_id' = target::text
  ) s
  where not exists (
    select 1 from public.space_members o
    where o.space_id::text = s.id and o.user_id <> target
  );

  delete from backup.rows r
  where (r.tbl = 'auth.users' and r.data ->> 'id' = target::text)
     or (r.tbl = 'spaces' and r.data ->> 'id' = any (gone))
     or r.data ->> 'space_id' = any (gone);

  -- 계정과 함께 지워지는 것 (외래 키가 on delete cascade)
  for fk in
    select c.conrelid::regclass::text as child, a.attname as col, c.confrelid
    from pg_catalog.pg_constraint c
    join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confdeltype = 'c'
      and c.connamespace = 'public'::regnamespace
      and c.confrelid = 'auth.users'::regclass
  loop
    delete from backup.rows r
    where r.tbl = replace(fk.child, 'public.', '') and r.data ->> fk.col = target::text;
  end loop;

  -- 지워진 것에 딸린 것 (내 댓글에 달린 반응 등). 더 지울 것이 없을 때까지
  loop
    total := 0;
    for fk in
      select ch.relname as child, pa.relname as parent, a.attname as col
      from pg_catalog.pg_constraint c
      join pg_catalog.pg_class ch on ch.oid = c.conrelid
      join pg_catalog.pg_class pa on pa.oid = c.confrelid
      join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      where c.contype = 'f' and c.confdeltype = 'c'
        and c.connamespace = 'public'::regnamespace
        and pa.relname in (select backup.table_names())
    loop
      delete from backup.rows r
      where r.tbl = fk.child and r.data ->> fk.col is not null
        and not exists (
          select 1 from backup.rows p
          where p.snapshot_id = r.snapshot_id and p.tbl = fk.parent
            and p.data ->> 'id' = r.data ->> fk.col
        );
      get diagnostics removed = row_count;
      total := total + removed;
    end loop;
    exit when total = 0;
  end loop;

  -- 남는 줄에 적힌 그 사람 id (담은 사람 등): 값이면 비우고, 다른 글자에 섞여 있으면 0으로 바꾼다
  update backup.rows r
  set data = replace(
    regexp_replace(r.data::text, '"' || target || '"(?!:)', 'null', 'g'),
    target::text, '00000000-0000-0000-0000-000000000000'
  )::jsonb
  where strpos(r.data::text, target::text) > 0;
end;
$$;

revoke execute on function public.backup_forget (uuid) from public, anon, authenticated;
grant execute on function public.backup_forget (uuid) to service_role;

-- 계정 하나를 되살린다. 돌려주는 값: 테이블마다 넣은 수(added)와 넣지 못한 수(skipped)
-- - snapshot을 비우면 그 사람이 있는 가장 최근 백업을 쓴다
-- - into_user를 비우면 같은 id로 계정을 다시 만든다. 그 폰은 이미 새 계정을 쓰고 있을 수 있어서,
--   그때는 새 계정의 id를 into_user에 넣어 이름과 목록을 옮겨 준다
-- 지금 있는 것은 덮어쓰지 않는다. 아직 있는 공간에는 그 사람 것만 넣는다 (남이 지운 항목이 되살아나지 않게)
create function backup.restore_user (target uuid, snapshot bigint default null, into_user uuid default null)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  snap bigint := snapshot;
  dest uuid := coalesce(into_user, target);
  lost text[];
  result jsonb := '{}';
  t text;
  own_cols text[];
  null_cols text[];
  cols text;
  r record;
  d jsonb;
  c text;
  n bigint;
  added int;
  skipped int;
begin
  if snap is null then
    select max(b.snapshot_id) into snap from backup.rows b
    where b.tbl = 'auth.users' and b.data ->> 'id' = target::text;
  end if;
  if not exists (
    select 1 from backup.rows b
    where b.snapshot_id = snap and b.tbl = 'auth.users' and b.data ->> 'id' = target::text
  ) then
    raise exception 'not_in_backup';
  end if;

  if into_user is null then
    -- 토큰 칸이 비어 있지 않고 null이면 Supabase 로그인이 이 계정을 읽지 못한다
    insert into auth.users (
      instance_id, id, aud, role, email, created_at, updated_at, is_anonymous,
      raw_app_meta_data, raw_user_meta_data,
      confirmation_token, recovery_token, email_change, email_change_token_new
    )
    select '00000000-0000-0000-0000-000000000000', target, 'authenticated', 'authenticated',
      b.data ->> 'email', (b.data ->> 'created_at')::timestamptz, now(),
      (b.data ->> 'is_anonymous')::boolean,
      nullif(b.data -> 'raw_app_meta_data', 'null'), nullif(b.data -> 'raw_user_meta_data', 'null'),
      '', '', '', ''
    from backup.rows b
    where b.snapshot_id = snap and b.tbl = 'auth.users' and b.data ->> 'id' = target::text
    on conflict (id) do nothing;
  elsif not exists (select 1 from auth.users u where u.id = into_user) then
    raise exception 'into_user_not_found';
  end if;

  -- 그 사람이 있던 공간 중 지금은 없는 공간: 안에 있던 것을 모두 되살린다
  select coalesce(array_agg(b.data ->> 'space_id'), '{}') into lost
  from backup.rows b
  where b.snapshot_id = snap and b.tbl = 'space_members' and b.data ->> 'user_id' = target::text
    and not exists (select 1 from public.spaces s where s.id::text = b.data ->> 'space_id');

  -- 부모가 먼저 들어가야 한다
  foreach t in array array[
    'spaces', 'profiles', 'account_codes', 'space_members', 'bucket_items', 'anniversaries',
    'anniversary_letters', 'item_comments', 'item_reviews', 'item_reactions', 'comment_reactions',
    'photo_likes', 'item_wants', 'item_date_votes', 'trashed_items', 'user_blocks', 'inquiries'
  ] loop
    added := 0;
    skipped := 0;
    select coalesce(array_agg(a.attname::text) filter (where k.confdeltype = 'c'), '{}'),
           coalesce(array_agg(a.attname::text) filter (where k.confdeltype = 'n'), '{}')
      into own_cols, null_cols
    from pg_catalog.pg_constraint k
    join pg_catalog.pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
    where k.contype = 'f' and k.confrelid = 'auth.users'::regclass
      and k.conrelid = format('public.%I', t)::regclass;
    select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into cols
    from pg_catalog.pg_attribute a
    where a.attrelid = format('public.%I', t)::regclass
      and a.attnum > 0 and not a.attisdropped and a.attgenerated = '';

    for r in
      select b.data from backup.rows b
      where b.snapshot_id = snap and b.tbl = t
        and (
          b.data ->> 'space_id' = any (lost)
          or (t = 'spaces' and b.data ->> 'id' = any (lost))
          or exists (select 1 from unnest(own_cols) o where b.data ->> o = target::text)
          -- 그 사람 댓글에 다른 사람이 단 반응
          or (t = 'comment_reactions' and exists (
            select 1 from backup.rows m
            where m.snapshot_id = snap and m.tbl = 'item_comments'
              and m.data ->> 'id' = b.data ->> 'comment_id' and m.data ->> 'user_id' = target::text
          ))
        )
      order by b.id
    loop
      d := replace(r.data::text, target::text, dest::text)::jsonb;
      -- 담은 사람이 지금은 없는 계정이면 비운다
      foreach c in array null_cols loop
        if not exists (select 1 from auth.users u where u.id::text = d ->> c) then
          d := jsonb_set(d, array[c], 'null');
        end if;
      end loop;
      begin
        execute format(
          'insert into public.%1$I (%2$s) overriding system value '
          'select %2$s from jsonb_populate_record(null::public.%1$I, $1) on conflict do nothing',
          t, cols
        ) using d;
        get diagnostics n = row_count;
        added := added + n;
        skipped := skipped + 1 - n;
      exception when foreign_key_violation or raise_exception then
        -- 다른 사람의 계정이나 항목이 그사이 없어졌다
        skipped := skipped + 1;
      end;
    end loop;
    -- 아직 있는 공간·항목에서 계정과 함께 비워진 '담은 사람', 공간장을 다시 채운다 (그사이 바뀐 것은 둔다)
    if t in ('spaces', 'bucket_items', 'anniversaries') then
      foreach c in array null_cols loop
        execute format(
          'update public.%1$I x set %2$I = $1 from backup.rows b '
          'where b.snapshot_id = $2 and b.tbl = $3 and b.data ->> %2$L = $4 '
          'and x.id::text = b.data ->> ''id'' and x.%2$I is null', t, c
        ) using dest, snap, t, target::text;
      end loop;
    end if;
    if added + skipped > 0 then
      result := result || jsonb_build_object(t, jsonb_build_object('added', added, 'skipped', skipped));
    end if;
  end loop;
  return result;
end;
$$;

revoke execute on all functions in schema backup from public, anon, authenticated, service_role;
