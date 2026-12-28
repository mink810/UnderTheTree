import Link from "next/link";
import { signOut } from "@/app/auth-actions";
import { requireAdmin } from "@/lib/auth";

const ROLE_LABEL: Record<string, string> = { SUPER_ADMIN: "최고 관리자", ADMIN: "관리자", CS: "CS" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">언더더트리 관리자</div>
        <nav>
          <Link href="/">대시보드</Link>
          <Link href="/applications">크리에이터 신청</Link>
          <Link href="/reports">신고</Link>
          <Link href="/inquiries">문의</Link>
          <Link href="/members">회원</Link>
        </nav>
        <div className="who">
          {admin.email ?? "-"}
          <br />
          {ROLE_LABEL[admin.adminRole] ?? admin.adminRole}
        </div>
        <form action={signOut} style={{ marginTop: 8 }}>
          <button type="submit">로그아웃</button>
        </form>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
