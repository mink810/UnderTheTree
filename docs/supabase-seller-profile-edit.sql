-- =====================================================================
-- 판매자 프로필 수정 (SELL-009~011) — DB · Storage 연동
-- =====================================================================
-- 정책 (2026-11-30 결정)
--   - 활동명(display_name): 30일에 1번만 변경. 변경 시 display_name_changed_at 기록
--     (판매자 신청 때 정해진 첫 활동명은 변경 이력이 없으므로 첫 변경은 바로 가능)
--   - 나이: users.birth_date로 계산, 수정 불가
--   - 키 · MBTI · 좋아하는 것: seller_profiles 칼럼으로 저장
--   - 사진: Storage 공개 버킷 seller-images/<user_id>/... 에 업로드
--           seller_images에 순서(display_order) · 메인(is_main, image_type) 저장, 메인은 profile_image에도 복사
--   - 수정 가능 대상: 본인 seller_profiles가 있고 정지(SUSPENDED)가 아닌 경우
--
-- 실행: Supabase 대시보드 → SQL Editor → 전체 붙여넣기 → Run (여러 번 실행해도 안전)
--       성공하면 결과 창에 "Success. No rows returned"가 나와야 함
-- =====================================================================


-- 1) 프로필 칼럼
alter table public.seller_profiles
  add column if not exists height_cm smallint,
  add column if not exists mbti text,
  add column if not exists favorite_things text;

alter table public.seller_profiles
  drop constraint if exists seller_profiles_height_cm_check;
alter table public.seller_profiles
  add constraint seller_profiles_height_cm_check
  check (height_cm is null or height_cm between 100 and 250);

alter table public.seller_profiles
  drop constraint if exists seller_profiles_mbti_check;
alter table public.seller_profiles
  add constraint seller_profiles_mbti_check
  check (mbti is null or mbti ~ '^[EI][NS][FT][JP]$');


-- 2) 사진 순서: 기존 display_order(1부터) 사용, image_type은 메인=PROFILE / 나머지=GALLERY
--    (처음 버전에서 추가했던 sort_order 칼럼은 제거)
alter table public.seller_images
  drop column if exists sort_order;


-- 3) 사진 조회 권한: 공개(ACTIVE) 판매자 사진은 누구나, 본인 사진은 본인이
alter table public.seller_images enable row level security;

drop policy if exists seller_images_select_visible on public.seller_images;
create policy seller_images_select_visible
  on public.seller_images
  for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.seller_profiles p
      where p.seller_id = seller_images.seller_id
        and (p.approval_status::text = 'ACTIVE' or p.user_id = auth.uid())
    )
  );
-- 쓰기는 save_my_seller_profile()로만 (insert/update/delete 정책 없음)


-- 4) Storage 버킷 (공개 읽기, 5MB, 이미지 형식만)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'seller-images', 'seller-images', true, 5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 로그인 사용자는 자기 폴더(<user_id>/...)에만 올리고 지울 수 있음
drop policy if exists seller_images_storage_insert_own on storage.objects;
create policy seller_images_storage_insert_own
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'seller-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 삭제(remove)는 SELECT 권한도 필요함 — 없으면 오류 없이 아무것도 안 지워짐
drop policy if exists seller_images_storage_select_own on storage.objects;
create policy seller_images_storage_select_own
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'seller-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists seller_images_storage_delete_own on storage.objects;
create policy seller_images_storage_delete_own
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'seller-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );


-- 5) 내 판매자 프로필 조회 (비공개 상태여도 본인은 조회 가능)
create or replace function public.get_my_seller_profile()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_result jsonb;
begin
  if v_uid is null then
    return null;
  end if;

  select jsonb_build_object(
           'seller_id', p.seller_id,
           'display_name', p.display_name,
           'display_name_changed_at', p.display_name_changed_at,
           'region', p.region,
           'introduction', p.introduction,
           'height_cm', p.height_cm,
           'mbti', p.mbti,
           'favorite_things', p.favorite_things,
           'sns_links', coalesce(p.sns_links, '{}'::jsonb),
           'profile_image', p.profile_image,
           'approval_status', p.approval_status::text,
           'birth_date', u.birth_date,
           'images', coalesce((
             select jsonb_agg(
                      jsonb_build_object('url', i.image_url, 'is_main', i.is_main)
                      order by i.display_order, i.created_at)
             from public.seller_images i
             where i.seller_id = p.seller_id
           ), '[]'::jsonb))
    into v_result
  from public.seller_profiles p
  join public.users u on u.user_id = p.user_id
  where p.user_id = v_uid
  limit 1;

  return v_result;
end;
$$;


