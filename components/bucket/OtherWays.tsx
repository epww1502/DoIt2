import { router, type Href } from 'expo-router';
import { Ellipsis } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable } from 'react-native';

import { ActionSheet, Icon, Text } from '@/components/atoms';
import { useImportSources } from '@/hooks/useImportSources';
import { useBucketStore } from '@/store/useBucketStore';

/**
 * 담기 화면 오른쪽 위 메뉴: 하나씩 적는 대신 담는 다른 방법.
 * AI로 이어질 수 있는 것(여러 개 담기, 추천 받기)은 맨 아래에 둔다
 */
export function OtherWays() {
  const [open, setOpen] = useState(false);
  const canImport = useImportSources().length > 0;
  const hasDone = useBucketStore((s) => s.items.some((it) => it.done));
  const together = useBucketStore((s) => s.spaceId !== null);
  // 담고 나면 이 화면이 아니라 목록으로 돌아가게 바꿔 연다
  const go = (href: Href) => router.replace(href);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="다른 방법으로 담기"
        hitSlop={6}
        onPress={() => setOpen(true)}
        className="h-10 w-10 items-center justify-center rounded-full active:bg-accent"
      >
        <Icon as={Ellipsis} size={22} />
      </Pressable>
      <ActionSheet
        visible={open}
        onClose={() => setOpen(false)}
        header={
          <Text weight="700" size={18}>
            다른 방법으로 담기
          </Text>
        }
        items={[
          ...(canImport
            ? [
                {
                  label: '다른 공간에서 가져오기',
                  onPress: () => go('/item/import'),
                },
              ]
            : []),
          {
            label: '공유받은 목록 가져오기',
            onPress: () => go('/item/shared'),
          },
          { label: '고잇투 일정 가져오기', onPress: () => go('/import/goit') },
          ...(hasDone
            ? [
                {
                  label: together ? '함께한 것 다시 담기' : '해낸 것 다시 담기',
                  onPress: () => go('/item/redo'),
                },
              ]
            : []),
          { label: '여러 개 한 번에 담기', onPress: () => go('/item/ai') },
          {
            label: '추천 받기',
            onPress: () =>
              go({ pathname: '/item/ai', params: { mode: 'suggest' } }),
          },
        ]}
      />
    </>
  );
}
