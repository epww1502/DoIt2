import { useEffect } from 'react';
import { create } from 'zustand';

/** 아래 띠(BottomNotice)의 높이: 버튼 36 + 위아래 여백 16 */
const NOTICE_HEIGHT = 52;

/** 지금 떠 있는 아래 띠의 수 */
const useShown = create(() => 0);

/** 띠가 떠 있는 동안 떠 있다고 알린다 (BottomNotice가 쓴다) */
export function useAnnounceBottomNotice() {
  useEffect(() => {
    useShown.setState((n) => n + 1, true);
    return () => useShown.setState((n) => n - 1, true);
  }, []);
}

/** 탭바 바로 위에 놓인 버튼이 띠에 가리지 않게 더 올릴 높이. 띠가 없으면 0 */
export function useBottomNoticeLift() {
  return useShown((n) => n * NOTICE_HEIGHT);
}

/** 짧은 알림이 이미 떠 있는 띠를 덮지 않게 더 올릴 높이 (자기 자신은 뺀다) */
export function useToastLift() {
  return useShown((n) => Math.max(0, n - 1) * (NOTICE_HEIGHT + 4));
}
