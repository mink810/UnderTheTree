import "server-only";
import type { AdminContext } from "@/lib/auth";

export type UserBrief = { user_id: string; nickname: string; email: string | null };

/**
 * user_id 목록으로 닉네임/이메일만 조회한다(전화번호·생년월일은 조회하지 않는다).
 * users 관리자 select 정책(users_select_admin)에 의존.
 */
export async function fetchUserBriefs(
  supabase: AdminContext["supabase"],
  ids: (string | null | undefined)[],
): Promise<Map<string, UserBrief>> {
  const unique = [...new Set(ids.filter((v): v is string => !!v))];
  const map = new Map<string, UserBrief>();
  if (unique.length === 0) return map;

  const { data, error } = await supabase
    .from("users")
    .select("user_id, nickname, email")
    .in("user_id", unique);
  if (error) throw new Error(`회원 정보 조회 실패: ${error.message}`);
  for (const row of (data ?? []) as UserBrief[]) map.set(row.user_id, row);
  return map;
}
