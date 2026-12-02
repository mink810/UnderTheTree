/**
 * 연락처처럼 보이는지 — 서버 chat_contains_contact()와 같은 규칙.
 * 앱에서는 미리 안내만 하고, 최종 판단은 서버가 함.
 */
const PATTERNS: RegExp[] = [
  // 휴대폰 번호 01X + 7~8자리 (사이에 공백·하이픈·점 허용)
  /0[\s.-]*1[\s.-]*[016789]([\s.-]*[0-9]){7,8}/,
  // 붙여 쓴 숫자 10자리 이상
  /[0-9]{10,}/,
  // 한글로 쓴 번호
  /(공|영)\s*(일|하나)\s*(공|영|육|칠|팔|구)/,
  // 이메일
  /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i,
  // 링크
  /(https?:\/\/|www\.|open\.kakao|\.com\/|\.kr\/|\.me\/)/i,
  // 메신저·SNS
  /(카톡|카카오\s*톡|카카오\s*아이디|카카오\s*id|kakao|katalk|오픈\s*채팅|오픈\s*톡|텔레그램|telegram|인스타|instagram|insta|라인\s*아이디|line\s*id|위챗|wechat|디엠|dm\s*주|페메|페이스북\s*메시지)/i,
];

export function containsContactInfo(text: string): boolean {
  return PATTERNS.some((p) => p.test(text));
}

export const CONTACT_BLOCKED_MESSAGE =
  '안전한 만남을 위해 전화번호·메신저 ID·링크 등 연락처는 보낼 수 없어요.';

export const MESSAGE_MAX_LENGTH = 500;
