import type { editor } from 'monaco-editor'
import { VimMode } from 'monaco-vim'
import { dispatchWorkspaceTabCommand } from '@/lib/workspace/tabs/workspace-tab-commands'
import {
  triggerTsFindReferencesInSidebar,
  triggerTsGoToDefinition,
  useTsReferencesStore
} from './ts-references-store'
import { closeWorkspaceEditorTabs } from './vim-tab-close-commands'
import { VimDeadKeyState } from './vim-dead-keys'
import { switchToRecentEditorTab } from './vim-recent-tab-command'
import { scanForBracketInLines, type BracketScanConfig } from './vim-bracket-scan'

const TS_LANGUAGE_IDS = new Set(['typescript', 'javascript', 'typescriptreact', 'javascriptreact'])

type VimPos = {
  line: number
  ch: number
}

type VimCodeMirrorAdapter = {
  editor?: editor.IStandaloneCodeEditor
  lastLine?: () => number
  getLine?: (line: number) => string | undefined
}

type VimKeyMapCall = (key: string, cm: VimCodeMirrorAdapter) => (() => void) | false | undefined

type VimModeStatic = {
  Vim?: VimGlobalApi
  keyMap?: Record<string, { call?: VimKeyMapCall }>
  prototype?: {
    scanForBracket?: (
      this: VimCodeMirrorAdapter,
      pos: VimPos,
      dir: number,
      dd?: unknown,
      config?: BracketScanConfig
    ) => { pos: VimPos } | undefined
  }
}

type VimAdapterRuntime = VimCodeMirrorAdapter & {
  attached?: boolean
  state?: { keyMap?: string }
  on?: (event: string, handler: (...args: unknown[]) => void) => void
}

type VimGlobalApi = {
  defineAction: (name: string, fn: (cm: VimCodeMirrorAdapter) => void) => void
  defineMotion: (
    name: string,
    fn: (
      cm: VimCodeMirrorAdapter,
      head: VimPos,
      motionArgs?: { repeat?: number }
    ) => VimPos | null | undefined
  ) => void
  mapCommand: (
    keys: string,
    type: string,
    name: string,
    args?: Record<string, unknown>,
    extra?: Record<string, unknown>
  ) => void
  unmap: (lhs: string, ctx?: string) => boolean
}

let customVimBindingsInstalled = false
let switchedToRecentTab = false
// Each tab mounts its own editor, but the OS dead-key buffer survives the switch.
let deadTailForNextEditor: string | null = null

function isTsEditor(ed: editor.IStandaloneCodeEditor): boolean {
  const langId = ed.getModel()?.getLanguageId()
  return Boolean(langId && TS_LANGUAGE_IDS.has(langId) && window.api?.tsNav)
}

function ensureCustomVimBindings(): void {
  if (customVimBindingsInstalled) {
    return
  }
  const vimStatic = VimMode as unknown as VimModeStatic
  const vim = vimStatic.Vim
  if (!vim) {
    return
  }
  customVimBindingsInstalled = true

  // Replace monaco-vim's scanForBracket (which gives up after 10 nested brackets and wraps around EOF/BOF).
  if (vimStatic.prototype) {
    vimStatic.prototype.scanForBracket = function scanForBracketPatched(
      this: VimCodeMirrorAdapter,
      pos: VimPos,
      dir: number,
      _dd?: unknown,
      config?: BracketScanConfig
    ) {
      const model = this.editor?.getModel()
      if (!model) {
        return undefined
      }
      const found = scanForBracketInLines(
        {
          lineCount: model.getLineCount(),
          getLine: (line) => model.getLineContent(line + 1)
        },
        pos,
        dir,
        config
      )
      if (!found) {
        return undefined
      }
      const PosCtor = pos.constructor as new (line: number, ch: number) => VimPos
      return { pos: new PosCtor(found.line, found.ch) }
    }
  }

  vim.defineMotion('moveToLastNonWhiteSpaceCharacter', (cm, head, motionArgs) => {
    const repeat = Math.max(1, Number(motionArgs?.repeat) || 1)
    const maxLine = typeof cm.lastLine === 'function' ? cm.lastLine() : head.line
    const targetLine = Math.min(maxLine, head.line + repeat - 1)
    const text = (typeof cm.getLine === 'function' ? cm.getLine(targetLine) : '') ?? ''
    let ch = text.length - 1
    while (ch > 0 && /\s/.test(text[ch])) {
      ch -= 1
    }
    if (ch < 0) {
      ch = 0
    }
    const PosCtor = head.constructor as new (line: number, ch: number) => VimPos
    return new PosCtor(targetLine, ch)
  })
  vim.mapCommand('g_', 'motion', 'moveToLastNonWhiteSpaceCharacter', { inclusive: true })

  vim.defineAction('orcaGoToDefinition', (cm) => {
    if (!cm.editor) {
      return
    }
    if (isTsEditor(cm.editor)) {
      void triggerTsGoToDefinition(cm.editor)
    } else {
      cm.editor.trigger('vim', 'editor.action.revealDefinition', null)
    }
  })
  vim.mapCommand('gd', 'action', 'orcaGoToDefinition', {})

  vim.defineAction('orcaFindReferences', (cm) => {
    if (!cm.editor) {
      return
    }
    if (isTsEditor(cm.editor)) {
      void triggerTsFindReferencesInSidebar(cm.editor)
    } else {
      cm.editor.trigger('vim', 'editor.action.referenceSearch.trigger', null)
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

  // LazyVim-style leader (<Space>) buffer/tab commands in Normal mode.
  vim.unmap('<Space>')

  vim.defineAction('orcaRecentTab', () => {
    switchedToRecentTab = switchToRecentEditorTab()
  })
  vim.mapCommand('<Space>`', 'action', 'orcaRecentTab', {}, { context: 'normal' })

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

/** Installs LazyVim bindings and dead-key handling before `new VimMode(editor)` registers its keydown listener. */
export function attachCustomVimExtras(
  editorInstance: editor.IStandaloneCodeEditor,
  vimInstanceOrGetter: unknown | (() => unknown)
): () => void {
  ensureCustomVimBindings()
  const getVimAdapter = (): VimAdapterRuntime | null => {
    const resolved =
      typeof vimInstanceOrGetter === 'function'
        ? (vimInstanceOrGetter as () => unknown)()
        : vimInstanceOrGetter
    return (resolved as VimAdapterRuntime | null) ?? null
  }
  const deadKeyState = new VimDeadKeyState(deadTailForNextEditor)
  deadTailForNextEditor = null

  // Must register before `new VimMode(editor)` so monaco-vim's constructor-bound onKeyDown sees defaultPrevented on dead keys.
  const deadKeyDisposable = editorInstance.onKeyDown((e) => {
    const vimAdapter = getVimAdapter()
    if (!vimAdapter) {
      return
    }
    const isNormalOrVisualMode = Boolean(vimAdapter.attached && vimAdapter.state?.keyMap === 'vim')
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
    e.browserEvent.preventDefault()
    e.stopPropagation()
    if (action.type === 'dispatch') {
      switchedToRecentTab = false
      for (const char of action.chars) {
        dispatchCharToVimOrEditor(vimAdapter, editorInstance, char)
      }
      if (switchedToRecentTab) {
        deadTailForNextEditor = deadKeyState.takePendingTail()
      }
    }
  })

  const blurDisposable = editorInstance.onDidBlurEditorText(() => {
    deadKeyState.reset()
  })

  return () => {
    deadKeyDisposable.dispose()
    blurDisposable.dispose()
  }
}
