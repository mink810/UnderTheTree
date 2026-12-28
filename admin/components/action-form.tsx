"use client";

import { useActionState, type ReactNode } from "react";
import type { ActionState } from "@/lib/errors";

type Props = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  children: ReactNode;
  /** 제출 전에 확인 창을 띄울 문구 */
  confirmMessage?: string;
  className?: string;
};

/** 서버 액션 결과(성공/오류 문구)를 폼 아래에 보여주는 폼. */
export function ActionForm({ action, children, confirmMessage, className }: Props) {
  const [state, formAction, pending] = useActionState(action, null);

  return (
    <form
      action={formAction}
      className={className ?? "action-form"}
      onSubmit={(e) => {
        if (confirmMessage && !window.confirm(confirmMessage)) e.preventDefault();
      }}
    >
      <fieldset disabled={pending}>{children}</fieldset>
      {pending && <p className="form-msg">처리 중…</p>}
      {!pending && state && (
        <p className={state.ok ? "form-msg ok" : "form-msg error"} role="status">
          {state.message}
        </p>
      )}
    </form>
  );
}
