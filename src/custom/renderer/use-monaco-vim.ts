import { useEffect, type MutableRefObject } from 'react'
import type { editor } from 'monaco-editor'
import { initVimMode, VimMode } from 'monaco-vim'
import { dispatchWorkspaceTabCommand } from '@/lib/workspace/tabs/workspace-tab-commands'
import {
  triggerTsFindReferencesInSidebar,
  triggerTsGoToDefinition,
  useTsReferencesStore
} from './ts-references-store'

type VimCodeMirrorAdapter = {
  editor?: editor.IStandaloneCodeEditor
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

  vim.defineEx('write', 'w', (cm) => {
    if (cm.editor) {
      saveHandlerByEditor.get(cm.editor)?.()
    }
  })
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
    const vimAdapter = initVimMode(editorInstance, statusBarRef.current)
    return () => {
      saveHandlerByEditor.delete(editorInstance)
      vimAdapter.dispose()
    }
  }, [editorInstance, statusBarRef, enabled, onSaveRef])
}
