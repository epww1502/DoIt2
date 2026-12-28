-- 할 것마다 맡을 사람 정하기.
-- 할 것(bucket_items.todos)의 한 줄에 assignees(맡은 사람의 user id 목록)를 둔다. 아무도 없으면 칸을 아예 뺀다.
-- 전체 목록을 덮어쓰면 그 사이 상대가 한 체크가 사라져서, 체크·추가처럼 하나만 바꾸는 변경을 더한다.
--
-- 앱보다 먼저 적용한다: 예전 함수는 모르는 변경을 조용히 넘겨서, 새 앱이 정한 사람이 저장되지 않는다.
-- 예전 앱에는 영향이 없다 (할 것의 모르는 칸은 그대로 두고, 'assign'을 보내지 않는다).
--
-- p_ops 예: [{"type":"assign","todoId":"abc","assignees":["<user id>"]}]
create or replace function public.apply_item_todo_ops(p_item_id uuid, p_ops jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  cur jsonb;
  op jsonb;
  people jsonb;
begin
  -- 행을 잠가서 동시에 들어온 변경이 차례로 반영되게 한다 (RLS로 내 공간 항목만)
  select coalesce(todos, '[]'::jsonb) into cur
  from bucket_items
  where id = p_item_id
  for update;
  if not found then
    return;
  end if;

  for op in select * from jsonb_array_elements(coalesce(p_ops, '[]'::jsonb)) loop
    if op->>'type' = 'check' then
      select coalesce(
        jsonb_agg(
          case when t->>'id' = op->>'todoId'
            then jsonb_set(t, '{done}', to_jsonb(coalesce((op->>'done')::boolean, false)))
            else t
          end
          order by ord
        ),
        '[]'::jsonb
      ) into cur
      from jsonb_array_elements(cur) with ordinality as x(t, ord);
    elsif op->>'type' = 'assign' then
      if jsonb_typeof(op->'assignees') = 'array' then
        -- user id 모양인 것만, 보낸 순서대로 20명까지
        select coalesce(jsonb_agg(p order by ord), '[]'::jsonb) into people
        from (
          select p, min(ord) as ord
          from jsonb_array_elements_text(op->'assignees') with ordinality as a(p, ord)
          where p ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
          group by p
          order by 2
          limit 20
        ) s;
        select coalesce(
          jsonb_agg(
            case
              when t->>'id' is distinct from op->>'todoId' then t
              when jsonb_array_length(people) = 0 then t - 'assignees'
              else jsonb_set(t, '{assignees}', people)
            end
            order by ord
          ),
          '[]'::jsonb
        ) into cur
        from jsonb_array_elements(cur) with ordinality as x(t, ord);
      end if;
    elsif op->>'type' = 'add' then
      -- 이미 있는 id면 건너뛰고, 한 항목에 30개까지만
      if jsonb_typeof(op->'todo') = 'object'
        and jsonb_array_length(cur) < 30
        and not exists (
          select 1 from jsonb_array_elements(cur) t
          where t->>'id' = op->'todo'->>'id'
        )
      then
        cur := cur || jsonb_build_array(op->'todo');
      end if;
    end if;
  end loop;

  update bucket_items
  set todos = case when jsonb_array_length(cur) = 0 then null else cur end
  where id = p_item_id;
end;
$$;

revoke all on function public.apply_item_todo_ops(uuid, jsonb) from public, anon;
grant execute on function public.apply_item_todo_ops(uuid, jsonb) to authenticated;
