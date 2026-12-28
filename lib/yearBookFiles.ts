/**
 * '한 해 전체 모으기'의 파일 만들기: 화면 찍기, 긴 이미지, PDF. 모두 폰의 임시 폴더에서만 다룬다.
 * 네이티브 부품은 쓸 때 불러온다 (그 부품이 없는 예전 앱에서 화면을 여는 것만으로 멈추지 않게).
 */
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import type { RefObject } from 'react';
import type { ViewInstance } from 'react-native';

import { jpegPdfWriter } from '@/lib/jpegPdf';

const FOLDER = 'year-book';

function bookFolder() {
  const folder = new Directory(Paths.cache, FOLDER);
  folder.create({ idempotent: true, intermediates: true });
  return folder;
}

/** 전에 만든 파일을 지운다 (공유가 끝나는 때를 알 수 없어서, 다음에 만들 때 치운다) */
export function clearBookFiles() {
  const folder = new Directory(Paths.cache, FOLDER);
  if (folder.exists) folder.delete();
}

const nextFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/**
 * 그려 둔 한 장을 찍는다. 이미 1080px 폭으로 그려 두어서 크기를 따로 주지 않는다
 * (크기를 주면 같은 그림을 한 번 더 만들어 메모리를 두 배로 쓴다).
 */
export async function takeSheet(
  ref: RefObject<ViewInstance | null>,
  format: 'png' | 'jpg'
) {
  const { captureRef } = await import('react-native-view-shot');
  // 마지막 사진이 화면에 그려질 틈을 준다
  await nextFrame();
  await nextFrame();
  return captureRef(ref, {
    format,
    quality: format === 'jpg' ? 0.9 : 1,
    // 아이폰: 화면보다 큰 그림은 기본 방식(GPU)이 비어 나올 수 있어 직접 그리게 한다
    useRenderInContext: true,
  });
}

/** 찍은 긴 이미지를 알아볼 이름으로 옮긴다 */
export async function keepImage(
  uri: string,
  name: string,
  index: number,
  count: number
) {
  const target = new File(
    bookFolder(),
    count > 1 ? `${name}-${index + 1}.png` : `${name}.png`
  );
  await new File(uri).move(target);
  return target.uri;
}

export const keepBookImage = (
  uri: string,
  year: number,
  index: number,
  count: number
) => keepImage(uri, `doit2-${year}`, index, count);

export const startBookPdf = (year: number) =>
  startPdf(`doit2-${year}`, `${year}년 돌아보기 · DoIt2`);

/** 쪽을 하나씩 받아 파일에 바로 이어 쓴다 (쪽이 많아도 메모리에는 한 쪽만) */
export function startPdf(name: string, title: string) {
  const file = new File(bookFolder(), `${name}.pdf`);
  file.create({ overwrite: true });
  const handle = file.open(FileMode.WriteOnly);
  const writer = jpegPdfWriter(title);
  let open = true;
  const write = async (chunks: Uint8Array[]) => {
    for (const chunk of chunks) await handle.writeBytes(chunk);
  };
  const close = () => {
    if (!open) return;
    open = false;
    handle.close();
  };
  let started = false;
  return {
    async add(jpegUri: string) {
      if (!started) {
        started = true;
        await write(writer.start());
      }
      const shot = new File(jpegUri);
      await write(writer.addPage(await shot.bytes()));
      shot.delete();
    },
    async finish() {
      await write(writer.finish());
      close();
      return file.uri;
    },
    close,
  };
}

/** 사진 앨범에 저장한다. 권한을 받지 못했으면 false */
export async function saveToAlbum(uris: string[]) {
  const MediaLibrary = await import('expo-media-library');
  const { granted } = await MediaLibrary.requestPermissionsAsync(true);
  if (!granted) return false;
  for (const uri of uris) await MediaLibrary.Asset.create(uri);
  return true;
}

export const shareBookFile = (uri: string, year: number) =>
  shareFile(
    uri,
    `${year}년 돌아보기 ${uri.endsWith('.pdf') ? 'PDF' : '이미지'} 보내기`
  );

export async function shareFile(uri: string, dialogTitle: string) {
  const pdf = uri.endsWith('.pdf');
  const Sharing = await import('expo-sharing');
  await Sharing.shareAsync(uri, {
    mimeType: pdf ? 'application/pdf' : 'image/png',
    UTI: pdf ? 'com.adobe.pdf' : 'public.png',
    dialogTitle,
  });
}
