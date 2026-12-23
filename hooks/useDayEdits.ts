import { useState } from 'react';

const NO_EDITS = { add: [] as string[], remove: [] as string[] };

/**
 * 되는 날을 고르는 중에 넣은 날·뺀 날 (저장을 눌러야 서버에 올린다).
 * 저장된 내 날을 통째로 들고 있지 않고 바꾼 것만 들고 있어서, 저장된 날이 늦게 와도 그대로 보인다
 */
export function useDayEdits(savedDays: string[]) {
  const [edits, setEdits] = useState(NO_EDITS);
  const saved = new Set(savedDays);
  const toAdd = edits.add.filter((d) => !saved.has(d));
  const toRemove = edits.remove.filter((d) => saved.has(d));
  const removing = new Set(toRemove);
  /** 지금 보여줄 내 날 */
  const shownMine = new Set(
    [...savedDays, ...toAdd].filter((d) => !removing.has(d))
  );

  const changeDays = (days: string[], on: boolean) =>
    setEdits((prev) => {
      const add = new Set(prev.add);
      const remove = new Set(prev.remove);
      for (const d of days) {
        (on ? add : remove).add(d);
        (on ? remove : add).delete(d);
      }
      return { add: [...add].sort(), remove: [...remove].sort() };
    });

  return {
    shownMine,
    toAdd,
    toRemove,
    dirty: toAdd.length + toRemove.length > 0,
    changeDays,
    resetEdits: () => setEdits(NO_EDITS),
  };
}
