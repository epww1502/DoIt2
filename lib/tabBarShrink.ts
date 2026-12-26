/** 이만큼은 움직여야 방향이 바뀐 것으로 본다 (손이 떨려서 깜빡이지 않게) */
const TURN = 8;
/** 맨 위 근처에서는 늘 펼쳐 둔다 */
const TOP = 16;

export type ShrinkState = {
  /** 마지막으로 방향을 정한 자리 */
  y: number;
  /** 작아졌는지 */
  shrunk: boolean;
};

/**
 * 스크롤 위치 → 탭바를 작게 할지. 아래로 내리면 작아지고 위로 올리면 펼쳐진다.
 * max: 끝까지 내렸을 때의 위치. 끝에서 튕겨 돌아오는 것은 올린 것으로 보지 않는다
 */
export function nextShrink(
  prev: ShrinkState,
  offset: number,
  max: number
): ShrinkState {
  const y = Math.min(Math.max(offset, 0), Math.max(max, 0));
  if (y <= TOP) return { y, shrunk: false };
  if (Math.abs(y - prev.y) < TURN) return prev;
  return { y, shrunk: y > prev.y };
}
