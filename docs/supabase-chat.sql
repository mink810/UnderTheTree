-- =====================================================================
-- 구매자 ↔ 판매자 대화 (BUY-021/022, SELL-024/025)
-- =====================================================================
-- 정책 (2026-12-02 결정)
--   - 대화방은 예약 1건당 1개 (conversations.reservation_id unique)
--   - 보낼 수 있는 기간: 판매자 승인(확정) ~ 데이트 종료 24시간 후
--     예약 상태가 CONFIRMED 또는 COMPLETED 일 때만
--   - 기간이 끝나거나 예약이 취소되면 읽기 전용 (대화 기록은 남김)
--   - 텍스트만 (최대 500자)
--   - 전화번호·이메일·링크·메신저 ID(카톡, 텔레그램, 인스타 등)로 보이면 전송 거부
--
-- 보안: 메시지·대화방은 직접 insert/update 불가 (조회 정책만 있음)
--       아래 함수로만 만들고 보냄
-- 실시간: messages를 supabase_realtime에 추가 (조회 정책이 그대로 적용됨)
--
-- 실행: Supabase 대시보드 → SQL Editor → 전체 붙여넣기 → Run (여러 번 실행해도 안전)
-- =====================================================================


-- 1) 조회 속도용 인덱스
create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at);
create index if not exists conversations_buyer_idx on public.conversations (buyer_id);
create index if not exists conversations_seller_idx on public.conversations (seller_id);


-- 2) 연락처처럼 보이는지 (true면 전송 거부)
create or replace function public.chat_contains_contact(p_text text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select
    -- 휴대폰 번호 01X + 7~8자리 (사이에 공백·하이픈·점 허용)
    p_text ~ '0[[:space:].\-]*1[[:space:].\-]*[016789]([[:space:].\-]*[0-9]){7,8}'
    -- 붙여 쓴 숫자 10자리 이상 (지역번호 전화 등)
    or p_text ~ '[0-9]{10,}'
    -- 한글로 쓴 번호 (공일공, 영일공 …)
    or p_text ~ '(공|영)[[:space:]]*(일|하나)[[:space:]]*(공|영|육|칠|팔|구)'
    -- 이메일
    or p_text ~* '[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}'
    -- 링크
    or p_text ~* '(https?://|www\.|open\.kakao|\.com/|\.kr/|\.me/)'
    -- 메신저·SNS 이름
    or p_text ~* '(카톡|카카오\s*톡|카카오\s*아이디|카카오\s*id|kakao|katalk|오픈\s*채팅|오픈\s*톡|텔레그램|telegram|인스타|instagram|insta|라인\s*아이디|line\s*id|위챗|wechat|디엠|dm\s*주|페메|페이스북\s*메시지)';
$$;


-- 3) 대화 가능 여부 (예약 기준)
create or replace function public.chat_can_send(p_status text, p_end_at timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_status in ('CONFIRMED', 'COMPLETED')
     and now() <= p_end_at + interval '24 hours';
$$;


-- 4) 대화방 열기 (없으면 만듦). 구매자·판매자 공통
--    대화를 보낼 수 없는 예약(승인 대기·취소)은 기존 방이 있을 때만 읽기 전용으로 열림
create or replace function public.open_conversation(p_reservation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_res record;
  v_is_buyer boolean;
  v_conv_id uuid;
  v_can_send boolean;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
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
$$;


-- 5) 메시지 보내기
create or replace function public.send_message(p_conversation_id uuid, p_content text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_conv record;
  v_text text := trim(coalesce(p_content, ''));
  v_msg record;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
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
$$;


-- 6) 읽음 처리 (상대가 보낸 메시지)
create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_n integer;
begin
  if v_uid is null then
    return 0;
  end if;

  update public.messages m
     set is_read = true, read_at = now()
   where m.conversation_id = p_conversation_id
     and m.sender_id <> v_uid
     and m.is_read = false
     and exists (
       select 1 from public.conversations c
       join public.seller_profiles sp on sp.seller_id = c.seller_id
       where c.conversation_id = p_conversation_id
         and (c.buyer_id = v_uid or sp.user_id = v_uid));
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;


-- 7) 내 대화 목록 (p_role: 'BUYER' 또는 'SELLER')
create or replace function public.get_my_conversations(p_role text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return '[]'::jsonb;
  end if;

  return coalesce((
    select jsonb_agg(row_to_json(x)::jsonb order by x.sort_at desc)
    from (
      select c.conversation_id,
             c.reservation_id,
             case when p_role = 'BUYER' then sp.display_name else coalesce(u.nickname, '구매자') end as counterpart_name,
             r.product_name,
             r.start_at,
             r.end_at,
             r.reservation_status::text as reservation_status,
             public.chat_can_send(r.reservation_status::text, r.end_at) as can_send,
             lm.content as last_message,
             lm.created_at as last_message_at,
             lm.sender_id = v_uid as last_message_mine,
             (select count(*) from public.messages m
               where m.conversation_id = c.conversation_id
                 and m.sender_id <> v_uid and m.is_read = false) as unread_count,
             coalesce(lm.created_at, c.created_at) as sort_at
      from public.conversations c
      join public.reservations r on r.reservation_id = c.reservation_id
      join public.seller_profiles sp on sp.seller_id = c.seller_id
      left join public.users u on u.user_id = c.buyer_id
      left join lateral (
        select m.content, m.created_at, m.sender_id
        from public.messages m
        where m.conversation_id = c.conversation_id
        order by m.created_at desc
        limit 1
      ) lm on true
      where (p_role = 'BUYER' and c.buyer_id = v_uid)
         or (p_role = 'SELLER' and sp.user_id = v_uid)
    ) x
  ), '[]'::jsonb);
end;
$$;


-- 8) 권한
revoke all on function public.chat_contains_contact(text) from public;
revoke all on function public.chat_can_send(text, timestamptz) from public;
revoke all on function public.open_conversation(uuid) from public, anon;
revoke all on function public.send_message(uuid, text) from public, anon;
revoke all on function public.mark_conversation_read(uuid) from public, anon;
revoke all on function public.get_my_conversations(text) from public, anon;
grant execute on function public.chat_contains_contact(text) to authenticated;
grant execute on function public.chat_can_send(text, timestamptz) to authenticated;
grant execute on function public.open_conversation(uuid) to authenticated;
grant execute on function public.send_message(uuid, text) to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.get_my_conversations(text) to authenticated;


-- 9) 실시간: 새 메시지·읽음 표시를 바로 받기 (이미 추가돼 있으면 건너뜀)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;


-- 10) API 함수 목록 새로고침
notify pgrst, 'reload schema';
