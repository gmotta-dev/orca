import type { ReactNode } from 'react'
import { TsProblemsPanel } from './TsProblemsPanel'
import { TsReferencesPanel } from './TsReferencesPanel'
import { UnsavedFilesSection } from './UnsavedFilesSection'

/** Stacks the fork's explorer panels around the upstream file tree. */
export function FileExplorerPanels({
  activeWorktreeId,
  children
}: {
  activeWorktreeId: string | null
  children: ReactNode
}): React.JSX.Element {
  return (
    <>
      <UnsavedFilesSection activeWorktreeId={activeWorktreeId} />
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {children}
        <TsReferencesPanel />
        <TsProblemsPanel />
      </div>
    </>
  )
}
