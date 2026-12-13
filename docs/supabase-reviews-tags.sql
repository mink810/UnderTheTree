-- 후기 태그 저장 (한 번 실행)
--
-- 후기 작성 화면의 "어떤 점이 좋았나요?" 태그를 저장할 칸이 없어 선택해도 사라졌다.
-- 태그는 화면에 있는 7개 중에서 고르므로 최대 7개로 제한한다.

alter table public.reviews
  add column if not exists tags text[] not null default '{}';

alter table public.reviews
  drop constraint if exists reviews_tags_max;
alter table public.reviews
  add constraint reviews_tags_max check (cardinality(tags) <= 7);

notify pgrst, 'reload schema';
