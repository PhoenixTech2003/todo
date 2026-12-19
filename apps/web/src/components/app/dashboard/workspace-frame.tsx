import { createContext } from 'react'
import { AppSidebar } from './app-sidebar'
import type { ComponentType, ReactNode } from 'react'
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar'

export type FrameProps = {
  children: ReactNode
  welcome: ReactNode
  tools: ReactNode
}

export function ListFrame({
  children,
  welcome,
  tools,
  profile,
  modeLink,
}: FrameProps & {
  profile?: ReactNode
  modeLink?: ReactNode
}) {
  return (
    <SidebarProvider>
      <AppSidebar modeLink={modeLink} />
      <main className="flex min-w-0 flex-1 flex-col h-screen max-h-screen overflow-hidden">
        {/* The workspace is a sheet of paper resting on the sidebar surface. */}
        <SidebarInset className="flex min-w-0 min-h-0 flex-1 flex-col overflow-hidden md:peer-data-[variant=inset]:border md:peer-data-[variant=inset]:border-hairline md:peer-data-[variant=inset]:shadow-[inset_0_1px_0_0_var(--edge-highlight),var(--elev-3)]">
          {/* Content scrolls in the sibling below, not under this bar, so it
              stays opaque — no blur to pay for. */}
          <header className="flex shrink-0 items-center gap-4 px-6 h-14 z-30 border-b border-hairline bg-background">
            <SidebarTrigger />
            <div className="flex-1 min-w-0">{welcome}</div>
            {profile}
            {tools}
          </header>
          <div
            data-scroll-restoration-id="app-content"
            className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto p-4 sm:p-6 pb-20 sm:pb-6"
          >
            {children}
          </div>
        </SidebarInset>
      </main>
    </SidebarProvider>
  )
}

// Desktop supplies its own frame while keeping the same authenticated route tree.
export const WorkspaceFrame =
  createContext<ComponentType<FrameProps>>(ListFrame)
