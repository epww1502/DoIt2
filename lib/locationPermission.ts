/**
 * 날씨에 쓸 위치 권한이 지금 어떤 상태인지.
 * go: 바로 쓴다 / ask: 아직 물어볼 수 있다 (버튼을 누르면 묻는다) / denied: 폰 설정에서만 켤 수 있다
 */
export function locationStep(permission: {
  granted: boolean;
  canAskAgain: boolean;
}): 'go' | 'ask' | 'denied' {
  if (permission.granted) return 'go';
  return permission.canAskAgain ? 'ask' : 'denied';
}
