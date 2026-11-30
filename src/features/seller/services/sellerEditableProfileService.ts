import { supabase } from '@/services/supabase';

import { SellerEditableProfile } from '../types/sellerEditableProfile.types';

const BUCKET = 'seller-images';
const NAME_CHANGE_DAYS = 30;
const SQL_FILE = 'docs/supabase-seller-profile-edit.sql';

type MySellerProfileRow = {
  seller_id: string;
  display_name: string;
  display_name_changed_at: string | null;
  region: string | null;
  introduction: string | null;
  height_cm: number | null;
  mbti: string | null;
  favorite_things: string | null;
  profile_image: string | null;
  birth_date: string | null;
  images: { url: string; is_main: boolean }[];
};

export class SellerProfileError extends Error {}

function ageFromBirthDate(birthDate: string | null): string {
  if (!birthDate) {
    return '';
  }
  const [y, m, d] = birthDate.split('-').map(Number);
  const today = new Date();
  let age = today.getFullYear() - y;
  const monthDiff = today.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age -= 1;
  }
  return age > 0 ? String(age) : '';
}

function nameChangeAvailableAt(changedAt: string | null): string | null {
  if (!changedAt) {
    return null;
  }
  const next = new Date(changedAt);
  if (Number.isNaN(next.getTime())) {
    return null;
  }
  next.setDate(next.getDate() + NAME_CHANGE_DAYS);
  if (next.getTime() <= Date.now()) {
    return null;
  }
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(
    next.getDate()
  ).padStart(2, '0')}`;
}

function mapRow(row: MySellerProfileRow): SellerEditableProfile {
  const photos = row.images.map((i) => i.url);
  if (photos.length === 0 && row.profile_image) {
    photos.push(row.profile_image);
  }
  const main =
    row.images.find((i) => i.is_main)?.url ?? photos[0] ?? null;

  return {
    photos,
    mainPhotoUri: main,
    name: row.display_name ?? '',
    age: ageFromBirthDate(row.birth_date),
    region: row.region ?? '',
    heightCm: row.height_cm != null ? String(row.height_cm) : '',
    favoriteThings: row.favorite_things ?? '',
    mbti: row.mbti,
    introduction: row.introduction ?? '',
    nameChangeAvailableAt: nameChangeAvailableAt(row.display_name_changed_at),
  };
}

function isMissingFunction(error: { code?: string; message?: string }): boolean {
  return (
    error.code === 'PGRST202' ||
    /Could not find the function/i.test(error.message ?? '')
  );
}

function mapSaveError(error: { code?: string; message?: string }): string {
  const msg = error.message ?? '';
  if (isMissingFunction(error)) {
    return `서버 설정이 아직 안 되어 있어요. (${SQL_FILE} 실행 필요)`;
  }
  const tooSoon = msg.match(/NAME_CHANGE_TOO_SOON:(\d{4}-\d{2}-\d{2})/);
  if (tooSoon) {
    return `활동명은 30일에 한 번만 바꿀 수 있어요. ${tooSoon[1]}부터 다시 변경할 수 있어요.`;
  }
  const known: Record<string, string> = {
    NOT_AUTHENTICATED: '로그인이 필요해요. 다시 로그인해 주세요.',
    SELLER_PROFILE_NOT_FOUND: '판매자 프로필이 없어요. 판매자 신청을 먼저 해 주세요.',
    SELLER_SUSPENDED: '활동이 정지된 판매자는 프로필을 수정할 수 없어요.',
    NAME_LENGTH: '활동명은 1~20자로 입력해 주세요.',
    REGION_REQUIRED: '지역을 선택해 주세요.',
    INTRODUCTION_LENGTH: '자기소개는 10~500자로 작성해 주세요.',
    HEIGHT_RANGE: '키는 100~250cm 사이로 입력해 주세요.',
    MBTI_INVALID: 'MBTI를 다시 선택해 주세요.',
    FAVORITE_LENGTH: '좋아하는 것은 100자 이내로 입력해 주세요.',
    PHOTOS_REQUIRED: '프로필 사진을 한 장 이상 등록해 주세요.',
    PHOTOS_TOO_MANY: '사진은 최대 8장까지 등록할 수 있어요.',
    PHOTO_URL_INVALID: '사진 업로드에 문제가 있어요. 사진을 다시 추가해 주세요.',
    MAIN_PHOTO_REQUIRED: '메인 사진을 지정해 주세요.',
  };
  for (const [code, text] of Object.entries(known)) {
    if (msg.includes(code)) {
      return text;
    }
  }
  return '저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
}

/** 이 버킷의 공개 URL이면 저장 경로(<user_id>/파일명)를, 아니면 null */
function storagePathFromUrl(url: string): string | null {
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const at = url.indexOf(marker);
  if (at < 0) {
    return null;
  }
  return decodeURIComponent(url.slice(at + marker.length).split('?')[0]);
}

const EXT_BY_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

function guessType(uri: string): string {
  const ext = uri.split('?')[0].split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    case 'heic':
      return 'image/heic';
    case 'heif':
      return 'image/heif';
    default:
      return 'image/jpeg';
  }
}

/** 로컬 사진(URI)을 Storage에 올리고 공개 URL을 돌려줌 */
async function uploadPhoto(userId: string, uri: string): Promise<string> {
  const res = await fetch(uri);
  const body = await res.arrayBuffer();
  const headerType = res.headers.get('content-type')?.split(';')[0].trim();
  const contentType =
    headerType && EXT_BY_TYPE[headerType] ? headerType : guessType(uri);
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${
    EXT_BY_TYPE[contentType]
  }`;

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, body, { contentType, upsert: false });

  if (error) {
    const msg = error.message ?? '';
    if (/exceeded|too large|size/i.test(msg)) {
      throw new SellerProfileError('5MB 이하의 사진만 등록할 수 있어요.');
    }
    if (/mime|type/i.test(msg)) {
      throw new SellerProfileError('JPG, PNG, WEBP, HEIC 사진만 등록할 수 있어요.');
    }
    if (/bucket not found/i.test(msg)) {
      throw new SellerProfileError(
        `사진 저장소가 아직 없어요. (${SQL_FILE} 실행 필요)`
      );
    }
    console.warn('[sellerEditableProfileService] upload', error);
    throw new SellerProfileError('사진을 올리지 못했어요. 잠시 후 다시 시도해 주세요.');
  }

  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

