import { useEffect } from 'react';
import { Linking } from 'react-native';

import { showAlert } from '@/lib/dialog';
import { useBucketStore, useBucketStoreHydrated } from '@/store/useBucketStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useSpaceStore } from '@/store/useSpaceStore';

/**
 * 어느 방침까지 알렸는지 기억하는 값. 방침을 바꾸면 이 날짜와 아래 문구를 바꾼다 (바꾸면 한 번 더 알린다).
 * 12월 28일 안내('나만 보기'가 서버에 저장되는 것)를 이미 본 사람에게도 매일 백업하는 것을 알리려고 바꿨다.
 */
export const POLICY_DATE = '2026-12-29';
const POLICY_URL = 'https://doit2app.github.io/privacy.html';

/**
 * 화면 없이, 개인정보처리방침이 바뀐 것을 한 번 알리는 컴포넌트 (루트 레이아웃에 한 번).
 * 바뀌기 전부터 쓰던 사람(담아 둔 게 있거나 공간에 들어가 있는 사람)에게만 알리고,
 * 새로 시작한 사람은 알림 없이 본 것으로 해 둔다.
 */
export function PolicyNotice() {
  const hydrated = useBucketStoreHydrated();
  const ready = useSpaceStore((s) => s.status === 'ready');

  useEffect(() => {
    if (!hydrated || !ready) return;
    const check = () => {
      const { policyNoticeSeen, setPolicyNoticeSeen } =
        useSettingsStore.getState();
      if (policyNoticeSeen === POLICY_DATE) return;
      setPolicyNoticeSeen(POLICY_DATE);

      const { items, cache } = useBucketStore.getState();
      const existing =
        items.length > 0 ||
        Object.values(cache).some((list) => list.length > 0) ||
        useSpaceStore.getState().spaces.length > 0;
      if (!existing) return;
      showAlert(
        '개인정보처리방침이 바뀌었어요',
        "실수로 사라진 데이터를 되살릴 수 있게 하루에 한 번 백업하고, 길어도 7일 뒤에 지워요. 앱에서 지운 것도 백업에는 최대 7일 남을 수 있어요. 계정을 삭제하면 백업에서도 바로 지워요.\n\n'나만 보기'에 담은 버킷리스트, 기록, 사진, 기념일도 서버의 개인 공간에 저장돼요. 나만 볼 수 있고, 폰을 바꿔도 남아요. 함께 쓰는 공간의 기념일은 같은 공간 멤버가 함께 보고 고칠 수 있고, 기념일 편지는 정한 날까지 쓴 사람만 볼 수 있어요. 2026년 12월 29일부터 적용돼요.",
        [
          {
            text: '자세히 보기',
            onPress: () => void Linking.openURL(POLICY_URL).catch(() => {}),
          },
          { text: '확인', style: 'cancel' },
        ]
      );
    };
    // 설정을 다 불러온 뒤에 본다 (불러오기 전에는 '본 적 없음'으로 보여서 매번 뜰 수 있다)
    if (useSettingsStore.persist.hasHydrated()) check();
    else return useSettingsStore.persist.onFinishHydration(check);
  }, [hydrated, ready]);

  return null;
}
