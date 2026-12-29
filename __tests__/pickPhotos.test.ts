import { pickPhotos } from '@/lib/bucket/photo';

const mockLaunch = jest.fn();
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: () => mockLaunch(),
}));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: (uri: string) => ({
      resize: jest.fn(),
      renderAsync: async () => {
        if (uri.includes('bad')) throw new Error('cannot read');
        return { saveAsync: async () => ({ uri: `${uri}.small` }) };
      },
    }),
  },
}));
jest.mock('expo-file-system', () => ({
  Paths: { document: 'doc' },
  Directory: class {
    create() {}
  },
  File: class {
    uri: string;
    exists = false;
    constructor(...parts: unknown[]) {
      this.uri = String(parts[parts.length - 1]);
    }
    async copy() {}
  },
}));

const picked = (...uris: string[]) => ({
  canceled: false,
  assets: uris.map((uri) => ({ uri, width: 100, height: 100 })),
});

describe('사진 여러 장 고르기', () => {
  it('한 장이 안 돼도 나머지는 받고, 몇 장이 안 됐는지 알려준다', async () => {
    mockLaunch.mockResolvedValue(picked('a', 'bad', 'c'));
    const { uris, failed } = await pickPhotos(5);
    expect(uris).toHaveLength(2);
    expect(failed).toBe(1);
  });

  it('모두 안 되면 실패로 알린다', async () => {
    mockLaunch.mockResolvedValue(picked('bad1', 'bad2'));
    await expect(pickPhotos(5)).rejects.toThrow('cannot read');
  });

  it('취소하면 아무것도 없다', async () => {
    mockLaunch.mockResolvedValue({ canceled: true, assets: null });
    expect(await pickPhotos(5)).toEqual({
      uris: [],
      days: [],
      failed: 0,
    });
  });

  it('넣은 사진의 찍은 날을 같은 순서로 알려준다', async () => {
    const at = (uri: string, day?: string) => ({
      uri,
      width: 100,
      height: 100,
      exif: day ? { DateTimeOriginal: `${day} 10:00:00` } : null,
    });
    mockLaunch.mockResolvedValue({
      canceled: false,
      assets: [at('a', '2026:05:03'), at('bad', '2026:05:09'), at('c')],
    });
    expect((await pickPhotos(5)).days).toEqual(['2026-05-03', null]);
  });
});
