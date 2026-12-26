import { Text } from '@/components/typography'
import { format } from 'date-fns'
import { router } from 'expo-router'
import { ArrowDownLeft, BellOff, Inbox as InboxIcon, Plus } from 'lucide-react-native'
import { View } from 'react-native'
import { useObservable, useValue } from '@legendapp/state/react'
import { useTheme } from '@/lib/theme'
import { RowsSkeleton, useFirstSync } from '@/components/paging'
import { TodoSection } from '@/components/todos/todo-sections'
import {
  NoteTasksSection,
  shownNoteTasks,
} from '@/components/todos/note-tasks-section'
import { useNoteListTasks } from '@/components/todos/use-note-list-tasks'
import {
  Button,
  Docket,
  DocketHeader,
  EmptyState,
  IconButton,
  Screen,
  SearchBar,
  Segmented,
} from '@/components/ui'
import { useLocalQuery } from '@/state/hooks'
import { useReplica } from '@/state/provider'

const capture = () =>
  router.push({ pathname: '/todo/edit', params: { capture: '1' } })

/**
 * The inbox, as on the web: what's late and what's coming across every list,
 * what hasn't been filed yet, and what has been finished from here. Sheets
 * arrive in the order they ask to be dealt with, and empty ones stay hidden.
 */
export default function Inbox() {
  const theme = useTheme()
  const loading = useFirstSync()
  const search$ = useObservable('')
  const searchTerm = useValue(search$).trim() || undefined
  const today = format(new Date(useValue(useReplica().clock$)), 'yyyy-MM-dd')
  const late = useLocalQuery('GetAllOverdueTodos', { searchTerm })
  const unfiled = useLocalQuery('GetInboxPendingTodos', { searchTerm })
  const upcoming = useLocalQuery('GetAllUpcomingTodos', { today, searchTerm })
  const completed = useLocalQuery('GetInboxCompletedTodos', { searchTerm })
  const silenced = useLocalQuery('GetSilencedTodos', { searchTerm })
  const tab$ = useObservable<'inbox' | 'silenced'>('inbox')
  const tab = useValue(tab$)
  // Every Notes task not yet transferred waits here too.
  const notes = useNoteListTasks()
  const fromNotes = shownNoteTasks(notes.tasks, { searchTerm, status: 'all' })
  const empty =
    fromNotes.length +
      late.length +
      unfiled.length +
      upcoming.length +
      completed.length ===
    0

  const standing = empty
    ? 'Capture now, file later'
    : [
        late.length > 0 ? `${late.length} late` : null,
        `${upcoming.length} upcoming`,
        `${unfiled.length} unfiled`,
      ]
        .filter(Boolean)
        .join('  /  ')

  return (
    <Screen scene="air"
      toolbar={<SearchBar value$={search$} placeholder="Search inbox" />}
      title="Inbox"
      subtitle={standing}
      actions={
        <IconButton
          icon={Plus}
          tone="primary"
          label="Capture a todo"
          onPress={capture}
        />
      }
    >
      <Segmented
        value$={tab$}
        options={[
          { value: 'inbox', label: 'Inbox' },
          {
            value: 'silenced',
            label: silenced.length ? `Silenced ${silenced.length}` : 'Silenced',
          },
        ]}
      />
      {tab === 'inbox' ? (
        <View className="flex-row items-center gap-4 rounded-[24px] border border-hairline bg-card p-5">
          <View className="size-12 items-center justify-center rounded-full bg-primary/10">
            <ArrowDownLeft size={24} strokeWidth={1.5} color={theme.primary} />
          </View>
          <View className="flex-1 gap-1">
            <Text className="text-[19px] font-sans-semibold tracking-tight text-foreground">
              Get it out of your head.
            </Text>
            <Text className="text-[13px] leading-5 text-muted-foreground">
              Capture now. Find its place later.
            </Text>
          </View>
        </View>
      ) : null}

      {loading ? (
        ['Unfiled', 'Upcoming'].map((label) => (
          <Docket key={label}>
            <DocketHeader label={label} />
            <RowsSkeleton rows={3} />
          </Docket>
        ))
      ) : tab === 'silenced' ? (
        silenced.length ? (
          <TodoSection
            label="Silenced — every list"
            todos={silenced}
            resetKey={searchTerm}
            empty=""
          />
        ) : (
          <EmptyState
            icon={BellOff}
            title={
              searchTerm ? 'No matches for your search' : 'Nothing is silenced'
            }
            body="Open a repeating todo and tap the bell to silence it for a while. It waits here until it is back."
          />
        )
      ) : empty ? (
        <EmptyState
          icon={InboxIcon}
          title={
            searchTerm ? 'No matches for your search' : 'Your inbox is clear'
          }
          body={
            searchTerm
              ? 'Try a different search term to find the todo you are looking for.'
              : "Todos that haven't been assigned to a list will show up here. Capture quick thoughts now, organize them later."
          }
          action={
            searchTerm ? undefined : (
              <Button label="Capture a todo" onPress={capture} />
            )
          }
        />
      ) : (
        <>
          <NoteTasksSection
            notes={notes}
            searchTerm={searchTerm}
            status="all"
          />
          {late.length > 0 && (
            <TodoSection
              label="Late — every list"
              tone="late"
              todos={late}
              resetKey={searchTerm}
              empty=""
            />
          )}
          {unfiled.length > 0 && (
            <TodoSection
              label="Unfiled"
              todos={unfiled}
              resetKey={searchTerm}
              empty=""
            />
          )}
          {upcoming.length > 0 && (
            <TodoSection
              label="Upcoming — every list"
              todos={upcoming}
              resetKey={searchTerm}
              empty=""
            />
          )}
          {completed.length > 0 && (
            <TodoSection
              label="Completed"
              tone="done"
              todos={completed}
              resetKey={searchTerm}
              empty=""
            />
          )}
        </>
      )}
    </Screen>
  )
}
