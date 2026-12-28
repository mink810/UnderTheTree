import { ActionForm } from "@/components/action-form";
import { requireAdmin } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { accountStatusLabel, labelOf, userRoleLabel } from "@/lib/labels";
import { setAccountStatus } from "../actions";

const LIMIT = 50;

// 전화번호·생년월일은 조회하지 않는다.
type MemberRow = {
  user_id: string;
  nickname: string;
  email: string | null;
  role: string;
  account_status: string;
  created_at: string;
};

/**
 * PostgREST or() 필터 문법을 깨는 문자(쉼표·괄호·따옴표 등)를 제거한다.
 * %, * 도 제거한다. _ 는 ilike 한 글자 와일드카드로 해석되지만 결과가 넓어질 뿐이라 둔다.
 */
function sanitizeSearch(q: string): string {
  return q
    .replace(/[,()"'\\:*%]/g, " ")
    .trim()
    .slice(0, 50);
}

export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { supabase, userId: selfId } = await requireAdmin();
  const sp = await searchParams;
  const rawQ = (Array.isArray(sp.q) ? sp.q[0] : sp.q) ?? "";
  const q = sanitizeSearch(rawQ);

  let query = supabase
    .from("users")
    .select("user_id, nickname, email, role, account_status, created_at")
    .order("created_at", { ascending: false })
    .limit(LIMIT);
  if (q) query = query.or(`nickname.ilike.*${q}*,email.ilike.*${q}*`);

  const [{ data, error }, adminsRes] = await Promise.all([
    query,
    supabase.from("admin_users").select("user_id").eq("is_active", true),
  ]);
  const rows = (data ?? []) as MemberRow[];
  const adminIds = new Set(((adminsRes.data ?? []) as { user_id: string }[]).map((a) => a.user_id));

  return (
    <>
      <h1>회원</h1>
      <form method="get" className="filter">
        <input type="search" name="q" defaultValue={rawQ} placeholder="닉네임 또는 이메일" maxLength={50} />
        <button type="submit">검색</button>
      </form>
      {error && <p className="error-text">조회 중 오류가 발생했습니다: {error.message}</p>}
      {rows.length === 0 ? (
        <p className="empty">해당하는 회원이 없습니다.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>닉네임</th>
              <th>이메일</th>
              <th>구분</th>
              <th>계정 상태</th>
              <th>가입일</th>
              <th>관리</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => {
              const isAdmin = adminIds.has(m.user_id);
              const locked = m.user_id === selfId || isAdmin || m.account_status === "WITHDRAWN";
              const next = m.account_status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED";
              return (
                <tr key={m.user_id}>
                  <td>
                    {m.nickname}
                    {isAdmin && <span className="badge" style={{ marginLeft: 4 }}>관리자</span>}
                  </td>
                  <td>{m.email ?? <span className="muted">-</span>}</td>
                  <td className="nowrap">{labelOf(userRoleLabel, m.role)}</td>
                  <td>
                    <span className="badge">{labelOf(accountStatusLabel, m.account_status)}</span>
                  </td>
                  <td className="nowrap">{formatDate(m.created_at)}</td>
                  <td>
                    {locked ? (
                      <span className="muted">-</span>
                    ) : (
                      <ActionForm
                        action={setAccountStatus}
                        className="action-form inline"
                        confirmMessage={
                          next === "SUSPENDED"
                            ? `${m.nickname} 님의 계정을 정지할까요?`
                            : `${m.nickname} 님의 정지를 해제할까요?`
                        }
                      >
                        <input type="hidden" name="user_id" value={m.user_id} />
                        <input type="hidden" name="account_status" value={next} />
                        <button type="submit" className={next === "SUSPENDED" ? "danger" : ""}>
                          {next === "SUSPENDED" ? "정지" : "정지 해제"}
                        </button>
                      </ActionForm>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {rows.length === LIMIT && (
        <p className="muted">최근 가입순 {LIMIT}명까지만 표시합니다. 검색어로 좁혀 주세요.</p>
      )}
    </>
  );
}
