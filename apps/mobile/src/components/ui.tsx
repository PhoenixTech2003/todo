import { Text, TextInput } from '@/components/typography'
import * as Haptics from 'expo-haptics'
import { Search, X } from 'lucide-react-native'
import { Dimensions, Platform, Pressable, View } from 'react-native'
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
} from 'react-native-reanimated'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useObservable, useValue } from '@legendapp/state/react'
import { useEffect, useRef, useState } from 'react'
import { useNavigation } from 'expo-router'
import type { Observable } from '@legendapp/state'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode, RefObject } from 'react'
import type {
  TextInput as NativeTextInput,
  PressableProps,
  TextInputProps,
  TextProps,
} from 'react-native'
import { useContrastSurface, useTheme } from '@/lib/theme'
import { cn } from '@/lib/cn'

export { Screen, PILL_CLEARANCE } from '@/components/screen'

/** Compact supporting text, using the same font family as the rest of the app. */
export function Caption({ className, ...props }: TextProps) {
  return (
    <Text
      {...props}
      className={cn(
        'font-sans-medium text-[11px] text-muted-foreground',
        className,
      )}
    />
  )
}

type ButtonProps = PressableProps & {
  label: string
  icon?: LucideIcon
  variant?: 'primary' | 'outline' | 'ghost' | 'destructive'
  size?: 'sm' | 'md'
  className?: string
}

export function Button({
  label,
  icon: Icon,
  variant = 'primary',
  size = 'md',
  className,
  disabled,
  ...props
}: ButtonProps) {
  const theme = useTheme()
  const ink =
    variant === 'destructive'
      ? theme.destructiveForeground
      : variant === 'primary'
        ? theme.primaryForeground
        : variant === 'ghost'
          ? theme.mutedForeground
          : theme.foreground
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      {...props}
      className={cn(
        'flex-row items-center justify-center gap-2 rounded-2xl active:scale-[0.98] active:opacity-80',
        size === 'sm' ? 'min-h-11 px-4 py-2' : 'min-h-14 px-6 py-3',
        variant === 'primary' && 'bg-primary',
        variant === 'destructive' && 'bg-destructive',
        variant === 'outline' && 'border border-control-border bg-card',
        disabled && 'opacity-40',
        className,
      )}
    >
      {Icon && <Icon size={size === 'sm' ? 15 : 18} color={ink} />}
      <Text
        style={{ color: ink }}
        className={cn(
          'shrink text-center font-sans-semibold',
          size === 'sm' ? 'text-[13px]' : 'text-[15px]',
        )}
      >
        {label}
      </Text>
    </Pressable>
  )
}

export function IconButton({
  icon: Icon,
  label,
  className,
  tone = 'muted',
  ...props
}: PressableProps & {
  icon: LucideIcon
  label: string
  className?: string
  tone?: 'muted' | 'primary' | 'destructive'
}) {
  const theme = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      {...props}
      className={cn(
        'size-11 items-center justify-center rounded-2xl border border-control-border bg-card active:opacity-70',
        tone === 'primary' && 'border-primary bg-primary active:opacity-80',
        className,
      )}
    >
      <Icon
        size={20}
        color={
          tone === 'primary'
            ? theme.primaryForeground
            : tone === 'destructive'
              ? theme.destructive
              : theme.foreground
        }
      />
    </Pressable>
  )
}

