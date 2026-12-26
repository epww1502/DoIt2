import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useConnectionStore } from '@/lib/connection';
import { openChannel } from '@/lib/supabase/channel';
import { supabase } from '@/lib/supabase/client';
import type { AnniversaryRow } from '@/lib/supabase/database.types';
import { useAnniversaryStore } from '@/store/useAnniversaryStore';
import { useSpaceStore } from '@/store/useSpaceStore';

/**
 * 화면 없이 기념일을 맞추는 컴포넌트 (루트 레이아웃에 한 번).
 * 들어가 있는 모든 공간의 기념일을 받고, 바뀌면 실시간으로, 앱으로 돌아오면 다시 받는다.
 */
export function AnniversarySync() {
  const status = useSpaceStore((s) => s.status);
  const userId = useSpaceStore((s) => s.userId);
  // 공간에 들어가거나 나가면 다시 받는다
  const ids = useSpaceStore((s) => s.spaces.map((x) => x.id).join());
  const online = useConnectionStore((s) => s.online);

  useEffect(() => {
    if (status !== 'ready' || !userId || !online) return;
    void useAnniversaryStore.getState().load();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void useAnniversaryStore.getState().load();
    });
    return () => sub.remove();
  }, [status, userId, ids, online]);

  useEffect(() => {
    if (status !== 'ready' || !userId) return;
    const onRow = (payload: { new: unknown }) =>
      useAnniversaryStore.getState().applyRow(payload.new as AnniversaryRow);
    const on = { schema: 'public', table: 'anniversaries' };
    // 볼 수 있는 공간의 것만 온다 (RLS). 지우기는 id만 온다
    const channel = openChannel(`anniversaries-${userId}`)
      .on('postgres_changes', { ...on, event: 'INSERT' }, onRow)
      .on('postgres_changes', { ...on, event: 'UPDATE' }, onRow)
      .on('postgres_changes', { ...on, event: 'DELETE' }, (payload) => {
        const id = (payload.old as { id?: string }).id;
        if (id) useAnniversaryStore.getState().applyDelete(id);
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [status, userId]);

  return null;
}
