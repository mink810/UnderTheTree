import { useCallback, useEffect, useMemo, useState } from 'react';

import { sellerEditableProfileService } from '../services/sellerEditableProfileService';
import { SellerEditableProfile } from '../types/sellerEditableProfile.types';
import {
  isSellerProfileEditValid,
  validateSellerProfileEdit,
} from '../utils/sellerProfileEditValidation';

export type SellerProfileSaveResult =
  | { ok: true }
  | { ok: false; message: string };

export function useSellerProfileEdit() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<SellerEditableProfile | null>(null);
  const [initial, setInitial] = useState<SellerEditableProfile | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      try {
        const data = await sellerEditableProfileService.getProfile();
        if (mounted) {
          setProfile(data);
          setInitial(data);
        }
      } catch (e) {
        if (mounted) {
          setLoadError(e instanceof Error ? e.message : '프로필을 불러오지 못했어요.');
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
  }, []);

  const fieldErrors = useMemo(
    () => (profile ? validateSellerProfileEdit(profile) : {}),
    [profile]
  );

  const canSave = profile ? isSellerProfileEditValid(profile) : false;

  const isDirty = useMemo(() => {
    if (!profile || !initial) {
      return false;
    }
    return JSON.stringify(profile) !== JSON.stringify(initial);
  }, [profile, initial]);

  const updateProfile = useCallback((patch: Partial<SellerEditableProfile>) => {
    setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const save = useCallback(async (): Promise<SellerProfileSaveResult> => {
    if (!profile || !canSave) {
      return { ok: false, message: '필수 항목과 메인 사진을 확인해 주세요.' };
    }
    setSaving(true);
    try {
      const saved = await sellerEditableProfileService.saveProfile(
        profile,
        initial
      );
      setProfile(saved);
      setInitial(saved);
      return { ok: true };
    } catch (e) {
      return {
        ok: false,
        message:
          e instanceof Error
            ? e.message
            : '잠시 후 다시 시도해 주세요. 기존 정보는 유지됩니다.',
      };
    } finally {
      setSaving(false);
    }
  }, [profile, initial, canSave]);

  const resetToInitial = useCallback(() => {
    if (initial) {
      setProfile(initial);
    }
  }, [initial]);

  return {
    loading,
    loadError,
    saving,
    profile,
    updateProfile,
    fieldErrors,
    canSave,
    isDirty,
    save,
    resetToInitial,
  };
}
