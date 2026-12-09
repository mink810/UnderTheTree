const EMAIL_RE =
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizePhone(input: string): string {
  return input.replace(/\D/g, '');
}

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

export function isValidPhoneDigits(phone: string): boolean {
  const digits = normalizePhone(phone);
  return /^01[016789]\d{7,8}$/.test(digits);
}

/** 8자 이상, 영문·숫자 포함 */
export function isValidPassword(password: string): boolean {
  if (password.length < 8) {
    return false;
  }
  return /[A-Za-z]/.test(password) && /\d/.test(password);
}

export function passwordPolicyMessage(): string {
  return '비밀번호는 8자 이상, 영문과 숫자를 포함해야 해요.';
}

export function isValidNickname(nickname: string): boolean {
  const value = nickname.trim();
  return value.length >= 2 && value.length <= 30;
}

const BIRTH_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** YYYY-MM-DD, 유효한 달력 날짜 */
export function isValidBirthDate(value: string): boolean {
  const trimmed = value.trim();
  if (!BIRTH_DATE_RE.test(trimmed)) {
    return false;
  }
  const [y, m, d] = trimmed.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return (
    date.getFullYear() === y &&
    date.getMonth() === m - 1 &&
    date.getDate() === d
  );
}

/** 가입 가능 최소 나이 (만 나이). 서버 가입 트리거도 같은 기준으로 막는다. */
export const SIGNUP_MIN_AGE = 19;
export const UNDER_AGE_MESSAGE = '만 19세 이상만 가입할 수 있어요.';

/** 생년월일(YYYY-MM-DD) 기준 오늘 만 나이 */
export function ageFromBirthDate(value: string, now = new Date()): number {
  const [y, m, d] = value.trim().split('-').map(Number);
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) {
    age -= 1;
  }
  return age;
}

export function isOldEnoughToSignUp(value: string, now = new Date()): boolean {
  return ageFromBirthDate(value, now) >= SIGNUP_MIN_AGE;
}

export type SignUpFormValidationInput = {
  loginId: string;
  nickname: string;
  password: string;
  passwordConfirm: string;
  email: string;
  phone: string;
  birthDate: string;
  loginIdVerified: boolean;
  verifiedLoginId: string;
  nicknameVerified: boolean;
  verifiedNickname: string;
  phoneVerified: boolean;
  verifiedPhone: string;
  serviceTerms: boolean;
  privacyPolicy: boolean;
};

/** 가입 버튼 탭 시 필드별 안내 (서버 signUp과 동일한 순서·문구) */
export function validateSignUpForm(
  input: SignUpFormValidationInput
): { ok: true } | { ok: false; message: string } {
  const loginId = input.loginId.trim();
  const nickname = input.nickname.trim();
  const email = input.email.trim();
  const phone = normalizePhone(input.phone);
  const birthDate = input.birthDate.trim();

  if (!loginId) {
    return { ok: false, message: '아이디를 입력해 주세요.' };
  }
  if (loginId.length < 4) {
    return { ok: false, message: '아이디는 4자 이상 입력해 주세요.' };
  }
  if (!input.loginIdVerified || input.verifiedLoginId !== loginId) {
    return { ok: false, message: '아이디 중복 확인을 해 주세요.' };
  }

  if (!nickname) {
    return { ok: false, message: '닉네임을 입력해 주세요.' };
  }
  if (!isValidNickname(nickname)) {
    return { ok: false, message: '닉네임은 2~30자로 입력해 주세요.' };
  }
  if (!input.nicknameVerified || input.verifiedNickname !== nickname) {
    return { ok: false, message: '닉네임 중복 확인을 해 주세요.' };
  }

  if (!input.password) {
    return { ok: false, message: '비밀번호를 입력해 주세요.' };
  }
  if (!isValidPassword(input.password)) {
    return { ok: false, message: passwordPolicyMessage() };
  }
  if (!input.passwordConfirm) {
    return { ok: false, message: '비밀번호 확인을 입력해 주세요.' };
  }
  if (input.password !== input.passwordConfirm) {
    return { ok: false, message: '비밀번호가 일치하지 않아요.' };
  }

  if (!email) {
    return { ok: false, message: '이메일을 입력해 주세요.' };
  }
  if (!isValidEmail(email)) {
    return { ok: false, message: '이메일 형식을 확인해 주세요.' };
  }

  if (!birthDate || !isValidBirthDate(birthDate)) {
    return { ok: false, message: '생년월일을 모두 선택해 주세요.' };
  }
  if (!isOldEnoughToSignUp(birthDate)) {
    return { ok: false, message: UNDER_AGE_MESSAGE };
  }

  if (!input.phone.trim()) {
    return { ok: false, message: '휴대폰 번호를 입력해 주세요.' };
  }
  if (!isValidPhoneDigits(phone)) {
    return { ok: false, message: '올바른 휴대폰 번호를 입력해 주세요.' };
  }
  if (
    !input.phoneVerified ||
    input.verifiedPhone.replace(/\D/g, '') !== phone
  ) {
    return { ok: false, message: '휴대폰 번호 인증을 완료해 주세요.' };
  }

  if (!input.serviceTerms || !input.privacyPolicy) {
    return { ok: false, message: '필수 약관에 동의해 주세요.' };
  }

  return { ok: true };
}
