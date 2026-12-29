import { platformBindings } from '../../shared/keybindings/definitions-support'
import type { KeybindingDefinition } from '../../shared/keybindings/types'

/** Fork shortcuts, listed in Settings; `implicitDefaultYields` lets a user's own chord win. */
export const FORK_KEYBINDING_DEFINITIONS: readonly KeybindingDefinition[] = [
  {
    id: 'chat.modelPicker',
    title: 'Choose chat model and effort',
    group: 'Chat',
    scope: 'chat',
    conflictGroups: ['global', 'tabs', 'editor', 'chat'],
    searchKeywords: ['shortcut', 'chat', 'model', 'modelo', 'effort', 'agent', 'picker', 'switch'],
    defaultBindings: platformBindings(['Alt+Shift+M']),
    implicitDefaultYields: true
  },
  {
    id: 'pane.left.toggle',
    title: 'Collapse or restore left pane',
    group: 'Tabs',
    scope: 'tabs',
    conflictGroups: ['global', 'tabs', 'editor', 'chat'],
    searchKeywords: ['shortcut', 'left', 'pane', 'split', 'collapse', 'restore', 'hide'],
    defaultBindings: platformBindings(['Ctrl+Alt+X']),
    implicitDefaultYields: true
  },
  {
    id: 'sidebar.right.focus',
    title: 'Switch focus between editor and right sidebar',
    group: 'Editors',
    scope: 'fileExplorer',
    // Leaves out `editor`: the default takes Ctrl+H from Replace on purpose.
    conflictGroups: ['global', 'tabs', 'fileExplorer'],
    searchKeywords: ['shortcut', 'focus', 'editor', 'right', 'sidebar', 'explorer', 'references'],
    defaultBindings: platformBindings(['Ctrl+H']),
    implicitDefaultYields: true
  }
]
