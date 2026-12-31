import { useSettingsStore } from '@/store/useSettingsStore';
import { useSpace } from '@/store/useSpaceStore';

/**
 * 이 공간을 쓰는 사람 수. 앱을 막 켜서 공간 목록을 아직 못 받았으면 지난번에 본 수를 쓰고,
 * 그것도 없으면 null (아직 모른다)
 */
export function useMemberCount(spaceId: string | null): number | null {
  const now = useSpace(spaceId)?.memberCount;
  const known = useSettingsStore(
    (s) => s.knownSpaces.find((k) => k.id === spaceId)?.memberCount
  );
  return spaceId === null ? 1 : (now ?? known ?? null);
}
