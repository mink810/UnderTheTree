"use client";

import { useActionState } from "react";
import { signIn, type LoginState } from "@/app/auth-actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, null);
  return (
    <form action={action}>
      <label>
        이메일
        <input type="email" name="email" autoComplete="username" required />
      </label>
      <label>
        비밀번호
        <input type="password" name="password" autoComplete="current-password" required />
      </label>
      <button type="submit" className="primary" disabled={pending}>
        {pending ? "로그인 중…" : "로그인"}
      </button>
      {state?.error && <p className="error-text" role="alert">{state.error}</p>}
    </form>
  );
}
