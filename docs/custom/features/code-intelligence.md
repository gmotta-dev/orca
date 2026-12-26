# Code Intelligence

TypeScript navigation, references, diagnostics and syntax highlighting.

## Hybrid TypeScript / React LSP (`tsserver`) + Upstream Multi-Language Navigation

- **How it works:** Spawns `tsserver` resolved from the active file/package's `node_modules/typescript` or `.vscode/settings.json` (`typescript.tsdk`), scanning monorepo subprojects up to 2 levels deep and hoisting ancestors for subfolder workspaces before falling back to Orca's bundled `typescript-api` or global npm `typescript`. Servers run in the Electron main process keyed by `(worktree, canonical tsserver.js realpath)` (LRU cap of 4 active servers) so packages in a monorepo that share a pnpm-linked TypeScript version share one `tsserver` while packages on different TypeScript versions each run their exact compiler version. Bridges to Monaco Editor via IPC for local TypeScript/JavaScript files—providing semantic `Go to Definition`, `Find All References`, inferred-type `Hover`, and full project-aware TypeScript/React autocomplete (`completionInfo`). Upstream Orca's zero-daemon ripgrep + tree-sitter navigation (`monaco-code-navigation.ts`) handles all other 10 languages (C#, Python, Go, Rust, Java, C++, Ruby, PHP, Bash), remote hosts, Document Outline (`Ctrl+Shift+O`), and Navigation History without duplicate providers.
- **Shortcuts:** `F12` / `Ctrl+Click` / `gd` (Go to Definition), `Shift+F12` / `gr` / context menu (Find All References in sidebar for TS/JS, Monaco Peek for other languages), hover / `K` (types & JSDoc).
- **Files in `src/custom/`:**
  - `shared/ts-navigation-types.ts` — IPC request/response contracts.
  - `main/ts-workspace-resolver.ts`, `main/ts-server-protocol.ts`, `main/ts-server-process.ts`, `main/ts-navigation-manager.ts`, `main/editor-ts-navigation.ts` — workspace/monorepo `tsserver`/`tsc` resolver (`node_modules/typescript` + `.vscode/settings.json` `typescript.tsdk`), `tsserver` process, per-version worktree pool, and IPC handlers.
  - `preload/ts-navigation-bridge.ts` — exposes `window.api.tsNav`.
  - `renderer/ts-navigation-context.ts`, `renderer/ts-navigation-providers.ts` — Monaco providers, `isModelHandledByCustomTsLsp` hybrid guard (in `ts-navigation-context.ts`), and cross-file tab navigation at exact line/column.

## References Panel in the File Explorer (Right Sidebar)

- **How it works:** Instead of Monaco's inline peek popup, `Find All References` (`gr`, `Shift+F12`, or right-click **Find All References (Sidebar)**) opens and auto-focuses a VS Code-style grouped references panel directly inside the right-sidebar File Explorer, with match counts, line numbers, code previews, and full keyboard navigation (`ArrowUp`/`ArrowDown` or `j`/`k`, `ArrowLeft`/`ArrowRight` or `h`/`l` to collapse/expand groups, `Enter`/`Space` to jump to the reference and focus the editor, `Escape` to return focus to the editor, `q` / `R` in the panel or `gR` in Vim Normal mode to close the panel).
- **Files in `src/custom/`:**
  - `renderer/ts-references-store.ts` — Zustand store for reference results + direct `triggerTsGoToDefinition` and `triggerTsFindReferencesInSidebar` helpers.
  - `renderer/TsReferencesPanel.tsx`, `renderer/TsReferenceRow.tsx` — File Explorer-native references view (matching `CombinedSearchResults` styling, `bg-sidebar`, `FileTypeIcon`, symbol highlights, keyboard navigation, and auto-focus).
  - `renderer/sidebar-focus-navigation.ts` — LazyVim-style `Ctrl+H` focus toggle between the active Monaco editor and the right sidebar (References panel, Problems panel, or File Explorer tree), plus `Enter` to open files/toggle folders in the File Explorer tree.

## Live Diagnostics (TypeScript + Project-Local ESLint) & File Explorer Error Highlighting

- **How it works:** Displays live red/yellow squiggles in Monaco from `tsserver` (`syntacticDiagnosticsSync` + `semanticDiagnosticsSync`) and, for projects with local `eslint` and an ESLint config (flat `eslint.config.{js,mjs,cjs,ts,mts,cts}` or legacy `.eslintrc.*` / `package.json#eslintConfig`, including pnpm monorepos with per-app configs like `apps/web` or `apps/mobile`), runs a persistent per-config-directory ESLint worker in the Electron main process (LRU cap of 3 workers, 5-minute idle shutdown, automatic config mtime reload, ignored-file skipping, and stale-run cancellation). Diagnostics trigger on file open, debounced edits, and file save, rendering native Monaco markers with rule IDs on hover (`eslint(rule-id)`) and clean teardown on tab/app close. Projects without local ESLint or config are skipped with zero overhead. Files with errors/warnings and their ancestor folders are highlighted in red/amber with count badges in the File Explorer (VS Code-style).
- **Files in `src/custom/`:**
  - `main/eslint-project-resolver.ts` — workspace/monorepo ESLint config and local `node_modules/eslint` resolver + range/message normalizer.
  - `main/eslint-worker-script.ts`, `main/eslint-local-diagnostics.ts`, `main/eslint-local-diagnostics.test.ts` — persistent per-config-directory ESLint worker pool with request coalescing, cancellation, and idle/exit teardown.
  - `renderer/ts-diagnostics-sync.ts` — debounced + save-triggered Monaco marker sync for TS and ESLint + `useCustomTsEditor` hook.
  - `renderer/ts-diagnostics-store.ts` — Zustand store tracking per-file error/warning counts for File Explorer highlighting.

## Project-Wide TypeScript Check (`tsc --noEmit`) & Problems Panel

- **How it works:** Adds a toolbar button in the File Explorer header that runs `tsc --noEmit --pretty false` for the active workspace, lists all errors grouped by file in a **Problems** panel (clicking jumps directly to file/line/column), and automatically populates File Explorer red error highlights across the entire project—even for unopened files.
- **Files in `src/custom/`:**
  - `main/ts-project-check.ts` — spawns local `tsc` (falling back to bundled `typescript-api`), parses output, and cancels stale runs.
  - `renderer/ts-problems-store.ts` — Zustand store for Problems panel state and syncing project-wide error counts into `ts-diagnostics-store`.
  - `renderer/TsProblemsPanel.tsx` — toolbar button and Problems panel UI.

## Enhanced C# / .NET Syntax Highlighting

- **How it works:** Replaces Monaco's minimal built-in C# Monarch grammar with a richer tokenizer that highlights modern C# 10–13 constructs—attributes (`[ApiController]`, `[HttpGet]`, `[ProducesResponseType<T>]`), PascalCase types/classes/interfaces, method declarations and calls, member properties, control-flow keywords, operators, raw string literals, and XML doc comments.
- **Files in `src/custom/`:**
  - `renderer/csharp-monaco-syntax.ts` — enhanced C# Monarch tokenizer registered via `registerTokensProviderFactory('csharp', ...)`.

## JSON Schema

Custom JSON Schema support was removed after upstream Orca added native `$schema` + SchemaStore validation.
