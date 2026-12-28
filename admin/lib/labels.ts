// DB 상태값 → 화면 문구(한국어). 용어: 크리에이터 / 팬.

export const APPLICATION_STATUSES = ["PENDING", "APPROVED", "REJECTED", "CANCELED"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
export const applicationStatusLabel: Record<ApplicationStatus, string> = {
  PENDING: "대기",
  APPROVED: "승인",
  REJECTED: "거절",
  CANCELED: "취소",
};

export const REPORT_STATUSES = ["PENDING", "PROCESSING", "RESOLVED", "REJECTED"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];
export const reportStatusLabel: Record<ReportStatus, string> = {
  PENDING: "접수",
  PROCESSING: "처리 중",
  RESOLVED: "처리 완료",
  REJECTED: "반려",
};

export const REPORT_TARGET_TYPES = ["USER", "REVIEW", "PRODUCT", "MESSAGE"] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];
export const reportTargetTypeLabel: Record<ReportTargetType, string> = {
  USER: "회원",
  REVIEW: "리뷰",
  PRODUCT: "상품",
  MESSAGE: "메시지",
};

export const INQUIRY_STATUSES = ["PENDING", "PROCESSING", "ANSWERED", "CLOSED"] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];
export const inquiryStatusLabel: Record<InquiryStatus, string> = {
  PENDING: "접수",
  PROCESSING: "확인 중",
  ANSWERED: "답변 완료",
  CLOSED: "종료",
};

export const INQUIRY_CATEGORIES = ["ACCOUNT", "PAYMENT", "RESERVATION", "REFUND", "SELLER", "ETC"] as const;
export type InquiryCategory = (typeof INQUIRY_CATEGORIES)[number];
export const inquiryCategoryLabel: Record<InquiryCategory, string> = {
  ACCOUNT: "계정",
  PAYMENT: "결제",
  RESERVATION: "예약",
  REFUND: "환불",
  SELLER: "크리에이터",
  ETC: "기타",
};

export const USER_ROLES = ["BUYER", "SELLER"] as const;
export type UserRole = (typeof USER_ROLES)[number];
export const userRoleLabel: Record<UserRole, string> = {
  BUYER: "팬",
  SELLER: "크리에이터",
};

export const ACCOUNT_STATUSES = ["ACTIVE", "SUSPENDED", "WITHDRAWN"] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];
export const accountStatusLabel: Record<AccountStatus, string> = {
  ACTIVE: "정상",
  SUSPENDED: "정지",
  WITHDRAWN: "탈퇴",
};

export function labelOf<T extends string>(map: Record<T, string>, value: string | null | undefined): string {
  if (!value) return "-";
  return (map as Record<string, string>)[value] ?? value;
}

/** 쿼리스트링의 status 값을 허용 목록으로 검증. 아니면 null(전체). */
export function parseStatus<T extends string>(allowed: readonly T[], raw: string | string[] | undefined): T | null {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return v && (allowed as readonly string[]).includes(v) ? (v as T) : null;
}
