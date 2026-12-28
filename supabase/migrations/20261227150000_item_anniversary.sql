-- 기념일에 할 것: { id, date, label, added }
-- id는 기념일, date와 label은 그 기념일의 언제인지('1주년'), added는 그 기념일 때문에 새로 담은 것인지.
-- 외래 키로 잇지 않는다: 기념일을 지운 뒤 휴지통에서 항목을 되살려도(restore_trashed_item) 막히지 않게.
-- 지워진 기념일의 id가 남아 있으면 앱이 연결이 없는 것으로 본다.
alter table public.bucket_items add column anniversary jsonb;
