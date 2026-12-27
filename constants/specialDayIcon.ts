import {
  Beef,
  Candy,
  Cookie,
  Drumstick,
  FerrisWheel,
  Flower2,
  Ghost,
  Heart,
  HeartHandshake,
  Moon,
  MoonStar,
  PartyPopper,
  Snowflake,
  Soup,
  Sun,
  Sunrise,
  TreePine,
  Wine,
  type LucideIcon,
} from 'lucide-react-native';

/** 특별한 날(lib/specialDays.ts의 key)마다 다른 아이콘 */
export const SPECIAL_DAY_ICON: Record<string, LucideIcon> = {
  newyear: Sunrise,
  seollal: Soup,
  daeboreum: MoonStar,
  valentine: Heart,
  samgyeopsal: Beef,
  whiteday: Candy,
  children: FerrisWheel,
  parents: Flower2,
  couples: HeartHandshake,
  chobok: Sun,
  gugu: Drumstick,
  chuseok: Moon,
  wine: Wine,
  halloween: Ghost,
  pepero: Cookie,
  dongji: Snowflake,
  christmas: TreePine,
};

/** 모르는 날이 와도(더 새 앱에서 만든 알림) 멈추지 않게 폭죽으로 */
export function specialDayIcon(key: string | null | undefined): LucideIcon {
  return (key && SPECIAL_DAY_ICON[key]) || PartyPopper;
}
