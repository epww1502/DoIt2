-- 48시간이 지난 휴지통 항목을 한 시간마다 지운다 (Edge Function trash-cleanup이 사진까지 지운다).
-- 전에는 누가 휴지통 화면을 열어야 지워져서, 열지 않으면 서버에 계속 남았다.
-- 먼저 trash-cleanup을 배포한 뒤에 적용한다.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'trash-cleanup',
  '17 * * * *',
  $$
  select net.http_post(
    url := 'https://obnxkudefzexhooxllkn.supabase.co/functions/v1/trash-cleanup',
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);
