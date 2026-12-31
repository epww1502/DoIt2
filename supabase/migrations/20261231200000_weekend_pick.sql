-- 이번 주말 같이 고르기: 함께 쓰는 공간에서 주말마다 후보 몇 개를 놓고 각자 하고 싶은 것을 고른다.
--
-- - 후보는 공간 사람 모두에게 같다. 먼저 연 사람의 앱이 고른 것을 쓰고, 동시에 열어도 하나만 남는다
-- - 내가 고르기 전에는 다른 사람이 '골랐다'는 것만 알 수 있고, 무엇을 골랐는지는 서버가 주지 않는다
-- - 앱은 표를 직접 읽거나 쓰지 않고 아래 함수만 부른다. 바뀐 것은 weekend_rounds의 실시간으로 안다
-- - 정한 날은 여기 두지 않는다 (항목의 목표 날짜로 들어간다)
-- - 백업에서 되살리지 않는다. 한 달이 지나면 지운다

create table public.weekend_rounds (
  space_id uuid not null references public.spaces (id) on delete cascade,
  -- 그 주말의 토요일
  saturday date not null check (extract(isodow from saturday) = 6),
  -- 겹친 게 없어서 다시 고르면 하나씩 늘어난다
  round smallint not null default 1,
  -- '이번 주말은 쉴래요'
  resting boolean not null default false,
  round_at timestamptz not null default now(),
  changed_at timestamptz not null default now(),
  primary key (space_id, saturday)
);

create table public.weekend_candidates (
  space_id uuid not null references public.spaces (id) on delete cascade,
  saturday date not null,
  item_id uuid not null references public.bucket_items (id) on delete cascade,
  round smallint not null,
  position smallint not null,
  -- 직접 넣은 사람 (앱이 고른 후보면 비어 있다)
  added_by uuid references auth.users (id) on delete set null,
  primary key (space_id, saturday, item_id)
);
create index weekend_candidates_item_id_idx on public.weekend_candidates (item_id);
create index weekend_candidates_added_by_idx on public.weekend_candidates (added_by);

