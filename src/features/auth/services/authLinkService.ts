import { supabase } from '@/services/supabase';

/** Supabase 이메일 링크(가입 확인·비밀번호 재설정) URL 파싱 */
export function parseAuthTokensFromUrl(url: string): {
  access_token?: string;
  refresh_token?: string;
  type?: string;
} {
  const fragment = url.includes('#') ? url.split('#')[1] : '';
  const queryPart = url.includes('?') ? url.split('?')[1]?.split('#')[0] ?? '' : '';
  const params = new URLSearchParams(fragment || queryPart);
  return {
    access_token: params.get('access_token') ?? undefined,
    refresh_token: params.get('refresh_token') ?? undefined,
    type: params.get('type') ?? undefined,
  };
}

export async function establishSessionFromAuthUrl(url: string): Promise<boolean> {
  const { access_token, refresh_token } = parseAuthTokensFromUrl(url);
  if (!access_token || !refresh_token) {
    return false;
  }

  const { error } = await supabase.auth.setSession({
    access_token,
    refresh_token,
  });

  if (error) {
    console.warn('[authLinkService.establishSession]', error.message);
    return false;
  }

  return true;
}