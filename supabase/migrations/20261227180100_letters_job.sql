-- 도착한 편지 알리기: 10분마다 (9시 정각에도). letters 함수를 먼저 배포한 뒤에 적용한다.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'letters',
  '*/10 * * * *',
  $$
  select net.http_post(
    url := 'https://obnxkudefzexhooxllkn.supabase.co/functions/v1/letters',
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);
