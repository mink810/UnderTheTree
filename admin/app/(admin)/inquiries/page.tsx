import { ActionForm } from "@/components/action-form";
import { StatusFilter } from "@/components/status-filter";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { INQUIRY_STATUSES, inquiryCategoryLabel, inquiryStatusLabel, labelOf, parseStatus } from "@/lib/labels";
import { fetchUserBriefs } from "@/lib/users";
import { answerInquiry } from "../actions";

const LIMIT = 100;
const FILTERS = ["OPEN", ...INQUIRY_STATUSES] as const;
const FILTER_LABELS: Record<string, string> = { OPEN: "미답변 (접수+확인 중)", ...inquiryStatusLabel };

type InquiryRow = {
  inquiry_id: string;
  user_id: string;
  inquiry_category: string;
  title: string;
  content: string;
  inquiry_status: string;
  answer_content: string | null;
  answered_at: string | null;
  created_at: string;
};

export default async function InquiriesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { supabase } = await requireAdmin();
  const sp = await searchParams;
  const raw = Array.isArray(sp.status) ? sp.status[0] : sp.status;
  const filter = raw === undefined ? "OPEN" : parseStatus(FILTERS, raw);

  let query = supabase
    .from("inquiries")
    .select(
      "inquiry_id, user_id, inquiry_category, title, content, inquiry_status, answer_content, answered_at, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(LIMIT);
  if (filter === "OPEN") query = query.in("inquiry_status", ["PENDING", "PROCESSING"]);
  else if (filter) query = query.eq("inquiry_status", filter);

  const { data, error } = await query;
  const rows = (data ?? []) as InquiryRow[];
  const users = await fetchUserBriefs(supabase, rows.map((r) => r.user_id));

  return (
    <>
      <h1>문의</h1>
      <StatusFilter options={FILTERS} labels={FILTER_LABELS} current={filter} />
      {error && <p className="error-text">조회 중 오류가 발생했습니다: {error.message}</p>}
      {rows.length === 0 ? (
        <p className="empty">해당하는 문의가 없습니다.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>접수일</th>
              <th>상태</th>
              <th>카테고리</th>
              <th>작성자</th>
              <th>제목 / 내용</th>
              <th>답변</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const u = users.get(r.user_id);
              return (
                <tr key={r.inquiry_id}>
                  <td className="nowrap">{formatDateTime(r.created_at)}</td>
                  <td>
                    <span className="badge">{labelOf(inquiryStatusLabel, r.inquiry_status)}</span>
                    {r.answered_at && <div className="muted nowrap">답변 {formatDateTime(r.answered_at)}</div>}
                  </td>
                  <td className="nowrap">{labelOf(inquiryCategoryLabel, r.inquiry_category)}</td>
                  <td>
                    {u?.nickname ?? <span className="muted">(알 수 없음)</span>}
                    <br />
                    <span className="muted">{u?.email ?? "-"}</span>
                  </td>
                  <td className="pre">
                    <strong>{r.title}</strong>
                    <div>{r.content}</div>
                  </td>
                  <td style={{ minWidth: 300 }}>
                    {r.inquiry_status === "CLOSED" ? (
                      <div className="pre">{r.answer_content ?? <span className="muted">종료된 문의</span>}</div>
                    ) : (
                      <ActionForm action={answerInquiry}>
                        <input type="hidden" name="inquiry_id" value={r.inquiry_id} />
                        <textarea
                          name="answer_content"
                          rows={4}
                          maxLength={5000}
                          required
                          defaultValue={r.answer_content ?? ""}
                          placeholder="답변 내용"
                        />
                        <button type="submit" className="primary">
                          {r.answer_content ? "답변 수정" : "답변 저장"}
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
      {rows.length === LIMIT && <p className="muted">최근 {LIMIT}건만 표시합니다.</p>}
    </>
  );
}
