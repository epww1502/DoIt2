/**
 * 뒤집는 동안의 카드 폭 (1 → 0 → 1). 입체 회전(rotateY)을 쓰면 아이폰이 카드 뒤의
 * 화면까지 앞뒤로 갈라 그려서 절반이 사라진다. 그래서 폭만 좁혔다 편다.
 */
export function flipWidth(flip: number) {
  'worklet';
  return Math.max(0.01, Math.abs(Math.cos(flip * Math.PI)));
}
