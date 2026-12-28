-- 곧 지워질 계정에게 알리기: 매일 아침 10시(한국 시각).
-- 처리방침을 올리고, inactive-accounts 함수를 배포하고, 남겨 둘 계정을 cleanup.keep에 넣은 뒤에 적용한다.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'inactive-accounts',
  '0 1 * * *',
  $$
  select net.http_post(
    url := 'https://obnxkudefzexhooxllkn.supabase.co/functions/v1/inactive-accounts',
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
