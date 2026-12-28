"""App Store 스크린샷 만들기: raw/ 의 시뮬레이터 캡처(1320x2868)를 파란 배경 + 제목 + 폰 틀로 감싼다.

필요: Pillow (pip install Pillow)
실행: python app-store/make_screenshots.py
시안: python app-store/make_screenshots.py <캡처 폴더> <나올 폴더>  (스토어 이미지는 그대로 둔다)
"""

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
FONTS = ROOT.parent / 'assets' / 'fonts'
W, H = 1320, 2868  # iPhone 6.9인치
# 6.3인치 칸용. 비율이 0.06%만 달라서 6.9인치 완성본을 그대로 줄인다
SMALL = ('screenshots-6.3', (1206, 2622))
BG = '#5AB0FF'
FRAME = '#9ED0FF'

SHOTS = [
    ('01-bucketlist', '가고 싶은 곳, 해보고 싶은 일', '함께 담아두는 우리의 버킷리스트'),
    ('02-pick', '오늘 뭐 하지? 고민될 땐 뽑기', '비 오는 날엔 실외는 빼고 골라줘요'),
    ('03-done', '함께한 순간을 기록해요', '별점과 한 줄 후기로 남겨요'),
    ('04-map', '함께 다녀온 곳을 지도에', '가본 곳이 하나씩 핀으로 쌓여요'),
    ('05-calendar', '달력으로 돌아보는 우리', '함께한 날이 한눈에 보여요'),
    ('06-memories', '추억을 모아봐요', '달마다 얼마나 함께했는지 한눈에'),
    # 0.3.1부터: 새 빌드에서 찍어 raw/에 넣는다. 파일이 없으면 건너뛴다
    ('07-widget', '홈 화면에서 바로 봐요', '1년 전 오늘과 다가오는 날까지'),
    ('08-share', '보던 곳을 바로 담아요', '다른 앱에서 공유만 누르면 돼요'),
]

title_font = ImageFont.truetype(str(FONTS / 'Pretendard-Bold.otf'), 104)
sub_font = ImageFont.truetype(str(FONTS / 'Pretendard-SemiBold.otf'), 58)

# 폰 화면 크기와 위치
SCALE = 0.74
SW, SH = round(W * SCALE), round(H * SCALE)
BORDER = 20
RADIUS = 120
SX, SY = (W - SW) // 2, 600


def rounded_mask(size, radius):
    mask = Image.new('L', size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), radius, fill=255)
    return mask


def make(name, title, sub, raw, to):
    canvas = Image.new('RGB', (W, H), BG)
    draw = ImageDraw.Draw(canvas)
    draw.text((W / 2, 260), title, font=title_font, fill='white', anchor='mm')
    draw.text((W / 2, 400), sub, font=sub_font, fill='#E6F3FF', anchor='mm')

    # 폰 틀: 연한 테두리 → 화면
    draw.rounded_rectangle(
        (SX - BORDER, SY - BORDER, SX + SW + BORDER, SY + SH + BORDER),
        RADIUS + BORDER,
        fill=FRAME,
    )
    screen = Image.open(raw / f'{name}.png').convert('RGB').resize((SW, SH), Image.LANCZOS)
    canvas.paste(screen, (SX, SY), rounded_mask((SW, SH), RADIUS))

    outs = []
    for folder, size in [('screenshots', (W, H)), SMALL]:
        out = to / folder / f'{name}.png'
        canvas.resize(size, Image.LANCZOS).save(out)
        assert Image.open(out).size == size, f'{out} 크기가 {size}가 아니다'
        outs.append(out)
    return outs


if __name__ == '__main__':
    raw, to = map(Path, sys.argv[1:3]) if len(sys.argv) > 2 else (ROOT / 'raw', ROOT)
    for folder in ('screenshots', SMALL[0]):
        (to / folder).mkdir(parents=True, exist_ok=True)
    for shot in SHOTS:
        if (raw / f'{shot[0]}.png').exists():
            print(*make(*shot, raw, to), sep='\n')
        else:
            print(f'{shot[0]}: 캡처가 없어 건너뜀')
