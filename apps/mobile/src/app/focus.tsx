import { Text } from '@/components/typography'
import { Image } from 'expo-image'
import { useKeepAwake } from 'expo-keep-awake'
import { router } from 'expo-router'
import {
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Headphones,
  Pause,
  Play,
  PanelRightClose,
  PanelRightOpen,
  Quote,
  Repeat,
  ListChecks,
  Settings2,
  SkipForward,
  Square,
} from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useValue } from '@legendapp/state/react'
import { PHASE_LABEL, clock } from '@todo/backend/convex/pomodoro/timer'
import { useBreakQuote } from '@todo/backend/quotes'
import { hasSound } from '@todo/backend/focus-sounds'
import { mixer } from '@/components/focus/sound-player'
import { useFocus, useFocusTasks } from '@/components/focus/use-focus'
import { FocusTimeline, TodayCards } from '@/components/focus/focus-record'
import { FocusDial, PomoBeads } from '@/components/focus/focus-dial'
import {
  PriorityChip,
  TaskChip,
  gutterColor,
} from '@/components/todos/todo-row'
import { Button, IconButton } from '@/components/ui'
import { gutterTime } from '@/lib/todo-time'
import { priorityColor, useTheme } from '@/lib/theme'
import { focusTask$ } from '@/state/focus'
import { useLocalMutation } from '@/state/hooks'
import { showToast } from '@/state/ui'

const GAP = 24
const SIDEBAR_WIDTH = 300
const SIDEBAR_FROM = 840
/** Small windows scroll nothing, but the clock stays readable. */
const MIN_DIAL = 140
/** The room under the dial for the buttons and task, without and with tomatoes. */
const BELOW = 230
const DEEP_BELOW = 310
/** The extra room a task's details take. */
const FACTS = 36
/** The room a break's quote takes, for a few lines. */
const QUOTE = 120

