import {
  homeTip,
  inviteCodeFromText,
  nextFeatureTip,
  needsWelcome,
  STARTERS,
  WHO_OPTIONS,
} from '@/lib/onboarding';
import { SPACE_ICON } from '@/constants/spaceIcon';
import { joinRouteFromUrl } from '@/lib/inviteLink';

describe('inviteCodeFromText', () => {
  it('초대 글에서 코드를 찾는다', () => {
    expect(
      inviteCodeFromText(
        "DoIt2에서 '우리 둘' 버킷리스트 같이 쓰자 ✨\nhttps://doit2app.github.io/join.html?c=AB12CD&s=x\n초대 코드: AB12CD"
      )
    ).toBe('AB12CD');
  });

  it('초대 페이지가 복사해 주는 글에서 찾는다', () => {
    expect(inviteCodeFromText('DoIt2 초대 코드: ab12cd')).toBe('AB12CD');
  });

  it('초대 링크만 있어도 찾는다', () => {
    expect(
      inviteCodeFromText('https://doit2app.github.io/join.html?s=a&c=ZZ99ZZ')
    ).toBe('ZZ99ZZ');
  });

  it('코드만 복사했으면 그대로 쓴다', () => {
    expect(inviteCodeFromText(' ab12cd \n')).toBe('AB12CD');
  });

  it('상관없는 글에서는 뽑지 않는다', () => {
    expect(inviteCodeFromText('오늘 저녁 뭐 먹지 123456 원')).toBe('');
    expect(inviteCodeFromText('초대 코드: ABC1234')).toBe('');
    expect(inviteCodeFromText('')).toBe('');
    expect(inviteCodeFromText(null)).toBe('');
  });
});

describe('needsWelcome', () => {
  const fresh = { welcomed: false, settled: true, spaceCount: 0, itemCount: 0 };

  it('처음 켠 사람에게만 보여준다', () => {
    expect(needsWelcome(fresh)).toBe(true);
  });

  it('이미 봤으면 다시 보여주지 않는다', () => {
    expect(needsWelcome({ ...fresh, welcomed: true })).toBe(false);
  });

  it('쓰던 사람(공간이나 담은 것이 있음)에게는 보여주지 않는다', () => {
    expect(needsWelcome({ ...fresh, spaceCount: 1 })).toBe(false);
    expect(needsWelcome({ ...fresh, itemCount: 3 })).toBe(false);
  });

  it('공간 확인이 끝나기 전에는 판단하지 않는다', () => {
    expect(needsWelcome({ ...fresh, settled: false })).toBe(false);
  });
});

describe('처음에 보여주는 예시', () => {
  it('고를 수 있는 사람마다 예시가 있고, 종류가 카테고리와 맞는다', () => {
    const placeCategories = ['food', 'cafe', 'trip', 'activity', 'culture'];
    for (const who of WHO_OPTIONS) {
      const starters = STARTERS[who.key];
      expect(starters.length).toBeGreaterThanOrEqual(6);
      expect(new Set(starters.map((s) => s.title)).size).toBe(starters.length);
      for (const s of starters) {
        expect(s.kind).toBe(
          placeCategories.includes(s.category) ? 'place' : 'activity'
        );
      }
    }
  });

  it('이모지 글자 대신 선 아이콘으로 보이고, 만든 공간도 같은 아이콘이다', () => {
    for (const who of WHO_OPTIONS) {
      expect(SPACE_ICON[who.emoji]).toBeDefined();
      if (who.spaceEmoji) expect(who.spaceEmoji).toBe(who.emoji);
    }
  });

  it('함께 쓰는 선택지에는 만들어 줄 공간 이름이 있다', () => {
    for (const who of WHO_OPTIONS) {
      expect(Boolean(who.spaceName)).toBe(who.key !== 'solo');
    }
  });
});

