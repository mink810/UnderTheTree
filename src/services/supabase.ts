import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

/**
 * Expo는 빌드 시 `process.env.EXPO_PUBLIC_*`를 정적 dot notation으로 쓴 곳만 값으로 치환한다.
 * 구조 분해나 대괄호 접근(process.env[name])으로 바꾸면 런타임에 undefined가 되므로 주의.
 */
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const missingEnv = [
  !supabaseUrl?.trim() && 'EXPO_PUBLIC_SUPABASE_URL',
  !supabaseKey?.trim() && 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
].filter(Boolean);

if (!supabaseUrl?.trim() || !supabaseKey?.trim()) {
  throw new Error(
    `Supabase 환경변수가 설정되지 않았습니다: ${missingEnv.join(', ')}. ` +
      '.env.example을 .env로 복사해 값을 채우거나, EAS 빌드라면 해당 환경(development/preview/production)에 변수를 등록하세요.',
  );
}

/**
 * 웹 서버 렌더링(SSR, app.json web.output = "server") 중에는 window가 없어
 * AsyncStorage 접근 시 "window is not defined"로 서버가 죽는다.
 * 서버에서는 세션 저장·자동 갱신을 끄고, 브라우저·네이티브에서만 사용한다.
 */
const isServer = Platform.OS === 'web' && typeof window === 'undefined';

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    ...(isServer ? {} : { storage: AsyncStorage }),
    autoRefreshToken: !isServer,
    persistSession: !isServer,
    detectSessionInUrl: false,
  },
});
