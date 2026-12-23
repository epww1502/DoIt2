/**
 * '나만 보기' 휴지통: 서버가 없어서 이 휴대폰에 48시간 동안 남겨 둔다 (사진 파일도 그대로).
 * 공간 휴지통은 lib/trash.ts (서버).
 */
import type { BucketItem } from './types';

/** 휴지통에 남아 있는 시간 (공간 휴지통도 같다) */
export const TRASH_HOURS = 48;
const KEEP_MS = TRASH_HOURS * 60 * 60 * 1000;

export type LocalTrashed = {
  item: BucketItem;
  /** 지운 시각 (ISO) */
  deletedAt: string;
};

export function trashExpiresAt(deletedAt: string) {
  return new Date(Date.parse(deletedAt) + KEEP_MS).toISOString();
}

/** 아직 되살릴 수 있는 것과 시간이 지난 것으로 나눈다 */
export function splitTrash(trash: LocalTrashed[], now: number) {
  const kept: LocalTrashed[] = [];
  const expired: LocalTrashed[] = [];
  for (const t of trash) {
    (Date.parse(t.deletedAt) + KEEP_MS > now ? kept : expired).push(t);
  }
  return { kept, expired };
}
