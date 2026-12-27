import { create } from 'zustand';

export type Toast = {
  id: number;
  text: string;
  action?: { label: string; onPress: () => void };
};

export const useToastStore = create<{ toast: Toast | null }>(() => ({
  toast: null,
}));

let nextId = 1;

/** 아래에 잠깐 떴다 사라지는 한 줄 알림. 새로 부르면 앞의 것을 바꾼다 */
export function showToast(text: string, action?: Toast['action']) {
  useToastStore.setState({ toast: { id: nextId++, text, action } });
}

export const hideToast = (id: number) =>
  useToastStore.setState((s) => (s.toast?.id === id ? { toast: null } : s));
