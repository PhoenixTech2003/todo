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
  move,
  options,
  reason,
  removeAt,
  swapAt,
} from '@todo/backend/convex/planner/edit'
import { SLOT_SIZE } from '@todo/backend/convex/planner/rank'
import type { Slots } from '@todo/backend/convex/planner/edit'
import type { Slot } from '@todo/backend/convex/planner/rank'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import type { Plan } from './use-plan'
import { priorityColor, useTheme } from '@/lib/theme'
import type { Palette } from '@/lib/theme'
import { cn } from '@/lib/cn'

export const BLOCKS: Array<{
  slot: Slot
  when: string
  title: string
  ink: (theme: Palette) => string
}> = [
  { slot: 'deep', when: 'First 3 hours', title: 'Deep work', ink: (t) => t.primary },
  {
    slot: 'important',
    when: 'Next 3 hours',
    title: 'Important and urgent',
    ink: (t) => t.medium,
  },
  {
    slot: 'rest',
    when: 'Last 3 hours',
    title: 'Rest and maintenance',
    ink: (t) => t.success,
  },
]

type Item = {
  key: string
  title: string
  meta: string
  note?: string
  priorityInk?: string
  subtasks?: Array<string>
  done?: boolean
}

/** Hex colour at an alpha, for tints of a block's ink. */
const tint = (hex: string, alpha: number) =>
  `${hex}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0')}`

/**
 * A 3-3-3 day: a bar of nine hours to read at a glance, then each block on
 * a timeline. Deep work is one large card, the important block three
 * numbered slots, rest three habits. Tap an entry in a draft to change it.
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

  const itemsOf = (slot: Slot): Array<Item> =>
    plan[slot].map((key) => {
      if (slot === 'rest') {
        const habit = habits.get(key)
        return {
          key,
          title: habit?.title ?? 'A removed habit',
          meta: habit?.focus ? 'Focus habit' : 'Habit',
          done: done?.[key],
        }
      }
      const c = byKey.get(key)
      return {
        key,
        title: c?.title ?? 'A removed task',
        meta: c ? reason(c, plan.date) : '',
        note: c?.note ? c.note.noteTitle || 'Notes' : undefined,
        priorityInk: c ? priorityColor(theme, c.priority) : undefined,
        subtasks: c?.subtasks,
        done: c?.todoId ? done?.[c.todoId] : undefined,
      }
    })
  const items = {
    deep: itemsOf('deep'),
    important: itemsOf('important'),
    rest: itemsOf('rest'),
  }

  /** The tools for the selected entry, shown under it. */
  const tools = (slot: Slot, index: number) => {
    const count = plan[slot].length
    if (!editable || selected !== `${slot}:${index}`) return null
    return (
      <View className="mt-2 flex-row flex-wrap gap-2">
        <Tool
          icon={Shuffle}
          label="Next best"
          disabled={!options(plan, slot).length}
          onPress={() => change(swapAt(plan, slot, index))}
        />
        <Tool icon={Search} label="Choose" onPress={() => choose(slot, index)} />
        {count > 1 && (
          <>
            <Tool
              icon={ArrowUp}
              label="Up"
              disabled={index === 0}
              onPress={() => change(move(plan, slot, index, index - 1))}
            />
            <Tool
              icon={ArrowDown}
              label="Down"
              disabled={index === count - 1}
              onPress={() => change(move(plan, slot, index, index + 1))}
            />
          </>
        )}
        <Tool
          icon={X}
          label="Remove"
          danger
          onPress={() => change(removeAt(plan, slot, index))}
        />
      </View>
    )
  }
  const select = (slot: Slot, index: number) =>
    editable
      ? () =>
          setSelected(selected === `${slot}:${index}` ? null : `${slot}:${index}`)
      : undefined
  const add = (slot: Slot) =>
    editable && options(plan, slot).length
      ? () => choose(slot, plan[slot].length)
      : undefined

  const deep = items.deep.at(0)
  return (
    <View className="gap-8">
      <DayBar items={items} tracking={!!done} />

      <View>
        {/* The day's spine, from the first block to the last. */}
        <View
          className="absolute bottom-4 left-[7px] top-4 w-px"
          style={{ backgroundColor: theme.border }}
        />
        <View className="gap-9">
          <Block block={BLOCKS[0]}>
            {deep ? (
              <View>
                <DeepCard
                  item={deep}
                  ink={BLOCKS[0].ink(theme)}
                  onPress={select('deep', 0)}
                />
                {tools('deep', 0)}
              </View>
            ) : (
              <OpenSlot
                tall
                label={
                  plan.candidates.some((c) => c.priority === 'high')
                    ? 'Choose the one task worth your best hours'
                    : 'No high-priority task is open'
                }
                onPress={add('deep')}
              />
            )}
          </Block>

          <Block block={BLOCKS[1]}>
            <View className="gap-2">
              {Array.from({ length: SLOT_SIZE.important }, (_, index) => {
                const item = items.important.at(index)
                return item ? (
                  <View key={item.key}>
                    <TaskRow
                      index={index}
                      item={item}
                      ink={BLOCKS[1].ink(theme)}
                      onPress={select('important', index)}
                    />
                    {tools('important', index)}
                  </View>
                ) : (
                  <OpenSlot
                    key={`open-${index}`}
                    index={index}
                    label={index === items.important.length ? 'Open slot' : ''}
                    onPress={
                      index === items.important.length ? add('important') : undefined
                    }
                  />
                )
              })}
            </View>
          </Block>

          <Block block={BLOCKS[2]}>
            <View className="gap-2">
              {Array.from({ length: SLOT_SIZE.rest }, (_, index) => {
                const item = items.rest.at(index)
                return item ? (
                  <View key={item.key}>
                    <HabitRow
                      item={item}
                      ink={BLOCKS[2].ink(theme)}
                      onPress={select('rest', index)}
                    />
                    {tools('rest', index)}
                  </View>
                ) : (
                  <OpenSlot
                    key={`open-${index}`}
                    label={
                      index === items.rest.length
                        ? plan.habits.length
                          ? 'Add a habit'
                          : 'No habits yet'
                        : ''
                    }
                    onPress={index === items.rest.length ? add('rest') : undefined}
                  />
                )
              })}
            </View>
          </Block>
        </View>
      </View>
    </View>
  )
}

