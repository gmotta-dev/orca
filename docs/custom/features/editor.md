# Editor & Layout

Vim, unsaved files, split panes and Markdown reading.

## Vim Extras on Upstream Vim Mode + Hybrid Relative Line Numbers + Dead Keys

- **How it works:** Builds on upstream Orca's native `monaco-vim` mode (`VimStatusBar`, `attach-vim.ts`, `editorKeybindings: 'vim'`, supporting files and editable diffs) by plugging in immediate dead-key dispatch in Normal and Visual modes (e.g. ABNT2 / US-International `'`, `` ` ``, `~`, `"`, `^` so `ct'`, `ci'`, `dt'`, `~`, `^` trigger immediately while neutralizing the OS dead-key buffer on the following keystroke), a fixed `scanForBracket` patch (removing `monaco-vim`'s 10-bracket scan cap, EOF/BOF wrap-around, and null-match crash so `da{` / `di{` / `ca(` / `vi[` work on arbitrarily large/nested blocks), the missing `g_` (`moveToLastNonWhiteSpaceCharacter`, e.g. `cg_`, `dg_`, `yg_`) motion, LazyVim-style Normal-mode keymaps, and a **Line numbers** (`Absolute` / `Relative`) toggle under **Settings -> Editor** (default `relative`).
- **Integrated Normal-mode mappings:** `gd` (Go to Definition—`tsserver` for TS/JS, upstream navigation for other languages), `gr` (Find All References—sidebar for TS/JS, Monaco Peek for other languages), `gR` (Close References sidebar), `K` (Hover), `H` / `L` (`Shift+H` / `Shift+L`, previous/next open editor tab—LazyVim style), `` <Space>` `` (toggle between the two most recently used editor tabs of the focused pane, skipping terminals and chats), `<Space>bo` (close other editor tabs), `<Space>br` (close editor tabs to the right), `<Space>bl` (close editor tabs to the left), `<Space>bd` (close current editor tab). _(`:w` Save is handled natively by upstream `attach-vim.ts`.)_
- **Files in `src/custom/`:**
  - `renderer/use-monaco-vim.ts` — `attachCustomVimExtras` hook called by upstream `attach-vim.ts` for LazyVim mappings, dead keys, and the `scanForBracket` patch.
  - `renderer/vim-bracket-scan.ts`, `renderer/vim-bracket-scan.test.ts` — unbounded, non-wrapping bracket scanner backing `da{` / `di{` / `da(` / `di[` text objects.
  - `renderer/vim-dead-keys.ts`, `renderer/vim-dead-keys.test.ts` — dead-key sequence handling in Normal and Visual modes.
  - `renderer/vim-tab-close-commands.ts` — LazyVim-style editor tab closing (`others`, `right`, `left`, `current`).
  - `renderer/vim-recent-tab-command.ts` — `` <Space>` `` toggle to the previously used editor tab.
  - `renderer/EditorVimModeSetting.tsx` — Settings toggle for Line numbers (`Absolute` / `Relative`).
  - `shared/custom-editor-settings.ts` — custom settings type extension (`editorLineNumbers`).

## Geist Mono

- **How it works:** The interface stays in Geist, and Geist Mono ships with the app as the first font of `--font-mono` (code, paths, branches). It also draws tab titles, Custom worktree names, counts, times and line totals in both sidebars, shortcut keys and the titlebar badge. Section titles (Bots, Projects), project names and bot names stay in Geist. Terminal and editor fonts keep their own settings.
- **Files in `src/custom/`:**
  - `renderer/custom-fonts.css` — font faces and the places that switch to mono.

## Unsaved Changes Panel in the File Explorer

- **How it works:** Displays a collapsible **Unsaved Changes** section at the top of the right-sidebar File Explorer whenever the active workspace has modified, unsaved tabs, allowing quick one-click navigation back to any unsaved file.
- **Files in `src/custom/`:**
  - `renderer/UnsavedFilesSection.tsx` — collapsible list of dirty files in the active workspace.

## Collapsible Left Split Pane (`Ctrl+Alt+X`)

- **How it works:** Minimizes/hides the leftmost split column (typically AI chat + terminal) without closing tabs or killing running processes/PTYs/chats, letting the right-side IDE panes (single editor or stacked splits) fill the workspace width. Uses Orca's retained-pane visibility (`display: none`, `inert`, automatic terminal refit on restore) for zero idle overhead and shows a discreet left-edge strip with a tab count badge to restore with the mouse.
- **Shortcuts:** `Ctrl+Alt+X` (toggle collapse/restore of the left split pane; change it in Settings > Shortcuts).
- **Files in `src/custom/`:**
  - `renderer/left-pane-collapse-store.ts` — per-workspace collapse state, leftmost horizontal split resolution, focus handoff, and `useIsTabGroupHidden` hook.
  - `renderer/left-pane-collapse-shortcut.ts` — global `Ctrl+Alt+X` keyboard listener via `app-keyboard-router`.
  - `renderer/CollapsedLeftPaneStrip.tsx` — slim left-edge restore strip with `PanelLeftOpen` button and hidden tab count.

## Markdown Reading Width Modes & Code Block Word Wrap Control

- **How it works:** Adds a header toggle next to Table of Contents in Markdown rich/preview modes to cycle reading width between **Compact** (`60em`), **Wide** (`88em`), and **Full** (100% width with 32px side padding), persisted in `localStorage`. Disables word wrap by default inside Markdown code blocks (`white-space: pre` + horizontal scroll) so ASCII trees and diagrams never break alignment, disables spellcheck inside code blocks, and adds a per-block **Wrap** toggle button next to Copy.
- **Files in `src/custom/`:**
  - `renderer/markdown-reading-width-store.ts` — persisted width mode state synced to `document.documentElement.dataset.customMarkdownWidth`.
  - `renderer/MarkdownReadingWidthToggleButton.tsx` — header toggle button for Compact / Wide / Full width.
  - `renderer/custom-markdown-overrides.css` — width variable overrides, no-wrap default for code blocks, and grouped wrap/copy button styles.
