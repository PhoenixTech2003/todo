import { Text } from '@/components/typography'
import { Modal, Pressable, View } from 'react-native'
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useValue } from '@legendapp/state/react'
import { Button, PILL_CLEARANCE } from '@/components/ui'
import { UpdateBanner } from '@/components/update-banner'
import { cn } from '@/lib/cn'
import { ui$ } from '@/state/ui'

/** Floating layers above every screen: the update card, toasts and dialogs. */
export function Overlays() {
  return (
    <>
      <UpdateBanner />
      <Toast />
      <DialogHost />
    </>
  )
}

/** The app's own alert: a card in the middle of the screen. */
function DialogHost() {
  const dialog = useValue(ui$.dialog)
  const close = () => ui$.dialog.set(null)
  const cancel = dialog?.buttons.find((button) => button.style === 'cancel')
  // Two buttons sit side by side; more stack, cancel last.
  const stacked = (dialog?.buttons.length ?? 0) > 2
  const buttons = stacked
    ? [...(dialog?.buttons ?? [])].sort(
        (a, b) => Number(a.style === 'cancel') - Number(b.style === 'cancel'),
      )
    : (dialog?.buttons ?? [])
  return (
    <Modal
      visible={!!dialog}
      transparent
      animationType="fade"
      onRequestClose={() => {
        close()
        cancel?.onPress?.()
      }}
    >
      <Pressable
        accessibilityLabel="Close"
        onPress={() => {
          close()
          cancel?.onPress?.()
        }}
        className="flex-1 items-center justify-center bg-black/50 px-6"
      >
        {dialog && (
          <Pressable
            key={dialog.id}
            onPress={() => undefined}
            accessibilityRole="alert"
            className="w-full max-w-[380px] gap-2 rounded-[28px] border border-hairline bg-card p-6"
          >
            <Text className="text-[18px] font-sans-semibold leading-6 text-foreground">
              {dialog.title}
            </Text>
            {dialog.message ? (
              <Text className="text-[14px] leading-5 text-muted-foreground">
                {dialog.message}
              </Text>
            ) : null}
            <View
              className={cn(
                'mt-4 gap-2',
                stacked ? 'flex-col' : 'flex-row justify-end',
              )}
            >
              {buttons.map((button) => (
                <Button
                  key={button.text}
                  label={button.text}
                  size="sm"
                  variant={
                    button.style === 'destructive'
                      ? 'destructive'
                      : button.style === 'cancel'
                        ? 'ghost'
                        : stacked
                          ? 'outline'
                          : 'primary'
                  }
                  onPress={() => {
                    close()
                    button.onPress?.()
                  }}
                />
              ))}
            </View>
          </Pressable>
        )}
      </Pressable>
    </Modal>
  )
}

/** Transient confirmations, floating just above the tab pill. */
function Toast() {
  const toast = useValue(ui$.toast)
  const insets = useSafeAreaInsets()
  if (!toast) return null
  return (
    <Animated.View
      key={toast.id}
      entering={FadeInDown.duration(180)}
      exiting={FadeOutDown.duration(160)}
      pointerEvents="none"
      className="absolute left-0 right-0 items-center"
      style={{ bottom: insets.bottom + PILL_CLEARANCE - 32 }}
    >
      <Text
        className={cn(
          'overflow-hidden rounded-full px-4 py-2.5 text-[13px] font-sans-semibold',
          toast.tone === 'error'
            ? 'bg-destructive text-destructive-foreground'
            : 'bg-foreground text-background',
        )}
      >
        {toast.message}
      </Text>
    </Animated.View>
  )
}
