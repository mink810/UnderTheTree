import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const supabaseUrl = 'https://agknoyhnnukkzcslnmou.supabase.co';
const supabaseKey = 'sb_publishable_kSpkZ794RVc6Q_gAroMLsQ_b4PimsrZ';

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
