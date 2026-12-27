// 테마색을 아주 살짝 섞은 배경·카드·테두리 색.
// 설정에서 테마색을 바꾸면 화면 바탕도 같은 톤으로 함께 바뀐다.
// tailwind.config.js도 이 파일을 읽는다 (기본 테마색의 값을 :root 변수로 넣을 때).
// 그래서 '@/...' 경로 없이 이 파일만으로 동작해야 한다.

export type ThemeSurface = {
  /** 화면 바탕 */
  background: string;
  /** 카드·입력칸·탭바 바탕 */
  card: string;
  /** 카드 테두리 */
  border: string;
  /** 점선 테두리·흐린 선 */
  muted: string;
  /** 입력칸 테두리 */
  input: string;
};

function toRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: [number, number, number]) {
  return `#${[r, g, b]
    .map((v) => Math.round(v).toString(16).padStart(2, '0'))
    .join('')}`.toUpperCase();
}

/** base에 tint를 amount(0~1)만큼 섞는다 */
export function mixHex(base: string, tint: string, amount: number) {
  const a = toRgb(base);
  const b = toRgb(tint);
  return toHex([
    a[0] + (b[0] - a[0]) * amount,
    a[1] + (b[1] - a[1]) * amount,
    a[2] + (b[2] - a[2]) * amount,
  ]);
}

function luminance(hex: string) {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** 두 색의 명암비 (1~21). 글자는 4.5 이상이어야 읽기 편하다 */
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** 색감은 두고 밝기만 0~1로 (검정을 섞으면 탁해져서 HSL로 옮긴다) */
function withLightness(hex: string, l: number) {
  const [r, g, b] = toRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const light = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * light - 1));
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + 6) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h * 2) % 12;
    return (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255;
  };
  return toHex([f(0), f(8), f(4)]);
}

/** bg 위에서 읽히는, hex와 같은 색감의 색. from부터 밝기를 조금씩 옮겨 찾는다 */
function readable(hex: string, bg: string, from: number, step: number) {
  let l = from;
  let color = withLightness(hex, l);
  while (contrast(color, bg) < 4.8 && l + step >= 0 && l + step <= 1) {
    l += step;
    color = withLightness(hex, l);
  }
  return color;
}

/** 연한 바탕 위의 테마색 글자·아이콘 색 */
export function primaryText(primary: string, scheme: 'light' | 'dark') {
  const base = scheme === 'dark' ? '#1E1E22' : '#FFFFFF';
  const tint = mixHex(base, primary, scheme === 'dark' ? 0.24 : 0.16);
  return contrast(primary, tint) >= 4.8
    ? primary
    : readable(
        primary,
        tint,
        scheme === 'dark' ? 0.6 : 0.5,
        scheme === 'dark' ? 0.01 : -0.01
      );
}

/** 테마색으로 채운 버튼 위의 글자색: 같은 색감의 아주 짙은 색 */
export function onPrimary(primary: string) {
  return readable(primary, primary, 0.17, -0.01);
}

export function themeSurface(
  primary: string,
  scheme: 'light' | 'dark'
): ThemeSurface {
  if (scheme === 'dark') {
    return {
      background: mixHex('#141416', primary, 0.06),
      card: mixHex('#1E1E22', primary, 0.08),
      border: mixHex('#2E2E34', primary, 0.14),
      muted: mixHex('#55555C', primary, 0.14),
      input: mixHex('#2E2E34', primary, 0.14),
    };
  }
  return {
    background: mixHex('#FFFFFF', primary, 0.06),
    card: '#FFFFFF',
    border: mixHex('#EEEBE8', primary, 0.16),
    muted: mixHex('#D9D4CF', primary, 0.22),
    input: mixHex('#E4E0DC', primary, 0.18),
  };
}

/** '#5AB0FF' → '90 176 255' (CSS 변수 rgb(var(--x) / a)에 넣는 모양) */
export function surfaceVars(surface: ThemeSurface): Record<string, string> {
  const triple = (hex: string) => toRgb(hex).join(' ');
  return {
    '--color-bg': triple(surface.background),
    '--color-card': triple(surface.card),
    '--color-border': triple(surface.border),
    '--color-muted': triple(surface.muted),
    '--color-input': triple(surface.input),
  };
}
