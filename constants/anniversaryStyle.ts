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

/** 사귄 날. 빨강·분홍 대신 따뜻한 살구색 */
const APRICOT: Ramp = {
  light: { bg: '#FFEEE0', border: '#F5B48A', fg: '#A8480F' },
  dark: { bg: '#3A2A20', border: '#7A5238', fg: '#FFB98A' },
};

/** 기념일 종류마다 아이콘과 은은한 색 */
export const ANNIVERSARY_STYLE: Record<
  AnniversaryKind,
  { icon: LucideIcon; ramp: Ramp }
> = {
  couple: { icon: Heart, ramp: APRICOT },
  wedding: { icon: Gem, ramp: PURPLE },
  birthday: { icon: Cake, ramp: AMBER },
  trip: { icon: Plane, ramp: BLUE },
  meet: { icon: Users, ramp: TEAL },
  custom: { icon: Pencil, ramp: GRAY },
};
