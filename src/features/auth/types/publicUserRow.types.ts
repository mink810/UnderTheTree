/**
 * 앱이 public.users에 직접 upsert하는 컬럼.
 * role / account_status는 보내지 않는다 — DB 기본값(BUYER / ACTIVE)과
 * 보호 트리거(guard_users_protected_columns)가 정한다.
 */
export type PublicUserProfileUpsert = {
  user_id: string;
  login_id: string;
  nickname: string;
  email: string;
  phone_number: string | null;
  birth_date: string;
  marketing_opt_in: boolean;
};
