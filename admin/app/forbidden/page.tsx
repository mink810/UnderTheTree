import { redirect } from "next/navigation";
import { signOut } from "@/app/auth-actions";
import { createClient } from "@/lib/supabase/server";

export default async function ForbiddenPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <div className="center">
      <h1>접근 권한이 없습니다</h1>
      <p>
        <strong>{user.email ?? "현재 계정"}</strong> 계정은 관리자로 등록되어 있지 않거나 비활성 상태입니다.
      </p>
      <p className="muted">관리자 등록이 필요하면 운영 책임자에게 문의하세요.</p>
      <form action={signOut}>
        <button type="submit">로그아웃</button>
      </form>
    </div>
  );
}
