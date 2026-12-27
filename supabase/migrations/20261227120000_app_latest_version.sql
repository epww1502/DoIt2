-- 새 버전 알림: 설치된 앱이 latest_version보다 낮으면 앱을 켤 때 "새 버전이 나왔어요"를 한 번 권한다 (막지는 않는다).
-- 스토어에서 새 버전을 내려받을 수 있게 된 뒤에 이 값을 올린다. 비워 두면 알리지 않는다.
alter table public.app_versions add column latest_version text;
