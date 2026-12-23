/**
 * 휴지통에 보관한 항목(snapshot)에서 지울 사진 경로를 찾는다.
 * snapshot의 글자는 사용자가 넣은 것이라, 그 공간 폴더 바로 아래의 사진 모양({공간 id}/{uuid}.확장자)만 받는다.
 * 그러지 않으면 다른 공간 사진의 경로를 적어 두고 서버가 대신 지우게 할 수 있다.
 */
export function photoPathsIn(snapshot: unknown, spaceId: string): string[] {
  const found = new Set<string>();
  const visit = (value: unknown) => {
    if (typeof value === 'string') {
      const [folder, file, ...rest] = value.split('/');
      if (
        folder === spaceId &&
        rest.length === 0 &&
        /^[0-9a-f-]{36}\.[a-z0-9]{1,5}$/i.test(file ?? '')
      ) {
        found.add(value);
      }
    } else if (value && typeof value === 'object') {
      Object.values(value).forEach(visit);
    }
  };
  visit(snapshot);
  return [...found];
}
