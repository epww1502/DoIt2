import { useEffect, useMemo } from 'react';

import { useYearRecap } from '@/hooks/useYearRecap';
import { useYearSocial } from '@/hooks/useYearSocial';
import { buildYearReport, type ReportPerson } from '@/lib/bucket/yearReport';
import { useBucketStore } from '@/store/useBucketStore';
import { useMembersStore } from '@/store/useMembersStore';
import { displayName } from '@/store/useProfileStore';
import { useSpace, useSpaceStore } from '@/store/useSpaceStore';

/**
 * 한 해 돌아보기 리포트. 함께 쓰는 공간이면 멤버와 사람마다 남긴 흔적까지 받은 뒤에 만든다.
 * report가 null이면 아직 받는 중이거나 볼 기록이 없다 (recap으로 구분)
 */
export function useYearReport(picked?: number | null) {
  const { year, years, recap } = useYearRecap(picked);
  const items = useBucketStore((s) => s.items);
  const spaceId = useBucketStore((s) => s.spaceId);
  const space = useSpace(spaceId);
  const userId = useSpaceStore((s) => s.userId);
  const solo = !spaceId || Boolean(space?.is_personal);
  const count = space?.memberCount ?? 0;
  const entry = useMembersStore((s) =>
    spaceId ? s.bySpace[spaceId] : undefined
  );

  useEffect(() => {
    if (solo || !spaceId || !count) return;
    if (entry && entry.count === count) return;
    void useMembersStore.getState().load(spaceId, count);
  }, [solo, spaceId, count, entry]);

  const social = useYearSocial(solo ? null : spaceId, recap ? year : null);

  const people = useMemo<ReportPerson[] | null>(() => {
    const me: ReportPerson = {
      userId: userId ?? 'me',
      name: '나',
      isMe: true,
      avatarPath: null,
    };
    if (solo) return [me];
    if (!entry) return null;
    const list = entry.members.map((m) => ({
      userId: m.user_id,
      name: m.is_me ? '나' : displayName(m.nickname),
      isMe: m.is_me,
      avatarPath: m.avatar_path,
    }));
    // 나를 맨 앞에
    return [...list.filter((p) => p.isMe), ...list.filter((p) => !p.isMe)];
  }, [solo, entry, userId]);

  const report = useMemo(() => {
    if (!recap || !people || social === 'loading') return null;
    return buildYearReport({
      recap,
      allItems: items,
      people,
      social,
      solo,
    });
  }, [recap, people, social, items, solo]);

  return {
    year,
    years,
    recap,
    report,
    people,
    spaceName: space?.name ?? null,
  };
}
