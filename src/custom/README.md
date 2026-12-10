# Orca Custom Fork

All custom features for this fork live inside `src/custom/`, separated by Electron layer (`main`, `preload`, `renderer`, `shared`), with minimal plug-in hooks in upstream Orca files.

## Custom Features

### 1. TypeScript / React Navigation & IntelliSense (`Go to Definition`, `Find All References`, `Hover`, `Autocomplete`)

- **How it works:** Spawns `tsserver` (from the active project's `node_modules/typescript`, falling back to Orca's bundled `typescript-api`) in the Electron main process per worktree (LRU cap of 3 active servers) and bridges it to Monaco Editor via IPC—including full project-aware TypeScript/React autocomplete (`completionInfo`) for properties, imported types, generics, and JSX attributes.
- **Shortcuts:** `F12` / `Ctrl+Click` / `gd` (Go to Definition), `Shift+F12` / `gr` / context menu (Find All References in sidebar), hover / `K` (types & JSDoc).
- **Files in `src/custom/`:**
  - `shared/ts-navigation-types.ts` — IPC request/response contracts.
  - `main/ts-server-protocol.ts`, `main/ts-server-process.ts`, `main/ts-navigation-manager.ts`, `main/editor-ts-navigation.ts` — `tsserver` process, worktree pool, and IPC handlers.
  - `preload/ts-navigation-bridge.ts` — exposes `window.api.tsNav`.
  - `renderer/ts-navigation-context.ts`, `renderer/ts-navigation-providers.ts` — Monaco providers and cross-file tab navigation at exact line/column.

### 2. References Panel in the File Explorer (Right Sidebar)

- **How it works:** Instead of Monaco's inline peek popup, `Find All References` (`gr`, `Shift+F12`, or right-click **Find All References (Sidebar)**) opens and auto-focuses a VS Code-style grouped references panel directly inside the right-sidebar File Explorer, with match counts, line numbers, code previews, and full keyboard navigation (`ArrowUp`/`ArrowDown` or `j`/`k`, `ArrowLeft`/`ArrowRight` or `h`/`l` to collapse/expand groups, `Enter`/`Space` to jump to the reference and focus the editor, `Escape` to return focus to the editor, `q` / `R` in the panel or `gR` in Vim Normal mode to close the panel).
- **Files in `src/custom/`:**
  - `renderer/ts-references-store.ts` — Zustand store for reference results + direct `triggerTsGoToDefinition` and `triggerTsFindReferencesInSidebar` helpers.
  - `renderer/TsReferencesPanel.tsx` — sidebar panel UI with keyboard navigation and auto-focus.
  - `renderer/sidebar-focus-navigation.ts` — LazyVim-style `Ctrl+H` focus toggle between the active Monaco editor and the right sidebar (References panel, Problems panel, or File Explorer tree), plus `Enter` to open files/toggle folders in the File Explorer tree.

### 3. Vim Motions (`monaco-vim`) + Hybrid Relative Line Numbers

- **How it works:** Enables Vim keybindings in file editors with a compact bottom status bar, hybrid relative line numbers (`lineNumbers: 'relative'`, LazyVim-style), and toggles under **Settings -> Editor** (both enabled by default).
- **Integrated Normal-mode mappings:** `gd` (Go to Definition), `gr` (Find All References in sidebar), `gR` (Close References sidebar), `K` (Hover), `H` / `L` (`Shift+H` / `Shift+L`, previous/next open editor tab—LazyVim style), `<Space>bo` (close other editor tabs), `<Space>br` (close editor tabs to the right), `<Space>bl` (close editor tabs to the left), `<Space>bd` (close current editor tab), `:w` (Save). _(Orca also supports `Ctrl+Shift+[` / `Ctrl+Shift+]` globally for tab switching.)_
- **Files in `src/custom/`:**
  - `renderer/use-monaco-vim.ts` — `monaco-vim` initialization and custom key mappings.
  - `renderer/vim-tab-close-commands.ts` — LazyVim-style editor tab closing (`others`, `right`, `left`, `current`).
  - `renderer/EditorVimModeSetting.tsx` — Settings toggles for Vim motions and Line numbers (`Absolute` / `Relative`).
  - `shared/custom-editor-settings.ts` — custom settings type extension.

### 4. Live Diagnostics (TypeScript + Project-Local ESLint) & File Explorer Error Highlighting

