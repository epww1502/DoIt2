import { router, usePreventRemove } from 'expo-router';
import { useRef, useState } from 'react';

import { showAlert } from '@/lib/dialog';

type LeaveGuardOptions = {
  /** 쓰던 것이 있는지. 있으면 나가기 전에 묻는다 */
  dirty: boolean;
  /** 저장하는 중. 이때 나가면 묻지 않고 보내고, 저장은 뒤에서 마저 한다 */
  saving?: boolean;
  /** 버리고 나갈 때 정리할 것 (새로 고른 사진 파일 등) */
  onDiscard: () => void;
  /** 저장을 마치고 나가는 법. 기본은 한 화면 뒤로 */
  exit?: () => void;
  /** 나가기 전에 남겨 둘 수 있으면: 그 버튼과 할 일 (임시 저장) */
  keep?: { label: string; onPress: () => void };
};

/**
 * 쓰던 내용이 있는데 뒤로 가려 하면(뒤로 버튼·폰의 뒤로가기·밀어서 닫기) 먼저 묻는다.
 * 저장을 마치고 나갈 때는 돌려준 함수를 부른다 (묻지 않고 뒤로 간다).
 */
export function useLeaveGuard({
  dirty,
  saving = false,
  onDiscard,
  exit = () => router.back(),
  keep,
}: LeaveGuardOptions) {
  const [leaving, setLeaving] = useState(false);
  const left = useRef(false);

  const disable = usePreventRemove(
    (dirty || saving) && !leaving,
    ({ repeat }) => {
      const go = () => {
        left.current = true;
        setLeaving(true);
        repeat();
      };
      if (saving) {
        go();
        return;
      }
      showAlert('쓰던 내용이 있어요', '지금 나가면 쓴 내용이 사라져요.', [
        { text: '계속 쓰기', style: 'cancel' },
        {
          text: '나가기',
          style: 'destructive',
          onPress: () => {
            onDiscard();
            go();
          },
        },
        ...(keep
          ? [
              {
                text: keep.label,
                onPress: () => {
                  keep.onPress();
                  go();
                },
              },
            ]
          : []),
      ]);
    }
  );

  return () => {
    // 저장하는 사이에 이미 나갔으면 다른 화면까지 닫지 않는다
    if (left.current) return;
    left.current = true;
    setLeaving(true);
    disable();
    exit();
  };
}
