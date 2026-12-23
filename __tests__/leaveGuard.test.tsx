import { useEffect } from 'react';
import { act, create } from 'react-test-renderer';

import { useLeaveGuard } from '@/hooks/useLeaveGuard';

let mockPrevent = false;
let mockTry: (e: { repeat: () => void }) => void = () => {};
const mockBack = jest.fn();
const mockDisable = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: () => mockBack() },
  usePreventRemove: (prevent: boolean, cb: typeof mockTry) => {
    mockPrevent = prevent;
    mockTry = cb;
    return mockDisable;
  },
}));
const mockAlert = jest.fn();
jest.mock('@/lib/dialog', () => ({
  showAlert: (...args: unknown[]) => mockAlert(...args),
}));

const onLeave = jest.fn();
const leave = () => onLeave.mock.lastCall[0]();
const onDiscard = jest.fn();
function Form(props: { dirty: boolean; saving?: boolean }) {
  const guard = useLeaveGuard({ ...props, onDiscard });
  useEffect(() => {
    onLeave(guard);
  });
  return null;
}
const render = (props: { dirty: boolean; saving?: boolean }) =>
  act(async () => {
    create(<Form {...props} />);
  });

beforeEach(() => jest.clearAllMocks());

it('쓰던 것이 없으면 막지 않는다', async () => {
  await render({ dirty: false });
  expect(mockPrevent).toBe(false);
});

it("쓰던 것이 있으면 묻고, '나가기'를 눌러야 정리하고 나간다", async () => {
  await render({ dirty: true });
  const repeat = jest.fn();
  await act(async () => mockTry({ repeat }));
  expect(repeat).not.toHaveBeenCalled();
  const buttons = mockAlert.mock.calls[0][2];
  await act(async () => buttons[1].onPress());
  expect(onDiscard).toHaveBeenCalledTimes(1);
  expect(repeat).toHaveBeenCalledTimes(1);
  expect(mockPrevent).toBe(false);
});

it('저장하고 나갈 때는 묻지 않고, 두 번 불러도 한 번만 뒤로 간다', async () => {
  await render({ dirty: true });
  await act(async () => leave());
  await act(async () => leave());
  expect(mockAlert).not.toHaveBeenCalled();
  expect(onDiscard).not.toHaveBeenCalled();
  expect(mockDisable).toHaveBeenCalled();
  expect(mockBack).toHaveBeenCalledTimes(1);
});

it('저장하는 중에 나가면 사진을 지우지 않고 보내고, 저장이 끝나도 또 닫지 않는다', async () => {
  await render({ dirty: true, saving: true });
  const repeat = jest.fn();
  await act(async () => mockTry({ repeat }));
  expect(repeat).toHaveBeenCalledTimes(1);
  expect(onDiscard).not.toHaveBeenCalled();
  await act(async () => leave());
  expect(mockBack).not.toHaveBeenCalled();
});
