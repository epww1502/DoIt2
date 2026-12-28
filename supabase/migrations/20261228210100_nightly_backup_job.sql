-- 매일 새벽 3시(한국 시각)에 백업한다.
-- delete-account 함수를 다시 배포한 뒤에 적용한다 (먼저 켜면 계정을 지운 사람이 백업에 남는다).
create extension if not exists pg_cron;

select cron.schedule('backup', '0 18 * * *', $$ select backup.take('nightly') $$);
