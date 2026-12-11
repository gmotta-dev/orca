import { useEffect, type MutableRefObject } from 'react'
import type { editor } from 'monaco-editor'
import { initVimMode, VimMode } from 'monaco-vim'
import { dispatchWorkspaceTabCommand } from '@/lib/workspace/tabs/workspace-tab-commands'
import {
  triggerTsFindReferencesInSidebar,
  triggerTsGoToDefinition,
  useTsReferencesStore
} from './ts-references-store'
import { closeWorkspaceEditorTabs } from './vim-tab-close-commands'
import { VimDeadKeyState } from './vim-dead-keys'

type VimCodeMirrorAdapter = {
  editor?: editor.IStandaloneCodeEditor
}

type VimKeyMapCall = (key: string, cm: VimCodeMirrorAdapter) => (() => void) | false | undefined

type VimModeStatic = {
  Vim?: VimGlobalApi
  keyMap?: Record<string, { call?: VimKeyMapCall }>
}

type VimAdapterRuntime = VimCodeMirrorAdapter & {
  attached?: boolean
  state?: { keyMap?: string }
  on?: (event: string, handler: (...args: unknown[]) => void) => void
  dispose: () => void
}

type VimGlobalApi = {
  defineAction: (name: string, fn: (cm: VimCodeMirrorAdapter) => void) => void
  mapCommand: (
    keys: string,
    type: string,
    name: string,
    args?: Record<string, unknown>,
    extra?: Record<string, unknown>
  ) => void
  unmap: (lhs: string, ctx?: string) => boolean
  defineEx: (name: string, prefix: string, fn: (cm: VimCodeMirrorAdapter) => void) => void
}

const saveHandlerByEditor = new WeakMap<editor.IStandaloneCodeEditor, () => void>()
let customVimBindingsInstalled = false

function ensureCustomVimBindings(): void {
  if (customVimBindingsInstalled) {
    return
  }
  const vim = (VimMode as unknown as { Vim?: VimGlobalApi }).Vim
  if (!vim) {
    return
  }
  customVimBindingsInstalled = true

  vim.defineAction('orcaGoToDefinition', (cm) => {
    if (cm.editor) {
      void triggerTsGoToDefinition(cm.editor)
    }
  })
  vim.mapCommand('gd', 'action', 'orcaGoToDefinition', {})

  vim.defineAction('orcaFindReferences', (cm) => {
    if (cm.editor) {
      void triggerTsFindReferencesInSidebar(cm.editor)
    }
  })
  vim.mapCommand('gr', 'action', 'orcaFindReferences', {})

  vim.defineAction('orcaCloseReferences', () => {
    const refStore = useTsReferencesStore.getState()
    if (refStore.active) {
      refStore.close()
    }
  })
  vim.mapCommand('gR', 'action', 'orcaCloseReferences', {}, { context: 'normal' })

  vim.defineAction('orcaShowHover', (cm) => {
    cm.editor?.trigger('vim', 'editor.action.showHover', null)
  })
  vim.mapCommand('K', 'action', 'orcaShowHover', {})

  // LazyVim-style tab navigation: Shift+H (previous tab) / Shift+L (next tab) in Normal mode.
  vim.defineAction('orcaPrevTab', () => {
    dispatchWorkspaceTabCommand({
      type: 'switch',
      direction: -1,
      scope: 'same-type',
      floatingPanelOwned: false
    })
  })
  vim.mapCommand('H', 'action', 'orcaPrevTab', {}, { context: 'normal' })

  vim.defineAction('orcaNextTab', () => {
    dispatchWorkspaceTabCommand({
      type: 'switch',
      direction: 1,
      scope: 'same-type',
      floatingPanelOwned: false
    })
  })
  vim.mapCommand('L', 'action', 'orcaNextTab', {}, { context: 'normal' })

  // LazyVim-style leader (<Space>) buffer/tab closing in Normal mode:
  // <Space>bo (close other tabs), <Space>br (close right), <Space>bl (close left), <Space>bd (close current).
  vim.unmap('<Space>')

  vim.defineAction('orcaCloseOtherTabs', () => {
    closeWorkspaceEditorTabs('others')
  })
  vim.mapCommand('<Space>bo', 'action', 'orcaCloseOtherTabs', {}, { context: 'normal' })

  vim.defineAction('orcaCloseTabsRight', () => {
    closeWorkspaceEditorTabs('right')
  })
  vim.mapCommand('<Space>br', 'action', 'orcaCloseTabsRight', {}, { context: 'normal' })

  vim.defineAction('orcaCloseTabsLeft', () => {
    closeWorkspaceEditorTabs('left')
  })
  vim.mapCommand('<Space>bl', 'action', 'orcaCloseTabsLeft', {}, { context: 'normal' })

  vim.defineAction('orcaCloseCurrentTab', () => {
    closeWorkspaceEditorTabs('current')
  })
  vim.mapCommand('<Space>bd', 'action', 'orcaCloseCurrentTab', {}, { context: 'normal' })

  vim.defineEx('write', 'w', (cm) => {
    if (cm.editor) {
      saveHandlerByEditor.get(cm.editor)?.()
    }
  })
}

