import {
  Cake,
  Gem,
  Heart,
  Pencil,
  Plane,
  Users,
  type LucideIcon,
} from 'lucide-react-native';

import { AMBER, BLUE, PURPLE, TEAL, type Ramp } from '@/constants/categoryTint';
import type { AnniversaryKind } from '@/lib/anniversary/types';

const GRAY: Ramp = {
  light: { bg: '#E8EDF2', border: '#B6C0CC', fg: '#4B5563' },
  dark: { bg: '#2B3139', border: '#4B5563', fg: '#C9D1DB' },
};

/** 사귄 날. 결혼기념일의 보라보다 밝은 연보라 */
const LAVENDER: Ramp = {
  light: { bg: '#F3F0FF', border: '#C5B3FF', fg: '#6741D9' },
  dark: { bg: '#2B2840', border: '#5B4E8C', fg: '#C5B3FF' },
};

/** 기념일 종류마다 아이콘과 은은한 색 */
export const ANNIVERSARY_STYLE: Record<
  AnniversaryKind,
  { icon: LucideIcon; ramp: Ramp }
> = {
  couple: { icon: Heart, ramp: LAVENDER },
  wedding: { icon: Gem, ramp: PURPLE },
  birthday: { icon: Cake, ramp: AMBER },
  trip: { icon: Plane, ramp: BLUE },
  meet: { icon: Users, ramp: TEAL },
  custom: { icon: Pencil, ramp: GRAY },
};
