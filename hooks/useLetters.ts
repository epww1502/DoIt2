import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import type { Letter } from '@/lib/anniversary/letter';
import { fetchLetters } from '@/lib/supabase/letters';

/**
 * 이 기념일의 편지. 화면에 들어올 때마다 새로 받는다.
 * 폰에 저장해 두지 않는다 (열리기 전 편지는 서버가 쓴 사람에게만 준다)
 */
export function useLetters(anniversaryId: string | undefined) {
  const [letters, setLetters] = useState<Letter[] | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    if (!anniversaryId) return;
    try {
      setLetters(await fetchLetters(anniversaryId));
      setError(null);
    } catch (e) {
      setError(e);
    }
  }, [anniversaryId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  return { letters, error, reload: load };
}
