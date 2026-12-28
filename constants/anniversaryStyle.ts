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

/** 사귄 날. 카테고리의 분홍은 짙은 자주색이라 더 밝은 분홍을 쓴다 */
const ROSE: Ramp = {
  light: { bg: '#FFEFF5', border: '#F7A8C4', fg: '#C2255C' },
  dark: { bg: '#2F2A36', border: '#6B4A5E', fg: '#FF9DBD' },
};

/** 기념일 종류마다 아이콘과 은은한 색 */
export const ANNIVERSARY_STYLE: Record<
  AnniversaryKind,
  { icon: LucideIcon; ramp: Ramp }
> = {
  couple: { icon: Heart, ramp: ROSE },
  wedding: { icon: Gem, ramp: PURPLE },
  birthday: { icon: Cake, ramp: AMBER },
  trip: { icon: Plane, ramp: BLUE },
  meet: { icon: Users, ramp: TEAL },
  custom: { icon: Pencil, ramp: GRAY },
};
