import { useMemo } from 'react';

import type { FacePerson } from '@/components/space/Faces';
import type { MemberProfile } from '@/lib/supabase/database.types';
import { useMemberLookup, useMembersStore } from '@/store/useMembersStore';
import { useSpace } from '@/store/useSpaceStore';

const NONE: MemberProfile[] = [];

/** 공간 사람들 (나를 맨 앞에). 혼자 쓰는 공간이거나 아직 못 받았으면 빈 목록 */
export function useSpacePeople(spaceId: string | null): FacePerson[] {
  const space = useSpace(spaceId);
  // 멤버를 받아 두고, 이름 규칙(나, 익명)도 여기서 가져온다
  const lookup = useMemberLookup(spaceId);
  const members = useMembersStore(
    (s) => (spaceId ? s.bySpace[spaceId]?.members : undefined) ?? NONE
  );
  const shared = !!space && !space.is_personal && members.length > 1;
  return useMemo(
    () =>
      shared
        ? members
            .map((m, index) => {
              const { name, avatarPath, isMe } = lookup(m.user_id);
              return { id: m.user_id, index, name, avatarPath, isMe };
            })
            .sort((a, b) => Number(b.isMe) - Number(a.isMe))
        : [],
    // lookup은 members가 바뀔 때만 달라진다
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shared, members]
  );
}
