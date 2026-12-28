-- =============================================================================
-- 20261228010000_suspended_account_guards.sql
--
-- 목적
--   정지(SUSPENDED) 등 ACTIVE가 아닌 계정이 RPC를 직접 불러 새 활동(메시지 전송,
--   예약 승인·거절, 상품·프로필 저장, 만남 확인, 대화방 열기)을 하지 못하게 막는다.
--   관리자 웹에서 계정을 정지해도 아래 함수들은 public.users.account_status를 보지 않아
--   정지된 크리에이터·팬이 계속 활동할 수 있었다.
--
-- 검사 패턴 (create_reservation과 동일)
--   auth.uid() 확인(NOT_AUTHENTICATED) 바로 뒤에
--     select u.account_status::text into v_account_status
--     from public.users u where u.user_id = v_uid;
--     행 없음        → 'PROFILE_NOT_FOUND'
--     'ACTIVE' 아님  → 'ACCOUNT_NOT_ACTIVE'
--   각 함수에는 선언부 v_account_status text; 1줄과 위 검사 블록만 추가했다.
--   나머지 본문은 실제 DB pg_get_functiondef 추출본을 그대로 옮겼다(동작 변경 없음).
--
-- 대상 (6개)
--   public.confirm_meeting(uuid)                         -- 만남 확인 (크리에이터·팬)
--   public.open_conversation(uuid)                       -- 대화방 열기/생성 (크리에이터·팬)
--   public.respond_to_reservation(uuid, boolean, text)   -- 예약 승인·거절 (크리에이터)
--   public.save_my_product(uuid, text, text, text, integer, integer, boolean)  -- 상품 저장 (크리에이터)
--   public.save_my_seller_profile(text, text, text, integer, text, text, jsonb, text)  -- 프로필 저장 (크리에이터)
--   public.send_message(uuid, text)                      -- 메시지 전송 (크리에이터·팬)
--
-- 제외 (검사 추가 안 함)
--   public.cancel_my_reservation, public.seller_cancel_reservation
--     : 취소는 정지 중에도 허용한다(예약을 정리할 수 있어야 함).
--   public.release_payment_hold
--     : 결제 홀드 해제. 막으면 잡힌 금액이 풀리지 않는다.
--   public.mark_conversation_read
--     : 읽음 표시일 뿐 새 활동이 아니다.
--   public.settle_my_reservations
--     : 시간 경과에 따른 상태 정리이며 confirm_meeting 등에서 내부 호출된다.
--       여기서 막으면 정상 계정의 정리 흐름까지 깨질 수 있다.
--   public.create_reservation, public.prepare_payment
--     : 이미 같은 검사가 있으므로 이 파일 범위가 아니다.
--
-- 권한
--   각 함수마다 revoke all ... from public, anon; grant execute ... to authenticated; 를 명시한다.
--   service_role 의 기존 execute 권한은 건드리지 않는다.
--
-- 롤백
--   각 함수에서 v_account_status 선언 1줄과 account_status 검사 블록(select ~ end if; 2개)을
--   지운 본문으로 다시 create or replace 하면 된다. 그 본문은
--   20261218000000_initial_schema.sql 의 같은 함수 정의와 같다(해당 정의를 다시 실행해도 됨).
--   권한 문장은 롤백 후에도 그대로 유효하므로 되돌릴 필요 없다.
--
-- 적용
--   실제 DB 적용은 별도 승인 후 진행한다.
-- =============================================================================