/** Nine hours in three groups, coloured as they fill (and as they get done). */
function DayBar({
  items,
  tracking,
}: {
  items: Record<Slot, Array<Item>>
  tracking: boolean
}) {
  const theme = useTheme()
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View className="flex-row gap-2">
        {BLOCKS.map((block) => {
          const list = items[block.slot]
          const ink = block.ink(theme)
          const cells =
            block.slot === 'deep'
              ? [0, 1, 2].map(() => list.at(0))
              : [0, 1, 2].map((i) => list.at(i))
          return (
            <View key={block.slot} className="flex-1 flex-row gap-1">
              {cells.map((item, i) => (
                <View
                  key={i}
                  className="h-2.5 flex-1 rounded-full"
                  style={{
                    backgroundColor: !item
                      ? theme.sunken
                      : tracking && !item.done
                        ? tint(ink, 0.3)
                        : ink,
                  }}
                />
              ))}
            </View>
          )
        })}
      </View>
      <View className="mt-2 flex-row gap-2">
        {BLOCKS.map((block) => (
          <Text
            key={block.slot}
            numberOfLines={1}
            className="flex-1 text-[11px] text-muted-foreground"
          >
            {block.title}
          </Text>
        ))}
      </View>
    </View>
  )
}

function Block({
  block,
  children,
}: {
  block: (typeof BLOCKS)[number]
  children: ReactNode
}) {
  const theme = useTheme()
  const ink = block.ink(theme)
  return (
    <View className="pl-8">
      <View
        className="absolute left-0 top-1 size-[15px] rounded-full"
        style={{
          backgroundColor: ink,
          borderWidth: 3,
          borderColor: theme.background,
        }}
      />
      <View className="mb-3 flex-row items-baseline gap-2">
        <Text className="text-[18px] font-sans-bold tracking-tight text-foreground">
          {block.title}
        </Text>
        <Text className="text-[12px] text-muted-foreground">{block.when}</Text>
      </View>
      {children}
    </View>
  )
}

function DeepCard({
  item,
  ink,
  onPress,
}: {
  item: Item
  ink: string
  onPress?: () => void
}) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityHint={onPress ? 'Shows ways to change this task' : undefined}
      className="rounded-[22px] p-5 active:opacity-80"
      style={{ backgroundColor: tint(ink, 0.08), borderWidth: 1, borderColor: tint(ink, 0.35) }}
    >
      <View className="flex-row items-start gap-3">
        {item.done !== undefined && <DoneMark done={item.done} ink={ink} />}
        <View className="min-w-0 flex-1">
          <Text
            className={cn(
              'text-[24px] font-sans-bold leading-[29px] tracking-[-0.5px] text-foreground',
              item.done && 'text-muted-foreground line-through',
            )}
          >
            {item.title}
          </Text>
          <Meta item={item} />
        </View>
      </View>
      {item.subtasks && item.subtasks.length > 0 && (
        <View className="mt-4 gap-2.5 border-t pt-4" style={{ borderColor: tint(ink, 0.25) }}>
          {item.subtasks.map((subtask, i) => (
            <View key={i} className="flex-row items-start gap-3">
              <View className="mt-[3px] size-4 rounded-[5px] border border-control-border bg-card" />
              <Text className="flex-1 text-[15px] leading-5 text-foreground">{subtask}</Text>
            </View>
          ))}
        </View>
      )}
    </Pressable>
  )
}