- **How it works:** Displays live red/yellow squiggles in Monaco from `tsserver` (`syntacticDiagnosticsSync` + `semanticDiagnosticsSync`) and, for projects that have `eslint` installed locally in `node_modules`, runs the project's local ESLint in the background (`--stdin --format json`) and surfaces lint errors/warnings inline. Projects without local ESLint are skipped with zero overhead. Files with errors/warnings and their ancestor folders are highlighted in red/amber with count badges in the File Explorer (VS Code-style).
- **Files in `src/custom/`:**
  - `main/eslint-local-diagnostics.ts` — project-local ESLint runner.
  - `renderer/ts-diagnostics-sync.ts` — debounced Monaco marker sync for TS and ESLint + `useCustomTsEditor` hook.
  - `renderer/ts-diagnostics-store.ts` — Zustand store tracking per-file error/warning counts for File Explorer highlighting.

### 5. Unsaved Changes Panel in the File Explorer

- **How it works:** Displays a collapsible **Unsaved Changes** section at the top of the right-sidebar File Explorer whenever the active workspace has modified, unsaved tabs, allowing quick one-click navigation back to any unsaved file.
- **Files in `src/custom/`:**
  - `renderer/UnsavedFilesSection.tsx` — collapsible list of dirty files in the active workspace.

### 6. Project-Wide TypeScript Check (`tsc --noEmit`) & Problems Panel

- **How it works:** Adds a toolbar button in the File Explorer header that runs `tsc --noEmit --pretty false` for the active workspace, lists all errors grouped by file in a **Problems** panel (clicking jumps directly to file/line/column), and automatically populates File Explorer red error highlights across the entire project—even for unopened files.
- **Files in `src/custom/`:**
  - `main/ts-project-check.ts` — spawns local `tsc` (falling back to bundled `typescript-api`), parses output, and cancels stale runs.
  - `renderer/ts-problems-store.ts` — Zustand store for Problems panel state and syncing project-wide error counts into `ts-diagnostics-store`.
  - `renderer/TsProblemsPanel.tsx` — toolbar button and Problems panel UI.

### 7. Enhanced C# / .NET Syntax Highlighting

- **How it works:** Replaces Monaco's minimal built-in C# Monarch grammar with a richer tokenizer that highlights modern C# 10–13 constructs—attributes (`[ApiController]`, `[HttpGet]`, `[ProducesResponseType<T>]`), PascalCase types/classes/interfaces, method declarations and calls, member properties, control-flow keywords, operators, raw string literals, and XML doc comments.
- **Files in `src/custom/`:**
  - `renderer/csharp-monaco-syntax.ts` — enhanced C# Monarch tokenizer registered via `registerTokensProviderFactory('csharp', ...)`.

### 8. Collapsible Left Split Pane (`Ctrl+Alt+B`)

- **How it works:** Minimizes/hides the leftmost split column (typically AI chat + terminal) without closing tabs or killing running processes/PTYs/chats, letting the right-side IDE panes (single editor or stacked splits) fill the workspace width. Uses Orca's retained-pane visibility (`display: none`, `inert`, automatic terminal refit on restore) for zero idle overhead and shows a discreet left-edge strip with a tab count badge to restore with the mouse.
- **Shortcuts:** `Ctrl+Alt+B` (toggle collapse/restore of the left split pane).
- **Files in `src/custom/`:**
  - `renderer/left-pane-collapse-store.ts` — per-workspace collapse state, leftmost horizontal split resolution, focus handoff, and `useIsTabGroupHidden` hook.
  - `renderer/left-pane-collapse-shortcut.ts` — global `Ctrl+Alt+B` keyboard listener via `app-keyboard-router`.
  - `renderer/CollapsedLeftPaneStrip.tsx` — slim left-edge restore strip with `PanelLeftOpen` button and hidden tab count.

### 9. Markdown Reading Width Modes & Code Block Word Wrap Control

- **How it works:** Adds a header toggle next to Table of Contents in Markdown rich/preview modes to cycle reading width between **Compact** (`60em`), **Wide** (`88em`), and **Full** (100% width with 32px side padding), persisted in `localStorage`. Disables word wrap by default inside Markdown code blocks (`white-space: pre` + horizontal scroll) so ASCII trees and diagrams never break alignment, disables spellcheck inside code blocks, and adds a per-block **Wrap** toggle button next to Copy.
- **Files in `src/custom/`:**
  - `renderer/markdown-reading-width-store.ts` — persisted width mode state synced to `document.documentElement.dataset.customMarkdownWidth`.
  - `renderer/MarkdownReadingWidthToggleButton.tsx` — header toggle button for Compact / Wide / Full width.
  - `renderer/custom-markdown-overrides.css` — width variable overrides, no-wrap default for code blocks, and grouped wrap/copy button styles.

---

## Plug-in Points in Upstream Orca Files

When syncing with upstream Orca, these are the only upstream files touched:

