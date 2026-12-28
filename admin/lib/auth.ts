import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AdminRole = "SUPER_ADMIN" | "ADMIN" | "CS";

export type AdminContext = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  email: string | null;
  adminId: string;
  adminRole: AdminRole;
};

/**
 * 관리자 화면 진입 검사.
 * - 미로그인 → /login
 * - 로그인했지만 admin_users 에 활성(is_active=true) 등록이 없으면 → /forbidden
 * admin_users 는 RLS 로 본인 행만(또는 관리자면 전체) 조회된다.
 * 실제 권한 경계는 DB(RLS + RPC 내부 is_active_admin 검사)이고, 이 검사는 화면 차단용이다.
 */
export async function requireAdmin(): Promise<AdminContext> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: admin, error } = await supabase
    .from("admin_users")
    .select("admin_id, admin_role, is_active")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !admin || admin.is_active !== true) redirect("/forbidden");

  return {
    supabase,
    userId: user.id,
    email: user.email ?? null,
    adminId: admin.admin_id as string,
    adminRole: admin.admin_role as AdminRole,
  };
}
