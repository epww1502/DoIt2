/** 눈 오는 날 화면에서 뛰어다니는 강아지의 자리 계산 */

/** 1초에 가는 거리 (dp) */
const SPEED = 75;
/** 한 번 폴짝 뛰는 시간 */
const HOP_MS = 420;

/** 갔다가 돌아오는 데 걸리는 시간 */
export function lapMs(range: number) {
  return Math.max(2000, Math.round(((range * 2) / SPEED) * 1000));
}

/** 한 바퀴에 뛰는 횟수. 짝수라서 양 끝에서 늘 땅을 딛고 뒤돈다 */
export function hopCount(lap: number) {
  return Math.max(2, Math.round(lap / HOP_MS / 2) * 2);
}

/** 한 바퀴 중 t(0~1)일 때: x는 왼쪽 끝 0 ~ 오른쪽 끝 1, right는 오른쪽을 보는지 */
export function puppyAt(t: number) {
  'worklet';
  return t < 0.5 ? { x: t * 2, right: true } : { x: 2 - t * 2, right: false };
}