/** A text field bound two-way to a Legend observable. */
export function Field({
  value$,
  label,
  className,
  autoFocus,
  inputRef,
  ...props
}: Omit<TextInputProps, 'value' | 'onChangeText'> & {
  value$: Observable<string>
  label?: string
  className?: string
  /** For focusing the input from outside, e.g. after adding an entry. */
  inputRef?: RefObject<NativeTextInput | null>
}) {
  const theme = useTheme()
  const value = useValue(value$)
  const navigation = useNavigation()
  const ownInput = useRef<NativeTextInput>(null)
  const input = inputRef ?? ownInput
  // Focusing while a sheet is still sliding in measures the field mid-slide,
  // so the keyboard-aware scroller jumps to the bottom. Wait for it to settle.
  useEffect(() => {
    if (!autoFocus) return
    return navigation.addListener(
      'transitionEnd' as never,
      (event: { data?: { closing?: boolean } }) => {
        if (!event.data?.closing) input.current?.focus()
      },
    )
  }, [autoFocus, navigation, input])
  return (
    <View className="gap-2.5">
      {label ? (
        <Caption className="uppercase tracking-widest">{label}</Caption>
      ) : null}
      <TextInput
        {...props}
        ref={input}
        value={value}
        onChangeText={(text) => value$.set(text)}
        placeholderTextColor={theme.mutedForeground}
        selectionColor={theme.primary}
        // Padding and text metrics are set as styles: Android's own input
        // padding and font padding otherwise win over the classes, pressing
        // the text against the border.
        textAlignVertical={props.multiline ? 'top' : 'center'}
        style={[
          {
            minHeight: props.multiline ? 96 : 56,
            paddingHorizontal: 18,
            paddingTop: props.multiline ? 16 : 0,
            paddingBottom: props.multiline ? 16 : 0,
            fontSize: 16,
            lineHeight: 22,
            includeFontPadding: false,
            color: theme.foreground,
          },
          props.style,
        ]}
        className={cn(
          'rounded-2xl border border-control-border bg-card',
          className,
        )}
      />
    </View>
  )
}

export function SearchBar({
  value$,
  placeholder = 'Search',
}: {
  value$: Observable<string>
  placeholder?: string
}) {
  const theme = useTheme()
  const contrastSurface = useContrastSurface()
  const value = useValue(value$)
  return (
    <View
      className="min-h-13 flex-row items-center gap-3 rounded-2xl border pl-4 pr-1"
      style={{
        backgroundColor: contrastSurface.background,
        borderColor: contrastSurface.border,
      }}
    >
      <Search size={16} color={contrastSurface.mutedForeground} />
      <TextInput
        value={value}
        onChangeText={(text) => value$.set(text)}
        placeholder={placeholder}
        placeholderTextColor={contrastSurface.mutedForeground}
        selectionColor={theme.primary}
        accessibilityLabel={placeholder}
        returnKeyType="search"
        autoCorrect={false}
        // Android pads inputs vertically and around the font, which pushes the
        // text out of a fixed-height bar; centre it instead.
        textAlignVertical="center"
        style={{
          flex: 1,
          height: 52,
          fontSize: 15,
          lineHeight: 20,
          paddingVertical: 0,
          includeFontPadding: false,
          color: contrastSurface.foreground,
        }}
      />
      {value ? (
        <Pressable
          accessibilityRole="button"
          className="size-11 items-center justify-center rounded-xl active:opacity-60"
          onPress={() => value$.set('')}
          accessibilityLabel="Clear search"
        >
          <X size={16} color={contrastSurface.mutedForeground} />
        </Pressable>
      ) : null}
    </View>
  )
}

/** One-of-many choice, with the same selected state as navigation. */
/**
 * A selectable chip. Its colours are styles rather than swapped classes:
 * NativeWind does not restyle a mounted chip whose class list changes on
 * Android, so a tapped chip would keep its old colour.
 */
export function Choice({
  label,
  active,
  onPress,
  className,
  accessibilityLabel,
}: {
  label: string
  active: boolean
  onPress: () => void
  className?: string
  accessibilityLabel?: string
}) {
  const theme = useTheme()
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: active }}
      className={cn(
        'min-h-11 items-center justify-center rounded-xl border px-4 py-2',
        className,
      )}
      style={{
        backgroundColor: active ? theme.primary : theme.card,
        borderColor: active ? theme.primary : theme.controlBorder,
      }}
    >
      <Text
        className="text-[13px] font-sans-medium"
        style={{ color: active ? theme.primaryForeground : theme.foreground }}
      >
        {label}
      </Text>
    </Pressable>
  )
}

