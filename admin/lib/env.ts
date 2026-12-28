// 환경변수는 .env.local(로컬) 또는 배포 환경 설정으로만 주입한다. 값 하드코딩 금지.
export function getSupabaseEnv(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY 환경변수가 없습니다. admin/.env.example 을 참고하세요.",
    );
  }
  return { url, key };
}
