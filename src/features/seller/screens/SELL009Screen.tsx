import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';

import { COLORS } from '@/constants/colors';

import { sellerEditableProfileService } from '../services/sellerEditableProfileService';
import { SellerEditableProfile } from '../types/sellerEditableProfile.types';

/** SELL-009 내 프로필 조회 */
export default function SELL009Screen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<SellerEditableProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 수정 화면에서 돌아오면 다시 불러옴
  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      (async () => {
        try {
          const data = await sellerEditableProfileService.getProfile();
          if (mounted) {
            setProfile(data);
            setError(null);
          }
        } catch (e) {
          if (mounted) {
            setError(
              e instanceof Error ? e.message : '프로필을 불러오지 못했어요.'
            );
          }
        } finally {
          if (mounted) {
            setLoading(false);
          }
        }
      })();
      return () => {
        mounted = false;
      };
    }, [])
  );

  const ageText = profile?.age ? `, ${profile.age}세` : '';
  const heightText = profile?.heightCm ? ` · ${profile.heightCm}cm` : '';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.back}>
          <Text style={styles.backText}>←</Text>
        </Pressable>
        <Text style={styles.title}>내 프로필</Text>
        <Pressable
          onPress={() => router.push('/seller/profile-edit')}
          style={styles.editBtn}
          disabled={!profile}
        >
          <Text style={styles.editText}>수정</Text>
        </Pressable>
      </View>

      {error && !profile ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : loading || !profile ? (
        <ActivityIndicator style={styles.loader} color={COLORS.primary} />
      ) : (
        <ScrollView contentContainerStyle={styles.body}>
          {profile.mainPhotoUri ? (
            <Image source={{ uri: profile.mainPhotoUri }} style={styles.hero} />
          ) : (
            <View style={[styles.hero, styles.heroEmpty]}>
              <Text style={styles.meta}>등록된 사진이 없어요</Text>
            </View>
          )}
          {profile.photos.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.thumbRow}
            >
              {profile.photos.map((uri) => (
                <Image key={uri} source={{ uri }} style={styles.thumb} />
              ))}
            </ScrollView>
          ) : null}
          <Text style={styles.name}>
            {profile.name}
            {ageText}
          </Text>
          <Text style={styles.meta}>
            {profile.region}
            {heightText}
          </Text>
          {profile.mbti ? (
            <Text style={styles.meta}>MBTI {profile.mbti}</Text>
          ) : null}
          {profile.favoriteThings ? (
            <Text style={styles.meta}>좋아하는 것 · {profile.favoriteThings}</Text>
          ) : null}
          <Text style={styles.intro}>{profile.introduction}</Text>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  back: { width: 44, padding: 8 },
  backText: { fontSize: 22, color: COLORS.text },
  title: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  editBtn: { padding: 8, paddingRight: 12 },
  editText: { fontSize: 15, fontWeight: '700', color: COLORS.primary },
  loader: { marginTop: 40 },
  errorText: {
    marginTop: 40,
    paddingHorizontal: 24,
    textAlign: 'center',
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  body: { padding: 20, gap: 8 },
  hero: {
    width: '100%',
    height: 280,
    borderRadius: 16,
    marginBottom: 8,
    backgroundColor: COLORS.surfaceMuted,
  },
  heroEmpty: { alignItems: 'center', justifyContent: 'center' },
  thumbRow: { gap: 8, marginBottom: 8 },
  thumb: {
    width: 64,
    height: 80,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceMuted,
  },
  name: { fontSize: 20, fontWeight: '900', color: COLORS.text },
  meta: { fontSize: 14, color: COLORS.textMuted },
  intro: {
    marginTop: 12,
    fontSize: 15,
    lineHeight: 22,
    color: COLORS.text,
  },
});