function dispatchCharToVimOrEditor(
  vimAdapter: VimAdapterRuntime,
  editorInstance: editor.IStandaloneCodeEditor,
  char: string
): void {
  const keymap = vimAdapter.state?.keyMap
  if (keymap === 'vim' && vimAdapter.attached) {
    const keyMapEntry = (VimMode as unknown as VimModeStatic).keyMap?.[keymap]
    const cmd = keyMapEntry?.call?.(`'${char}'`, vimAdapter)
    if (typeof cmd === 'function') {
      cmd()
    }
    return
  }
  editorInstance.trigger('keyboard', 'type', { text: char })
}

export function useMonacoVim(params: {
  editorInstance: editor.IStandaloneCodeEditor | null
  statusBarRef: MutableRefObject<HTMLDivElement | null>
  enabled: boolean
  onSaveRef: MutableRefObject<{ onSave: (content: string) => void }>
}): void {
  const { editorInstance, statusBarRef, enabled, onSaveRef } = params

  useEffect(() => {
    if (!editorInstance || !enabled) {
      return
    }
    ensureCustomVimBindings()
    saveHandlerByEditor.set(editorInstance, () => {
      onSaveRef.current.onSave(editorInstance.getValue())
    })

    const deadKeyState = new VimDeadKeyState()
    let vimAdapter: VimAdapterRuntime | null = null

    // Register before initVimMode so monaco-vim sees defaultPrevented on dead keys.
    const deadKeyDisposable = editorInstance.onKeyDown((e) => {
      if (!vimAdapter) {
        return
      }
      const isNormalOrVisualMode = Boolean(
        vimAdapter.attached && vimAdapter.state?.keyMap === 'vim'
      )
      const action = deadKeyState.handleKeyDown(
        {
          key: e.browserEvent.key,
          code: e.browserEvent.code,
          shiftKey: e.shiftKey,
          ctrlKey: e.ctrlKey,
          altKey: e.altKey,
          metaKey: e.metaKey
        },
        isNormalOrVisualMode
      )
      if (action.type === 'passthrough') {
        return
      }
      e.preventDefault()
      e.stopPropagation()
      if (action.type === 'dispatch') {
        for (const char of action.chars) {
          dispatchCharToVimOrEditor(vimAdapter, editorInstance, char)
        }
      }
    })

    const blurDisposable = editorInstance.onDidBlurEditorText(() => {
      deadKeyState.reset()
    })

    vimAdapter = initVimMode(editorInstance, statusBarRef.current) as unknown as VimAdapterRuntime

    vimAdapter.on?.('vim-mode-change', () => {
      if (vimAdapter?.state?.keyMap !== 'vim') {
        deadKeyState.reset()
      }
    })

    return () => {
      deadKeyDisposable.dispose()
      blurDisposable.dispose()
      saveHandlerByEditor.delete(editorInstance)
      vimAdapter?.dispose()
    }
  }, [editorInstance, statusBarRef, enabled, onSaveRef])
}
