import type { editor } from 'monaco-editor'
import { StatusBar, VimMode } from 'monaco-vim'
import { attachCustomVimExtras } from '../../../../../custom/renderer/use-monaco-vim'

export function attachVim(
  editor: editor.IStandaloneCodeEditor,
  status: HTMLElement,
  save: () => void
): () => void {
  // The bundled initializer refocuses the editor on disposal, even from another pane.
  const bar = new StatusBar(status, editor)
  // Register custom dead-key interception before `new VimMode(editor)` registers its constructor onKeyDown listener.
  let vimAdapter: VimMode | null = null
  const disposeCustomExtras = attachCustomVimExtras(editor, () => vimAdapter)
  const vim = Object.assign(new VimMode(editor), { save })
  vimAdapter = vim
  const detach = (): void => {
    disposeCustomExtras()
    vim.dispose()
    bar.toggleVisibility(false)
    bar.clear()
  }
  let pending = ''
  const showKeys = (keys: string): void => {
    pending = keys
    bar.setKeyBuffer(keys)
  }
  vim.setStatusBar(bar)
  vim.on('vim-keypress', (key: string) =>
    showKeys([':', '/', '?', '<Esc>'].includes(key) ? '' : pending + key)
  )
  vim.on('vim-command-done', () => showKeys(''))
  vim.on('vim-mode-change', bar.setMode.bind(bar))
  bar.toggleVisibility(true)
  try {
    vim.attach()
    return detach
  } catch (error) {
    detach()
    throw error
  }
}
