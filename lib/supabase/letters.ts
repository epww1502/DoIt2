/** 기념일 편지 읽고 쓰기. 열리기 전의 편지는 서버가 쓴 사람에게만 준다 */
import type { Letter } from '@/lib/anniversary/letter';
import { noteFailure } from '@/lib/connection';
import { removePhoto, uploadPhoto } from '@/lib/supabase/bucketRemote';
import { supabase } from '@/lib/supabase/client';
import type { LetterRow } from '@/lib/supabase/database.types';

const table = () => supabase.from('anniversary_letters');

const fromRow = (row: LetterRow): Letter => ({
  id: row.id,
  spaceId: row.space_id,
  anniversaryId: row.anniversary_id,
  author: row.author,
  day: row.day,
  label: row.label,
  body: row.body,
  paper: row.paper,
  photoPath: row.photo_path,
  toName: row.to_name,
  fromName: row.from_name,
});

function check<T>({ data, error }: { data: T; error: unknown }) {
  if (!error) return data;
  noteFailure(error);
  throw error;
}

/** 이 기념일의 편지: 내가 쓴 것과 이미 열린 것. 최근 날부터 */
export async function fetchLetters(anniversaryId: string) {
  const rows = check(
    await table()
      .select('*')
      .eq('anniversary_id', anniversaryId)
      .order('day', { ascending: false })
  );
  return (rows ?? []).map(fromRow);
}

/** 지워졌거나 아직 열리지 않았으면 null */
export async function fetchLetter(id: string) {
  const row = check(await table().select('*').eq('id', id).maybeSingle());
  return row ? fromRow(row) : null;
}

/** 이미 열려서 더는 고칠 수 없는 편지 */
export class LetterOpenedError extends Error {}

/**
 * 봉투에 넣는다. 고치는 중이면 before가 있다.
 * 사진은 먼저 올리고, 편지를 저장하지 못하면 도로 지운다 (못 지운 것은 서버가 하루 뒤에 치운다)
 */
export async function saveLetter(
  letter: Omit<Letter, 'photoPath'>,
  photo: { uri?: string | null; path?: string | null } | null,
  before: Letter | null
) {
  const uploaded = photo?.uri
    ? await uploadPhoto(photo.uri, `letters/${letter.author}`)
    : null;
  const photoPath = uploaded ?? photo?.path ?? null;
  const fields = {
    day: letter.day,
    label: letter.label,
    body: letter.body,
    paper: letter.paper,
    photo_path: photoPath,
    to_name: letter.toName,
    from_name: letter.fromName,
  };
  try {
    if (before) {
      const changed = check(
        await table().update(fields).eq('id', letter.id).select('id')
      );
      if (!changed?.length) throw new LetterOpenedError();
    } else {
      check(
        await table().insert({
          ...fields,
          id: letter.id,
          space_id: letter.spaceId,
          anniversary_id: letter.anniversaryId,
        })
      );
    }
  } catch (e) {
    void removePhoto(uploaded).catch(() => {});
    throw e;
  }
  if (before?.photoPath && before.photoPath !== photoPath) {
    void removePhoto(before.photoPath).catch(() => {});
  }
}

/** 기념일 날짜가 바뀌었을 때 편지가 열릴 날만 옮긴다 */
export async function moveLetter(id: string, day: string, label: string) {
  const changed = check(
    await table().update({ day, label }).eq('id', id).select('id')
  );
  if (!changed?.length) throw new LetterOpenedError();
}

export async function deleteLetter(letter: Letter) {
  check(await table().delete().eq('id', letter.id));
  void removePhoto(letter.photoPath).catch(() => {});
}
