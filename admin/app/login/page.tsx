import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <div className="center">
      <h1>언더더트리 관리자</h1>
      <p className="muted">관리자로 등록된 계정만 이용할 수 있습니다.</p>
      <LoginForm />
    </div>
  );
}
