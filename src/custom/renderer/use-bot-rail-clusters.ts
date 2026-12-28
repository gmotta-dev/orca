import type { ComponentProps } from 'react'
import type { BotFolderProvider } from '@/components/bots/BotFolderProvider'
import type { useBotRailPanel } from '@/components/bots/BotRail'
import type { BotFolderCluster } from '@/components/bots/BotFolderRow'
import type { FolderRow } from '@/components/bots/bot-sidebar-folders'
import type { useBotSidebarList } from '@/components/bots/use-bot-sidebar-list'
import type { BotSidebarSelectionEntry as Entry } from '@/components/bots/use-bot-sidebar-selection'
import type { Bot } from '../../shared/bot-types'
import { clusterBots } from './BotCluster'
import { topBotMark, useBotMarks } from './bot-marks'

type FolderProps = Omit<ComponentProps<typeof BotFolderProvider>, 'children' | 'startWithFolder'>

const NO_ENTRIES: readonly Entry[] = []

/** What the Bots panel needs to open folders and group chats as menus; `control` is false outside the rail. */
export function useBotRailClusters(
  control: ReturnType<typeof useBotRailPanel> | false,
  { facts, arranged, grouped, layout, sharedLayout, manual }: ReturnType<typeof useBotSidebarList>,
  bots: readonly Bot[],
  renameInList: (entryKey: string) => void,
  folders: Omit<FolderProps, 'layout' | 'shownFolders' | 'manualRootIds'>
) {
  const marks = useBotMarks(facts, control ? arranged : NO_ENTRIES)
  const opener = (key: string) =>
    control ? () => control.setFlyout({ key, from: 'panel', pinned: true }) : undefined
  const folderProps: FolderProps = {
    ...folders,
    layout: sharedLayout,
    shownFolders: layout.folders,
    manualRootIds: manual ? grouped?.rootIds : undefined
  }
  return {
    folderProps,
    rail: { marks, folderProps },
    onShowGroup: opener,
    folderCluster: ({ id, members }: FolderRow<Entry>): BotFolderCluster | undefined => {
      const onOpen = opener(id)
      return control && onOpen
        ? {
            bots: clusterBots(members, bots),
            mark: topBotMark(members, marks),
            working: members.filter((member) => marks.get(member.id) === 'working').length,
            open: control.flyout?.key === id,
            onOpen
          }
        : undefined
    },
    // A folder's bots have no row in the rail's list, so their names are edited in its menu.
    renameEntry: (entryKey: string): void => {
      const folder = control ? grouped?.byKey.get(entryKey) : undefined
      if (!control || !folder) {
        renameInList(entryKey)
        return
      }
      folders.endForReveal()
      control.setPanel('pinned')
      control.setFlyout({
        key: `folder:${folder.id}`,
        from: 'panel',
        pinned: true,
        renameId: entryKey
      })
    }
  }
}
