import { WEATHER_ICON } from '@/constants/weatherIcon';
import { locationStep } from '@/lib/locationPermission';
import { describe as describeWeather } from '@/lib/weather';

describe('날씨에 쓸 위치 권한', () => {
  it('허용했으면 바로 쓴다', () => {
    expect(locationStep({ granted: true, canAskAgain: true })).toBe('go');
    expect(locationStep({ granted: true, canAskAgain: false })).toBe('go');
  });

  it('아직 물어볼 수 있으면 저절로 묻지 않고 버튼을 보여준다', () => {
    expect(locationStep({ granted: false, canAskAgain: true })).toBe('ask');
  });

  it('더 물어볼 수 없으면 폰 설정으로 보낸다', () => {
    expect(locationStep({ granted: false, canAskAgain: false })).toBe('denied');
  });
});

it('모든 날씨 코드에 선 아이콘이 있다', () => {
  for (let code = 0; code <= 99; code++) {
    expect(WEATHER_ICON[describeWeather(code).emoji]).toBeDefined();
  }
});
