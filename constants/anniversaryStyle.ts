import {
  Cake,
  CalendarHeart,
  Gem,
  Heart,
  Pencil,
  Plane,
  Users,
  type LucideIcon,
} from 'lucide-react-native';

import {
  AMBER,
  BLUE,
  CORAL,
  PINK,
  PURPLE,
  TEAL,
  type Ramp,
} from '@/constants/categoryTint';
import type { Anniversary, AnniversaryKind } from '@/lib/anniversary/types';

const GRAY: Ramp = {
  light: { bg: '#E8EDF2', border: '#B6C0CC', fg: '#4B5563' },
  dark: { bg: '#2B3139', border: '#4B5563', fg: '#C9D1DB' },
};

/** 기념일 종류마다 아이콘과 은은한 색 */
export const ANNIVERSARY_STYLE: Record<
  AnniversaryKind,
  { icon: LucideIcon; ramp: Ramp }
> = {
  couple: { icon: Heart, ramp: PINK },
  wedding: { icon: Gem, ramp: PURPLE },
  birthday: { icon: Cake, ramp: AMBER },
  trip: { icon: Plane, ramp: BLUE },
  meet: { icon: Users, ramp: TEAL },
  custom: { icon: Pencil, ramp: GRAY },
};

/** 해마다 오는 날(설날·어버이날)은 직접 넣은 기념일과 구분되게 */
const YEARLY_STYLE = { icon: CalendarHeart, ramp: CORAL };

/** 기념일 하나의 아이콘과 색 */
export function anniversaryStyle(a: Anniversary) {
  return a.yearly ? YEARLY_STYLE : ANNIVERSARY_STYLE[a.kind];
}
