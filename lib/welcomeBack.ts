import dayjs from 'dayjs';

/** 곧 지워진다는 알림이 가는 때와 같다 (supabase claim_inactive_accounts) */
const AWAY_MONTHS = 5;

/** 오래 안 열었다가 같은 계정으로 돌아왔는지 */
export function cameBack(
  last: { at: string; userId: string } | null,
  userId: string,
  now = dayjs()
) {
  return (
    last?.userId === userId &&
    dayjs(last.at).isBefore(now.subtract(AWAY_MONTHS, 'month'))
  );
}
