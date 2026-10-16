import { Text } from '@/components/typography'
import { useState } from 'react'
import { router } from 'expo-router'
import { Pressable, View } from 'react-native'
import {
  ArrowDown,
  ArrowUp,
  Check,
  NotebookPen,
  Plus,
  Search,
  Shuffle,
  X,
} from 'lucide-react-native'
import {
  hasRoom,
  move,
  options,
  reason,
  removeAt,
  swapAt,
} from '@todo/backend/convex/planner/edit'
import type { Slots } from '@todo/backend/convex/planner/edit'
import type { Slot } from '@todo/backend/convex/planner/rank'
import type { LucideIcon } from 'lucide-react-native'
import type { Plan } from './use-plan'
import { Caption, Docket, DocketHeader } from '@/components/ui'
import { priorityColor, useTheme } from '@/lib/theme'
import type { Palette } from '@/lib/theme'
import { cn } from '@/lib/cn'

export const BLOCKS: Array<{
  slot: Slot
  title: string
  hours: [number, number, number]
  ink: (theme: Palette) => string
}> = [
  { slot: 'deep', title: 'Deep work', hours: [1, 2, 3], ink: (t) => t.primary },
  {
    slot: 'important',
    title: 'Important and urgent',
    hours: [4, 5, 6],
    ink: (t) => t.medium,
  },
  {
    slot: 'rest',
    title: 'Rest and maintenance',
    hours: [7, 8, 9],
    ink: (t) => t.success,
  },
]

/**
 * The plan against its working day: nine hours down the left edge, cut into
 * three blocks, each block's entries beside its hours. Tap an entry in a
 * draft to change it.
 */
