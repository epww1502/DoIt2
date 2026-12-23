import {
  ASK_MS,
  cancelWant,
  closeDateSheet,
  closeWantToast,
  flushWants,
  isWantPending,
  openDateSheet,
  queueWant,
  showWantToast,
  useWantAskStore,
} from '@/lib/bucket/wantAsk';
import { notifySpace } from '@/lib/push';

jest.mock('@/lib/push', () => ({ notifySpace: jest.fn() }));

const send = notifySpace as jest.Mock;
let n = 0;
/** 이미 알린 항목은 다시 알리지 않아서 테스트마다 새 항목으로 */
const newAsk = () => ({ spaceId: 's', itemId: `i${n++}`, title: '등산' });
const press = (ask = newAsk()) => {
  showWantToast(ask);
  queueWant(ask.spaceId, ask.itemId);
  return ask;
};

beforeEach(() => {
  jest.useFakeTimers();
  send.mockClear();
});
afterEach(() => {
  flushWants();
  useWantAskStore.setState({ sheet: null });
  jest.useRealTimers();
});

describe('하고 싶어요 토스트와 알림', () => {
  it('토스트가 사라질 때 한 번만 알린다', () => {
    const { itemId } = press();
    jest.advanceTimersByTime(ASK_MS - 1);
    expect(send).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(send.mock.calls).toEqual([['s', 'wanted', [itemId]]]);
    expect(useWantAskStore.getState().toast).toBeNull();
  });

  it('그 사이에 다시 눌러 빼면 알리지 않는다', () => {
    const { itemId } = press();
    cancelWant(itemId);
    expect(useWantAskStore.getState().toast).toBeNull();
    jest.advanceTimersByTime(ASK_MS);
    expect(send).not.toHaveBeenCalled();
  });

  it('이어 누른 것은 하나로 묶고, 공간이 다르면 따로 알린다', () => {
    const a = press();
    jest.advanceTimersByTime(ASK_MS - 100);
    const b = press();
    const c = press({ ...newAsk(), spaceId: 't' });
    expect(useWantAskStore.getState().toast).toEqual(c);
    jest.advanceTimersByTime(ASK_MS);
    expect(send.mock.calls).toEqual([
      ['s', 'wanted', [a.itemId, b.itemId]],
      ['t', 'wanted', [c.itemId]],
    ]);
  });

  it('날을 고르는 동안은 기다렸다가 창이 닫힐 때 알린다', () => {
    const ask = press();
    openDateSheet(ask);
    jest.advanceTimersByTime(ASK_MS * 10);
    expect(send).not.toHaveBeenCalled();
    expect(isWantPending(ask.itemId)).toBe(true);
    closeDateSheet();
    expect(send.mock.calls).toEqual([['s', 'wanted', [ask.itemId]]]);
  });

  it('모두 되는 날 알림이 대신 갔으면 창을 닫아도 또 알리지 않는다', () => {
    const ask = press();
    openDateSheet(ask);
    cancelWant(ask.itemId);
    closeDateSheet();
    expect(send).not.toHaveBeenCalled();
  });

  it('닫기를 누르거나 앱을 내리면 바로 알린다', () => {
    press();
    closeWantToast();
    expect(send).toHaveBeenCalledTimes(1);
    openDateSheet(press());
    flushWants();
    expect(send).toHaveBeenCalledTimes(2);
    jest.advanceTimersByTime(ASK_MS);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('이미 알린 항목은 껐다 켜도 다시 알리지 않는다', () => {
    const ask = press();
    jest.advanceTimersByTime(ASK_MS);
    cancelWant(ask.itemId);
    press(ask);
    jest.advanceTimersByTime(ASK_MS);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
