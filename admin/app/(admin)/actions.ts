"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { rpcErrorMessage, type ActionState } from "@/lib/errors";
import { REPORT_STATUSES } from "@/lib/labels";

// 모든 쓰기는 SECURITY DEFINER RPC 로만 한다. RPC 내부에서 is_active_admin() 을 다시 검사한다.

function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function reviewApplication(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const applicationId = str(formData, "application_id");
  const decision = str(formData, "decision");
  const reason = str(formData, "rejection_reason").trim();

  if (!UUID_RE.test(applicationId) || (decision !== "approve" && decision !== "reject")) {
    return { ok: false, message: "요청 값이 올바르지 않습니다." };
  }
  if (decision === "reject" && !reason) {
    return { ok: false, message: "거절 사유를 입력해 주세요." };
  }

  const { error } = await supabase.rpc("admin_review_seller_application", {
    p_application_id: applicationId,
    p_approve: decision === "approve",
    p_rejection_reason: decision === "reject" ? reason : null,
  });
  if (error) return { ok: false, message: rpcErrorMessage(error) };

  revalidatePath("/applications");
  revalidatePath("/");
  return { ok: true, message: decision === "approve" ? "승인했습니다." : "거절했습니다." };
}

export async function updateReport(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const reportId = str(formData, "report_id");
  const status = str(formData, "report_status");
  const memo = str(formData, "admin_memo");

  if (!UUID_RE.test(reportId) || !(REPORT_STATUSES as readonly string[]).includes(status)) {
    return { ok: false, message: "요청 값이 올바르지 않습니다." };
  }

  const { error } = await supabase.rpc("admin_update_report", {
    p_report_id: reportId,
    p_status: status,
    p_admin_memo: memo,
  });
  if (error) return { ok: false, message: rpcErrorMessage(error) };

  revalidatePath("/reports");
  revalidatePath("/");
  return { ok: true, message: "저장했습니다." };
}

export async function answerInquiry(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const inquiryId = str(formData, "inquiry_id");
  const answer = str(formData, "answer_content").trim();

  if (!UUID_RE.test(inquiryId)) return { ok: false, message: "요청 값이 올바르지 않습니다." };
  if (!answer) return { ok: false, message: "답변 내용을 입력해 주세요." };

  const { error } = await supabase.rpc("admin_answer_inquiry", {
    p_inquiry_id: inquiryId,
    p_answer: answer,
  });
  if (error) return { ok: false, message: rpcErrorMessage(error) };

  revalidatePath("/inquiries");
  revalidatePath("/");
  return { ok: true, message: "답변을 저장했습니다." };
}

export async function setAccountStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireAdmin();
  const userId = str(formData, "user_id");
  const status = str(formData, "account_status");

  if (!UUID_RE.test(userId) || (status !== "ACTIVE" && status !== "SUSPENDED")) {
    return { ok: false, message: "요청 값이 올바르지 않습니다." };
  }

  const { error } = await supabase.rpc("admin_set_user_account_status", {
    p_user_id: userId,
    p_status: status,
  });
  if (error) return { ok: false, message: rpcErrorMessage(error) };

  revalidatePath("/members");
  return { ok: true, message: status === "SUSPENDED" ? "정지했습니다." : "정지를 해제했습니다." };
}