-- 6) 내 판매자 프로필 저장
--    p_images: 공개 URL 배열(표시 순서), p_main_image: 그중 메인 사진 URL
create or replace function public.save_my_seller_profile(
  p_display_name text,
  p_region text,
  p_introduction text,
  p_height_cm integer,
  p_mbti text,
  p_favorite_things text,
  p_images jsonb,
  p_main_image text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_seller_id uuid;
  v_status text;
  v_old_name text;
  v_changed_at timestamptz;
  v_name text := trim(coalesce(p_display_name, ''));
  v_region text := trim(coalesce(p_region, ''));
  v_intro text := trim(coalesce(p_introduction, ''));
  v_mbti text := nullif(upper(trim(coalesce(p_mbti, ''))), '');
  v_fav text := nullif(trim(coalesce(p_favorite_things, '')), '');
  v_prefix text;
  v_count integer;
  v_url text;
  v_idx integer;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select p.seller_id, p.approval_status::text, p.display_name, p.display_name_changed_at
    into v_seller_id, v_status, v_old_name, v_changed_at
  from public.seller_profiles p
  where p.user_id = v_uid
  for update;

  if not found then
    raise exception 'SELLER_PROFILE_NOT_FOUND';
  end if;
  if v_status = 'SUSPENDED' then
    raise exception 'SELLER_SUSPENDED';
  end if;

  if char_length(v_name) < 1 or char_length(v_name) > 20 then
    raise exception 'NAME_LENGTH';
  end if;
  if v_region = '' then
    raise exception 'REGION_REQUIRED';
  end if;
  if char_length(v_intro) < 10 or char_length(v_intro) > 500 then
    raise exception 'INTRODUCTION_LENGTH';
  end if;
  if p_height_cm is not null and (p_height_cm < 100 or p_height_cm > 250) then
    raise exception 'HEIGHT_RANGE';
  end if;
  if v_mbti is not null and v_mbti !~ '^[EI][NS][FT][JP]$' then
    raise exception 'MBTI_INVALID';
  end if;
  if v_fav is not null and char_length(v_fav) > 100 then
    raise exception 'FAVORITE_LENGTH';
  end if;

  -- 활동명 30일 1회 변경
  if v_name is distinct from v_old_name then
    if v_changed_at is not null and v_changed_at > now() - interval '30 days' then
      raise exception 'NAME_CHANGE_TOO_SOON:%',
        to_char((v_changed_at + interval '30 days') at time zone 'Asia/Seoul', 'YYYY-MM-DD');
    end if;
    v_changed_at := now();

    -- 변경 이력 (판매자 활동명)
    insert into public.nickname_history (
      history_id, user_id, nickname_type, old_nickname, new_nickname, changed_at
    ) values (
      gen_random_uuid(), v_uid, 'SELLER', v_old_name, v_name, v_changed_at
    );
  end if;

  -- 사진: 본인 폴더의 seller-images 공개 URL만 허용
  if p_images is null or jsonb_typeof(p_images) <> 'array' then
    raise exception 'PHOTOS_REQUIRED';
  end if;
  v_count := jsonb_array_length(p_images);
  if v_count < 1 then
    raise exception 'PHOTOS_REQUIRED';
  end if;
  if v_count > 8 then
    raise exception 'PHOTOS_TOO_MANY';
  end if;

  v_prefix := '/storage/v1/object/public/seller-images/' || v_uid::text || '/';
  for v_idx in 0 .. v_count - 1 loop
    v_url := p_images ->> v_idx;
    if v_url is null or position(v_prefix in v_url) = 0 then
      raise exception 'PHOTO_URL_INVALID';
    end if;
  end loop;

  if p_main_image is null or not (p_images ? p_main_image) then
    raise exception 'MAIN_PHOTO_REQUIRED';
  end if;

  update public.seller_profiles
     set display_name = v_name,
         display_name_changed_at = v_changed_at,
         region = v_region,
         introduction = v_intro,
         height_cm = p_height_cm,
         mbti = v_mbti,
         favorite_things = v_fav,
         profile_image = p_main_image,
         updated_at = now()
   where seller_id = v_seller_id;

  delete from public.seller_images where seller_id = v_seller_id;

  insert into public.seller_images (seller_id, image_url, image_type, is_main, display_order)
  select v_seller_id, e.url,
         case when e.url = p_main_image then 'PROFILE' else 'GALLERY' end,
         e.url = p_main_image, e.ord::integer
  from jsonb_array_elements_text(p_images) with ordinality as e(url, ord);

  return public.get_my_seller_profile();
end;
$$;

revoke all on function public.get_my_seller_profile() from public, anon;
revoke all on function public.save_my_seller_profile(text, text, text, integer, text, text, jsonb, text) from public, anon;
grant execute on function public.get_my_seller_profile() to authenticated;
grant execute on function public.save_my_seller_profile(text, text, text, integer, text, text, jsonb, text) to authenticated;
