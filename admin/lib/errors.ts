// RPC 가 raise 하는 오류 코드(마이그레이션 20261228000000_admin_web_stage1.sql) → 한국어 문구.
const MESSAGES: Record<string, string> = {
  ADMIN_FORBIDDEN: "관리자 권한이 없습니다.",
  INVALID_ARGUMENT: "요청 값이 올바르지 않습니다.",
  INVALID_STATUS: "허용되지 않는 상태값입니다.",
  APPLICATION_NOT_FOUND: "신청을 찾을 수 없습니다.",
  APPLICATION_NOT_PENDING: "대기 중인 신청만 심사할 수 있습니다. 새로고침해 주세요.",
  SELLER_PROFILE_NOT_FOUND: "신청자의 크리에이터 프로필이 없어 승인할 수 없습니다.",
  USER_NOT_ACTIVE: "정상 상태가 아닌 회원의 신청은 승인할 수 없습니다.",
  REJECTION_REASON_REQUIRED: "거절 사유를 입력해 주세요.",
  REJECTION_REASON_TOO_LONG: "거절 사유는 1000자 이하로 입력해 주세요.",
  REPORT_NOT_FOUND: "신고를 찾을 수 없습니다.",
  ADMIN_MEMO_TOO_LONG: "관리자 메모는 2000자 이하로 입력해 주세요.",
  INQUIRY_NOT_FOUND: "문의를 찾을 수 없습니다.",
  INQUIRY_CLOSED: "종료된 문의에는 답변할 수 없습니다.",
  ANSWER_REQUIRED: "답변 내용을 입력해 주세요.",
  ANSWER_TOO_LONG: "답변은 5000자 이하로 입력해 주세요.",
  USER_NOT_FOUND: "회원을 찾을 수 없습니다.",
  USER_WITHDRAWN: "탈퇴한 회원은 변경할 수 없습니다.",
  STATUS_UNCHANGED: "이미 해당 상태입니다. 새로고침해 주세요.",
  CANNOT_CHANGE_SELF: "본인 계정은 변경할 수 없습니다.",
  TARGET_IS_ADMIN: "활성 관리자 계정은 정지할 수 없습니다.",
};

export function rpcErrorMessage(error: { message?: string } | null | undefined): string {
  const code = (error?.message ?? "").trim();
  return MESSAGES[code] ?? "처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.";
}

export type ActionState = { ok: boolean; message: string } | null;
