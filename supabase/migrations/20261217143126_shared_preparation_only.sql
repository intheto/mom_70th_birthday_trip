-- 가족·개별 체크 기록은 보존하고, 앱에서는 공동 체크만 사용한다.
alter table public.preparation_shared_checks
  drop constraint preparation_shared_checks_item_id_check;
alter table public.preparation_shared_checks
  add constraint preparation_shared_checks_item_id_check
  check (item_id in ('flight', 'hotel', 'schedule', 'osaka-pass', 'passport'));

alter table public.preparation_comments drop constraint preparation_comments_topic_check;
alter table public.preparation_comments
  add constraint preparation_comments_topic_check
  check (topic in ('flight', 'hotel', 'places', 'food', 'osaka-pass', 'passport'));

-- 개인별 완료를 가족 전체 완료로 간주하지 않는다. 기존 공동 상태가 있으면 보존한다.
insert into public.preparation_shared_checks (item_id, completed)
values ('passport', false)
on conflict (item_id) do nothing;
