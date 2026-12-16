import type { editor } from 'monaco-editor'
import { addAppKeyListener } from '@/lib/keyboard/app-keyboard-router'
import { useAppStore } from '@/store/index'
import { useTsProblemsStore } from './ts-problems-store'
import { useTsReferencesStore } from './ts-references-store'

export const TS_REFERENCES_PANEL_ATTR = 'data-orca-ts-references-panel'
export const TS_PROBLEMS_PANEL_ATTR = 'data-orca-ts-problems-panel'

const mountedEditorsByFileId = new Map<string, editor.IStandaloneCodeEditor>()
let lastFocusedEditor: editor.IStandaloneCodeEditor | null = null
let shortcutInstalled = false

function isConnectedEditor(
  ed: editor.IStandaloneCodeEditor | null | undefined
): ed is editor.IStandaloneCodeEditor {
  if (!ed) {
    return false
  }
  const domNode = ed.getDomNode()
  return Boolean(domNode && domNode.isConnected)
}

export function registerActiveMonacoEditor(
  fileId: string,
  editorInstance: editor.IStandaloneCodeEditor
): () => void {
  mountedEditorsByFileId.set(fileId, editorInstance)
  const focusTextSub = editorInstance.onDidFocusEditorText(() => {
    lastFocusedEditor = editorInstance
  })
  const focusWidgetSub = editorInstance.onDidFocusEditorWidget(() => {
    lastFocusedEditor = editorInstance
  })

  return () => {
    focusTextSub.dispose()
    focusWidgetSub.dispose()
    if (mountedEditorsByFileId.get(fileId) === editorInstance) {
      mountedEditorsByFileId.delete(fileId)
    }
    if (lastFocusedEditor === editorInstance) {
      lastFocusedEditor = null
    }
  }
}

export function getMountedMonacoEditor(fileId: string): editor.IStandaloneCodeEditor | null {
  const ed = mountedEditorsByFileId.get(fileId)
  return isConnectedEditor(ed) ? ed : null
}

export function focusActiveMonacoEditor(): boolean {
  const activeFileId = useAppStore.getState().activeFileId
  if (activeFileId) {
    const activeEditor = mountedEditorsByFileId.get(activeFileId)
    if (isConnectedEditor(activeEditor)) {
      activeEditor.focus()
      return true
    }
  }

  if (isConnectedEditor(lastFocusedEditor)) {
    lastFocusedEditor.focus()
    return true
  }

  for (const ed of mountedEditorsByFileId.values()) {
    if (isConnectedEditor(ed)) {
      ed.focus()
      return true
    }
  }

  const fallbackTextarea = document.querySelector<HTMLTextAreaElement>(
    '.monaco-editor textarea.inputarea'
  )
  if (fallbackTextarea) {
    fallbackTextarea.focus()
    return true
  }
  return false
}

export function focusTsReferencesPanel(): boolean {
  const panel = document.querySelector<HTMLElement>(`[${TS_REFERENCES_PANEL_ATTR}="true"]`)
  if (!panel) {
    return false
  }
  panel.focus({ preventScroll: true })
  return true
}

export function focusTsProblemsPanel(): boolean {
  const panel = document.querySelector<HTMLElement>(`[${TS_PROBLEMS_PANEL_ATTR}="true"]`)
  if (!panel) {
    return false
  }
  panel.focus({ preventScroll: true })
  return true
}

export function focusFileExplorerTree(): boolean {
  const shell = document.querySelector<HTMLElement>('[data-orca-explorer-shell]')
  if (!shell) {
    return false
  }
  const selectedButton = shell.querySelector<HTMLButtonElement>('button[data-selected="true"]')
  if (selectedButton) {
    selectedButton.scrollIntoView({ block: 'nearest' })
    selectedButton.focus()
    return true
  }
  const firstRowButton = shell.querySelector<HTMLButtonElement>('[data-index] button')
  if (firstRowButton) {
    firstRowButton.focus()
    return true
  }
  const viewport = shell.querySelector<HTMLElement>('[data-radix-scroll-area-viewport]')
  if (viewport) {
    viewport.focus()
    return true
  }
  return false
}

