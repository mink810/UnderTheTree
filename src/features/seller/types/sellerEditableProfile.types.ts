export interface SellerEditableProfile {
  /** 표시 순서대로. 저장 전에는 로컬 URI(file:, blob:, data:)가 섞여 있을 수 있음 */
  photos: string[];
  mainPhotoUri: string | null;
  name: string;
  /** 생년월일로 계산 — 수정 불가 */
  age: string;
  region: string;
  heightCm: string;
  favoriteThings: string;
  mbti: string | null;
  introduction: string;
  /** 활동명을 다시 바꿀 수 있는 날짜(YYYY-MM-DD). null이면 지금 변경 가능 */
  nameChangeAvailableAt: string | null;
}

export type SellerProfileEditFieldErrors = Partial<
  Record<
    | 'photos'
    | 'mainPhotoUri'
    | 'name'
    | 'region'
    | 'heightCm'
    | 'favoriteThings'
    | 'introduction'
    | 'global',
    string
  >
>;