async function removeStoragePaths(paths: string[]): Promise<void> {
  if (paths.length === 0) {
    return;
  }
  const { error } = await supabase.storage.from(BUCKET).remove(paths);
  if (error) {
    console.warn('[sellerEditableProfileService] remove', error.message);
  }
}

export const sellerEditableProfileService = {
  async getProfile(): Promise<SellerEditableProfile> {
    const { data, error } = await supabase.rpc('get_my_seller_profile');
    if (error) {
      console.warn('[sellerEditableProfileService] get', error);
      throw new SellerProfileError(
        isMissingFunction(error)
          ? `서버 설정이 아직 안 되어 있어요. (${SQL_FILE} 실행 필요)`
          : '프로필을 불러오지 못했어요.'
      );
    }
    if (!data) {
      throw new SellerProfileError(
        '판매자 프로필이 없어요. 판매자 신청을 먼저 해 주세요.'
      );
    }
    return mapRow(data as MySellerProfileRow);
  },

  /**
   * 새 사진을 Storage에 올린 뒤 프로필을 저장.
   * 저장 성공 시 빠진 기존 사진 파일을 지우고, 실패 시 방금 올린 파일을 지움.
   */
  async saveProfile(
    profile: SellerEditableProfile,
    previous: SellerEditableProfile | null
  ): Promise<SellerEditableProfile> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      throw new SellerProfileError('로그인이 필요해요. 다시 로그인해 주세요.');
    }

    const uploadedPaths: string[] = [];
    const urlByUri = new Map<string, string>();

    try {
      for (const uri of profile.photos) {
        if (storagePathFromUrl(uri)) {
          urlByUri.set(uri, uri);
          continue;
        }
        const url = await uploadPhoto(user.id, uri);
        urlByUri.set(uri, url);
        const path = storagePathFromUrl(url);
        if (path) {
          uploadedPaths.push(path);
        }
      }
    } catch (e) {
      await removeStoragePaths(uploadedPaths);
      throw e;
    }

    const images = profile.photos.map((uri) => urlByUri.get(uri) as string);
    const mainImage = profile.mainPhotoUri
      ? urlByUri.get(profile.mainPhotoUri) ?? null
      : null;
    const height = profile.heightCm.trim();

    const { data, error } = await supabase.rpc('save_my_seller_profile', {
      p_display_name: profile.name.trim(),
      p_region: profile.region.trim(),
      p_introduction: profile.introduction.trim(),
      p_height_cm: height ? Number(height) : null,
      p_mbti: profile.mbti,
      p_favorite_things: profile.favoriteThings.trim(),
      p_images: images,
      p_main_image: mainImage,
    });

    if (error) {
      console.warn('[sellerEditableProfileService] save', error);
      await removeStoragePaths(uploadedPaths);
      throw new SellerProfileError(mapSaveError(error));
    }

    const kept = new Set(images);
    const removed = (previous?.photos ?? [])
      .filter((url) => !kept.has(url))
      .map(storagePathFromUrl)
      .filter((p): p is string => !!p && p.startsWith(`${user.id}/`));
    await removeStoragePaths(removed);

    return mapRow(data as MySellerProfileRow);
  },
};