-- ===== confirm_meeting =====
CREATE OR REPLACE FUNCTION public.confirm_meeting(p_reservation_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_account_status text;
  v_res record;
  v_is_seller boolean;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select u.account_status::text into v_account_status
  from public.users u where u.user_id = v_uid;
  if not found then
    raise exception 'PROFILE_NOT_FOUND';
  end if;
  if v_account_status <> 'ACTIVE' then
    raise exception 'ACCOUNT_NOT_ACTIVE';
  end if;

  select r.reservation_id, r.buyer_id, r.start_at, r.end_at,
         r.reservation_status::text as status, sp.user_id as seller_user_id
    into v_res
  from public.reservations r
  join public.seller_profiles sp on sp.seller_id = r.seller_id
  where r.reservation_id = p_reservation_id
  for update of r;

  if not found or (v_res.buyer_id <> v_uid and v_res.seller_user_id <> v_uid) then
    raise exception 'RESERVATION_NOT_FOUND';
  end if;
  if v_res.status <> 'CONFIRMED' then
    raise exception 'NOT_CONFIRMED';
  end if;
  if now() < v_res.start_at - interval '30 minutes' then
    raise exception 'MEETING_TOO_EARLY';
  end if;
  if now() > v_res.end_at + interval '24 hours' then
    raise exception 'MEETING_WINDOW_CLOSED';
  end if;

  v_is_seller := v_res.seller_user_id = v_uid;
  if v_is_seller then
    update public.reservations set seller_met_at = coalesce(seller_met_at, now()), updated_at = now()
     where reservation_id = p_reservation_id;
  else
    update public.reservations set buyer_met_at = coalesce(buyer_met_at, now()), updated_at = now()
     where reservation_id = p_reservation_id;
  end if;

  perform public.settle_my_reservations();

  return (
    select jsonb_build_object(
      'reservation_id', r.reservation_id,
      'reservation_status', r.reservation_status,
      'buyer_met', r.buyer_met_at is not null,
      'seller_met', r.seller_met_at is not null)
    from public.reservations r where r.reservation_id = p_reservation_id
  );
end;
$function$
;

revoke all on function public.confirm_meeting(uuid) from public, anon;
grant execute on function public.confirm_meeting(uuid) to "authenticated";

-- ===== open_conversation =====
CREATE OR REPLACE FUNCTION public.open_conversation(p_reservation_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_account_status text;
  v_res record;
  v_is_buyer boolean;
  v_conv_id uuid;
  v_can_send boolean;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select u.account_status::text into v_account_status
  from public.users u where u.user_id = v_uid;
  if not found then
    raise exception 'PROFILE_NOT_FOUND';
  end if;
  if v_account_status <> 'ACTIVE' then
    raise exception 'ACCOUNT_NOT_ACTIVE';
  end if;

  select r.reservation_id, r.buyer_id, r.seller_id, r.product_name, r.start_at, r.end_at,
         r.reservation_status::text as status, sp.user_id as seller_user_id,
         sp.display_name as seller_name, u.nickname as buyer_name
    into v_res
  from public.reservations r
  join public.seller_profiles sp on sp.seller_id = r.seller_id
  left join public.users u on u.user_id = r.buyer_id
  where r.reservation_id = p_reservation_id;

  if not found or (v_res.buyer_id <> v_uid and v_res.seller_user_id <> v_uid) then
    raise exception 'RESERVATION_NOT_FOUND';
  end if;

  v_is_buyer := v_res.buyer_id = v_uid;
  v_can_send := public.chat_can_send(v_res.status, v_res.end_at);

  select c.conversation_id into v_conv_id
  from public.conversations c
  where c.reservation_id = p_reservation_id;

  if v_conv_id is null then
    if not v_can_send then
      raise exception 'CHAT_NOT_AVAILABLE';
    end if;
    insert into public.conversations (reservation_id, buyer_id, seller_id)
    values (p_reservation_id, v_res.buyer_id, v_res.seller_id)
    on conflict (reservation_id) do nothing
    returning conversation_id into v_conv_id;
    if v_conv_id is null then
      select c.conversation_id into v_conv_id
      from public.conversations c where c.reservation_id = p_reservation_id;
    end if;
  end if;

  -- 기간이 끝났으면 상태도 맞춰 둠
  update public.conversations
     set conversation_status = case when v_can_send then 'ACTIVE' else 'CLOSED' end,
         updated_at = now()
   where conversation_id = v_conv_id
     and conversation_status <> case when v_can_send then 'ACTIVE' else 'CLOSED' end;

  return jsonb_build_object(
    'conversation_id', v_conv_id,
    'reservation_id', v_res.reservation_id,
    'my_role', case when v_is_buyer then 'BUYER' else 'SELLER' end,
    'counterpart_name', case when v_is_buyer then v_res.seller_name else coalesce(v_res.buyer_name, '구매자') end,
    'product_name', v_res.product_name,
    'start_at', v_res.start_at,
    'end_at', v_res.end_at,
    'reservation_status', v_res.status,
    'can_send', v_can_send,
    'closes_at', v_res.end_at + interval '24 hours'
  );
end;
$function$
;

revoke all on function public.open_conversation(uuid) from public, anon;
grant execute on function public.open_conversation(uuid) to "authenticated";

-- ===== respond_to_reservation =====
CREATE OR REPLACE FUNCTION public.respond_to_reservation(p_reservation_id uuid, p_approve boolean, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_account_status text;
  v_res record;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select u.account_status::text into v_account_status
  from public.users u where u.user_id = v_uid;
  if not found then
    raise exception 'PROFILE_NOT_FOUND';
  end if;
  if v_account_status <> 'ACTIVE' then
    raise exception 'ACCOUNT_NOT_ACTIVE';
  end if;

  select r.reservation_id, r.schedule_id, r.start_at, r.reservation_status::text as status
    into v_res
  from public.reservations r
  join public.seller_profiles sp on sp.seller_id = r.seller_id
  where r.reservation_id = p_reservation_id and sp.user_id = v_uid
  for update of r;

  if not found then
    raise exception 'RESERVATION_NOT_FOUND';
  end if;
  if v_res.status <> 'PENDING' then
    raise exception 'NOT_PENDING';
  end if;
  if v_res.start_at <= now() then
    raise exception 'ALREADY_STARTED';
  end if;

  if p_approve then
    update public.reservations
       set reservation_status = 'CONFIRMED', responded_at = now(),
           hold_expires_at = null, updated_at = now()
     where reservation_id = p_reservation_id;
  else
    if v_reason is null then
      raise exception 'REASON_REQUIRED';
    end if;
    update public.reservations
       set reservation_status = 'CANCELED', canceled_by = 'SELLER_REJECT',
           cancel_reason = v_reason, responded_at = now(), updated_at = now()
     where reservation_id = p_reservation_id;
    perform public.reopen_schedule_if_free(v_res.schedule_id);
  end if;

  return jsonb_build_object('reservation_id', p_reservation_id, 'approved', p_approve);
end;
$function$
;

revoke all on function public.respond_to_reservation(uuid, boolean, text) from public, anon;
grant execute on function public.respond_to_reservation(uuid, boolean, text) to "authenticated";

-- ===== save_my_product =====
CREATE OR REPLACE FUNCTION public.save_my_product(p_product_id uuid, p_category_code text, p_product_name text, p_description text, p_price integer, p_duration_minutes integer, p_is_active boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_account_status text;
  v_seller_id uuid;
  v_status text;
  v_category_id uuid;
  v_existing_category uuid;
  v_name text := trim(coalesce(p_product_name, ''));
  v_desc text := trim(coalesce(p_description, ''));
  v_product_id uuid;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select u.account_status::text into v_account_status
  from public.users u where u.user_id = v_uid;
  if not found then
    raise exception 'PROFILE_NOT_FOUND';
  end if;
  if v_account_status <> 'ACTIVE' then
    raise exception 'ACCOUNT_NOT_ACTIVE';
  end if;

  select sp.seller_id, sp.approval_status::text
    into v_seller_id, v_status
  from public.seller_profiles sp
  where sp.user_id = v_uid;

  if not found then
    raise exception 'SELLER_PROFILE_NOT_FOUND';
  end if;
  if v_status <> 'ACTIVE' then
    raise exception 'SELLER_NOT_ACTIVE';
  end if;

  -- 같은 판매자의 동시 등록 방지
  perform pg_advisory_xact_lock(hashtext('seller_products:' || v_seller_id::text));

  if v_name = '' then
    raise exception 'NAME_REQUIRED';
  end if;
  if v_desc = '' then
    raise exception 'DESCRIPTION_REQUIRED';
  end if;
  if p_price is null or p_price <= 0 then
    raise exception 'PRICE_INVALID';
  end if;
  if p_duration_minutes is null or p_duration_minutes <= 0 then
    raise exception 'DURATION_INVALID';
  end if;

  if p_product_id is null then
    select c.category_id into v_category_id
    from public.product_categories c
    where c.category_code = upper(trim(coalesce(p_category_code, '')))
      and c.is_active;

    if v_category_id is null then
      raise exception 'CATEGORY_INVALID';
    end if;

    if exists (
      select 1 from public.products p
      where p.seller_id = v_seller_id and p.category_id = v_category_id
    ) then
      raise exception 'DUPLICATE_KIND';
    end if;

    insert into public.products (
      seller_id, category_id, product_name, description, price,
      duration_minutes, product_status
    ) values (
      v_seller_id, v_category_id, v_name, v_desc, p_price,
      p_duration_minutes, case when p_is_active then 'ACTIVE' else 'INACTIVE' end
    )
    returning product_id into v_product_id;
  else
    select p.category_id into v_existing_category
    from public.products p
    where p.product_id = p_product_id and p.seller_id = v_seller_id
    for update;

    if not found then
      raise exception 'PRODUCT_NOT_FOUND';
    end if;

    update public.products
       set product_name = v_name,
           description = v_desc,
           price = p_price,
           duration_minutes = p_duration_minutes,
           product_status = case when p_is_active then 'ACTIVE' else 'INACTIVE' end,
           updated_at = now()
     where product_id = p_product_id;

    v_product_id := p_product_id;
  end if;

  return (
    select jsonb_build_object(
             'product_id', p.product_id,
             'seller_id', p.seller_id,
             'category_code', c.category_code,
             'product_name', p.product_name,
             'description', p.description,
             'price', p.price,
             'duration_minutes', p.duration_minutes,
             'product_status', p.product_status,
             'created_at', p.created_at,
             'updated_at', p.updated_at)
    from public.products p
    join public.product_categories c on c.category_id = p.category_id
    where p.product_id = v_product_id
  );
end;
$function$
;

revoke all on function public.save_my_product(uuid, text, text, text, integer, integer, boolean) from public, anon;
grant execute on function public.save_my_product(uuid, text, text, text, integer, integer, boolean) to "authenticated";

-- ===== save_my_seller_profile =====
CREATE OR REPLACE FUNCTION public.save_my_seller_profile(p_display_name text, p_region text, p_introduction text, p_height_cm integer, p_mbti text, p_favorite_things text, p_images jsonb, p_main_image text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_account_status text;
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

  select u.account_status::text into v_account_status
  from public.users u where u.user_id = v_uid;
  if not found then
    raise exception 'PROFILE_NOT_FOUND';
  end if;
  if v_account_status <> 'ACTIVE' then
    raise exception 'ACCOUNT_NOT_ACTIVE';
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
$function$
;

revoke all on function public.save_my_seller_profile(text, text, text, integer, text, text, jsonb, text) from public, anon;
grant execute on function public.save_my_seller_profile(text, text, text, integer, text, text, jsonb, text) to "authenticated";

-- ===== send_message =====
CREATE OR REPLACE FUNCTION public.send_message(p_conversation_id uuid, p_content text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_account_status text;
  v_conv record;
  v_text text := trim(coalesce(p_content, ''));
  v_msg record;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select u.account_status::text into v_account_status
  from public.users u where u.user_id = v_uid;
  if not found then
    raise exception 'PROFILE_NOT_FOUND';
  end if;
  if v_account_status <> 'ACTIVE' then
    raise exception 'ACCOUNT_NOT_ACTIVE';
  end if;

  select c.conversation_id, c.buyer_id, sp.user_id as seller_user_id,
         r.reservation_status::text as status, r.end_at
    into v_conv
  from public.conversations c
  join public.seller_profiles sp on sp.seller_id = c.seller_id
  join public.reservations r on r.reservation_id = c.reservation_id
  where c.conversation_id = p_conversation_id;

  if not found or (v_conv.buyer_id <> v_uid and v_conv.seller_user_id <> v_uid) then
    raise exception 'CONVERSATION_NOT_FOUND';
  end if;
  if not public.chat_can_send(v_conv.status, v_conv.end_at) then
    raise exception 'CHAT_CLOSED';
  end if;
  if v_text = '' then
    raise exception 'MESSAGE_EMPTY';
  end if;
  if char_length(v_text) > 500 then
    raise exception 'MESSAGE_TOO_LONG';
  end if;
  if public.chat_contains_contact(v_text) then
    raise exception 'CONTACT_INFO_BLOCKED';
  end if;

  insert into public.messages (conversation_id, sender_id, message_type, content)
  values (p_conversation_id, v_uid, 'TEXT', v_text)
  returning message_id, conversation_id, sender_id, content, created_at, is_read into v_msg;

  update public.conversations
     set last_message_at = v_msg.created_at, updated_at = now()
   where conversation_id = p_conversation_id;

  return to_jsonb(v_msg);
end;
$function$
;

revoke all on function public.send_message(uuid, text) from public, anon;
grant execute on function public.send_message(uuid, text) to "authenticated";