function TaskRow({
  index,
  item,
  ink,
  onPress,
}: {
  index: number
  item: Item
  ink: string
  onPress?: () => void
}) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityHint={onPress ? 'Shows ways to change this task' : undefined}
      className="min-h-16 flex-row items-center gap-3.5 rounded-[18px] border border-hairline bg-card px-4 py-3.5 active:bg-muted"
    >
      {item.done !== undefined ? (
        <DoneMark done={item.done} ink={ink} />
      ) : (
        <View
          className="size-7 items-center justify-center rounded-full"
          style={{ backgroundColor: tint(ink, 0.15) }}
        >
          <Text className="text-[12px] font-sans-bold" style={{ color: ink }}>
            {index + 1}
          </Text>
        </View>
      )}
      <View className="min-w-0 flex-1">
        <Text
          numberOfLines={2}
          className={cn(
            'text-[15px] font-sans-semibold text-foreground',
            item.done && 'text-muted-foreground line-through',
          )}
        >
          {item.title}
        </Text>
        <Meta item={item} />
      </View>
    </Pressable>
  )
}

function HabitRow({
  item,
  ink,
  onPress,
}: {
  item: Item
  ink: string
  onPress?: () => void
}) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      className="min-h-14 flex-row items-center gap-3 rounded-[18px] px-4 py-3 active:opacity-80"
      style={{ backgroundColor: tint(ink, 0.09) }}
    >
      {item.done !== undefined && <DoneMark done={item.done} ink={ink} />}
      <Text
        numberOfLines={1}
        className={cn(
          'flex-1 text-[15px] font-sans-semibold text-foreground',
          item.done && 'text-muted-foreground line-through',
        )}
      >
        {item.title}
      </Text>
      <Text className="text-[12px]" style={{ color: ink }}>
        {item.meta}
      </Text>
    </Pressable>
  )
}

function Meta({ item }: { item: Item }) {
  const theme = useTheme()
  return (
    <View className="mt-1 flex-row flex-wrap items-center gap-x-3 gap-y-1">
      <View className="flex-row items-center gap-1.5">
        {item.priorityInk && (
          <View className="size-2 rounded-full" style={{ backgroundColor: item.priorityInk }} />
        )}
        <Text className="text-[12px] text-muted-foreground">{item.meta}</Text>
      </View>
      {item.note !== undefined && (
        <View className="flex-row items-center gap-1">
          <NotebookPen size={11} color={theme.mutedForeground} />
          <Text className="text-[12px] text-muted-foreground">
            {item.note === 'Notes' ? 'From Notes' : item.note}
          </Text>
        </View>
      )}
    </View>
  )
}

function DoneMark({ done, ink }: { done: boolean; ink: string }) {
  const theme = useTheme()
  return (
    <View
      accessibilityLabel={done ? 'Done' : 'Not done yet'}
      className="size-7 items-center justify-center rounded-full"
      style={{
        borderWidth: 2,
        borderColor: done ? ink : theme.controlBorder,
        backgroundColor: done ? ink : 'transparent',
      }}
    >
      {done && <Check size={14} strokeWidth={3} color={theme.checkboxForeground} />}
    </View>
  )
}

function OpenSlot({
  label,
  onPress,
  index,
  tall,
}: {
  label: string
  onPress?: () => void
  index?: number
  tall?: boolean
}) {
  const theme = useTheme()
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      className={cn(
        'flex-row items-center gap-3 rounded-[18px] border border-dashed border-control-border px-4 active:bg-muted',
        tall ? 'min-h-28 justify-center' : 'min-h-14',
        !onPress && 'opacity-50',
      )}
    >
      {index !== undefined && (
        <View className="size-7 items-center justify-center rounded-full border border-dashed border-control-border">
          <Text className="text-[12px] text-muted-foreground">{index + 1}</Text>
        </View>
      )}
      {onPress && <Plus size={16} color={theme.mutedForeground} />}
      <Text className="text-[14px] text-muted-foreground">{label}</Text>
    </Pressable>
  )
}

function Tool({
  icon: Icon,
  label,
  disabled,
  danger,
  onPress,
}: {
  icon: LucideIcon
  label: string
  disabled?: boolean
  danger?: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const color = danger ? theme.destructive : theme.foreground
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      className={cn(
        'min-h-11 flex-row items-center gap-1.5 rounded-full bg-muted px-3.5 active:opacity-70',
        disabled && 'opacity-40',
      )}
    >
      <Icon size={14} color={color} />
      <Text className="text-[13px] font-sans-medium" style={{ color }}>
        {label}
      </Text>
    </Pressable>
  )
}
