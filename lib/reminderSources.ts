/**
 * 알림을 걸 목록 모으기: 이 폰에 있는 모든 공간의 항목과 기념일. 계산만 해서 테스트할 수 있다.
 */
import type { Anniversary } from '@/lib/anniversary/types';
import type { BucketItem } from '@/lib/bucket/types';
import type { ReminderSource } from '@/lib/reminderPlan';

type SpaceName = {
  id: string;
  name: string;
  emoji: string;
  /** 인원 (예전에 저장해 둔 것에는 없다) */
  memberCount?: number;
};

export function reminderSources(input: {
  /** 저장된 '나만 보기'의 키 */
  localKey: string;
  /** 지금 보고 있는 공간 (null이면 '나만 보기')과 그 항목 */
  spaceId: string | null;
  items: BucketItem[];
  /** 다른 공간의 항목 */
  cache: Record<string, BucketItem[]>;
  anniversaries: Record<string, Anniversary[]>;
  spaces: SpaceName[];
  /** spaces가 들어가 있는 공간 전부인지. 그러면 여기 없는 공간은 나간 것이라 뺀다 */
  complete: boolean;
}): ReminderSource[] {
  const { localKey, anniversaries, spaces } = input;
  const lists = new Map(Object.entries(input.cache));
  lists.set(input.spaceId ?? localKey, input.items);
  // 한 번도 안 열어 본 공간이어도 기념일은 알린다
  for (const key of Object.keys(anniversaries)) {
    if (!lists.has(key)) lists.set(key, []);
  }

  const sources: ReminderSource[] = [];
  for (const [key, items] of lists) {
    const local = key === localKey;
    const space = spaces.find((s) => s.id === key);
    if (!local && !space && input.complete) continue;
    sources.push({
      spaceId: local ? null : key,
      title: local
        ? '📱 나만 보기'
        : space
          ? `${space.emoji} ${space.name}`
          : 'DoIt2',
      items,
      anniversaries: anniversaries[key],
      shared: (space?.memberCount ?? 1) >= 2,
    });
  }
  return sources;
}
