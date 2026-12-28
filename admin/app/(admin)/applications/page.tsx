import { ActionForm } from "@/components/action-form";
import { StatusFilter } from "@/components/status-filter";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { APPLICATION_STATUSES, applicationStatusLabel, labelOf, parseStatus } from "@/lib/labels";
import { fetchUserBriefs } from "@/lib/users";
import { reviewApplication } from "../actions";

const LIMIT = 100;

type ApplicationRow = {
  application_id: string;
  user_id: string;
  status: string;
  rejection_reason: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
  created_at: string;
};

type ProfileRow = {
  user_id: string;
  display_name: string;
  region: string;
  introduction: string | null;
  sns_links: unknown;
  approval_status: string;
};

function SnsLinks({ value }: { value: unknown }) {
  if (!value || typeof value !== "object") return <span className="muted">-</span>;
  const entries = Array.isArray(value)
    ? value.map((v, i) => [String(i + 1), v] as const)
    : Object.entries(value as Record<string, unknown>);
  const filled = entries.filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== "");
  if (filled.length === 0) return <span className="muted">-</span>;
  return (
    <ul style={{ margin: 0, paddingLeft: 16 }}>
      {filled.map(([k, v]) => (
        <li key={k}>
          {k}: {typeof v === "string" ? v : JSON.stringify(v)}
        </li>
      ))}
    </ul>
  );
}

export default async function ApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { supabase } = await requireAdmin();
  const sp = await searchParams;
  const status = parseStatus(APPLICATION_STATUSES, sp.status);

  let query = supabase
    .from("seller_applications")
    .select("application_id, user_id, status, rejection_reason, reviewed_at, reviewed_by, created_at")
    .order("created_at", { ascending: false })
    .limit(LIMIT);
  if (status) query = query.eq("status", status);

  const { data, error } = await query;
  const rows = (data ?? []) as ApplicationRow[];

  const userIds = rows.flatMap((r) => [r.user_id, r.reviewed_by]);
  const [users, profilesRes] = await Promise.all([
    fetchUserBriefs(supabase, userIds),
    rows.length
      ? supabase
          .from("seller_profiles")
          .select("user_id, display_name, region, introduction, sns_links, approval_status")
          .in("user_id", [...new Set(rows.map((r) => r.user_id))])
      : Promise.resolve({ data: [] as ProfileRow[], error: null }),
  ]);
  const profiles = new Map(((profilesRes.data ?? []) as ProfileRow[]).map((p) => [p.user_id, p]));

  return (
    <>
      <h1>크리에이터 신청</h1>
      <StatusFilter options={APPLICATION_STATUSES} labels={applicationStatusLabel} current={status} />
      {(error || profilesRes.error) && (
        <p className="error-text">조회 중 오류가 발생했습니다: {(error ?? profilesRes.error)?.message}</p>
      )}
      {rows.length === 0 ? (
        <p className="empty">해당하는 신청이 없습니다.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>신청일</th>
              <th>상태</th>
              <th>신청자</th>
              <th>활동명 / 지역</th>
              <th>소개</th>
              <th>SNS</th>
              <th>심사</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const u = users.get(r.user_id);
              const p = profiles.get(r.user_id);
              const reviewer = r.reviewed_by ? users.get(r.reviewed_by) : undefined;
              return (
                <tr key={r.application_id}>
                  <td className="nowrap">{formatDateTime(r.created_at)}</td>
                  <td>
                    <span className="badge">{labelOf(applicationStatusLabel, r.status)}</span>
                  </td>
                  <td>
                    {u?.nickname ?? <span className="muted">(알 수 없음)</span>}
                    <br />
                    <span className="muted">{u?.email ?? "-"}</span>
                  </td>
                  <td>
                    {p ? (
                      <>
                        {p.display_name}
                        <br />
                        <span className="muted">{p.region}</span>
                      </>
                    ) : (
                      <span className="muted">프로필 없음</span>
                    )}
                  </td>
                  <td className="pre">{p?.introduction || <span className="muted">-</span>}</td>
                  <td>
                    <SnsLinks value={p?.sns_links} />
                  </td>
                  <td style={{ minWidth: 240 }}>
                    {r.status === "PENDING" ? (
                      <>
                        <ActionForm
                          action={reviewApplication}
                          confirmMessage={`${p?.display_name ?? u?.nickname ?? "이 신청자"} 님을 크리에이터로 승인할까요?`}
                        >
                          <input type="hidden" name="application_id" value={r.application_id} />
                          <input type="hidden" name="decision" value="approve" />
                          <button type="submit" className="primary">
                            승인
                          </button>
                        </ActionForm>
                        <ActionForm action={reviewApplication} confirmMessage="이 신청을 거절할까요?">
                          <input type="hidden" name="application_id" value={r.application_id} />
                          <input type="hidden" name="decision" value="reject" />
                          <textarea
                            name="rejection_reason"
                            rows={2}
                            maxLength={1000}
                            required
                            placeholder="거절 사유 (필수, 신청자에게 전달될 수 있음)"
                          />
                          <button type="submit" className="danger">
                            거절
                          </button>
                        </ActionForm>
                      </>
                    ) : (
                      <div className="muted">
                        {formatDateTime(r.reviewed_at)}
                        {reviewer && <> · {reviewer.nickname}</>}
                        {r.rejection_reason && <div className="pre">사유: {r.rejection_reason}</div>}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {rows.length === LIMIT && <p className="muted">최근 {LIMIT}건만 표시합니다.</p>}
    </>
  );
}