- **Dependencies & TypeScript config:**
  - `package.json` (`monaco-vim`, `custom:deploy` script)
  - `.gitignore` (`dist-next/`, `dist-staging/`)
  - `config/tsconfig.node.json`, `config/tsconfig.web.json`, `config/tsconfig.tc.web.json` (`src/custom/*` includes)
- **Main / Preload:**
  - `src/main/ipc/register-core-handlers/register-core-handlers.ts` — calls `registerEditorTsNavigationHandlers()`.
  - `src/main/updater/lifecycle/updater-setup.ts` — disables official auto-updater so upstream releases never overwrite this custom build.
  - `src/preload/api-types.ts` and `src/preload/index.ts` — expose `window.api.tsNav`.
- **Renderer / Shared:**
  - `src/renderer/src/lib/editor/monaco/monaco-setup.ts` — registers `installMonacoTsNavigationProviders`.
  - `src/renderer/src/components/editor/monaco/MonacoEditor.tsx` — wires `useMonacoVim`, `useCustomTsEditor`, relative `lineNumbers`, and the Vim status bar.
  - `src/renderer/src/components/editor/monaco/monaco-editor-input-bindings.ts` — adds `Shift+F12` / context-menu **Find All References (Sidebar)** action.
  - `src/renderer/src/components/right-sidebar/file-explorer/panel/FileExplorer.tsx` — mounts `<TsReferencesPanel />`, `<TsProblemsPanel />`, and `<UnsavedFilesSection />`.
  - `src/renderer/src/components/right-sidebar/file-explorer/panel/FileExplorerToolbar.tsx` — adds the **Run TypeScript check** button.
  - `src/renderer/src/components/right-sidebar/file-explorer/panel/FileExplorerRow.tsx` — highlights files/folders with TS/ESLint errors and warnings.
  - `src/renderer/index.html` and `src/renderer/src/app-shell/chrome/TitlebarLeftControls.tsx` — sets window title to **Orca Custom** and adds a subtle `Custom` badge in the titlebar.
  - `src/renderer/src/components/tab-group/TabGroupSplitNodeTree.tsx` — collapses the leftmost horizontal split branch and mounts `<CollapsedLeftPaneStrip />`.
  - `src/renderer/src/components/tab-group/retained-pane/RetainedPaneHost.tsx`, `src/renderer/src/components/browser-pane/assemble-chrome/BrowserPaneOverlayLayer.tsx`, `src/renderer/src/components/emulator-pane/EmulatorPaneOverlayLayer.tsx` — hides retained overlays belonging to a collapsed left pane without unmounting live sessions.
  - `src/renderer/src/assets/main.css` — imports `src/custom/renderer/custom-markdown-overrides.css`.
  - `src/renderer/src/components/editor/panel/header/EditorPanelHeader.tsx` — mounts `<MarkdownReadingWidthToggleButton />` beside Table of Contents.
  - `src/renderer/src/components/editor/rich-markdown/code-blocks/RichMarkdownCodeBlock.tsx` and `src/renderer/src/components/editor/markdown-preview/render-tree/CodeBlockCopyButton.tsx` — adds per-block word wrap toggle and disables default wrap/spellcheck in code blocks.
  - `src/shared/settings/global-settings-types.ts`, `src/shared/settings/default-global-settings.ts`, `src/renderer/src/components/settings/editor/GeneralEditorSettingsSection.tsx` — `editorVimMode` and `editorLineNumbers` settings.

---

## Building, Committing & Running After Making Changes

### 1. Test changes in Dev mode (isolated profile)

```powershell
pnpm dev -- --seed-profile
```

_(Copies projects/settings from official Orca into an isolated dev profile without bots/automations so you can test safely alongside official Orca.)_

### 2. Format, lint & typecheck

```powershell
pnpm exec oxfmt --write src/custom
pnpm exec oxlint src/custom
pnpm tc:node
pnpm tc:web
```

### 3. Commit & push to your fork (`origin custom`)

```powershell
git status -sb
git add -A
git commit -m "feat(custom): describe your change"
git push
```

_(You work on the `custom` branch, which tracks `origin/custom` on `gmotta-dev/orca`. Husky runs format/lint checks automatically on commit.)_

### 4. One-command deploy (`Orca Custom`)

```powershell
pnpm custom:deploy
```

What `src/custom/scripts/deploy.ps1` does automatically:

