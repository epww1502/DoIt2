import { cva, type VariantProps } from 'class-variance-authority';
import { Pressable, type PressableProps } from 'react-native';

import { cn } from '@/lib/utils';

import { Text } from './Text';

// 아기자기한 테마: 알약 모양 버튼 (높이는 그대로)
const buttonVariants = cva(
  'items-center justify-center rounded-full active:scale-[0.97] active:opacity-80',
  {
    variants: {
      variant: {
        // 메인 색 배경
        primary: 'bg-primary',
        // 테두리만
        outline: 'border border-border bg-card',
        // 옅은 바탕: 둘 중 덜 중요한 쪽 (취소·건너뛰기·초기화)
        soft: 'bg-accent',
        // 텍스트만 ("나중에 할게요")
        ghost: 'bg-transparent',
        // 지우기처럼 되돌리기 어려운 동작
        destructive: 'bg-destructive',
      },
      size: {
        lg: 'h-14 px-5',
        md: 'h-11 px-4',
        // 카드나 띠 안의 작은 버튼
        sm: 'h-9 px-4',
      },
    },
    defaultVariants: { variant: 'primary', size: 'lg' },
  }
);

const labelVariants = cva('', {
  variants: {
    variant: {
      primary: 'text-primary-foreground',
      outline: 'text-foreground',
      soft: 'text-foreground',
      ghost: 'text-muted-foreground',
      destructive: 'text-destructive-foreground',
    },
  },
  defaultVariants: { variant: 'primary' },
});

type ButtonProps = Omit<PressableProps, 'children'> &
  VariantProps<typeof buttonVariants> & {
    label: string;
    className?: string;
  };

export function Button({
  label,
  variant,
  size,
  disabled,
  className,
  ...props
}: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      className={cn(
        buttonVariants({ variant, size }),
        disabled && 'opacity-40',
        className
      )}
      {...props}
    >
      {/* 글자 폭에 딱 맞추면 안드로이드에서 끝 글자가 잘릴 때가 있어 버튼 폭만큼 준다 */}
      <Text
        weight="600"
        size={size === 'sm' ? 13 : 16}
        className={cn('self-stretch text-center', labelVariants({ variant }))}
      >
        {label}
      </Text>
    </Pressable>
  );
}
