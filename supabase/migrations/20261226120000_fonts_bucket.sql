-- 고른 사람만 내려받는 글씨체 파일 (constants/fonts.ts의 REMOTE_FONTS).
-- 공개 버킷이라 누구나 읽을 수 있고, 올리고 바꾸는 정책은 두지 않는다 (관리자가 서비스 키나 대시보드로만 올린다)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fonts', 'fonts', true, 5242880, array['font/ttf'])
on conflict (id) do nothing;