/** The clock, fixed in place, with what you're focusing on beneath it. */
export default function Focus() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const [frame, setFrame] = useState({ width: 0, height: 0 })
  const [minimized, setMinimized] = useState(false)
  // A phone has no room beside the clock, so its sidebar opens as a sheet.
  const roomy = frame.width >= SIDEBAR_FROM
  const sidebar = roomy && !minimized
  const body = {
    width: frame.width - (sidebar ? SIDEBAR_WIDTH + GAP : 0),
    height: frame.height,
  }
  const {
    timer,
    settings,
    deep,
    remainingMs,
    start,
    pause,
    resume,
    skip,
    stop,
    endTask,
    today,
  } = useFocus()
  const quote = useBreakQuote(timer, settings)
  const mix = useValue(mixer.mix$)
  const picked = useValue(focusTask$)
  const focusTasks = useFocusTasks()
  // A task finished since it was picked is no longer the next one up.
  const chosen = focusTasks.find(picked?.id).todo ? picked : undefined
  const toggleTodo = useLocalMutation('toggleTodoStatus')
  const toggleSubTask = useLocalMutation('toggleSubTask')
  const markDone = (id: string) =>
    (taskSub
      ? toggleSubTask({ subTaskId: id, completed: true })
      : toggleTodo({ todoId: id, status: 'completed' })
    )
      .then(() => endTask(id))
      .catch((error: Error) => showToast(error.message, 'error'))
  // The timer stays in view through a long block; the alert still sounds.
  useKeepAwake()
  const idle = timer?.status === 'idle'
  const task = idle ? chosen : timer?.task
  const isDeep = !!task && task.id === deep?.taskId
  // Side by side when wide, so the task button is never pushed off the screen.
  const wide = body.width > body.height
  const { todo: taskTodo, subtask: taskSub } = focusTasks.find(task?.id)
  const priority = (taskSub ? taskSub.priority : taskTodo?.priority) ?? 'none'
  const below =
    (isDeep ? DEEP_BELOW : BELOW) +
    (taskTodo ? FACTS : 0) +
    (quote && !wide ? QUOTE : 0)
  const dueOf = taskSub ?? taskTodo
  const due = dueOf?.dueDate
    ? gutterTime(
        dueOf.dueDate,
        dueOf.dueTime,
        taskSub ? undefined : taskTodo?.status,
      )
    : undefined
  const dial = Math.max(
    MIN_DIAL,
    wide
      ? Math.min(body.height, body.width / 2 - GAP)
      : Math.min(body.width, body.height - below),
  )
  return (
    <View
      className="flex-1 bg-background"
      style={{
        paddingTop: insets.top + 8,
        paddingBottom: insets.bottom + 16,
        paddingLeft: insets.left + 20,
        paddingRight: insets.right + 20,
      }}
    >
      {/* Keep the sun in frame when the wide lake panorama is cropped to portrait. */}
      <Image
        accessible={false}
        pointerEvents="none"
        source={require('@/assets/images/focus-lake.jpg')}
        contentFit="cover"
        contentPosition={{ left: '86%', top: '50%' }}
        style={[StyleSheet.absoluteFill, { opacity: 0.12 }]}
      />
      <View className="min-h-11 flex-row items-center gap-3">
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={8}
          className="size-11 items-center justify-center rounded-2xl border border-control-border bg-card active:opacity-70"
        >
          <ChevronLeft size={20} color={theme.foreground} />
        </Pressable>
        <Text
          accessibilityRole="header"
          className="flex-1 font-sans-semibold text-[17px] text-foreground"
        >
          Focus
        </Text>
        <IconButton
          icon={BarChart3}
          label="Focus statistics"
          onPress={() => router.push('/focus-stats')}
        />
        <IconButton
          icon={Quote}
          label="Break quotes"
          onPress={() => router.push('/focus-quotes')}
        />
        <IconButton
          icon={Settings2}
          label="Pomodoro settings"
          onPress={() => router.push('/focus-settings')}
        />
        <IconButton
          icon={sidebar ? PanelRightClose : PanelRightOpen}
          label={sidebar ? 'Minimize the sidebar' : 'Show the sidebar'}
          onPress={() =>
            roomy ? setMinimized(!minimized) : router.push('/focus-record')
          }
        />
      </View>
      <View
        className="flex-1 flex-row pt-4"
        style={{ gap: GAP }}
        onLayout={({ nativeEvent: { layout } }) =>
          setFrame({ width: layout.width, height: layout.height - 16 })
        }
      >
        {timer && settings && body.height > 0 ? (
          <View
            className="flex-1 items-center justify-center"
            style={{ flexDirection: wide ? 'row' : 'column', gap: GAP }}
          >
            <FocusDial
              phase={timer.phase}
              durationMs={timer.durationMs}
              remainingMs={remainingMs}
              size={dial}
            >
              <Text className="font-sans-semibold text-[14px] text-muted-foreground">
                {timer.status === 'paused'
                  ? 'Paused'
                  : PHASE_LABEL[timer.phase]}
              </Text>
              <Text
                accessibilityRole="timer"
                className="my-1 font-sans-bold tracking-tight text-foreground"
                style={{
                  fontSize: Math.round(dial * 0.2),
                  lineHeight: Math.round(dial * 0.25),
                  fontVariant: ['tabular-nums'],
                }}
              >
                {clock(remainingMs)}
              </Text>
            </FocusDial>

            <View
              className="min-w-0 justify-center gap-5"
              style={wide ? { flex: 1 } : { width: '100%' }}
            >
              <View className="flex-row items-center justify-center gap-3">
                {idle ? (
                  <Button
                    label="Start focus"
                    icon={Play}
                    className="min-w-48"
                    onPress={() =>
                      void start(
                        chosen
                          ? {
                              task: { id: chosen.id, title: chosen.title },
                              planDate: chosen.planDate,
                            }
                          : {},
                      )
                    }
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
                {!idle && (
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

              <Button
                label="Focus sounds"
                icon={Headphones}
                size="sm"
                className="self-center"
                variant={!mix.silent && hasSound(mix) ? 'primary' : 'outline'}
                onPress={() => router.push('/focus-sounds')}
              />

              {quote && (
                <View className="gap-2 rounded-[18px] border border-hairline bg-card px-5 py-4">
                  <Text
                    numberOfLines={wide ? undefined : 4}
                    className="text-center font-sans-medium text-[16px] italic leading-6 text-foreground"
                  >
                    “{quote.text}”
                  </Text>
                  {quote.author ? (
                    <Text className="text-center text-[12px] text-muted-foreground">
                      — {quote.author}
                    </Text>
                  ) : null}
                </View>
              )}

              <View className="flex-row items-start gap-3">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    task
                      ? `Focusing on ${task.title}. Change the task`
                      : 'Choose a task'
                  }
                  onPress={() => router.push('/focus-task')}
                  className="min-h-14 min-w-0 flex-1 justify-center gap-3 rounded-[18px] border border-hairline bg-card px-4 py-3 active:bg-muted"
                >
                  <View className="flex-row items-center gap-3">
                    <Crosshair
                      size={16}
                      color={task ? theme.primary : theme.mutedForeground}
                    />
                    <Text
                      numberOfLines={1}
                      className="min-w-0 flex-1 font-sans-semibold text-[15px]"
                      style={{
                        color: task ? theme.foreground : theme.mutedForeground,
                      }}
                    >
                      {taskSub?.title ??
                        taskTodo?.title ??
                        task?.title ??
                        'Choose a task'}
                    </Text>
                    <ChevronRight size={16} color={theme.mutedForeground} />
                  </View>
                  {taskTodo && (
                    <View className="min-h-7 flex-row items-center gap-2">
                      {priority !== 'none' && (
                        <PriorityChip
                          priority={priority}
                          accent={priorityColor(theme, priority)}
                        />
                      )}
                      <TaskChip
                        icon={taskSub ? ListChecks : undefined}
                        label={
                          taskSub
                            ? `Part of ${taskTodo.title}`
                            : (taskTodo.location.listTitle ?? 'Inbox')
                        }
                        maxWidth={taskSub ? 180 : 120}
                      />
                      {!taskSub && taskTodo.subTasks.total > 0 && (
                        <TaskChip
                          icon={ListChecks}
                          label={`${taskTodo.subTasks.done}/${taskTodo.subTasks.total}`}
                          accessibilityLabel={`${taskTodo.subTasks.done} of ${taskTodo.subTasks.total} subtasks completed`}
                          maxWidth={80}
                        />
                      )}
                      {!taskSub && taskTodo.recurrence && (
                        <Repeat
                          size={13}
                          color={theme.mutedForeground}
                          accessibilityLabel="Repeating task"
                        />
                      )}
                      {due && (
                        <Text
                          numberOfLines={1}
                          className="ml-auto shrink-0 text-[12px] font-sans-medium"
                          style={{ color: gutterColor(theme, due.tone) }}
                          accessibilityLabel={due.long}
                        >
                          {due.short}
                        </Text>
                      )}
                    </View>
                  )}
                  {isDeep && deep && (
                    <View className="gap-2">
                      <Text className="text-center text-[12px] text-muted-foreground">
                        First 3 hours ·{' '}
                        {deep.left
                          ? `${deep.left} ${deep.left === 1 ? 'pomo' : 'pomos'} left`
                          : 'done'}
                      </Text>
                      <PomoBeads
                        done={deep.done}
                        total={deep.target}
                        active={
                          timer.status === 'running' && timer.phase === 'focus'
                        }
                        label={`${deep.done} of ${deep.target} pomodoros for your first 3 hours`}
                      />
                    </View>
                  )}
                </Pressable>
                {task && (
                  <IconButton
                    icon={Check}
                    label={`Mark ${task.title} done`}
                    onPress={() => void markDone(task.id)}
                  />
                )}
              </View>
            </View>
          </View>
        ) : null}
        {sidebar && (
          <View
            style={{ width: SIDEBAR_WIDTH }}
            className="gap-5"
            accessibilityLabel="Focus record"
          >
            <TodayCards today={today} />
            <Text className="font-sans-semibold text-[15px] text-foreground">
              Focus record
            </Text>
            <ScrollView className="flex-1" contentContainerClassName="pb-6">
              <FocusTimeline today={today} />
            </ScrollView>
          </View>
        )}
      </View>
    </View>
  )
}

/** Says what went wrong instead of taking the whole app down. */
export function ErrorBoundary({
  error,
  retry,
}: {
  error: Error
  retry: () => Promise<void>
}) {
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-background p-8">
      <Text className="text-center font-sans-semibold text-[17px] text-foreground">
        The timer couldn’t open
      </Text>
      <Text className="text-center text-[13px] text-muted-foreground">
        {error.message}
      </Text>
      <Button label="Try again" onPress={() => void retry()} />
      <Button label="Go back" variant="ghost" onPress={() => router.back()} />
    </View>
  )
}
