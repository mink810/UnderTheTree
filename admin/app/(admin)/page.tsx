import Link from "next/link";
import { requireAdmin } from "@/lib/auth";

async function countRows(
  supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"],
  table: string,
  column: string,
  values: string[],
): Promise<number | null> {
  const { count, error } = await supabase
    .from(table)
    .select("*", { count: "exact", head: true })
    .in(column, values);
  return error ? null : (count ?? 0);
}

export default async function DashboardPage() {
  const { supabase } = await requireAdmin();

  const [applications, reports, inquiries] = await Promise.all([
    countRows(supabase, "seller_applications", "status", ["PENDING"]),
    countRows(supabase, "reports", "report_status", ["PENDING", "PROCESSING"]),
    countRows(supabase, "inquiries", "inquiry_status", ["PENDING", "PROCESSING"]),
  ]);

  const cards = [
    { label: "크리에이터 신청 대기", value: applications, href: "/applications?status=PENDING" },
    { label: "미처리 신고 (접수+처리 중)", value: reports, href: "/reports" },
    { label: "미답변 문의 (접수+확인 중)", value: inquiries, href: "/inquiries" },
  ];

  return (
    <>
      <h1>대시보드</h1>
      <div className="cards">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className="card">
            <div className="muted">{c.label}</div>
            <div className="num">{c.value === null ? "오류" : c.value.toLocaleString("ko-KR")}</div>
          </Link>
        ))}
      </div>
    </>
  );
}