export function PlanBlocks({
  plan,
  editable,
  done,
  onChange,
}: {
  plan: Plan
  editable: boolean
  done?: Record<string, boolean>
  onChange?: (slots: Slots) => void
}) {
  const theme = useTheme()
  const [selected, setSelected] = useState<string | null>(null)
  const byKey = new Map(plan.candidates.map((c) => [c.key, c]))
  const habits = new Map(plan.habits.map((h) => [h.id, h]))
  const change = (slots: Slots | null) => {
    if (slots) onChange?.(slots)
    setSelected(null)
  }
  const choose = (slot: Slot, index: number) =>
    router.push({
      pathname: '/plan-choose',
      params: { date: plan.date, slot, index: String(index) },
    })

  return (
    <View className="gap-3">
      {BLOCKS.map((block) => {
        const items = plan[block.slot]
        const ink = block.ink(theme)
        const finished = items.filter((key) =>
          done?.[key.startsWith('todo:') ? key.slice(5) : key],
        ).length
        return (
          <View key={block.slot} className="flex-row gap-2">
            <Ruler hours={block.hours} ink={ink} filled={done ? finished / 3 : 0} />
            <Docket className="min-w-0 flex-1">
              <DocketHeader
                label={block.title}
                count={done ? undefined : items.length}
                action={
                  done ? (
                    <Caption>
                      {finished}/{items.length} done
                    </Caption>
                  ) : undefined
                }
              />
              {items.map((key, index) => {
                const candidate = byKey.get(key)
                const habit = habits.get(key)
                const rowKey = `${block.slot}:${key}`
                const isDone =
                  block.slot === 'rest'
                    ? done?.[key]
                    : candidate?.todoId
                      ? done?.[candidate.todoId]
                      : undefined
                return (
                  <View key={key} className="border-t border-hairline">
                    <Pressable
                      disabled={!editable}
                      onPress={() => setSelected(selected === rowKey ? null : rowKey)}
                      accessibilityRole={editable ? 'button' : undefined}
                      accessibilityHint={editable ? 'Shows ways to change this entry' : undefined}
                      className="flex-row gap-3 px-5 py-4 active:bg-muted"
                    >
                      <View
                        className="w-[3px] self-stretch rounded-full"
                        style={{
                          backgroundColor:
                            block.slot === 'rest'
                              ? ink
                              : priorityColor(theme, candidate?.priority),
                        }}
                      />
                      {isDone !== undefined && (
                        <View
                          className={cn(
                            'mt-0.5 size-5 items-center justify-center rounded-md border',
                            isDone ? 'border-foreground bg-foreground' : 'border-control-border',
                          )}
                        >
                          {isDone && <Check size={13} color={theme.background} />}
                        </View>
                      )}
                      <View className="min-w-0 flex-1 gap-1">
                        <Text
                          className={cn(
                            'text-[16px] font-sans-semibold text-foreground',
                            isDone && 'text-muted-foreground line-through',
                          )}
                        >
                          {candidate?.title ?? habit?.title ?? 'Removed'}
                        </Text>
                        <Caption>
                          {block.slot === 'rest'
                            ? habit?.focus
                              ? 'Focus habit'
                              : 'Habit'
                            : candidate
                              ? reason(candidate, plan.date)
                              : ''}
                        </Caption>
                        {candidate?.note && (
                          <View className="flex-row items-center gap-1">
                            <NotebookPen size={11} color={theme.mutedForeground} />
                            <Caption>
                              {candidate.note.noteTitle
                                ? `From “${candidate.note.noteTitle}”`
                                : 'From Notes'}
                            </Caption>
                          </View>
                        )}
                        {block.slot === 'deep' &&
                          candidate?.subtasks.map((subtask, i) => (
                            <Text
                              key={i}
                              className="border-l border-hairline pl-3 text-[13px] text-foreground/80"
                            >
                              {subtask}
                            </Text>
                          ))}
                      </View>
                    </Pressable>
                    {editable && selected === rowKey && (
                      <View className="flex-row flex-wrap gap-2 px-5 pb-4">
                        <Action
                          icon={Shuffle}
                          label="Next best"
                          disabled={!options(plan, block.slot).length}
                          onPress={() => change(swapAt(plan, block.slot, index))}
                        />
                        <Action icon={Search} label="Choose" onPress={() => choose(block.slot, index)} />
                        <Action
                          icon={ArrowUp}
                          label="Up"
                          disabled={index === 0}
                          onPress={() => change(move(plan, block.slot, index, index - 1))}
                        />
                        <Action
                          icon={ArrowDown}
                          label="Down"
                          disabled={index === items.length - 1}
                          onPress={() => change(move(plan, block.slot, index, index + 1))}
                        />
                        <Action
                          icon={X}
                          label="Remove"
                          onPress={() => change(removeAt(plan, block.slot, index))}
                        />
                      </View>
                    )}
                  </View>
                )
              })}
              {editable &&
                hasRoom(plan, block.slot) &&
                options(plan, block.slot).length > 0 && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => choose(block.slot, items.length)}
                    className="min-h-14 flex-row items-center gap-2 border-t border-hairline px-5 py-4 active:bg-muted"
                  >
                    <Plus size={15} color={theme.mutedForeground} />
                    <Text className="text-[14px] text-muted-foreground">
                      {block.slot === 'rest' ? 'Add a habit' : 'Add a task'}
                    </Text>
                  </Pressable>
                )}
              {!items.length && (
                <Text className="border-t border-hairline px-5 py-4 text-sm text-muted-foreground">
                  {block.slot === 'rest'
                    ? 'Mark up to three habits as in focus to fill this block.'
                    : 'Nothing planned here.'}
                </Text>
              )}
            </Docket>
          </View>
        )
      })}
    </View>
  )
}

/** Three hour marks on the day's ruler, inked in as the day's work gets done. */
function Ruler({
  hours,
  ink,
  filled,
}: {
  hours: Array<number>
  ink: string
  filled: number
}) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="w-7 justify-between py-5"
    >
      <View
        className="absolute bottom-0 right-0 top-0 w-[3px] rounded-full"
        style={{ backgroundColor: ink, opacity: 0.22 }}
      />
      <View
        className="absolute right-0 top-0 w-[3px] rounded-full"
        style={{ backgroundColor: ink, height: `${Math.min(1, filled) * 100}%` }}
      />
      {hours.map((hour) => (
        <Caption key={hour} className="pr-2 text-right">
          {hour}
        </Caption>
      ))}
    </View>
  )
}

function Action({
  icon: Icon,
  label,
  disabled,
  onPress,
}: {
  icon: LucideIcon
  label: string
  disabled?: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      className={cn(
        'min-h-11 flex-row items-center gap-1.5 rounded-xl border border-control-border bg-card px-3 active:bg-muted',
        disabled && 'opacity-40',
      )}
    >
      <Icon size={14} color={theme.foreground} />
      <Text className="text-[13px] font-sans-medium text-foreground">{label}</Text>
    </Pressable>
  )
}
