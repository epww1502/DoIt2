import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import { Platform, Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/atoms';
import { syncReminders } from '@/components/sync/ReminderSync';
import { showAlert } from '@/lib/dialog';
import type { FeatureTip, HomeTip } from '@/lib/onboarding';
import { ensureReminderPermission } from '@/lib/reminders';
import { trackStep } from '@/lib/steps';
import { useSettingsStore } from '@/store/useSettingsStore';

type TipView = {
  title: string;
  detail: string;
  action: { label: string; onPress: () => void } | null;
  close: () => void;
};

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
 * - widget·share·shortcut·calendar: 있는 줄 모르는 기능을 어디서 쓰는지 알려준다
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
    ...featureTips(),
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

/** 기능 안내 넷. '알겠어요'나 닫기를 누르면 다시 나오지 않는다 */
function featureTips() {
  const ios = Platform.OS === 'ios';
  const tip = (
    key: FeatureTip,
    title: string,
    detail: string
  ): [FeatureTip, TipView] => {
    const close = () => {
      trackStep('tip_tapped', `${key}_close`);
      useSettingsStore.getState().dismissFeatureTip(key);
    };
    return [
      key,
      { title, detail, action: { label: '알겠어요', onPress: close }, close },
    ];
  };
  return Object.fromEntries([
    tip(
      'widget',
      '홈 화면에 위젯을 놓아 보세요',
      ios
        ? '홈 화면 빈 곳을 꾹 눌러 왼쪽 위 + → DoIt2. 다가오는 날, 1년 전 오늘이 보여요'
        : '홈 화면 빈 곳을 꾹 눌러 위젯 → DoIt2. 다가오는 날, 1년 전 오늘이 보여요'
    ),
    tip(
      'share',
      '다른 앱에서 바로 담을 수 있어요',
      '지도·인스타·블로그에서 공유 → DoIt2를 누르면 담기 화면이 열려요'
    ),
    tip(
      'shortcut',
      '앱 아이콘을 꾹 눌러 보세요',
      '새로 담기, 오늘 뭐 하지, 일지 보기를 바로 열 수 있어요'
    ),
    tip(
      'calendar',
      '정한 날짜를 폰 캘린더에도 넣어 보세요',
      "날짜를 정한 항목을 열고 '캘린더에 넣기'를 누르면 돼요"
    ),
  ]) as Record<FeatureTip, TipView>;
}