create table public.weekend_picks (
  space_id uuid not null references public.spaces (id) on delete cascade,
  saturday date not null,
  item_id uuid not null references public.bucket_items (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (space_id, saturday, item_id, user_id)
);
create index weekend_picks_item_id_idx on public.weekend_picks (item_id);
create index weekend_picks_user_id_idx on public.weekend_picks (user_id);

alter table public.weekend_rounds enable row level security;
alter table public.weekend_candidates enable row level security;
alter table public.weekend_picks enable row level security;

revoke all on public.weekend_rounds, public.weekend_candidates, public.weekend_picks from anon, authenticated;
-- 바뀐 때를 실시간으로 받으려고 읽기만 (누가 무엇을 골랐는지는 여기 없다)
grant select on public.weekend_rounds to authenticated;
create policy "members read weekend rounds" on public.weekend_rounds
for select to authenticated
using (space_id in (select public.my_space_ids ()));
alter publication supabase_realtime add table public.weekend_rounds;

-- 지금 상태. 아직 아무도 열지 않았으면 null
create function public.weekend_state (p_space uuid, p_saturday date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid ();
  v_round public.weekend_rounds;
  v_mine boolean;
begin
  if not exists (
    select 1 from public.space_members where space_id = p_space and user_id = me
  ) then
    raise exception 'not_member' using errcode = '42501';
  end if;
  select * into v_round from public.weekend_rounds
  where space_id = p_space and saturday = p_saturday;
  if not found then
    return null;
  end if;

  select exists (
    select 1 from public.weekend_picks p
    join public.weekend_candidates c using (space_id, saturday, item_id)
    where p.space_id = p_space and p.saturday = p_saturday
      and p.user_id = me and c.round = v_round.round
  ) into v_mine;

  return jsonb_build_object(
    'round', v_round.round,
    'resting', v_round.resting,
    'candidates', coalesce((
      select jsonb_agg(jsonb_build_object(
        'itemId', c.item_id, 'round', c.round, 'addedBy', c.added_by
      ) order by c.round, c.position)
      from public.weekend_candidates c
      where c.space_id = p_space and c.saturday = p_saturday
    ), '[]'),
    -- 이번에 고른 사람 (지금도 공간에 있는 사람만)
    'pickers', coalesce((
      select jsonb_agg(distinct p.user_id)
      from public.weekend_picks p
      join public.weekend_candidates c using (space_id, saturday, item_id)
      join public.space_members m on m.space_id = p.space_id and m.user_id = p.user_id
      where p.space_id = p_space and p.saturday = p_saturday and c.round = v_round.round
    ), '[]'),
    -- 무엇을 골랐는지는 내가 고른 뒤에만
    'picks', coalesce((
      select jsonb_agg(jsonb_build_object('itemId', p.item_id, 'userId', p.user_id)
        order by p.created_at)
      from public.weekend_picks p
      join public.weekend_candidates c using (space_id, saturday, item_id)
      join public.space_members m on m.space_id = p.space_id and m.user_id = p.user_id
      where p.space_id = p_space and p.saturday = p_saturday and c.round = v_round.round
        and v_mine
    ), '[]')
  );
end;
$$;

-- 후보를 그 차례에 넣는다. 지난 차례에 나왔던 것이면 이번 차례로 옮기고 그때 고른 것은 지운다.
-- 아래 함수들만 부른다 (공간 사람인지는 부르는 쪽에서 본다)
create function public.weekend_put (
  p_space uuid, p_saturday date, p_round smallint, p_items uuid[], p_by uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  select count(*) into v_count from public.weekend_candidates
  where space_id = p_space and saturday = p_saturday;

  delete from public.weekend_picks p
  using public.weekend_candidates c
  where p.space_id = p_space and p.saturday = p_saturday and p.item_id = any (p_items)
    and c.space_id = p.space_id and c.saturday = p.saturday and c.item_id = p.item_id
    and c.round < p_round;

  insert into public.weekend_candidates (space_id, saturday, item_id, round, position, added_by)
  select p_space, p_saturday, i.id, p_round, v_count + x.n, p_by
  from unnest(p_items[1:5]) with ordinality as x (id, n)
  join public.bucket_items i on i.id = x.id and i.space_id = p_space
  -- 한 주말에 너무 많이 쌓이지 않게
  where v_count + x.n <= 60
  on conflict (space_id, saturday, item_id) do update
    set round = excluded.round, position = excluded.position, added_by = excluded.added_by
    where public.weekend_candidates.round < excluded.round;
end;
$$;

-- 처음 열거나(p_round 1) 안 겹쳐서 다시 고른다(지금 차례 + 1). 다른 사람이 먼저 열었으면 그 후보를 그대로 준다
create function public.open_weekend (
  p_space uuid, p_saturday date, p_round smallint, p_items uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_won int;
begin
  if p_space not in (select public.my_space_ids ()) then
    raise exception 'not_member' using errcode = '42501';
  end if;
  -- 휴대폰 시간대가 다를 수 있어 앞뒤로 하루씩 넉넉히
  if p_saturday < v_today - 2 or p_saturday > v_today + 7 then
    raise exception 'wrong_weekend' using errcode = '22023';
  end if;

  if p_round = 1 then
    insert into public.weekend_rounds (space_id, saturday) values (p_space, p_saturday)
    on conflict do nothing;
  else
    update public.weekend_rounds
    set round = p_round, round_at = now(), changed_at = now()
    where space_id = p_space and saturday = p_saturday and round = p_round - 1;
  end if;
  get diagnostics v_won = row_count;

  if v_won > 0 then
    perform public.weekend_put (p_space, p_saturday, p_round, p_items, null);
    delete from public.weekend_picks where space_id = p_space and saturday < v_today - 30;
    delete from public.weekend_candidates where space_id = p_space and saturday < v_today - 30;
    delete from public.weekend_rounds where space_id = p_space and saturday < v_today - 30;
  end if;
  return public.weekend_state (p_space, p_saturday);
end;
$$;

-- '다른 것 보기'(p_own false)와 '내가 넣기'(p_own true)
create function public.add_weekend_items (
  p_space uuid, p_saturday date, p_items uuid[], p_own boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_round smallint;
begin
  if p_space not in (select public.my_space_ids ()) then
    raise exception 'not_member' using errcode = '42501';
  end if;
  update public.weekend_rounds set changed_at = now()
  where space_id = p_space and saturday = p_saturday
  returning round into v_round;
  if v_round is not null then
    perform public.weekend_put (
      p_space, p_saturday, v_round, p_items, case when p_own then auth.uid () end
    );
  end if;
  return public.weekend_state (p_space, p_saturday);
end;
$$;

-- 내가 고른 것을 통째로 바꾼다. 그 사이 다시 고르기가 시작됐으면(차례가 다르면) 아무것도 하지 않는다
create function public.pick_weekend (
  p_space uuid, p_saturday date, p_round smallint, p_items uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_space not in (select public.my_space_ids ()) then
    raise exception 'not_member' using errcode = '42501';
  end if;
  update public.weekend_rounds set changed_at = now(), resting = false
  where space_id = p_space and saturday = p_saturday and round = p_round;
  if found then
    delete from public.weekend_picks p
    using public.weekend_candidates c
    where p.space_id = p_space and p.saturday = p_saturday and p.user_id = auth.uid ()
      and c.space_id = p.space_id and c.saturday = p.saturday and c.item_id = p.item_id
      and c.round = p_round and not (p.item_id = any (p_items));
    insert into public.weekend_picks (space_id, saturday, item_id, user_id)
    select p_space, p_saturday, c.item_id, auth.uid ()
    from public.weekend_candidates c
    where c.space_id = p_space and c.saturday = p_saturday
      and c.round = p_round and c.item_id = any (p_items)
    on conflict do nothing;
  end if;
  return public.weekend_state (p_space, p_saturday);
end;
$$;

-- '이번 주말은 쉴래요' / '다시 고를래요' (공간 사람 모두에게 같다)
create function public.rest_weekend (p_space uuid, p_saturday date, p_rest boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_space not in (select public.my_space_ids ()) then
    raise exception 'not_member' using errcode = '42501';
  end if;
  update public.weekend_rounds set resting = p_rest, changed_at = now()
  where space_id = p_space and saturday = p_saturday;
  return public.weekend_state (p_space, p_saturday);
end;
$$;

revoke execute on function public.weekend_put (uuid, date, smallint, uuid[], uuid) from public, anon, authenticated;
revoke execute on function
  public.weekend_state (uuid, date),
  public.open_weekend (uuid, date, smallint, uuid[]),
  public.add_weekend_items (uuid, date, uuid[], boolean),
  public.pick_weekend (uuid, date, smallint, uuid[]),
  public.rest_weekend (uuid, date, boolean)
from public, anon;
grant execute on function
  public.weekend_state (uuid, date),
  public.open_weekend (uuid, date, smallint, uuid[]),
  public.add_weekend_items (uuid, date, uuid[], boolean),
  public.pick_weekend (uuid, date, smallint, uuid[]),
  public.rest_weekend (uuid, date, boolean)
to authenticated;

-- 알림함 detail에 'picked' (주말에 하고 싶은 것을 골랐다).
-- 'weekend'는 쓰지 않는다: 폰 안 알림의 종류라서 앱이 읽음 표시를 서버에 남기지 않는다
alter table public.notifications drop constraint notifications_detail_check;
alter table public.notifications add constraint notifications_detail_check
check (detail in ('photos', 'liked', 'wanted', 'dates', 'letter', 'picked'));
