// AI 하루 한도. Deno와 앱 테스트(jest)가 같이 쓰므로 순수 함수만 둔다.

/** 눌러서 쓰는 기능(쪼개기·여러 개 담기·추천)의 하루 횟수 (넉넉할 때) */
const DAILY_LIMIT = 10;
/**
 * 모든 사람이 합쳐서 하루에 쓸 수 있는 횟수. 한 사람 한도는 익명 계정을 새로 만들면 피할 수 있어서,
 * 누가 그렇게 해도 하루 요금이 이 횟수만큼에서 멈추게 한다. 쓰는 사람이 늘면 올린다.
 */
export const GLOBAL_DAILY_LIMIT = 200;

/**
 * 지금 한 사람의 하루 한도. 전체 횟수가 얼마 안 남으면 줄여서, 몇 사람이 남은 것을 다 쓰지 않게 한다.
 * 부를 때 막는 한도와 'AI 사용량'에 보여 주는 한도가 같아야 하므로 둘 다 이 값을 쓴다.
 */
export function dailyLimit(usedByAll: number): number {
  const left = GLOBAL_DAILY_LIMIT - usedByAll;
  if (left > GLOBAL_DAILY_LIMIT * 0.5) return DAILY_LIMIT;
  if (left > GLOBAL_DAILY_LIMIT * 0.2) return 5;
  return left > 0 ? 2 : 0;
}

/** 'AI 사용량'에 보여 줄 횟수. 남은 횟수가 실제로 쓸 수 있는 것보다 많아 보이지 않게 한다 */
export function shownQuota(used: number, usedByAll: number) {
  const left = Math.max(
    0,
    Math.min(dailyLimit(usedByAll) - used, GLOBAL_DAILY_LIMIT - usedByAll)
  );
  return { used, limit: used + left };
}
