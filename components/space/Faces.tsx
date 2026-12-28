import { View } from 'react-native';

import { Text } from '@/components/atoms';
import { PersonAvatar } from '@/components/space/PersonAvatar';
import {
  AMBER,
  BLUE,
  CORAL,
  GREEN,
  PINK,
  PURPLE,
  TEAL,
} from '@/constants/categoryTint';
import { useThemeMode } from '@/contexts/ThemeModeContext';
import { cn } from '@/lib/utils';
import type { MemberInfo } from '@/store/useMembersStore';

/** 사진이 없는 사람을 구분하는 색 (공간 멤버 순서대로) */
const RAMPS = [PINK, TEAL, AMBER, PURPLE, BLUE, GREEN, CORAL];

export type FacePerson = Pick<MemberInfo, 'name' | 'avatarPath' | 'isMe'> & {
  id: string;
  /** 공간 멤버 중 몇 번째인지 (색을 고른다) */
  index: number;
};

/** 얼굴 하나: 사진이 있으면 사진, 없으면 이름 첫 글자. 나는 테마색 */
export function Face({ person, size }: { person: FacePerson; size: number }) {
  const { colorScheme } = useThemeMode();
  if (person.avatarPath) {
    return <PersonAvatar imagePath={person.avatarPath} size={size} />;
  }
  const tint = RAMPS[person.index % RAMPS.length][colorScheme];
  return (
    <View
      className={cn(
        'items-center justify-center rounded-full',
        person.isMe && 'bg-primary'
      )}
      style={{
        width: size,
        height: size,
        ...(person.isMe ? null : { backgroundColor: tint.bg }),
      }}
    >
      <Text
        weight="700"
        size={Math.round(size * 0.42)}
        allowFontScaling={false}
        className={person.isMe ? 'text-primary-foreground' : undefined}
        style={person.isMe ? undefined : { color: tint.fg }}
      >
        {[...person.name][0]}
      </Text>
    </View>
  );
}

/** 겹친 얼굴들: 둘까지는 모두, 셋부터는 얼굴 둘과 남은 사람 수 */
export function FaceStack({
  people,
  size,
}: {
  people: FacePerson[];
  size: number;
}) {
  const shown = people.slice(0, 2);
  const hidden = people.length - shown.length;
  // 겹친 자리가 구분되게 카드 색 테두리를 두른다
  const ring = 'rounded-full border-2 border-card';
  return (
    <View className="flex-row items-center">
      {shown.map((p, i) => (
        <View key={p.id} className={cn(ring, i > 0 && '-ml-2')}>
          <Face person={p} size={size} />
        </View>
      ))}
      {hidden > 0 ? (
        <View className={cn(ring, '-ml-2')}>
          <View
            className="items-center justify-center rounded-full bg-border"
            style={{ width: size, height: size }}
          >
            <Text
              weight="700"
              size={Math.round(size * 0.4)}
              allowFontScaling={false}
            >
              +{hidden}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}
