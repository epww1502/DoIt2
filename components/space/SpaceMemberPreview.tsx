import { useEffect } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/atoms';
import type { MemberProfile } from '@/lib/supabase/database.types';
import { useMembersStore } from '@/store/useMembersStore';
import { displayName } from '@/store/useProfileStore';

import { PersonAvatar } from './PersonAvatar';

/** 미리보기 줄에 얼굴·이름을 몇 명까지 보여줄지 */
const PREVIEW_COUNT = 3;

/** 이 공간 멤버 (다른 사람 먼저, 공간장 먼저, 나는 맨 뒤). 받는 중이면 null */
function useSpaceMemberList(
  spaceId: string,
  memberCount: number
): MemberProfile[] | null {
  const entry = useMembersStore((s) => s.bySpace[spaceId]);
  useEffect(() => {
    if (entry && entry.count === memberCount) return;
    void useMembersStore.getState().load(spaceId, memberCount);
  }, [spaceId, memberCount, entry]);
  if (!entry) return null;
  return [...entry.members].sort(
    (a, b) =>
      Number(a.is_me) - Number(b.is_me) ||
      Number(b.is_owner) - Number(a.is_owner)
  );
}

const nameOf = (m: MemberProfile) => (m.is_me ? '나' : displayName(m.nickname));

/** '지수, 민호, 나' 또는 '지수, 민호, 서연 외 2명' */
export function memberNamesLabel(names: string[], max = PREVIEW_COUNT) {
  if (names.length <= max) return names.join(', ');
  return `${names.slice(0, max).join(', ')} 외 ${names.length - max}명`;
}

/**
 * 공간 목록 한 줄 아래: 멤버 얼굴 겹쳐서 + 이름 몇 개 (인스타그램 '좋아요'처럼).
 * 따로 눌리지 않는다. 공간을 고르려다 잘못 눌리지 않게 줄 전체가 공간 이동이다
 */
export function SpaceMemberPreview({
  spaceId,
  memberCount,
}: {
  spaceId: string;
  memberCount: number;
}) {
  const members = useSpaceMemberList(spaceId, memberCount);
  if (!members || members.length === 0) {
    return (
      <Text variant="muted" size={11}>
        {`${memberCount}명`}
      </Text>
    );
  }
  const names = members.map(nameOf);
  return (
    <View
      accessibilityLabel={`멤버 ${members.length}명: ${names.join(', ')}`}
      className="flex-row items-center gap-1.5 self-start"
    >
      <View className="flex-row">
        {members.slice(0, PREVIEW_COUNT).map((m, i) => (
          <View
            key={m.user_id}
            className="rounded-full border border-background"
            style={{ marginLeft: i === 0 ? 0 : -4 }}
          >
            <PersonAvatar imagePath={m.avatar_path} size={14} />
          </View>
        ))}
      </View>
      <Text
        size={11}
        className="shrink text-muted-foreground"
        numberOfLines={1}
      >
        {memberNamesLabel(names)}
      </Text>
    </View>
  );
}
