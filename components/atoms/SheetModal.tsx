import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { Modal, Platform } from 'react-native';

/**
 * 판이 먼저 내려가기 시작한 뒤 배경이 걷히는 때 (ms).
 * 아이폰은 창이 걷히는 동안에도 내용이 남아 있어서 기다리지 않는다. 기다리면 시트가 떠 있는 채로
 * 다음 창(삭제 확인 등)을 열게 되고, 아이폰은 그런 창을 띄우지 못한다.
 */
const HIDE_AFTER = Platform.OS === 'ios' ? 0 : 100;

/** 시트를 닫으면서 할 일을 시작한다. 시트가 걷히기 시작할 때 맞춰서 한다 */
export function runOnSheetHide(action: () => void) {
  if (HIDE_AFTER === 0) action();
  else setTimeout(action, HIDE_AFTER);
}

const SheetClosing = createContext(false);

/** SheetPanel이 닫히는 중인지 안다 */
export const useSheetClosing = () => useContext(SheetClosing);

type SheetModalProps = {
  visible: boolean;
  onRequestClose: () => void;
  children: ReactNode;
};

/**
 * 아래 시트용 Modal. 닫을 때 제자리에서 흐려지지 않고, 판이 내려간 뒤 배경이 걷힌다.
 * 닫히는 동안에는 마지막으로 보이던 내용을 그대로 둔다.
 */
export function SheetModal({
  visible,
  onRequestClose,
  children,
}: SheetModalProps) {
  const [mounted, setMounted] = useState(visible);
  const [shown, setShown] = useState(children);
  if (visible && shown !== children) setShown(children);
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (visible || !mounted) return;
    const timer = setTimeout(() => setMounted(false), HIDE_AFTER);
    return () => clearTimeout(timer);
  }, [visible, mounted]);

  return (
    <Modal
      visible={visible || (mounted && HIDE_AFTER > 0)}
      transparent
      animationType="fade"
      onRequestClose={onRequestClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <SheetClosing.Provider value={!visible}>
        {visible ? children : shown}
      </SheetClosing.Provider>
    </Modal>
  );
}
