import React, { Suspense, type ComponentProps } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import type { NewBotDialog } from './NewBotDialog'
import type { ImportBotDialog } from './ImportBotDialog'
import type { BotGroupMembersDialog } from './BotGroupMembersDialog'
import type { AddConnectorDialog } from './AddConnectorDialog'

const NewBotDialogImpl = lazy(() =>
  import('./NewBotDialog').then((module) => ({ default: module.NewBotDialog }))
)
const ImportBotDialogImpl = lazy(() =>
  import('./ImportBotDialog').then((module) => ({ default: module.ImportBotDialog }))
)
const BotGroupMembersDialogImpl = lazy(() =>
  import('./BotGroupMembersDialog').then((module) => ({ default: module.BotGroupMembersDialog }))
)
const AddConnectorDialogImpl = lazy(() =>
  import('./AddConnectorDialog').then((module) => ({ default: module.AddConnectorDialog }))
)

export function LazyNewBotDialog(props: ComponentProps<typeof NewBotDialog>): React.JSX.Element {
  return (
    <Suspense fallback={null}>
      <NewBotDialogImpl {...props} />
    </Suspense>
  )
}

export function LazyImportBotDialog(
  props: ComponentProps<typeof ImportBotDialog>
): React.JSX.Element {
  return (
    <Suspense fallback={null}>
      <ImportBotDialogImpl {...props} />
    </Suspense>
  )
}

export function LazyBotGroupMembersDialog(
  props: ComponentProps<typeof BotGroupMembersDialog>
): React.JSX.Element {
  return (
    <Suspense fallback={null}>
      <BotGroupMembersDialogImpl {...props} />
    </Suspense>
  )
}

export function LazyAddConnectorDialog(
  props: ComponentProps<typeof AddConnectorDialog>
): React.JSX.Element {
  return (
    <Suspense fallback={null}>
      <AddConnectorDialogImpl {...props} />
    </Suspense>
  )
}

export function SidebarBotsDialogs({
  newBotOpen,
  setNewBotOpen,
  importOpen,
  setImportOpen,
  editingGroup,
  setEditingGroup,
  availableBots,
  onCreated
}: {
  newBotOpen: boolean
  setNewBotOpen: (open: boolean) => void
  importOpen: boolean
  setImportOpen: (open: boolean) => void
  editingGroup: ComponentProps<typeof BotGroupMembersDialog>['group'] | 'new' | null
  setEditingGroup: (group: null) => void
  availableBots: ComponentProps<typeof BotGroupMembersDialog>['availableBots']
  onCreated: () => void
}): React.JSX.Element {
  return (
    <>
      {newBotOpen ? (
        <LazyNewBotDialog
          open={newBotOpen}
          onOpenChange={setNewBotOpen}
          onCreated={onCreated}
          onImport={() => setImportOpen(true)}
        />
      ) : null}
      {importOpen ? (
        <LazyImportBotDialog open={importOpen} onOpenChange={setImportOpen} onCreated={onCreated} />
      ) : null}
      {editingGroup ? (
        <LazyBotGroupMembersDialog
          group={editingGroup === 'new' ? undefined : editingGroup}
          availableBots={availableBots}
          onClose={() => setEditingGroup(null)}
        />
      ) : null}
    </>
  )
}
