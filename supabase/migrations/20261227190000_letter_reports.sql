-- 편지에도 신고와 차단 (App Store 1.2). 0.3.1이 스토어에 나오기 전에 적용한다.

-- 신고한 편지. 편지가 지워져도 무슨 내용이었는지는 comment_body에 남는다
alter table public.content_reports
  add column letter_id uuid references public.anniversary_letters (id) on delete set null;
create index content_reports_letter_id_idx on public.content_reports (letter_id);

-- 내가 차단한 사람의 편지는 보이지 않는다 (편지 사진도 이 규칙을 따른다). 차단을 풀면 다시 보인다
alter policy "read my letters and opened letters" on public.anniversary_letters
using (
  author = (select auth.uid ())
  or (
    opens_at <= now()
    and space_id in (select public.my_space_ids ())
    and author not in (
      select blocked_id from public.user_blocks where blocker_id = (select auth.uid ())
    )
  )
);
