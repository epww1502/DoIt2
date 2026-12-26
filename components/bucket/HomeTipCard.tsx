import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { syncReminders } from '@/components/sync/ReminderSync';
import { showAlert } from '@/lib/dialog';
import type { HomeTip } from '@/lib/onboarding';
import { ensureReminderPermission } from '@/lib/reminders';
import { trackStep } from '@/lib/steps';
import { useSettingsStore } from '@/store/useSettingsStore';

type HomeTipCardProps = {
  tip: Exclude<HomeTip, null>;
  /** 함께 쓰는지 (말이 조금 달라진다) */
  together: boolean;
};

/**
 * 버킷리스트 위의 다음 할 일 안내 (lib/onboarding.ts의 homeTip이 고른 것 하나).
 * - weekend: 금요일 저녁에 하나 추천받기 (누르면 알림 권한을 묻는다)
 * - pick: '오늘 뭐 하지'에서 뽑아 보기 (누르면 그 탭으로)
 * - record: 다녀온 뒤 기록 남기기 (어디를 누르면 되는지 알려준다)
 */
export function HomeTipCard({ tip, together }: HomeTipCardProps) {
  const settings = useSettingsStore.getState();

  const allowWeekend = async () => {
    trackStep('tip_tapped', 'weekend');
    const granted = await ensureReminderPermission(true).catch(() => false);
    settings.dismissWeekendTip();
    if (!granted) return;
    trackStep('tip_tapped', 'weekend_on');
    syncReminders();
    showAlert(
      '금요일 저녁 7시에 알려드릴게요',
      '담아 둔 것 중에 하나를 골라드려요.\n설정에서 언제든 끌 수 있어요.'
    );
  };

  const { title, detail, action, close } = {
    weekend: {
      title: '이번 주말 뭐 할지 골라드릴까요?',
      detail: '금요일 저녁에 담아 둔 것 하나를 알려드려요',
      action: { label: '알림 받기', onPress: () => void allowWeekend() },
      close: settings.dismissWeekendTip,
    },
    pick: {
      title: '뭐 할지 고민되면 뽑아 보세요',
      detail: '담아 둔 것 중에 하나를 골라줘요',
      action: {
        label: '뽑으러 가기',
        onPress: () => {
          trackStep('tip_tapped', 'pick');
          router.navigate('/pick');
        },
      },
      close: settings.dismissPickTip,
    },
    record: {
      title: `다녀왔다면 ${together ? '같이 ' : ''}기록을 남겨요`,
      detail: '항목을 누르면 사진, 별점, 한 줄 후기를 남길 수 있어요',
      action: null,
      close: settings.dismissRecordTip,
    },
  }[tip];

  return (
    <View className="mx-5 mb-4 flex-row items-center gap-3 rounded-2xl px-4 py-3 bg-accent">
      <View className="flex-1 gap-0.5">
        <Text weight="600" size={14}>
          {title}
        </Text>
        <Text size={12} className="text-muted-foreground">
          {detail}
        </Text>
      </View>
      {action ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={action.onPress}
          className="rounded-full bg-primary px-3 py-1.5 active:opacity-70"
        >
          <Text weight="600" size={13} className="text-primary-foreground">
            {action.label}
          </Text>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="안내 닫기"
        hitSlop={8}
        onPress={close}
        className="active:opacity-60"
      >
        <Icon as={X} size={18} className="text-muted-foreground" />
      </Pressable>
    </View>
  );
}
