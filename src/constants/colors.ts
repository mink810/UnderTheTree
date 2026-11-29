/**
 * 전역 컬러 팔레트 (Design Tokens)
 * 
 * 나중에 메인 테마 색상이 확정되면 primary 값 등을 여기서 변경하면
 * 앱 전체 화면에 즉시 일괄 적용됩니다.
 */
export const COLORS = {
  // 메인 포인트 컬러 (라벤더 + 피치)
  primary: '#C4B5FD',
  primaryDark: '#A78BFA',
  primaryLight: '#EDE9FE',
  primaryLighter: '#F5F3FF',

  // 서브 포인트 (피치)
  secondary: '#FDBA74',
  secondarySoft: '#FED7AA',

  // 배경 및 카드(Surface)
  background: '#FAF5FF',
  surface: '#FFFFFF',
  surfaceMuted: '#F5F3FF',
  surfaceAlt: '#FEF3E2',
  surfaceGray: '#F3F0F7',

  // 텍스트 컬러
  text: '#1F2937',
  textSecondary: '#6B7280',
  textMuted: '#9CA3AF',
  textSubtle: '#A1A1AA',
  textPlaceholder: '#D1D5DB',

  // 테두리 및 구분선
  border: '#E9D5FF',
  borderLight: '#F3E8FF',
  borderDark: '#DDD6FE',

  // 상태 및 포인트
  white: '#FFFFFF',
  black: '#000000',
  success: '#46956B',
  successBg: '#EFF8F2',
  star: '#F59E0B',
  badgeDark: '#777777',
} as const;

export type ColorKey = keyof typeof COLORS;
export default COLORS;