1. Builds desktop assets (`pnpm run build:desktop`) and ensures the Electron native runtime (`pnpm run ensure:electron-runtime`).
2. Packages `Orca.exe` (reusing the prepared native runtime via `ORCA_REUSE_PREPARED_NATIVE_RUNTIME=1` and loading Visual Studio C++ + Rust automatically).
3. **Single `dist` folder, always:**
   - If `dist\win-unpacked\Orca.exe` is closed → builds straight into `dist\` and launches it.
   - If `dist\win-unpacked\Orca.exe` is currently running (e.g. you ran `pnpm custom:deploy` from inside Orca) → builds into a temporary `dist-staging\`, then automatically closes the old `dist` Orca, swaps `dist-staging` → `dist`, and relaunches `dist\win-unpacked\Orca.exe`!
4. Creates/updates the Start Menu shortcut **`Orca Custom`** (`%APPDATA%\Microsoft\Windows\Start Menu\Programs\Orca Custom.lnk`) pointing to `H:\dev\repos\orca\dist\win-unpacked\Orca.exe` so **Raycast** always launches your latest custom build without confusion.

Optional flags:

```powershell
# Skip asset rebuild if you already ran `pnpm run build:desktop`
.\src\custom\scripts\deploy.ps1 -SkipAssets

# Build/swap without auto-relaunching Orca
.\src\custom\scripts\deploy.ps1 -NoRestart
```

Your packaged app uses your real `%APPDATA%\orca` profile with all projects, bots, and settings.

---

## Syncing with Upstream Orca Updates

Your remotes are configured as:

- `origin` → `https://github.com/gmotta-dev/orca.git` (your fork, working branch: `custom`)
- `upstream` → `https://github.com/stablyai/orca.git` (official Orca, push disabled)

### Pulling an official Orca update

```powershell
# 1. Make sure you are on your custom branch with a clean working tree
git checkout custom

# 2. Fetch latest official Orca commits
git fetch upstream

# 3. Rebase (or merge) your custom branch onto upstream/main
git rebase upstream/main
# (If you prefer merge commits instead of rebase: git merge upstream/main)

# 4. Install any updated dependencies
pnpm install

# 5. Verify types and lint
pnpm tc:node
pnpm tc:web
pnpm exec oxlint src/custom

# 6. Test in dev (isolated profile seeded from your official Orca)
pnpm dev -- --seed-profile

# 7. Push your updated custom branch to GitHub
git push --force-with-lease origin custom   # (or plain `git push` if you used merge)

# 8. Rebuild desktop Orca.exe using Step 4 above
```

### Conflict Resolution Policy (Upstream First)

When syncing with `upstream/main`, **upstream changes always take priority**:

- **Never discard upstream improvements** (especially performance optimizations, refactors, bug fixes, or security fixes) by resolving conflicts with `--ours` just to keep a custom patch intact.
- **Take `upstream/main` as the base first**, then **re-apply or adapt** our custom hook/behavior on top of the new upstream implementation.
- **Flag structural collisions**: if an upstream refactor or optimization conflicts fundamentally with a custom feature (or natively supersedes it), keep the upstream change and report it to the user so we can re-design or drop the custom patch cleanly instead of fighting upstream.

---

## AI Agent Prompt for Upstream Sync

Copy and paste this prompt to an AI coding agent whenever you want to pull the latest official Orca update and reconcile it with this fork:

```text
Read src/custom/README.md first to understand all custom features, upstream plug-in points, and the Conflict Resolution Policy in this Orca fork.

Please sync this fork with the latest official Orca release from `upstream/main`:
1. Make sure the `upstream` remote points to `https://github.com/stablyai/orca.git` and run `git fetch upstream`.
2. Inspect what changed upstream since our base commit, specifically checking:
   - Whether any of our plug-in points listed in `src/custom/README.md` changed or will conflict.
   - Whether upstream Orca now natively implements any of our custom features (TypeScript Go to Definition / Find References / Diagnostics, Vim motions, relative line numbers, or References sidebar). If upstream implemented one natively, let me know before removing our custom version.
3. Rebase (or merge if rebase is messy) `upstream/main` into the current branch following the **Upstream First** conflict policy:
   - Always treat `upstream/main` as the source of truth in conflicts—**never** drop upstream performance optimizations, refactors, or bug fixes to preserve a custom patch.
   - Adopt the updated upstream code first, then re-apply/adapt our custom features cleanly on top of it.
   - If a custom feature conflicts structurally with an upstream optimization or refactor, keep the upstream change and flag it to me before forcing the old custom code back in.
4. Run `pnpm install` if `package.json` or `pnpm-lock.yaml` changed, then verify with `pnpm tc:node`, `pnpm tc:web`, and `pnpm exec oxlint src/custom`.
5. Update `src/custom/README.md` if any plug-in points changed, and summarize what came in from upstream plus any conflicts you resolved (explicitly noting how upstream changes were preserved).
```
