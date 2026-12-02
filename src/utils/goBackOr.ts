import { Href, useRouter } from 'expo-router';

type AppRouter = ReturnType<typeof useRouter>;

/**
 * 뒤로 갈 화면이 없으면(웹에서 주소로 바로 들어오거나 새로고침한 경우) fallback으로 이동.
 * router.back()만 쓰면 "GO_BACK was not handled" 오류가 남.
 */
export function goBackOr(router: AppRouter, fallback: Href): void {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace(fallback);
  }
}
