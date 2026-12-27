import { useEffect, useRef, useState } from 'react';
import { PixelRatio, View, type ViewInstance } from 'react-native';

import { LetterContent, lineOf } from '@/components/letter/LetterContent';
import { PaperBackground } from '@/components/letter/PaperBackground';
import {
  IMAGE_LINES,
  paperOf,
  PDF_LINES,
  splitLines,
  type Letter,
} from '@/lib/anniversary/letter';
import { showAlert } from '@/lib/dialog';
import { trackStep } from '@/lib/steps';
import { showToast } from '@/lib/toast';
import {
  clearBookFiles,
  keepImage,
  saveToAlbum,
  shareFile,
  startPdf,
  takeSheet,
} from '@/lib/yearBookFiles';

export type KeepKind = 'image' | 'pdf';

/** 저장할 그림의 너비 (px) */
const PIXEL_WIDTH = 1080;
/** 사진을 기다리는 시간. 넘으면 사진 없이 만든다 */
const PHOTO_WAIT_MS = 15000;

/** 한 장의 모양 (디자인 너비 기준). A4는 줄 17개가 들어가게 여백을 잡는다 */
const SHAPE = {
  image: { width: 360, side: 26, lines: IMAGE_LINES },
  pdf: { width: 480, side: 40, lines: PDF_LINES },
} as const;
const A4 = 297 / 210;

type Job = {
  id: number;
  kind: KeepKind;
  /** null이면 전체 높이를 재는 중 */
  sheet: { from: number; lines: number } | null;
  done: (value: number) => void;
};

/**
 * 편지 간직하기: 보이는 편지지 그대로 긴 이미지나 A4 PDF로 만든다.
 * 한 장씩만 화면 뒤에 그려 찍는다. sheet를 화면 맨 뒤에 놓고(내용이 덮는다) keep을 부른다.
 */
export function useKeepLetter(letter: Letter | null) {
  const [busy, setBusy] = useState<KeepKind | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const jobId = useRef(0);
  const ref = useRef<ViewInstance | null>(null);
  const left = useRef(false);
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
      cancel.current?.();
    };
  }, []);

  /** 뒤에서 그리고 답을 기다린다: 높이를 잴 때는 높이, 찍을 때는 빠진 사진 수 */
  const draw = (kind: KeepKind, sheet: Job['sheet']) =>
    new Promise<number>((resolve, reject) => {
      if (left.current) return reject(new Error('left'));
      const timer = setTimeout(() => resolve(sheet ? 1 : 0), PHOTO_WAIT_MS);
      cancel.current = () => {
        clearTimeout(timer);
        reject(new Error('left'));
      };
      jobId.current += 1;
      setJob({
        id: jobId.current,
        kind,
        sheet,
        done: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
      });
    });

  const keep = async (kind: KeepKind) => {
    if (busy || !letter) return;
    setBusy(kind);
    try {
      clearBookFiles();
      const height = await draw(kind, null);
      if (height <= 0) throw new Error('not measured');
      const total = Math.round(height / lineOf(unitOf(kind)));
      const sheets = splitLines(total, SHAPE[kind].lines, kind === 'pdf');
      const name = `doit2-letter-${letter.day}`;
      const files: string[] = [];
      let missing = 0;
      const pdf =
        kind === 'pdf' ? startPdf(name, `${letter.label} 편지 · DoIt2`) : null;
      try {
        for (const [i, sheet] of sheets.entries()) {
          const lost = await draw(kind, sheet);
          // 사진은 첫 장에만 있다
          if (i === 0) missing = lost;
          const uri = await takeSheet(ref, pdf ? 'jpg' : 'png');
          if (pdf) await pdf.add(uri);
          else files.push(await keepImage(uri, name, i, sheets.length));
        }
        if (pdf) files.push(await pdf.finish());
      } finally {
        pdf?.close();
      }
      setJob(null);
      if (left.current) return;
      if (kind === 'image') {
        if (!(await saveToAlbum(files))) {
          showAlert(
            '사진 저장 권한이 필요해요',
            '휴대폰 설정에서 DoIt2의 사진 권한을 허용해주세요.'
          );
          return;
        }
      } else {
        await shareFile(files[0], `${letter.label} 편지 PDF 보내기`);
      }
      trackStep('anniversary_letter', `save_${kind}`);
      if (missing > 0) {
        showAlert(
          '사진이 빠졌어요',
          '사진을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 해 보세요.'
        );
      } else if (kind === 'image') {
        showToast(
          files.length > 1
            ? `이미지 ${files.length}장을 앨범에 저장했어요`
            : '사진 앨범에 저장했어요'
        );
      }
    } catch (e) {
      if (left.current) return;
      console.warn('[letter]', kind, e);
      showAlert(
        kind === 'image' ? '저장하지 못했어요' : 'PDF를 만들지 못했어요',
        '잠시 뒤에 다시 해보세요.'
      );
    } finally {
      setJob(null);
      setBusy(null);
    }
  };

  const sheet =
    job && letter ? (
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ position: 'absolute', left: 0, top: 0 }}
      >
        <View ref={ref} collapsable={false}>
          <Sheet key={job.id} letter={letter} job={job} />
        </View>
      </View>
    ) : null;

  return { busy, keep, sheet };
}

const unitOf = (kind: KeepKind) =>
  PIXEL_WIDTH / PixelRatio.get() / SHAPE[kind].width;

/** 저장할 한 장: 전체 편지를 줄 단위로 밀어 올려 그 장에 들어갈 줄만 보인다 */
function Sheet({ letter, job }: { letter: Letter; job: Job }) {
  const { kind, sheet, done } = job;
  const shape = SHAPE[kind];
  const unit = unitOf(kind);
  const width = PIXEL_WIDTH / PixelRatio.get();
  const line = lineOf(unit);
  const photo = letter.photoPath ? { path: letter.photoPath } : null;
  const content = (
    <LetterContent
      letter={letter}
      photo={photo}
      width={width - shape.side * 2 * unit}
      unit={unit}
      onPhotoSettled={sheet ? (ok) => done(ok ? 0 : 1) : undefined}
      onHeight={(height) => {
        if (!sheet) done(height);
        // 사진이 없으면 그려진 것으로 바로 찍는다
        else if (!photo) done(0);
      }}
    />
  );
  const lines = sheet?.lines ?? 1;
  const height =
    kind === 'pdf' ? Math.round(width * A4) : line * lines + line * 3;
  const pad = (height - line * lines) / 2;
  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      <PaperBackground paper={paperOf(letter.paper)} unit={unit} />
      <View
        style={{
          marginTop: pad,
          marginLeft: shape.side * unit,
          height: line * lines,
          // 기울인 사진과 그림자가 옆으로 조금 나온다
          marginRight: 0,
          overflow: 'hidden',
        }}
      >
        <View style={{ position: 'absolute', top: -(sheet?.from ?? 0) * line }}>
          {content}
        </View>
      </View>
    </View>
  );
}
