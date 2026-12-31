import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { TitleFont } from '@/constants/fonts';
import { closeAfterPlans, type AfterClosed } from '@/lib/bucket/afterPlan';
import { markWishAsked, type OldWishAsked } from '@/lib/bucket/oldWish';
import type { BucketSort } from '@/lib/bucket/search';
import type { BucketItem } from '@/lib/bucket/types';
import type { FeatureTip } from '@/lib/onboarding';
import {
  DEFAULT_PALETTE,
  paletteHex,
  type PaletteKey,
} from '@/constants/palettes';

export type DoneView = 'card' | 'compact' | 'calendar';
export type BucketView = 'list' | 'compact' | 'category' | 'map';
/** 뽑기 애니메이션: fan(카드 부채꼴), slot(슬롯머신), none(바로 결과) */
export type PickStyle = 'fan' | 'slot' | 'none';

/** 앱 설정 (이 휴대폰에만 저장) */
type SettingsState = {
  /** '오늘 뭐 하지' 뽑을 때 애니메이션 종류 */
  pickStyle: PickStyle;
  setPickStyle: (value: PickStyle) => void;
  /** 눈·비 오는 날 추천·목록 탭에 눈·비와 강아지를 보여줄지 */
  weatherScene: boolean;
  setWeatherScene: (value: boolean) => void;
  /** 제목·버튼·칩 글씨체 (바꾸면 앱을 다시 불러와야 적용된다) */
  titleFont: TitleFont;
  setTitleFont: (value: TitleFont) => void;
  /** 고른 글씨체를 날짜·설명 같은 보통 글씨에도 쓴다 (끄면 제목·버튼만) */
  fontEverywhere: boolean;
  setFontEverywhere: (value: boolean) => void;
  /** 앱 테마색 (버튼·칩·탭 아이콘 등) */
  palette: PaletteKey;
  setPalette: (value: PaletteKey) => void;
  /** 길게 눌러 고르기·뽑기 결과 등에서 진동 */
  haptics: boolean;
  setHaptics: (value: boolean) => void;
  /** '이미 해본 것도 포함'으로 뽑을 때 이 별점 이상인 것만 넣는다 (1이면 전체). 뽑기 화면에서 고르고, 다음에도 기억한다 */
  redoMinRating: number;
  setRedoMinRating: (value: number) => void;
  /** 내가 만든 계정 코드. 다른 계정으로 바꾸면 안 맞으니 누구 코드인지 같이 둔다 */
  accountCode: { userId: string; code: string } | null;
  setAccountCode: (value: { userId: string; code: string } | null) => void;
  /** 함께한 것 보기: card(사진 크게), compact(간단히), calendar(달력) */
  doneView: DoneView;
  setDoneView: (value: DoneView) => void;
  /** 버킷리스트 보기: list(목록), compact(간단히), category(카테고리별), map(지도) */
  bucketView: BucketView;
  setBucketView: (value: BucketView) => void;
  /** 목록과 일정에서 모든 공간을 모아 보는지 (전체 보기) */
  allSpaces: boolean;
  setAllSpaces: (value: boolean) => void;
  /** 전체 보기: 들어가 있는 공간들. 켜자마자나 오프라인이라 공간 목록이 아직 없을 때 쓴다 */
  knownSpaces: {
    id: string;
    name: string;
    emoji: string;
    memberCount?: number;
  }[];
  setKnownSpaces: (value: SettingsState['knownSpaces']) => void;
  /** 버킷리스트 맨 위 '평가를 기다려요'를 접어 두었는지 */
  awaitingCollapsed: boolean;
  setAwaitingCollapsed: (value: boolean) => void;
  /** 버킷리스트 정렬 */
  bucketSort: BucketSort;
  setBucketSort: (value: BucketSort) => void;
  /** 금요일 저녁 '이번 주말 뭐 할까?' 알림 */
  weekendReminder: boolean;
  setWeekendReminder: (value: boolean) => void;
  /** 설날·어버이날 같은 특별한 날을 일정과 달력에 보이고 일주일 전에 알리기 */
  specialDays: boolean;
  setSpecialDays: (value: boolean) => void;
  /** 같은 공간 사람이 담거나 기록하면 알림 받기 */
  pushEnabled: boolean;
  setPushEnabled: (value: boolean) => void;
  /** 일지 맨 위 추억을 '오늘은 그만 보기'로 숨긴 날 (YYYY-MM-DD) */
  memoryHiddenOn: string | null;
  setMemoryHiddenOn: (value: string | null) => void;
  /** 목록 위의 '백업하기' 안내를 닫았는지 (설정의 백업 줄은 계속 보인다) */
  backupNudgeDismissed: boolean;
  dismissBackupNudge: () => void;
  /** AI 기능을 쓰면 글이 외부 AI 서비스로 전달된다는 데 동의했는지 */
  aiConsent: boolean;
  setAiConsent: (value: boolean) => void;
  /** 마지막으로 본 개인정보처리방침 공지의 시행일 (YYYY-MM-DD). 본 적 없으면 null */
  policyNoticeSeen: string | null;
  setPolicyNoticeSeen: (value: string) => void;
  /** 마지막으로 앱을 연 때와 그때의 계정 (오랜만에 돌아왔는지 본다) */
  lastOpened: { at: string; userId: string } | null;
  setLastOpened: (value: { at: string; userId: string }) => void;
  /** 처음 켰을 때의 시작 화면(app/welcome.tsx)을 봤는지. 전부터 쓰던 사람은 WelcomeGate가 켜 준다 */
  welcomed: boolean;
  setWelcomed: (value: boolean) => void;
  /** 버킷리스트 위의 '초대하기' 안내를 닫은 공간들 */
  inviteCardHidden: string[];
  hideInviteCard: (spaceId: string) => void;
  /** 홈에서 닫은 때맞춘 안내들 ('xmas:2026', 'xmas-notice:2026'처럼 해마다 따로) */
  homeCardsHidden: string[];
  hideHomeCard: (key: string) => void;
  /** 시작 화면을 마친 뒤 '공간은 여기서 추가해요' 안내를 아직 안 보여줬는지 */
  spaceTipPending: boolean;
  setSpaceTipPending: (value: boolean) => void;
  /** 새 시작 화면을 거친 사람인지. 이 사람에게만 뽑기·기록 안내를 보여준다 (전부터 쓰던 사람은 이미 안다) */
  guided: boolean;
  setGuided: (value: boolean) => void;
  /** '오늘 뭐 하지'를 한 번이라도 뽑아 봤는지 / 그 안내를 닫았는지 */
  pickTried: boolean;
  setPickTried: (value: boolean) => void;
  pickTipDismissed: boolean;
  dismissPickTip: () => void;
  /** 스토어 별점을 물어본 적이 있는지 (한 번만 묻는다) */
  reviewAsked: boolean;
  setReviewAsked: (value: boolean) => void;
  /** '다녀왔다면 기록해 보세요' 안내를 닫았는지 */
  recordTipDismissed: boolean;
  dismissRecordTip: () => void;
  /** 공간 → 이번 주말 것을 이미 고르거나 쉬기로 한 주말의 토요일. 금요일 알림을 또 보내지 않는다 */
  weekendAnswered: Record<string, string>;
  answerWeekend: (spaceId: string, saturday: string) => void;
  /** 주말 추천 알림을 받을지 물은 안내에 답했거나 닫았는지 */
  weekendTipDismissed: boolean;
  dismissWeekendTip: () => void;
  /** 기능 안내(위젯·공유로 담기 등): 닫은 것들과, 마지막으로 띄운 것과 그날 (lib/onboarding.ts nextFeatureTip) */
  featureTipsSeen: string[];
  lastFeatureTip: { tip: FeatureTip; day: string } | null;
  showFeatureTip: (tip: FeatureTip, day: string) => void;
  dismissFeatureTip: (tip: FeatureTip) => void;
  /** '아직 하고 싶어요?'에 답한 항목과 그날 (lib/bucket/oldWish.ts) */
  oldWishAsked: OldWishAsked;
  answerOldWish: (itemId: string) => void;
  /** '어땠어요?'를 닫은 항목과 그 정했던 날 (lib/bucket/afterPlan.ts) */
  afterClosed: AfterClosed;
  closeAfter: (items: BucketItem[], today: string) => void;
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      pickStyle: 'fan',
      setPickStyle: (pickStyle) => set({ pickStyle }),
      weatherScene: true,
      setWeatherScene: (weatherScene) => set({ weatherScene }),
      titleFont: 'jua',
      setTitleFont: (titleFont) => set({ titleFont }),
      fontEverywhere: false,
      setFontEverywhere: (fontEverywhere) => set({ fontEverywhere }),
      palette: DEFAULT_PALETTE,
      setPalette: (palette) => set({ palette }),
      haptics: true,
      setHaptics: (haptics) => set({ haptics }),
      redoMinRating: 1,
      setRedoMinRating: (redoMinRating) => set({ redoMinRating }),
      accountCode: null,
      setAccountCode: (accountCode) => set({ accountCode }),
      doneView: 'card',
      setDoneView: (doneView) => set({ doneView }),
      bucketView: 'list',
      setBucketView: (bucketView) => set({ bucketView }),
      allSpaces: false,
      setAllSpaces: (allSpaces) => set({ allSpaces }),
      knownSpaces: [],
      setKnownSpaces: (knownSpaces) => set({ knownSpaces }),
      awaitingCollapsed: false,
      setAwaitingCollapsed: (awaitingCollapsed) => set({ awaitingCollapsed }),
      bucketSort: 'recent',
      setBucketSort: (bucketSort) => set({ bucketSort }),
      weekendReminder: true,
      setWeekendReminder: (weekendReminder) => set({ weekendReminder }),
      specialDays: true,
      setSpecialDays: (specialDays) => set({ specialDays }),
      pushEnabled: true,
      setPushEnabled: (pushEnabled) => set({ pushEnabled }),
      memoryHiddenOn: null,
      setMemoryHiddenOn: (memoryHiddenOn) => set({ memoryHiddenOn }),
      backupNudgeDismissed: false,
      dismissBackupNudge: () => set({ backupNudgeDismissed: true }),
      aiConsent: false,
      setAiConsent: (aiConsent) => set({ aiConsent }),
      policyNoticeSeen: null,
      setPolicyNoticeSeen: (policyNoticeSeen) => set({ policyNoticeSeen }),
      lastOpened: null,
      setLastOpened: (lastOpened) => set({ lastOpened }),
      welcomed: false,
      setWelcomed: (welcomed) => set({ welcomed }),
      spaceTipPending: false,
      guided: false,
      setGuided: (guided) => set({ guided }),
      pickTried: false,
      setPickTried: (pickTried) => set({ pickTried }),
      pickTipDismissed: false,
      dismissPickTip: () => set({ pickTipDismissed: true }),
      reviewAsked: false,
      setReviewAsked: (reviewAsked) => set({ reviewAsked }),
      recordTipDismissed: false,
      dismissRecordTip: () => set({ recordTipDismissed: true }),
      weekendAnswered: {},
      answerWeekend: (spaceId, saturday) =>
        set((s) => ({
          weekendAnswered: { ...s.weekendAnswered, [spaceId]: saturday },
        })),
      weekendTipDismissed: false,
      dismissWeekendTip: () => set({ weekendTipDismissed: true }),
      featureTipsSeen: [],
      lastFeatureTip: null,
      showFeatureTip: (tip, day) => set({ lastFeatureTip: { tip, day } }),
      dismissFeatureTip: (tip) =>
        set((state) => ({
          featureTipsSeen: state.featureTipsSeen.includes(tip)
            ? state.featureTipsSeen
            : [...state.featureTipsSeen, tip],
        })),
      oldWishAsked: {},
      answerOldWish: (itemId) =>
        set((state) => ({
          oldWishAsked: markWishAsked(state.oldWishAsked, itemId),
        })),
      afterClosed: {},
      closeAfter: (items, today) =>
        set((state) => ({
          afterClosed: closeAfterPlans(state.afterClosed, items, today),
        })),
      setSpaceTipPending: (spaceTipPending) => set({ spaceTipPending }),
      homeCardsHidden: [],
      hideHomeCard: (key) =>
        set((state) => ({
          homeCardsHidden: [...state.homeCardsHidden, key].slice(-20),
        })),
      inviteCardHidden: [],
      hideInviteCard: (spaceId) =>
        set((state) => ({
          inviteCardHidden: [...state.inviteCardHidden, spaceId].slice(-50),
        })),
    }),
    {
      name: 'doit2-settings',
      version: 2,
      migrate: (persisted, version) => {
        const state = persisted as Record<string, unknown>;
        // v1: 켜고 끄기만 있었다 (끈 사람은 그대로 바로 결과)
        if (version < 2) {
          state.pickStyle = state.pickAnimation === false ? 'none' : 'fan';
          delete state.pickAnimation;
        }
        return state as unknown as SettingsState;
      },
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        pickStyle: state.pickStyle,
        weatherScene: state.weatherScene,
        titleFont: state.titleFont,
        fontEverywhere: state.fontEverywhere,
        palette: state.palette,
        haptics: state.haptics,
        redoMinRating: state.redoMinRating,
        accountCode: state.accountCode,
        doneView: state.doneView,
        bucketView: state.bucketView,
        allSpaces: state.allSpaces,
        knownSpaces: state.knownSpaces,
        awaitingCollapsed: state.awaitingCollapsed,
        bucketSort: state.bucketSort,
        weekendReminder: state.weekendReminder,
        specialDays: state.specialDays,
        pushEnabled: state.pushEnabled,
        memoryHiddenOn: state.memoryHiddenOn,
        backupNudgeDismissed: state.backupNudgeDismissed,
        aiConsent: state.aiConsent,
        policyNoticeSeen: state.policyNoticeSeen,
        lastOpened: state.lastOpened,
        // 한 번 보거나 닫은 것은 앱을 다시 켜도 그대로여야 한다
        welcomed: state.welcomed,
        inviteCardHidden: state.inviteCardHidden,
        homeCardsHidden: state.homeCardsHidden,
        spaceTipPending: state.spaceTipPending,
        guided: state.guided,
        pickTried: state.pickTried,
        pickTipDismissed: state.pickTipDismissed,
        recordTipDismissed: state.recordTipDismissed,
        weekendAnswered: state.weekendAnswered,
        weekendTipDismissed: state.weekendTipDismissed,
        featureTipsSeen: state.featureTipsSeen,
        lastFeatureTip: state.lastFeatureTip,
        oldWishAsked: state.oldWishAsked,
        afterClosed: state.afterClosed,
        reviewAsked: state.reviewAsked,
      }),
    }
  )
);

/** 지금 테마색 (#RRGGBB). 클래스(bg-primary 등)를 못 쓰는 곳(탭 아이콘, 스위치, 별 채우기, 지도 핀)에서 쓴다 */
export function usePrimaryColor() {
  return useSettingsStore((s) => paletteHex(s.palette));
}
