import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "@/lib/env";

const PUBLIC_PATHS = ["/login"];

/**
 * 요청마다 세션 쿠키를 갱신하고, 미로그인 사용자를 /login 으로 보낸다.
 * 관리자 여부(admin_users) 판정은 여기서 하지 않고 서버 컴포넌트(requireAdmin)에서 한다.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, key } = getSupabaseEnv();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  // createServerClient 와 getUser 사이에 다른 코드를 넣지 않는다(세션 갱신 순서).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

  if (!user && !isPublic) {
    return redirectWithCookies(request, response, "/login");
  }
  if (user && path === "/login") {
    return redirectWithCookies(request, response, "/");
  }
  return response;
}

function redirectWithCookies(request: NextRequest, from: NextResponse, to: string) {
  const target = request.nextUrl.clone();
  target.pathname = to;
  target.search = "";
  const redirect = NextResponse.redirect(target);
  from.cookies.getAll().forEach((c) => redirect.cookies.set(c));
  from.headers.forEach((v, k) => {
    if (k.toLowerCase() !== "set-cookie" && k.toLowerCase() !== "location") {
      redirect.headers.set(k, v);
    }
  });
  return redirect;
}
