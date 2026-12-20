import { useState } from 'react'
import { Plus } from 'lucide-react'
import { CreateWorkspaceForm } from './create-workspace-form'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export function CreateWorkspaceDialog() {
  const [isOpen, setIsOpen] = useState(false)

  function setCreateDialogIsOpen(value: boolean) {
    setIsOpen(value)
  }
  return (
    <Dialog open={isOpen} onOpenChange={setCreateDialogIsOpen}>
      <Button onClick={() => setIsOpen(true)} className="h-10 px-3">
        <Plus className="h-4 w-4 " />
        <span className="inline">New workspace</span>
      </Button>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create Workspace</DialogTitle>
          <DialogDescription>
            This will create a new workspace for your todo lists
          </DialogDescription>
        </DialogHeader>
        <CreateWorkspaceForm setCreateDialogIsOpen={setCreateDialogIsOpen} />
      </DialogContent>
    </Dialog>
  )
}