describe('homeTip', () => {
  const base = {
    guided: true,
    todoCount: 0,
    doneCount: 0,
    pickTried: false,
    pickTipDismissed: false,
    recordTipDismissed: false,
    weekendAsk: false,
  };

  it('전부터 쓰던 사람에게는 안내하지 않는다', () => {
    expect(homeTip({ ...base, guided: false, todoCount: 5 })).toBeNull();
  });

  it('주말 알림을 물을 수 있으면 먼저 묻는다 (전부터 쓰던 사람도, 담은 게 있을 때만)', () => {
    const ask = { ...base, weekendAsk: true };
    expect(homeTip({ ...ask, todoCount: 5 })).toBe('weekend');
    expect(homeTip({ ...ask, guided: false, todoCount: 1 })).toBe('weekend');
    expect(homeTip(ask)).toBeNull();
  });

  it('담은 게 없으면 안내하지 않는다', () => {
    expect(homeTip(base)).toBeNull();
  });

  it('하나라도 담았고 기록이 없으면 기록을 권한다', () => {
    expect(homeTip({ ...base, todoCount: 1 })).toBe('record');
  });

  it('3개 넘게 쌓이면 뽑기를 먼저 권한다', () => {
    expect(homeTip({ ...base, todoCount: 3 })).toBe('pick');
  });

  it('뽑아 봤거나 닫았으면 기록 안내로 넘어간다', () => {
    expect(homeTip({ ...base, todoCount: 5, pickTried: true })).toBe('record');
    expect(homeTip({ ...base, todoCount: 5, pickTipDismissed: true })).toBe(
      'record'
    );
  });

  it('기록을 남겼거나 닫았으면 더 안내하지 않는다', () => {
    const picked = { ...base, todoCount: 5, pickTried: true };
    expect(homeTip({ ...picked, doneCount: 1 })).toBeNull();
    expect(homeTip({ ...picked, recordTipDismissed: true })).toBeNull();
  });

  it('앞의 안내가 다 끝나면 기능 안내를 보여준다 (전부터 쓰던 사람도, 담은 게 있을 때만)', () => {
    const done = { ...base, todoCount: 5, pickTried: true, doneCount: 1 };
    expect(homeTip({ ...done, featureTip: 'widget' })).toBe('widget');
    expect(homeTip({ ...done, guided: false, featureTip: 'share' })).toBe(
      'share'
    );
    expect(homeTip({ ...base, todoCount: 1, featureTip: 'widget' })).toBe(
      'record'
    );
    expect(homeTip({ ...base, featureTip: 'widget' })).toBeNull();
  });
});

describe('nextFeatureTip', () => {
  const base = {
    seen: [] as string[],
    last: null,
    today: '2026-12-28',
    hasGoal: false,
  };

  it('위젯부터 차례로, 캘린더는 날짜를 정한 항목이 있을 때만', () => {
    expect(nextFeatureTip(base)).toBe('widget');
    const seen = ['widget', 'share', 'shortcut'];
    expect(nextFeatureTip({ ...base, seen })).toBeNull();
    expect(nextFeatureTip({ ...base, seen, hasGoal: true })).toBe('calendar');
  });

  it('떠 있는 것은 닫을 때까지 그대로, 닫으면 3일 쉬고 다음 것', () => {
    const last = { tip: 'widget' as const, day: '2026-12-28' };
    expect(nextFeatureTip({ ...base, last, today: '2027-01-05' })).toBe(
      'widget'
    );
    const seen = ['widget'];
    expect(nextFeatureTip({ ...base, seen, last, today: '2026-12-30' })).toBe(
      null
    );
    expect(nextFeatureTip({ ...base, seen, last, today: '2026-12-31' })).toBe(
      'share'
    );
  });
});

describe('joinRouteFromUrl', () => {
  it('초대 링크를 초대 코드 화면으로 바꾼다', () => {
    expect(
      joinRouteFromUrl(
        'https://doit2app.github.io/join.html?c=ab12cd&s=%EC%9A%B0%EB%A6%AC&e=x'
      )
    ).toBe('/space/join?code=AB12CD');
    expect(joinRouteFromUrl('/join.html?c=ZZ99ZZ')).toBe(
      '/space/join?code=ZZ99ZZ'
    );
  });

  it('코드가 없거나 이상하면 빈 초대 코드 화면으로 보낸다', () => {
    expect(joinRouteFromUrl('https://doit2app.github.io/join.html')).toBe(
      '/space/join'
    );
    expect(joinRouteFromUrl('/join.html?c=abc')).toBe('/space/join');
  });

  it('초대 링크가 아니면 건드리지 않는다', () => {
    expect(joinRouteFromUrl('doit2://space/join?code=AB12CD')).toBeNull();
    expect(joinRouteFromUrl('/item/123')).toBeNull();
    expect(
      joinRouteFromUrl('https://doit2app.github.io/memories.html?id=1')
    ).toBeNull();
    expect(
      joinRouteFromUrl('https://evil.example/join.html?c=AB12CD')
    ).toBeNull();
  });
});