export function focusRightSidebarActiveSurface(): void {
  const appState = useAppStore.getState()
  if (!appState.rightSidebarOpen) {
    appState.setRightSidebarOpen(true)
  }
  if (appState.rightSidebarTab !== 'explorer') {
    appState.setRightSidebarTab('explorer')
  }

  const refsActive = useTsReferencesStore.getState().active
  const problemsActive = useTsProblemsStore.getState().active
  if (!refsActive && !problemsActive && appState.rightSidebarExplorerView !== 'files') {
    appState.setRightSidebarTab('explorer')
  }

  const attemptFocus = (): boolean => {
    if (useTsReferencesStore.getState().active) {
      return focusTsReferencesPanel()
    }
    if (useTsProblemsStore.getState().active) {
      return focusTsProblemsPanel()
    }
    return focusFileExplorerTree()
  }

  if (attemptFocus()) {
    return
  }
  window.requestAnimationFrame(() => {
    if (!attemptFocus()) {
      window.requestAnimationFrame(() => {
        attemptFocus()
      })
    }
  })
}

function isFocusInsideRightSidebarExplorer(el: Element | null): boolean {
  if (!el) {
    return false
  }
  return Boolean(
    el.closest('[data-orca-explorer-shell]') ||
    el.closest(`[${TS_REFERENCES_PANEL_ATTR}="true"]`) ||
    el.closest(`[${TS_PROBLEMS_PANEL_ATTR}="true"]`)
  )
}

function shouldYieldCtrlHToTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false
  }
  // Never steal Ctrl+H from terminals, embedded webviews, dialogs, or keybinding recorders.
  if (
    target.closest('.xterm') ||
    target.closest('webview') ||
    target.closest('[role="dialog"]') ||
    target.closest('[data-keybinding-recorder]')
  ) {
    return true
  }
  // Allow Ctrl+H inside Monaco's internal textarea, but yield to all other text inputs.
  if (target.closest('.monaco-editor')) {
    return false
  }
  const tag = target.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true
  }
  if ((target as HTMLElement).isContentEditable) {
    return true
  }
  return false
}

export function ensureSidebarFocusShortcutInstalled(): void {
  if (shortcutInstalled) {
    return
  }
  shortcutInstalled = true

  addAppKeyListener(
    'keydown',
    (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) {
        return
      }

      // In the File Explorer tree, Enter opens the selected file (and focuses editor) or toggles a folder instead of starting rename.
      if (
        event.key === 'Enter' &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !event.shiftKey
      ) {
        const activeEl = document.activeElement
        if (
          activeEl instanceof HTMLButtonElement &&
          activeEl.matches('button[data-file-explorer-row]') &&
          activeEl.closest('[data-orca-explorer-shell]') &&
          !activeEl.closest(`[${TS_REFERENCES_PANEL_ATTR}="true"]`) &&
          !activeEl.closest(`[${TS_PROBLEMS_PANEL_ATTR}="true"]`)
        ) {
          event.preventDefault()
          event.stopImmediatePropagation()
          activeEl.click()
          const shell = activeEl.closest<HTMLElement>('[data-orca-explorer-shell]')
          window.requestAnimationFrame(() => {
            if (!shell?.hasAttribute('data-selected-folder-relative-path')) {
              focusActiveMonacoEditor()
            }
          })
          return
        }
      }

      if (
        !event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey ||
        event.key.toLowerCase() !== 'h'
      ) {
        return
      }

      const target = event.target ?? document.activeElement
      if (shouldYieldCtrlHToTarget(target)) {
        return
      }

      const activeEl = document.activeElement
      if (isFocusInsideRightSidebarExplorer(activeEl)) {
        if (focusActiveMonacoEditor()) {
          event.preventDefault()
          event.stopImmediatePropagation()
        }
        return
      }

      event.preventDefault()
      event.stopImmediatePropagation()
      focusRightSidebarActiveSurface()
    },
    { first: true }
  )
}