export function Segmented<T extends string>({
  value$,
  options,
}: {
  value$: { get(): T; set(value: T): unknown }
  options: Array<{ value: T; label: string; color?: string }>
}) {
  const theme = useTheme()
  const value = useValue(() => value$.get())
  return (
    <View className="flex-row flex-wrap gap-2">
      {options.map((option) => {
        const active = option.value === value
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => {
              void Haptics.selectionAsync()
              value$.set(option.value)
            }}
            className="min-h-11 flex-row items-center gap-1.5 rounded-xl border px-4 py-2"
            style={{
              backgroundColor: active ? theme.primary : theme.card,
              borderColor: active ? theme.primary : theme.controlBorder,
            }}
          >
            {option.color ? (
              <View
                className="size-1.5 rounded-full"
                style={{
                  backgroundColor: active
                    ? theme.primaryForeground
                    : option.color,
                }}
              />
            ) : null}
            <Text
              className="text-[13px] font-sans-medium"
              style={{
                color: active ? theme.primaryForeground : theme.foreground,
              }}
            >
              {option.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/**
 * The web app's checkbox: a shallow well, or ink laid down. Ticking gives a
 * light tap so it feels like striking something off.
 */
export function Checkbox({
  checked,
  onChange,
  color,
  label,
  size = 24,
}: {
  checked: boolean
  /** May return a promise; the box shows the new state until it settles. */
  onChange: (checked: boolean) => unknown
  color?: string
  label: string
  size?: number
}) {
  const theme = useTheme()
  // Optimistic: the box flips on the frame it is tapped, and the local write
  // (which every mounted query reacts to) runs just after that frame paints.
  const pending$ = useObservable<boolean | null>(null)
  const pending = useValue(pending$)
  useEffect(() => {
    pending$.set(null)
  }, [checked, pending$])
  const shown = pending ?? checked
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: shown }}
      accessibilityLabel={label}
      hitSlop={Math.max(10, (44 - size) / 2)}
      onPress={() => {
        const next = !shown
        pending$.set(next)
        void Haptics.impactAsync(
          next
            ? Haptics.ImpactFeedbackStyle.Medium
            : Haptics.ImpactFeedbackStyle.Light,
        )
        requestAnimationFrame(() =>
          setTimeout(() => {
            Promise.resolve(onChange(next))
              .catch(() => {})
              // If the write did not change the record (it failed, or was
              // refused), fall back to the real state.
              .finally(() => setTimeout(() => pending$.set(null), 400))
          }, 0),
        )
      }}
      style={{
        width: size,
        height: size,
        borderRadius: size / 4,
        borderWidth: shown ? 0 : 1.5,
        borderColor: color ?? theme.controlBorder,
        backgroundColor: shown ? (color ?? theme.primary) : theme.card,
      }}
      className="items-center justify-center"
    >
      {shown && (
        <Animated.Text
          entering={FadeIn.duration(140)}
          style={{
            color: color ? theme.checkboxForeground : theme.primaryForeground,
            fontSize: size * 0.62,
            fontWeight: '800',
          }}
        >
          ✓
        </Animated.Text>
      )}
    </Pressable>
  )
}

/** A quiet card grouping related entries. */
export function Docket({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <Animated.View
      layout={LinearTransition.duration(220)}
      className={cn(
        'overflow-hidden rounded-[24px] border border-hairline bg-card',
        className,
      )}
    >
      {children}
    </Animated.View>
  )
}

export function DocketHeader({
  label,
  count,
  tone = 'default',
  action,
}: {
  label: string
  count?: number
  tone?: 'default' | 'late' | 'done'
  action?: ReactNode
}) {
  return (
    <View className="flex-row items-center gap-2 px-5 pb-3 pt-5">
      <View
        className={cn(
          'size-1.5 rounded-full',
          tone === 'late'
            ? 'bg-destructive'
            : tone === 'done'
              ? 'bg-muted-foreground'
              : 'bg-primary',
        )}
      />
      <Caption className="flex-1 text-[10px] font-sans-semibold uppercase tracking-[2px] text-muted-foreground">
        {label}
      </Caption>
      {count !== undefined && (
        <View className="min-w-6 items-center rounded-full bg-muted px-2 py-1">
          <Caption className="text-[10px] font-sans-semibold text-foreground">
            {count}
          </Caption>
        </View>
      )}
      {action}
    </View>
  )
}

export function DocketEmpty({ children }: { children: ReactNode }) {
  return (
    <Animated.View entering={FadeIn} exiting={FadeOut}>
      <Text className="px-5 pb-7 pt-4 text-sm text-muted-foreground">
        {children}
      </Text>
    </Animated.View>
  )
}

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: LucideIcon
  title: string
  body: string
  action?: ReactNode
}) {
  const theme = useTheme()
  return (
    <View className="items-center gap-4 rounded-[28px] border border-hairline bg-card px-7 py-12">
      <View className="size-16 items-center justify-center rounded-[22px] bg-primary/10">
        <Icon size={28} strokeWidth={1.5} color={theme.primary} />
      </View>
      <Text className="text-xl font-sans-semibold tracking-tight text-foreground">
        {title}
      </Text>
      <Text className="text-center text-sm leading-5 text-muted-foreground">
        {body}
      </Text>
      {action}
    </View>
  )
}

