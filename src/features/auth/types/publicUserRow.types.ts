export type PublicUserProfileUpsert = {
  user_id: string;
  login_id: string;
  nickname: string;
  email: string;
  phone_number: string | null;
  birth_date: string;
  marketing_opt_in: boolean;
  role: 'BUYER';
  account_status: 'ACTIVE';
};