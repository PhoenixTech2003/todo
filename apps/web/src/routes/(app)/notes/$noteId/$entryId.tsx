import { createFileRoute } from '@tanstack/react-router'
import { NoteTaskPage } from '@/components/app/todos/note-task-page'

export const Route = createFileRoute('/(app)/notes/$noteId/$entryId')({
  component: RouteComponent,
})

function RouteComponent() {
  const { noteId, entryId } = Route.useParams()
  return (
    <NoteTaskPage
      key={`${noteId}:${entryId}`}
      noteId={noteId}
      entryId={entryId}
    />
  )
}