/** Native sheets share a nested scroller and a separate area for dragging. */
export function SheetBody({
  children,
  stickyHeaderIndices,
}: {
  children: ReactNode
  /** Children that stay pinned at the top as the sheet scrolls. */
  stickyHeaderIndices?: Array<number>
}) {
  const insets = useSafeAreaInsets()
  const theme = useTheme()
  const [viewportHeight, setViewportHeight] = useState(0)
  const android = Platform.OS === 'android'
  const navigation = useNavigation()
  const sheet = useRef<View>(null)
  // On Android the sheet is laid out at its tallest detent and slid down for
  // a shorter one, leaving its bottom off screen. Keep the scroller to the
  // part that shows, so its last lines can scroll clear of the navigation bar.
  const [offScreen, setOffScreen] = useState(0)
  const measure = () =>
    sheet.current?.measureInWindow((_x, y, _width, height) =>
      setOffScreen(
        Math.max(0, Math.round(y + height - Dimensions.get('screen').height)),
      ),
    )
  useEffect(() => {
    if (!android) return
    const settled = navigation.addListener('transitionEnd' as never, measure)
    const moved = navigation.addListener(
      'sheetDetentChange' as never,
      (event: { data?: { stable?: boolean } }) => {
        if (event.data?.stable) measure()
      },
    )
    return () => {
      settled()
      moved()
    }
  })
  return (
    // Measured once the sheet has settled; mid-animation it is still sliding in.
    <View ref={sheet} className="flex-1 bg-card">
      {/* Keep the scroller first: iOS discovers it through the first-child chain.
          Keyboard-aware, so a focused field scrolls above the keyboard; the
          sheet itself does not resize when the keyboard opens. */}
      <KeyboardAwareScrollView
        bottomOffset={24}
        className="flex-1"
        style={{ marginTop: android ? 28 : 0, marginBottom: offScreen }}
        nestedScrollEnabled
        stickyHeaderIndices={stickyHeaderIndices}
        onLayout={
          android
            ? (event) => setViewportHeight(event.nativeEvent.layout.height)
            : undefined
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          // Android only coordinates nested gestures when content can scroll.
          minHeight: android ? viewportHeight + 1 : undefined,
          padding: 24,
          // Room for the close button above the first line.
          paddingTop: android ? 36 : 60,
          paddingBottom: insets.bottom + 32,
          gap: 24,
        }}
      >
        {children}
      </KeyboardAwareScrollView>
      {/* A visible rim separates the raised sheet from the dimmed page. */}
      <View
        pointerEvents="none"
        accessible={false}
        className="absolute inset-0 rounded-t-[24px]"
        style={{
          borderTopWidth: 1,
          borderLeftWidth: 1,
          borderRightWidth: 1,
          borderColor: theme.mutedForeground,
        }}
      />
      {android && (
        <View
          pointerEvents="none"
          accessible={false}
          className="absolute inset-x-0 top-0 h-7 items-center justify-center"
        >
          <View
            className="h-1.5 w-10 rounded-full"
            style={{ backgroundColor: theme.mutedForeground }}
          />
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close"
        hitSlop={8}
        onPress={() => navigation.goBack()}
        className="absolute right-4 size-9 items-center justify-center rounded-full bg-muted active:opacity-70"
        style={{ top: android ? 20 : 16 }}
      >
        <X size={18} color={theme.foreground} />
      </Pressable>
    </View>
  )
}

export function SheetTitle({
  title,
  subtitle,
  eyebrow = 'Details',
}: {
  title: string
  subtitle?: string
  eyebrow?: string
}) {
  return (
    <View className="gap-2 pb-2">
      <Caption className="text-[10px] uppercase tracking-[3px] text-primary">
        {eyebrow}
      </Caption>
      <Text
        accessibilityRole="header"
        className="text-[30px] font-sans-semibold tracking-[-1px] text-foreground"
      >
        {title}
      </Text>
      {subtitle ? (
        <Text className="text-sm text-muted-foreground">{subtitle}</Text>
      ) : null}
    </View>
  )
}
