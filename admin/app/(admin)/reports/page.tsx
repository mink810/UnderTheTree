import { ActionForm } from "@/components/action-form";
import { StatusFilter } from "@/components/status-filter";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { REPORT_STATUSES, labelOf, parseStatus, reportStatusLabel, reportTargetTypeLabel } from "@/lib/labels";
import { fetchUserBriefs } from "@/lib/users";
import { updateReport } from "../actions";

const LIMIT = 100;
const FILTERS = ["OPEN", ...REPORT_STATUSES] as const;
const FILTER_LABELS: Record<string, string> = { OPEN: "미처리 (접수+처리 중)", ...reportStatusLabel };

type ReportRow = {
  report_id: string;
  reporter_id: string;
  target_user_id: string | null;
  target_type: string;
  target_id: string;
  report_reason: string;
  report_content: string | null;
  report_status: string;
  admin_memo: string | null;
  processed_at: string | null;
  created_at: string;
};

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { supabase } = await requireAdmin();
  const sp = await searchParams;
  // 기본값: 미처리. 전체는 status= (빈 값).
  const raw = Array.isArray(sp.status) ? sp.status[0] : sp.status;
  const filter = raw === undefined ? "OPEN" : parseStatus(FILTERS, raw);

  let query = supabase
    .from("reports")
    .select(
      "report_id, reporter_id, target_user_id, target_type, target_id, report_reason, report_content, report_status, admin_memo, processed_at, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(LIMIT);
  if (filter === "OPEN") query = query.in("report_status", ["PENDING", "PROCESSING"]);
  else if (filter) query = query.eq("report_status", filter);

  const { data, error } = await query;
  const rows = (data ?? []) as ReportRow[];
  const users = await fetchUserBriefs(
    supabase,
    rows.flatMap((r) => [r.reporter_id, r.target_user_id]),
  );

  return (
    <>
      <h1>신고</h1>
      <StatusFilter options={FILTERS} labels={FILTER_LABELS} current={filter} />
      {error && <p className="error-text">조회 중 오류가 발생했습니다: {error.message}</p>}
      {rows.length === 0 ? (
        <p className="empty">해당하는 신고가 없습니다.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>접수일</th>
              <th>상태</th>
              <th>신고자</th>
              <th>대상</th>
              <th>사유 / 내용</th>
              <th>처리</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const reporter = users.get(r.reporter_id);
              const target = r.target_user_id ? users.get(r.target_user_id) : undefined;
              return (
                <tr key={r.report_id}>
                  <td className="nowrap">{formatDateTime(r.created_at)}</td>
                  <td>
                    <span className="badge">{labelOf(reportStatusLabel, r.report_status)}</span>
                    {r.processed_at && (
                      <div className="muted nowrap">완료 {formatDateTime(r.processed_at)}</div>
                    )}
                  </td>
                  <td>{reporter?.nickname ?? <span className="muted">(알 수 없음)</span>}</td>
                  <td>
                    <span className="badge">{labelOf(reportTargetTypeLabel, r.target_type)}</span>{" "}
                    {r.target_user_id ? (
                      (target?.nickname ?? <span className="muted">(알 수 없음)</span>)
                    ) : (
                      <span className="muted">대상 회원 없음</span>
                    )}
                    <div className="muted" style={{ fontSize: 11 }}>
                      ID {r.target_id}
                    </div>
                  </td>
                  <td className="pre">
                    <strong>{r.report_reason}</strong>
                    {r.report_content && <div>{r.report_content}</div>}
                  </td>
                  <td style={{ minWidth: 260 }}>
                    <ActionForm action={updateReport}>
                      <input type="hidden" name="report_id" value={r.report_id} />
                      <select name="report_status" defaultValue={r.report_status}>
                        {REPORT_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {reportStatusLabel[s]}
                          </option>
                        ))}
                      </select>
                      <textarea
                        name="admin_memo"
                        rows={2}
                        maxLength={2000}
                        defaultValue={r.admin_memo ?? ""}
                        placeholder="관리자 메모 (내부용)"
                      />
                      <button type="submit">저장</button>
                    </ActionForm>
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
