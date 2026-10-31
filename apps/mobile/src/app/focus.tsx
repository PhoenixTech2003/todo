import { Text } from '@/components/typography'
import { router, useFocusEffect } from 'expo-router'
import { useCallback } from 'react'
import { BarChart3, ChevronRight, Pause, Play, Settings2, SkipForward, Square } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { PHASE_LABEL, clock } from '@todo/backend/convex/pomodoro/timer'
import { useStartFocus, useFocus } from '@/components/focus/use-focus'
import { FocusDial, PomoBeads } from '@/components/focus/focus-dial'
import { Button, IconButton, Screen } from '@/components/ui'
import { useTheme } from '@/lib/theme'
import { focusScreenOpen$, focusTask$ } from '@/state/focus'
import { useValue } from '@legendapp/state/react'

export default function Focus() {
  const theme = useTheme()
  const { timer, settings, deep, remainingMs, pause, resume, skip, stop } = useFocus()
  const startFocus = useStartFocus()
  const chosen = useValue(focusTask$)
  useFocusEffect(
    useCallback(() => {
      focusScreenOpen$.set(true)
      return () => focusScreenOpen$.set(false)
    }, []),
  )
  return (
    <Screen
      back
      title="Focus"
      actions={
        <>
          <IconButton
            icon={BarChart3}
            label="Focus statistics"
            onPress={() => router.push('/focus-stats')}
          />
          <IconButton
            icon={Settings2}
            label="Pomodoro settings"
            onPress={() => router.push('/focus-settings')}
          />
        </>
      }
    >
      {timer && settings ? (
        <View className="gap-7 pb-10 pt-2">
          <FocusDial
            phase={timer.phase}
            durationMs={timer.durationMs}
            remainingMs={remainingMs}
          >
            <Text className="font-sans-semibold text-[11px] uppercase tracking-[3px] text-muted-foreground">
              {PHASE_LABEL[timer.phase]}
            </Text>
            <Text
              accessibilityRole="timer"
              className="my-1 font-sans-bold text-[58px] tracking-tight text-foreground"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {clock(remainingMs)}
            </Text>
            <Text className="text-[12px] text-muted-foreground">
              {timer.status === 'paused'
                ? 'Paused'
                : timer.status === 'waiting'
                  ? 'Ready when you are'
                  : timer.status === 'running'
                    ? `Pomodoro ${Math.min(timer.cycleCount + 1, settings.longBreakEvery)} of ${settings.longBreakEvery}`
                    : 'Ready'}
            </Text>
          </FocusDial>

          <PomoBeads
            done={timer.cycleCount}
            total={settings.longBreakEvery}
            active={timer.status === 'running' && timer.phase === 'focus'}
            label={`${timer.cycleCount} of ${settings.longBreakEvery} pomodoros before a long break`}
          />

          <View className="flex-row items-center justify-center gap-3">
            {timer.status === 'idle' ? (
              <Button
                label="Start focus"
                icon={Play}
                className="min-w-48"
                onPress={() => startFocus(chosen)}
              />
            ) : timer.status === 'running' ? (
              <Button
                label="Pause"
                icon={Pause}
                className="min-w-48"
                onPress={() => void pause()}
              />
            ) : (
              <Button
                label={
                  timer.status === 'paused'
                    ? 'Resume'
                    : `Start ${PHASE_LABEL[timer.phase].toLowerCase()}`
                }
                icon={Play}
                className="min-w-48"
                onPress={() => void resume()}
              />
            )}
            {timer.status !== 'idle' && (
              <>
                <IconButton
                  icon={SkipForward}
                  label="Skip this phase"
                  onPress={() => void skip()}
                />
                <IconButton
                  icon={Square}
                  label="Stop the timer"
                  onPress={() => void stop()}
                />
              </>
            )}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Choose what this counts towards"
            onPress={() => router.push('/focus-task')}
            className="min-h-14 flex-row items-center gap-3 rounded-[18px] border border-hairline bg-card px-4 active:bg-muted"
          >
            <View className="min-w-0 flex-1">
              <Text className="text-[11px] text-muted-foreground">Task</Text>
              <Text
                numberOfLines={1}
                className="font-sans-semibold text-[15px] text-foreground"
              >
                {(timer.status === 'idle' ? chosen : timer.task)?.title ??
                  'None chosen'}
              </Text>
            </View>
            <ChevronRight size={16} color={theme.mutedForeground} />
          </Pressable>

          {deep && (
            <View className="gap-3 rounded-[24px] border border-hairline bg-card p-5">
              <View className="flex-row items-baseline justify-between gap-3">
                <View className="min-w-0 flex-1">
                  <Text
                    className="font-sans-semibold text-[12px]"
                    style={{ color: theme.primary }}
                  >
                    First 3 hours
                    {timer.planDate === deep.date ? ' · tracking' : ''}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="font-sans-semibold text-[15px] text-foreground"
                  >
                    {deep.title}
                  </Text>
                </View>
                <Text className="text-[13px] text-muted-foreground">
                  {deep.left
                    ? `${deep.left} ${deep.left === 1 ? 'pomo' : 'pomos'} left`
                    : 'Done'}
                </Text>
              </View>
              <PomoBeads
                done={deep.done}
                total={deep.target}
                active={
                  timer.planDate === deep.date &&
                  timer.status === 'running' &&
                  timer.phase === 'focus'
                }
                label={`${deep.done} of ${deep.target} pomodoros for your first 3 hours`}
              />
            </View>
          )}
        </View>
      ) : null}
    </Screen>
  )
}
