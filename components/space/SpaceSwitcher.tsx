import { router } from 'expo-router';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  Layers,
  Plus,
  ListOrdered,
  Pencil,
  Settings2,
  Ticket,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, InlineError, Text } from '@/components/atoms';
import { cn } from '@/lib/utils';
import { SpaceAvatar } from './SpaceAvatar';
import { SpaceMemberList, SpaceMemberPreview } from './SpaceMemberPreview';
import { useAllSpacesOn } from '@/hooks/useAllSpaces';
import { useShowLocal } from '@/hooks/useShowLocal';
import { useBucketStore } from '@/store/useBucketStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useSpace, useSpaceStore, type Space } from '@/store/useSpaceStore';
import { SheetModal } from '@/components/atoms/SheetModal';
import { SheetPanel } from '@/components/atoms/SheetPanel';

/** '나만 보기'(공간 없음)를 보여줄 때 쓰는 모양 */
export const PERSONAL = { emoji: '📱', name: '나만 보기' };

/**
 * 탭 화면 제목 오른쪽: 지금 공간 이름. 누르면 공간을 바꾸는 시트가 열린다.
 * onList: 버킷리스트 탭인지. 전체 보기는 목록과 일정만 모으고, 일지·추천은 늘 한 공간을 본다
 */
export function SpaceSwitcher({ onList = false }: { onList?: boolean }) {
  const all = useAllSpacesOn() && onList;
  const spaceId = useBucketStore((s) => s.spaceId);
  const space = useSpace(spaceId);
  const [open, setOpen] = useState(false);
  const current = all ? { name: '전체 보기', emoji: '' } : (space ?? PERSONAL);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${all ? '지금' : '지금 공간'}: ${current.name}. 눌러서 바꾸기`}
        onPress={() => setOpen(true)}
        className="max-w-[140px] flex-row items-center gap-1 rounded-full px-3 py-2 bg-accent active:opacity-70"
      >
        {all ? (
          <Icon as={Layers} size={18} className="text-primary" />
        ) : (
          <SpaceAvatar
            emoji={current.emoji}
            imagePath={space?.image_path}
            size={22}
          />
        )}
        <Text weight="600" size={13} numberOfLines={1} className="shrink">
          {current.name}
        </Text>
        <Icon as={ChevronDown} size={14} className="text-muted-foreground" />
      </Pressable>
      <SpaceSheet
        visible={open}
        onList={onList}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

function SpaceSheet({
  visible,
  onList,
  onClose,
}: {
  visible: boolean;
  onList: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const status = useSpaceStore((s) => s.status);
  const spaces = useSpaceStore((s) => s.spaces);
  const spaceId = useBucketStore((s) => s.spaceId);
  const online = status === 'ready';
  const showLocal = useShowLocal();
  const all = useAllSpacesOn() && onList;
  // 멤버 목록을 보고 있는 공간 (시트 안에서 화면만 바꾼다)
  const [membersOf, setMembersOf] = useState<Space | null>(null);

  const close = () => {
    setMembersOf(null);
    onClose();
  };

  const chooseAll = () => {
    close();
    useSettingsStore.getState().setAllSpaces(true);
    if (!onList) router.navigate('/');
  };

  const choose = (id: string | null) => {
    close();
    // 일지·뽑기에서 공간을 바꾸는 것은 목록의 전체 보기와 상관없다
    if (onList) useSettingsStore.getState().setAllSpaces(false);
    void useBucketStore
      .getState()
      .switchSpace(id)
      .catch(() => {});
  };

  const go = (
    path: '/space/new' | '/space/join' | '/space' | '/space/list'
  ) => {
    close();
    router.push(path);
  };

  /** 그 공간의 관리 화면(이름·아이콘 바꾸기, 초대, 멤버)으로. 지금 보는 공간이 아니어도 된다 */
  const edit = (id: string) => {
    close();
    router.push({ pathname: '/space', params: { id } });
  };

  return (
    <SheetModal
      visible={visible}
      onRequestClose={() => (membersOf ? setMembersOf(null) : close())}
    >
      <View className="flex-1 justify-end">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="닫기"
          onPress={close}
          className="absolute inset-0 bg-black/40"
        />
        <SheetPanel onClose={close} handleOnly style={{ maxHeight: '75%' }}>
          {membersOf ? (
            <View
              className="shrink gap-3 rounded-t-3xl bg-background pt-7"
              style={{ paddingBottom: insets.bottom + 12 }}
            >
              <View className="flex-row items-center gap-1 px-3">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="공간 목록으로"
                  hitSlop={8}
                  onPress={() => setMembersOf(null)}
                  className="p-1 active:opacity-60"
                >
                  <Icon as={ChevronLeft} size={24} />
                </Pressable>
                <Text
                  weight="700"
                  size={18}
                  numberOfLines={1}
                  className="shrink"
                >
                  {`${membersOf.name} 멤버 ${membersOf.memberCount}명`}
                </Text>
              </View>
              <SpaceMemberList
                spaceId={membersOf.id}
                memberCount={membersOf.memberCount}
              />
            </View>
          ) : (
            <View
              className="shrink gap-3 rounded-t-3xl bg-background pt-7"
              style={{ paddingBottom: insets.bottom + 12 }}
            >
              <Text weight="700" size={18} className="px-5">
                어느 공간을 볼까요?
              </Text>
              <Text size={13} className="px-5 text-muted-foreground">
                공간은 같이 쓰는 사람들과의 버킷리스트예요. 연인, 친구, 가족마다
                따로 만들 수 있어요.
              </Text>
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerClassName="gap-1 px-3"
              >
                {spaces.length > 0 ? (
                  <SpaceRow
                    icon={Layers}
                    name="전체 보기"
                    detail="목록과 일정을 모든 공간에서 모아 봐요"
                    selected={all}
                    onPress={chooseAll}
                  />
                ) : null}
                {showLocal ? (
                  <SpaceRow
                    emoji={PERSONAL.emoji}
                    name={PERSONAL.name}
                    detail="서버에 연결되면 저절로 저장돼요"
                    selected={!all && spaceId === null}
                    onPress={() => choose(null)}
                  />
                ) : null}
                {spaces.map((s: Space) => (
                  <SpaceRow
                    key={s.id}
                    emoji={s.emoji}
                    imagePath={s.image_path}
                    name={s.name}
                    detail={
                      s.is_personal || s.memberCount <= 1 ? (
                        s.is_personal ? (
                          '개인 공간'
                        ) : (
                          '아직 나만 있어요'
                        )
                      ) : (
                        <SpaceMemberPreview
                          spaceId={s.id}
                          memberCount={s.memberCount}
                          onPress={() => setMembersOf(s)}
                        />
                      )
                    }
                    selected={!all && spaceId === s.id}
                    onPress={() => choose(s.id)}
                    onEdit={online ? () => edit(s.id) : undefined}
                  />
                ))}
              </ScrollView>

              <View className="gap-1 border-t border-border px-3 pt-2">
                {online ? (
                  <>
                    <ActionRow
                      icon={Plus}
                      label="새 공간 만들기"
                      onPress={() => go('/space/new')}
                    />
                    <ActionRow
                      icon={Ticket}
                      label="초대 코드로 들어가기"
                      onPress={() => go('/space/join')}
                    />
                    {spaceId ? (
                      <ActionRow
                        icon={Settings2}
                        label="지금 공간 관리 · 초대하기"
                        onPress={() => go('/space')}
                      />
                    ) : null}
                    {spaces.length > 1 ? (
                      <ActionRow
                        icon={ListOrdered}
                        label="모든 공간 관리 · 순서 바꾸기"
                        onPress={() => go('/space/list')}
                      />
                    ) : null}
                  </>
                ) : status === 'loading' ? (
                  <Text variant="muted" size={13} className="px-2 py-2">
                    서버에 연결하는 중이에요…
                  </Text>
                ) : (
                  // 연결에 실패했으면 여기서 바로 다시 시도한다
                  <InlineError
                    message="서버에 연결해야 공간을 만들거나 들어갈 수 있어요."
                    onRetry={() => void useSpaceStore.getState().init()}
                  />
                )}
              </View>
            </View>
          )}
        </SheetPanel>
      </View>
    </SheetModal>
  );
}

export function SpaceRow({
  icon,
  emoji = '',
  imagePath,
  name,
  detail,
  selected,
  onPress,
  onEdit,
}: {
  /** 공간이 아닌 줄 (전체 보기)의 아이콘 */
  icon?: typeof Plus;
  emoji?: string;
  imagePath?: string | null;
  name: string;
  detail: ReactNode;
  selected: boolean;
  onPress: () => void;
  /** 있으면 오른쪽에 연필 버튼을 둔다 (공간 수정) */
  onEdit?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={cn(
        'flex-row items-center gap-3 rounded-2xl px-3 py-3 active:opacity-70',
        selected && 'bg-accent'
      )}
    >
      {icon ? (
        <View className="h-11 w-11 items-center justify-center rounded-full bg-primary">
          <Icon as={icon} size={22} className="text-primary-foreground" />
        </View>
      ) : (
        <SpaceAvatar emoji={emoji} imagePath={imagePath} size={44} />
      )}
      <View className="flex-1 gap-0.5">
        <Text weight="600" size={16} numberOfLines={1}>
          {name}
        </Text>
        {typeof detail === 'string' ? (
          <Text variant="muted" size={11}>
            {detail}
          </Text>
        ) : (
          detail
        )}
      </View>
      {selected ? <Icon as={Check} size={20} className="text-primary" /> : null}
      {onEdit ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${name} 수정`}
          hitSlop={6}
          onPress={onEdit}
          className="h-9 w-9 items-center justify-center rounded-full bg-accent active:opacity-60"
        >
          <Icon as={Pencil} size={16} className="text-muted-foreground" />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

function ActionRow({
  icon,
  label,
  onPress,
}: {
  icon: typeof Plus;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-2xl px-3 py-3 active:opacity-70"
    >
      <Icon as={icon} size={20} className="text-primary" />
      <Text weight="600" size={15} className="text-primary">
        {label}
      </Text>
    </Pressable>
  );
}
