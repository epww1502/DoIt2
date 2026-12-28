-- 계정 코드로 관리자 계정을 불러올 때 관리자 PIN도 확인한다 (account-code 함수만 부른다).
-- 관리자는 여러 기기에서 같이 로그인할 수 있어서, 코드가 새어도 원래 폰이 로그아웃되지 않아 알아채기 어렵다.
-- 틀린 횟수와 1시간 잠금은 관리자 모드(admin_unlock)와 같이 센다. 맞아도 관리자 모드를 열지는 않는다.
create function public.admin_check_pin (target uuid, pin text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.app_admins%rowtype;
  fails integer;
  lock_until timestamptz := now() + interval '1 hour';
begin
  select * into a from public.app_admins where user_id = target for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_admin');
  end if;
  if a.pin_hash is null then
    return jsonb_build_object('ok', false, 'reason', 'no_pin');
  end if;
  if a.pin_locked_until > now() then
    return jsonb_build_object('ok', false, 'reason', 'locked', 'locked_until', a.pin_locked_until);
  end if;

  if a.pin_hash = extensions.crypt(coalesce(pin, ''), a.pin_hash) then
    update public.app_admins set pin_fails = 0, pin_locked_until = null
    where user_id = target;
    return jsonb_build_object('ok', true);
  end if;

  fails := a.pin_fails + 1;
  if fails >= 5 then
    update public.app_admins
    set pin_fails = 0, pin_locked_until = lock_until, unlocked_until = null
    where user_id = target;
    return jsonb_build_object('ok', false, 'reason', 'locked', 'locked_until', lock_until);
  end if;
  update public.app_admins set pin_fails = fails where user_id = target;
  return jsonb_build_object('ok', false, 'reason', 'wrong', 'left', 5 - fails);
end;
$$;

revoke execute on function public.admin_check_pin (uuid, text) from public, anon, authenticated;
grant execute on function public.admin_check_pin (uuid, text) to service_role;
