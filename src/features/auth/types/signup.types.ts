export type SignUpAgreement = {
  serviceTerms: boolean;
  privacyPolicy: boolean;
  marketing: boolean;
};

export type SignUpPayload = {
  loginId: string;
  nickname: string;
  password: string;
  passwordConfirm: string;
  email: string;
  phone: string;
  birthDate: string;
  phoneVerified: boolean;
  loginIdVerified: boolean;
  nicknameVerified: boolean;
  agreements: SignUpAgreement;
};

export type SignUpErrorCode =
  | 'EMPTY_USER_ID'
  | 'USER_ID_NOT_CHECKED'
  | 'USER_ID_TAKEN'
  | 'NICKNAME_REQUIRED'
  | 'NICKNAME_NOT_CHECKED'
  | 'NICKNAME_TAKEN'
  | 'INVALID_PASSWORD'
  | 'PASSWORD_MISMATCH'
  | 'INVALID_EMAIL'
  | 'INVALID_PHONE'
  | 'INVALID_BIRTH_DATE'
  | 'UNDER_AGE'
  | 'PHONE_NOT_VERIFIED'
  | 'PHONE_ALREADY_USED'
  | 'TERMS_REQUIRED'
  | 'EMAIL_CONFIRMATION_REQUIRED'
  | 'SERVER_ERROR';

export type SignUpResult =
  | { ok: true; userId: string; accessToken: string; expiresAt: string }
  | { ok: false; code: SignUpErrorCode; message: string };
