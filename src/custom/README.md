# Orca Custom Fork

All custom features for this fork live inside `src/custom/`, separated by Electron layer (`main`, `preload`, `renderer`, `shared`), with minimal plug-in hooks in upstream Orca files.

## Custom Features

### 1. Hybrid TypeScript / React LSP (`tsserver`) + Upstream Multi-Language Navigation

- **How it works:** Spawns `tsserver` (from the active project's `node_modules/typescript`, falling back to Orca's bundled `typescript-api`) in the Electron main process per worktree (LRU cap of 3 active servers) and bridges it to Monaco Editor via IPC for local TypeScript/JavaScript files—providing semantic `Go to Definition`, `Find All References`, inferred-type `Hover`, and full project-aware TypeScript/React autocomplete (`completionInfo`). Upstream Orca's zero-daemon ripgrep + tree-sitter navigation (`monaco-code-navigation.ts`) handles all other 10 languages (C#, Python, Go, Rust, Java, C++, Ruby, PHP, Bash), remote hosts, Document Outline (`Ctrl+Shift+O`), and Navigation History without duplicate providers.
- **Shortcuts:** `F12` / `Ctrl+Click` / `gd` (Go to Definition), `Shift+F12` / `gr` / context menu (Find All References in sidebar for TS/JS, Monaco Peek for other languages), hover / `K` (types & JSDoc).
- **Files in `src/custom/`:**
  - `shared/ts-navigation-types.ts` — IPC request/response contracts.
  - `main/ts-server-protocol.ts`, `main/ts-server-process.ts`, `main/ts-navigation-manager.ts`, `main/editor-ts-navigation.ts` — `tsserver` process, worktree pool, and IPC handlers.
  - `preload/ts-navigation-bridge.ts` — exposes `window.api.tsNav`.
  - `renderer/ts-navigation-context.ts`, `renderer/ts-navigation-providers.ts` — Monaco providers, `isModelHandledByCustomTsLsp` hybrid guard (in `ts-navigation-context.ts`), and cross-file tab navigation at exact line/column.

### 2. References Panel in the File Explorer (Right Sidebar)

- **How it works:** Instead of Monaco's inline peek popup, `Find All References` (`gr`, `Shift+F12`, or right-click **Find All References (Sidebar)**) opens and auto-focuses a VS Code-style grouped references panel directly inside the right-sidebar File Explorer, with match counts, line numbers, code previews, and full keyboard navigation (`ArrowUp`/`ArrowDown` or `j`/`k`, `ArrowLeft`/`ArrowRight` or `h`/`l` to collapse/expand groups, `Enter`/`Space` to jump to the reference and focus the editor, `Escape` to return focus to the editor, `q` / `R` in the panel or `gR` in Vim Normal mode to close the panel).
- **Files in `src/custom/`:**
  - `renderer/ts-references-store.ts` — Zustand store for reference results + direct `triggerTsGoToDefinition` and `triggerTsFindReferencesInSidebar` helpers.
  - `renderer/TsReferencesPanel.tsx`, `renderer/TsReferenceRow.tsx` — File Explorer-native references view (matching `CombinedSearchResults` styling, `bg-sidebar`, `FileTypeIcon`, symbol highlights, keyboard navigation, and auto-focus).
  - `renderer/sidebar-focus-navigation.ts` — LazyVim-style `Ctrl+H` focus toggle between the active Monaco editor and the right sidebar (References panel, Problems panel, or File Explorer tree), plus `Enter` to open files/toggle folders in the File Explorer tree.

### 3. Vim Extras on Upstream Vim Mode + Hybrid Relative Line Numbers + Dead Keys

- **How it works:** Builds on upstream Orca's native `monaco-vim` mode (`VimStatusBar`, `attach-vim.ts`, `editorKeybindings: 'vim'`, supporting files and editable diffs) by plugging in immediate dead-key dispatch in Normal and Visual modes (e.g. ABNT2 / US-International `'`, `` ` ``, `~`, `"`, `^` so `ct'`, `ci'`, `dt'`, `~`, `^` trigger immediately while neutralizing the OS dead-key buffer on the following keystroke), a fixed `scanForBracket` patch (removing `monaco-vim`'s 10-bracket scan cap, EOF/BOF wrap-around, and null-match crash so `da{` / `di{` / `ca(` / `vi[` work on arbitrarily large/nested blocks), the missing `g_` (`moveToLastNonWhiteSpaceCharacter`, e.g. `cg_`, `dg_`, `yg_`) motion, LazyVim-style Normal-mode keymaps, and a **Line numbers** (`Absolute` / `Relative`) toggle under **Settings -> Editor** (default `relative`).
- **Integrated Normal-mode mappings:** `gd` (Go to Definition—`tsserver` for TS/JS, upstream navigation for other languages), `gr` (Find All References—sidebar for TS/JS, Monaco Peek for other languages), `gR` (Close References sidebar), `K` (Hover), `H` / `L` (`Shift+H` / `Shift+L`, previous/next open editor tab—LazyVim style), `<Space>bo` (close other editor tabs), `<Space>br` (close editor tabs to the right), `<Space>bl` (close editor tabs to the left), `<Space>bd` (close current editor tab). _(`:w` Save is handled natively by upstream `attach-vim.ts`.)_
- **Files in `src/custom/`:**
  - `renderer/use-monaco-vim.ts` — `attachCustomVimExtras` hook called by upstream `attach-vim.ts` for LazyVim mappings, dead keys, and the `scanForBracket` patch.
  - `renderer/vim-bracket-scan.ts`, `renderer/vim-bracket-scan.test.ts` — unbounded, non-wrapping bracket scanner backing `da{` / `di{` / `da(` / `di[` text objects.
  - `renderer/vim-dead-keys.ts`, `renderer/vim-dead-keys.test.ts` — dead-key sequence handling in Normal and Visual modes.
  - `renderer/vim-tab-close-commands.ts` — LazyVim-style editor tab closing (`others`, `right`, `left`, `current`).
  - `renderer/EditorVimModeSetting.tsx` — Settings toggle for Line numbers (`Absolute` / `Relative`).
  - `shared/custom-editor-settings.ts` — custom settings type extension (`editorLineNumbers`).

### 4. Live Diagnostics (TypeScript + Project-Local ESLint) & File Explorer Error Highlighting

- **How it works:** Displays live red/yellow squiggles in Monaco from `tsserver` (`syntacticDiagnosticsSync` + `semanticDiagnosticsSync`) and, for projects with local `eslint` and an ESLint config (flat `eslint.config.{js,mjs,cjs,ts,mts,cts}` or legacy `.eslintrc.*` / `package.json#eslintConfig`, including pnpm monorepos with per-app configs like `apps/web` or `apps/mobile`), runs a persistent per-config-directory ESLint worker in the Electron main process (LRU cap of 3 workers, 5-minute idle shutdown, automatic config mtime reload, ignored-file skipping, and stale-run cancellation). Diagnostics trigger on file open, debounced edits, and file save, rendering native Monaco markers with rule IDs on hover (`eslint(rule-id)`) and clean teardown on tab/app close. Projects without local ESLint or config are skipped with zero overhead. Files with errors/warnings and their ancestor folders are highlighted in red/amber with count badges in the File Explorer (VS Code-style).
- **Files in `src/custom/`:**
  - `main/eslint-project-resolver.ts` — workspace/monorepo ESLint config and local `node_modules/eslint` resolver + range/message normalizer.
  - `main/eslint-worker-script.ts`, `main/eslint-local-diagnostics.ts`, `main/eslint-local-diagnostics.test.ts` — persistent per-config-directory ESLint worker pool with request coalescing, cancellation, and idle/exit teardown.
  - `renderer/ts-diagnostics-sync.ts` — debounced + save-triggered Monaco marker sync for TS and ESLint + `useCustomTsEditor` hook.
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

### 8. Collapsible Left Split Pane (`Ctrl+Alt+X`)

- **How it works:** Minimizes/hides the leftmost split column (typically AI chat + terminal) without closing tabs or killing running processes/PTYs/chats, letting the right-side IDE panes (single editor or stacked splits) fill the workspace width. Uses Orca's retained-pane visibility (`display: none`, `inert`, automatic terminal refit on restore) for zero idle overhead and shows a discreet left-edge strip with a tab count badge to restore with the mouse.
- **Shortcuts:** `Ctrl+Alt+X` (toggle collapse/restore of the left split pane).
- **Files in `src/custom/`:**
  - `renderer/left-pane-collapse-store.ts` — per-workspace collapse state, leftmost horizontal split resolution, focus handoff, and `useIsTabGroupHidden` hook.
  - `renderer/left-pane-collapse-shortcut.ts` — global `Ctrl+Alt+X` keyboard listener via `app-keyboard-router`.
  - `renderer/CollapsedLeftPaneStrip.tsx` — slim left-edge restore strip with `PanelLeftOpen` button and hidden tab count.

### 9. Markdown Reading Width Modes & Code Block Word Wrap Control

- **How it works:** Adds a header toggle next to Table of Contents in Markdown rich/preview modes to cycle reading width between **Compact** (`60em`), **Wide** (`88em`), and **Full** (100% width with 32px side padding), persisted in `localStorage`. Disables word wrap by default inside Markdown code blocks (`white-space: pre` + horizontal scroll) so ASCII trees and diagrams never break alignment, disables spellcheck inside code blocks, and adds a per-block **Wrap** toggle button next to Copy.
- **Files in `src/custom/`:**
  - `renderer/markdown-reading-width-store.ts` — persisted width mode state synced to `document.documentElement.dataset.customMarkdownWidth`.
  - `renderer/MarkdownReadingWidthToggleButton.tsx` — header toggle button for Compact / Wide / Full width.
  - `renderer/custom-markdown-overrides.css` — width variable overrides, no-wrap default for code blocks, and grouped wrap/copy button styles.

### 10. Per-Project Default AI (Agent / Model / Effort) & Hide Default Branch Override

- **How it works:** Adds a **Default AI** configuration per project under Project Settings (default chat agent, model, and reasoning effort) used when creating new chats or workspaces in that repo, plus a per-project option to hide the default branch worktree override in the sidebar.
- **Key files:**
  - `src/shared/agent-launch/choices/repo-agent-defaults.ts`, `src/renderer/src/lib/agent-session/launch/repo-agent-defaults-resolution.ts` — schema and resolution helpers.
  - `src/renderer/src/components/settings/repository/RepositoryAgentDefaultsSection.tsx` — Project Settings UI.
  - Wired into repo persistence/IPC (`repo-update-handler.ts`, `repo-hydration.ts`, `repo-sanitization.ts`, `repo-update-operations.ts`), new-workspace composer, and sidebar filters.

### 11. Custom Sidebar Overhaul (Project Headers, Bot Rail, Horizontal Nav & Full Icon Library)

- **Live layout editor**. In Custom card style, use Edit sidebar layout in the Projects header menu to inspect the project list. Click a part or choose it in the panel to edit its appearance across the list. Root and child worktree cards have separate layout, typography and state (normal, hover, selected) controls. Selection highlights tint the owning project card and any ancestor parent worktrees of the focused workspace, with dedicated color/opacity controls. Escape ends inspection. Undo, redo, per-field and section resets, full reset, named presets and versioned JSON copy/paste are available. Overrides and presets stay in local storage under `orca.custom.sidebar-layout.v1`. Project and tree spacing apply to project grouping. The space before a project (15px by default) is the same after a folded project and after an open project's last worktree; the first-worktree gap is added only under an open project.

- **Horizontal nav & Bot Rail:** In Custom style, top navigation shortcuts (`Tasks`, `Artifacts`, `Skills`, `Automations`, `Orca Mobile`) collapse into a single horizontal icon row (`SidebarHorizontalNav`, `SidebarTaskNavButton`), search stays right above Projects, and the Bots section renders as a compact inline avatar strip (`BotRail`) that opens the full Bots list in a side popover on hover or click (with nested group popovers).
- **Recent on prompt send:** Accepted native chat prompts (including queued messages) refresh the owning workspace and its project immediately in Recent order. Each accepted prompt scrolls the project list to the top in every sort mode and keeps focus in the composer. Selecting a workspace or changing chat options does not trigger this update.
- **Projects section never folds:** In Custom style the Projects header has no fold arrow, and a fold saved in another style is ignored (`selectProjectsFolded`).
- **Project group rail:** In Custom style, project groups are bubbles at the right of the Projects header (`ProjectGroupRail`, portaled there by the list); the ones that do not fit go behind a `+N` bubble, and the active group always stays in view. The active bubble is filled with the group's color and its icon inverts. Clicking one lists only that group's projects (nested groups included); clicking it again lists every project. The list never draws group headers, except above folder workspaces that belong to the group itself. Hovering the bubbles (or clicking `+N`) opens a side panel with All projects and every group by name, with its project count. Bubbles carry the most urgent status of the group's workspaces, folder workspaces included, as Orca's standard glyph (needs you, failed, working, monitoring, finished and unseen, unconfirmed, interrupted, done); the panel lists every status with its count. Right-click on a bubble or a panel row opens the group menu (new workspace, icon, color, refresh, rename, delete). Opening or revealing a workspace outside the active group moves the rail to that workspace's group. The choice stays in local storage under `orca.custom.project-group-scope.v1`. Dedicated project windows and other card styles keep the original headers. Groups cannot be drag-reordered from the rail. Preview with `pnpm fixtures:shot sidebar/ProjectGroupRail`.
- **Projects header menu:** In Custom style, the Projects header keeps only its title, fold arrow and a three-dot menu (`ProjectsHeaderMenu`) holding New workspace, Add project, View activity, Collapse/Expand all projects, Workspace options and Edit sidebar layout. The activity dot shows on the menu button. The Activity view, dedicated windows and other card styles keep the original buttons.
- **Project headers:** Custom project and group headers use 36px neutral pills with a theme-aware inset hairline and 28px circular marks tinted at 16%. Workspace Options handles project filtering. The list uses the full sidebar width.
- **Compact worktree rows, native chat icons, hover popover & project tree lines:** In Custom style, worktree rows render as single-line cards connected to their project headers by curved Git-branch tree lines (`[data-custom-project-tree-row]`, with nested indentation inside project groups and a branch from each parent workspace to its children). An inline count and chevron beside the parent title expand or collapse children without adding a second row. Inline chat trees are hidden from the sidebar; instead, each worktree row shows a leading rollup status dot (`working` / `needs` / `done` / `idle` / `none`) and up to 3 native `<AgentTypeIcon />` brand icons on the right (`CustomWorktreeChatIcons`, softly pulsing while `working` with no overflow counter). Hovering a worktree opens Orca's right-side hover popover (`WorktreeCardIdentityHover`) listing its PR/review status, branch metadata, and all chats (`WorktreeCardLineActivity`).
- **Project & group appearance + full Lucide catalog:** Custom headers retain inline counts and right-aligned collapse chevrons. Worktree hover and selection use borderless pills with 7px below the project header and 4px between rows. Both Project Settings (`RepositoryIconTabs`) and project-group menus (`ProjectGroupHeaderMenuContent`) share `IconLibraryPicker` — a lazy-loaded, searchable full Lucide icon catalog (`LucideLibrary`, with Portuguese search aliases) plus drag-and-drop/file upload (PNG, SVG, WebP, JPG up to 256 KB) normalized on canvas to a 128×128 transparent PNG.
- **Key files:**
  - `src/custom/renderer/{ProjectGroupRail,ProjectGroupPanel,ProjectGroupMenu,ProjectGroupStatusMark,ProjectsHeaderMenu}.tsx`, `src/custom/renderer/{project-group-entries,project-group-scope-store,projects-header-store}.ts`, `src/custom/shared/{project-group-scope,project-group-status,project-group-rail-fit}.ts`.
  - `src/renderer/src/components/sidebar/chrome/{SidebarNav,SidebarHorizontalNav,SidebarTaskNavButton}.tsx`, `SidebarBotsSplit.tsx`, `src/renderer/src/components/bots/{BotRail,BotSidebarEntryRow,SidebarBotsSection,BotGroupRow,lazy-bot-dialogs}.tsx`.
  - `src/renderer/src/components/sidebar/worktree-list/{listing/WorktreeList,listing/worktree-list-actions,rows/custom-project-boxes,rows/custom-group-appearance,rows/SectionHeader,rows/ProjectGroupHeaderMenuContent,rows/virtual-row-dispatch,viewport/VirtualizedWorktreeViewport}.tsx`.
  - `src/renderer/src/components/sidebar/workspace-card/{activity/CustomWorktreeChatIcons,activity/WorktreeCardAgents,details/CustomWorktreeHoverContent,details/worktree-card-details-items,surface/worktree-card-surface,surface/worktree-card-title-status,surface/worktree-card-title-status-row,template/build-workspace-card-facts,template/card-identity-parts}.ts*`.
  - `src/renderer/src/components/repo/{IconLibraryPicker,LucideLibrary,repo-icon}.tsx`, `src/renderer/src/components/settings/repository/identity/{RepositoryIconPicker,RepositoryIconTabs}.tsx`.
  - `src/shared/project/groups/{project-group-types,project-groups}.ts`, `src/shared/rpc-contract/projects/repo-params.ts`, `src/shared/sidebar-list/catalog/project-section-catalog-schema.ts`, `src/main/ipc/repos/project-group-ipc-arg-schemas.ts`.
  - `src/renderer/src/store/appearance/worktree-card-style.ts`, `src/renderer/src/assets/main.css`.

### 12. Separate Workspace Name Field & Auto-Slugified Branch Names

- **How it works:** Separates the workspace display name from the git branch name in the New Workspace composer, automatically slugifying new branch names from the workspace title and preselecting the repo's default start-point branch (honoring explicit `worktreeBaseRef` first, then the primary worktree's checked-out branch resolved to `origin/<branch>` when available, falling back to git's default base ref probe).
- **Key files:**
  - `src/shared/new-workspace/branch-name-slug.ts`, `src/shared/new-workspace/composer-branch-selection.ts`.
  - `src/renderer/src/hooks/composer-state/workspace-start-point/use-default-origin-branch-preselect.ts`, `composer-source-state.ts`, `NewWorkspaceComposerNameSection.tsx`, `ComposerBranchChoice.tsx`.

### 13. Mini Orca Tamagotchi Sidebar Dock, Context X-Ray Diagnostics & Windows Notifications

- **How it works:** Adds a live **Mini Orca** pet dock in the sidebar with aquarium effects, XP/mood progression, and project/workflow diagnostics; per-chat and per-round **Context X-Ray** modals on native chat headers and assistant replies (with Antigravity/Claude/Codex transcript parsing, path attribution, **Most repeated commands & files (2×+)** frequency ranking, and a one-click **Copy for AI** structured audit prompt button in all three X-Ray views); playful native-chat activity lines; and custom Windows Mini Orca toast notifications + Windows taskbar unread badge. See [`src/custom/MINI-ORCA.md`](./MINI-ORCA.md) for full architecture and metrics details.
- **Key files:**
  - `src/custom/MINI-ORCA.md` — full specification and diagnostics reference.
  - `src/main/ipc/pets/context-xray-*.ts`, `src/main/ipc/pets/pet.ts`, `src/shared/pets/orca-tamagotchi-types.ts`.
  - `src/main/ipc/notifications/mini-orca-toast-window.ts`, `mini-orca-toast-html.ts`, `src/main/dock/windows-taskbar-badge.ts`.
  - `src/renderer/src/components/orca-tamagotchi/*`, `src/renderer/src/components/native-chat/pane/actions/NativeChatOrca*.tsx`, `src/renderer/src/components/native-chat/messages/actions/NativeChatTurnOrca*.tsx`, `native-chat-playful-status.ts`.

### 14. Helium Browser Cookie Import (Windows)

- **How it works:** Adds Windows profile detection for the **Helium** browser in Orca's browser cookie import flow.
- **Key file:** `src/main/browser/cookies/sources/browser-cookie-source-profiles.ts`.

### 15. Keyboard-First Quick Open Ranking, Source Control Arrows & Chat Model Picker (`Shift+Alt+M`)

- **How it works:**
  - **Quick Open (`Ctrl+P`):** Scores separator-free queries (e.g. `useitem` → `use-item.ts`) as filename matches and merges history with a modest recency boost on non-empty queries so weak path matches from history never bury exact filename hits.
  - **Source Control (`Ctrl+Shift+G`):** Makes uncommitted, branch-change, and tree-directory rows keyboard-navigable with `ArrowUp`/`ArrowDown` (`j`/`k`), `Home`/`End`, `ArrowLeft`/`ArrowRight` (collapse/expand folders), and `Enter`/`Space` (open diff), auto-focusing the file list when opened with `Ctrl+Shift+G`.
  - **Chat Model Picker (`Shift+Alt+M`):** Opens/toggles the active native chat's model & effort switcher from anywhere in the chat, cycles `Tab`/`Shift+Tab` across **Models/Search → Effort Slider → AI Brands Rail** (`Shift+Tab` jumps straight from Models to the left Brands rail), live-previews each brand's models when arrowing on the rail (`Enter`/`ArrowRight` jumps into that brand's models), selects a newly highlighted model without closing on `Enter` or when pressing `Tab` forward to the Effort slider (pressing `Enter` on the already-selected model or on the Effort slider closes the popup), keeps keyboard focus on the effort slider across consecutive arrow-key adjustments while live option writes settle, and preserves the active effort level when switching models (whenever the target model supports it).
- **Shortcuts:** `Shift+Alt+M` (open/toggle chat model & effort picker), `Ctrl+Shift+G` (open & focus Source Control file list).
- **Files in `src/custom/`:**
  - `renderer/source-control-keyboard-nav.ts` — Source Control arrow/Enter navigation and `Ctrl+Shift+G` focus handoff.
  - `renderer/chat-model-picker-shortcut.ts` — global `Shift+Alt+M` model picker toggle.

### 16. PR "Merge & Update Branch" & Direct Source Control Pull Button

- **How it works:**
  - **Merge & Update Branch:** Adds a dedicated **Merge & update `<baseBranch>`** option in the PR merge dropdowns (right-sidebar Hosted Review panel and PR dialog). After `gh pr merge` succeeds, safely fast-forwards the local base branch without `git checkout`: if a worktree has that branch checked out and is clean, runs `git pull --ff-only`; otherwise runs `git fetch origin <branch>:<branch>`. Skips safely with a toast warning if the target worktree has uncommitted changes or cannot fast-forward.
  - **Direct Pull Button:** Adds a compact one-click **Pull** icon button next to the branch picker in the right-sidebar Source Control header (`model.runRemoteAction('pull')`).
- **Files in `src/custom/`:**
  - `shared/pr-base-branch-update-types.ts` — shared outcome type for post-merge base-branch updates.
  - `main/pr-post-merge-branch-update.ts` — safe `worktree-pull` / `fetch-ref` fast-forward helper.
  - `renderer/pr-base-branch-update-toast.ts` — toast notifications for updated/skipped base branches.

### 17. Project-Default PR Base Branch, Header Base Picker Popover & Checks Tab Branch Flow

- **How it works:**
  - **Project-Default Base Resolution:** Aligns PR base branch defaults in both Source Control and Checks tabs with the New Workspace composer strategy: prefers explicit `worktree.baseRef`, then `repo.worktreeBaseRef` (project default branch), then the primary ("home") worktree's checked-out branch (validated on remote by the backend), before falling back to Git's `origin/HEAD` / `main` / `master`.
  - **Explicit Base Picker Before Unattended PR Creation:** Hides the duplicate header `Create PR` button when the full PR composer is already visible below, and wraps the Source Control header `Create PR` button (`create_pr_intent`) in a confirmation popover (`CreatePrBasePopover`) using `CreateFromPicker` so you always see `head → base`, can pick any target branch (or set a new project default), and confirm before creating.
  - **Open PR Branch Flow in Checks Tab:** Forwards `pr.baseRefName` onto `HostedReviewInfo` and renders a compact `head → base` indicator (`ChecksPanelReviewBranchFlow`) in the Checks tab header whenever a PR/MR is open.
- **Files in `src/custom/`:**
  - `renderer/pr-default-base-ref.ts` — `resolveProjectDefaultPrBaseRef` and `findMainWorktreeBranchForRepo` helpers.
  - `renderer/CreatePrBasePopover.tsx` — confirmation popover with `CreateFromPicker` for the Source Control header `Create PR` button.
  - `renderer/ChecksPanelReviewBranchFlow.tsx` — `head → base` row for the Checks tab open PR header.

_(Note: Custom JSON Schema support was removed after upstream Orca added native `$schema` + SchemaStore validation.)_

---

## Plug-in Points in Upstream Orca Files

- `src/renderer/src/components/sidebar/chrome/sidebar-header-actions.tsx` mounts the Custom inspector from `sidebar/layout/`. Its store validates JSON against the field list, and `use-sidebar-design.ts` scopes CSS variables in `src/renderer/src/assets/main.css` to the active list.
- `src/renderer/src/components/sidebar/worktree-list/` connects the editor to `rows/{SectionHeader,custom-project-boxes,virtual-row-dispatch,active-family-backdrops}.tsx`, `viewport/{VirtualizedWorktreeViewport,use-virtualizer,use-row-measurement,virtual-rows,virtual-row-context}.ts*` and `navigation/worktree-sidebar-reveal.ts` for targeting, row and branch placement, sticky headers, selection ancestor/project highlighting and scroll clearance.

- `src/renderer/src/components/sidebar/workspace-card/{identity/WorktreeLineageToggle.tsx,template/build-workspace-card-facts.ts,template/card-identity-parts.tsx,template/card-activity-parts.tsx}` place the Custom child toggle beside the workspace title.

- `src/renderer/src/components/native-chat/composer/submit/{use-native-chat-structured-composer-transport,use-native-chat-pty-composer-send,native-chat-prompt-activity}.ts` records prompt activity using the sending tab and host, then settles Recent ordering immediately. `src/renderer/src/lib/native-chat-prompt-event.ts` connects sends to the focus-preserving jump in `src/renderer/src/components/sidebar/worktree-list/viewport/use-scroll-to-top.ts`.

When syncing with upstream Orca, these are the upstream files touched by this fork:

- **Dependencies, Build & Agent Rules:**
  - `AGENTS.md` — adds the **Custom Fork Documentation** rule requiring `src/custom/README.md` to stay updated.
  - `package.json` (`monaco-vim`, `custom:deploy` script)
  - `.gitignore` (`dist-next/`, `dist-staging/`)
  - `config/electron-builder.config.cjs` — excludes `dist*` directories from packaging.
  - `config/build-plugins/main-chunk-budget-guard.ts` — raises `orca-profiles/profile-index-store` static closure budget by +20 KB for custom repo/settings fields.
  - `config/tsconfig.node.json`, `config/tsconfig.web.json`, `config/tsconfig.tc.web.json` (`src/custom/*` includes)
- **Main / Preload:**
  - `src/main/ipc/register-core-handlers/register-core-handlers.ts` and `lazy-rare-ipc-handlers.ts` — registers `editor-ts-navigation` and Context X-Ray / pet IPC handlers.
  - `src/main/github/client/merge/merge-pr.ts` and `src/main/ipc/source-control/github-pr-mutation-handlers.ts` — optional `updateBaseBranch` fast-forward after PR merge.
  - `src/main/updater/lifecycle/updater-setup.ts` — disables official auto-updater so upstream releases never overwrite this custom build.
  - `src/main/browser/cookies/sources/browser-cookie-source-profiles.ts` — Helium browser cookie detection on Windows.
  - `src/main/dock/unread-badge.ts` and `src/main/ipc/notifications/native-notification-delivery.ts`, `notifications.ts` — Windows taskbar badge and Mini Orca toast delivery.
  - `src/main/ipc/repos/repo-update-handler.ts`, `src/main/persistence/tracking-repos/repo-*.ts`, `src/main/runtime/session-tabs/chat/structured-session-create-support.ts`, `src/main/runtime/client/settings/runtime-client-settings*.ts`, `src/main/runtime/construction/runtime-store-contract.ts` — per-project default AI settings and custom card style persistence.
  - `src/preload/api-types.ts`, `src/preload/index.ts`, `src/preload/api/pets/pet-*.ts`, `src/preload/api/projects/repository-api.ts`, `src/preload/api/github/gh-bridge-pull-requests-and-work-items.ts`, `github-pull-request-api.ts` — exposes `window.api.tsNav`, pet/X-Ray, repo default AI, and `mergePR` `updateBaseBranch` IPC bridges.
- **Renderer / Shared:**
  - `src/renderer/src/lib/editor/monaco/monaco-setup.ts`, `src/renderer/src/lib/editor/navigation/monaco-code-navigation.ts`, `monaco-navigation-providers.ts`, `monaco-navigation-hover.ts`, `src/renderer/src/components/editor/monaco/MonacoEditor.tsx`, `attach-vim.ts`, `monaco-editor-input-bindings.ts` — wires hybrid `tsNav` (preventing duplicate TS/JS providers alongside upstream ripgrep + tree-sitter navigation), `attachCustomVimExtras` (LazyVim mappings + dead keys on upstream Vim mode), relative `lineNumbers`, and **Find All References (Sidebar)**.
  - `src/renderer/src/store/slices/editor/tabs/editor-open-target-group.ts` — tab focus fix when opening editor files.
  - `src/renderer/src/components/right-sidebar/file-explorer/panel/FileExplorer.tsx`, `FileExplorerToolbar.tsx`, `FileExplorerRow.tsx`, `tree/use-file-explorer-tree-pane-state.ts` — mounts `<TsReferencesPanel />`, `<TsProblemsPanel />`, `<UnsavedFilesSection />`, TS check button, error/warning highlights, and merges branch-compare git decorations (`A`/`M`/`R`/`C`) with uncommitted status so File Explorer stays consistent with Source Control.
  - `src/renderer/index.html`, `src/renderer/src/App.tsx`, `src/renderer/src/app-shell/chrome/TitlebarLeftControls.tsx`, `src/renderer/src/attention/unread/UnreadDockBadgeSync.tsx` — **Orca Custom** title/badge and Windows taskbar unread sync.
  - `src/renderer/src/components/tab-group/TabGroupSplitNodeTree.tsx`, `retained-pane/RetainedPaneHost.tsx`, `browser-pane/assemble-chrome/BrowserPaneOverlayLayer.tsx`, `emulator-pane/EmulatorPaneOverlayLayer.tsx` — collapsible left split pane (`Ctrl+Alt+X`) and global custom shortcut registration (`Shift+Alt+M`, `Ctrl+Shift+G` focus).
  - `src/shared/quick-open/quick-open-path-search.ts`, `src/renderer/src/components/file-actions/quick-open/quick-open-history-ranking.ts` — separator-free filename match scoring and score-aware history ranking in Quick Open (`Ctrl+P`).
  - `src/renderer/src/components/right-sidebar/source-control/panel/panel-ready.tsx`, `header-toolbar.tsx`, `header-review-actions.tsx`, `listing/uncommitted-entry-row.tsx`, `listing/branch-entry-row.tsx`, `listing/tree-directory-rows.tsx`, `sync/use-base-refs.ts`, `review/use-action-model.ts`, `review/use-action-dispatch.ts`, `review/use-create-pr-intent-run.ts`, `review/create-pr-intent-flow.ts` — keyboard arrow/Enter navigation, direct header Pull button, project-default PR base resolution, deduplicated header Create PR button, and `CreatePrBasePopover` target-branch confirmation.
  - `src/shared/source-control/hosted-review/hosted-review-github.ts`, `src/renderer/src/components/right-sidebar/hosted-review/creation/use-create-pull-request-base-ref-discovery.ts`, `src/renderer/src/components/right-sidebar/checks-panel/presentation/active-content.tsx`, `checks-panel/refresh/use-checks-panel-git-status-effects.tsx`, `checks-panel/review-actions/use-checks-panel-composer-state.tsx` — forwards `pr.baseRefName`, aligns Checks tab PR composer with project-default base resolution, and renders `<ChecksPanelReviewBranchFlow />` (`head → base`) in the open PR header.
  - `src/renderer/src/components/right-sidebar/hosted-review/provider-actions/HostedReviewActions.tsx`, `use-hosted-review-actions.ts`, `hosted-review-github-actions.ts`, `src/renderer/src/components/github-item-dialog/land-pull-request/pr-actions-merge-menu.tsx`, `pr-actions-panel.tsx` — **Merge & update branch** dropdown option and toast feedback.
  - `src/renderer/src/components/agent/AgentLaunchPickerDropdown.tsx`, `AgentPickerAgentRail.tsx`, `AgentLaunchPickerPane.tsx`, `AgentLaunchSetupPanel.tsx`, `AgentLaunchSetupFooter.tsx`, `agent-launch-setup-state.ts`, `src/renderer/src/components/native-chat/session/options/controls/NativeChatSessionOptionPickerTrigger.tsx`, `NativeChatHarnessSwitcherPopover.tsx`, `NativeChatSessionOptionPickers.tsx` — `Shift+Alt+M` trigger marker, `Tab`/`Shift+Tab` zone cycling (Models ↔ Brands ↔ Effort), brand-rail arrow preview, non-blurring busy option writes on the effort slider, and effort preservation across model switches.
  - `src/renderer/src/assets/main.css` — imports `custom-markdown-overrides.css` and defines depth-aware project dividers, custom boxed project-card, curved project and child workspace branch connectors, working chat icon pulse, and tightened radius styles.
  - `src/renderer/src/components/editor/panel/header/EditorPanelHeader.tsx`, `rich-markdown/code-blocks/RichMarkdownCodeBlock.tsx`, `markdown-preview/render-tree/CodeBlockCopyButton.tsx` — Markdown reading width toggle and per-block word wrap control.
  - `src/renderer/src/components/sidebar/worktree-list/rows/{SectionHeader,SectionMark,ProjectHeaderActions,custom-group-appearance,custom-project-boxes,virtual-row-dispatch,ProjectGroupHeaderMenuContent,project-group-header-actions,repo-header-project-actions,section-header-row-context}.tsx`, `src/renderer/src/components/sidebar/worktree-list/listing/{WorktreeList,worktree-list-actions}.tsx`, `src/renderer/src/components/sidebar/worktree-list/viewport/{VirtualizedWorktreeViewport,viewport-props,use-row-measurement,use-virtualizer,virtual-row-context,virtual-rows}.ts*`, `src/renderer/src/components/repo/{RepoMark,repo-icon,IconLibraryPicker,LucideLibrary}.tsx`, `src/renderer/src/components/settings/repository/identity/{RepositoryIconPicker,RepositoryIconTabs}.tsx` and `src/renderer/src/i18n/{locales/en,locales/pt,en-runtime-required}.json` handle nested child branches, ancestor rails, outlined neutral pill headers, circular tinted marks, rounded worktree selection and virtual spacing, group marks/appearance menus, full Lucide library, and 128×128 PNG uploads.
  - `src/renderer/src/components/sidebar/chrome/{SidebarNav,SidebarHorizontalNav,SidebarTaskNavButton}.tsx`, `src/renderer/src/components/sidebar/SidebarBotsSplit.tsx`, and `src/renderer/src/components/bots/{BotRail,BotSidebarEntryRow,SidebarBotsSection,BotGroupRow,lazy-bot-dialogs}.tsx` handle the horizontal nav bar and Bot Rail popover in Custom style.
  - `src/shared/sidebar-list/{sidebar-row-plan,feed/plan-sidebar-feed-rows,sections/project-group-sections}.ts` (`flattenProjectGroups`), `src/renderer/src/components/sidebar/worktree-list/{listing/WorktreeList,listing/EmptyState,listing/sidebar-list-model,listing/use-main-list-model,listing/use-window-list-model,listing/use-section-rows,listing/visible-worktrees,listing/rendered-sidebar-worktree-order,drag/use-header-drag,navigation/folder-reveal,rows/ProjectGroupDialogs,rows/ProjectGroupHeaderMenuContent}.ts*` and `src/renderer/src/i18n/locales/{en,pt}.json` (`projectGroupRail`, `projectsHeaderMenu`) scope the list to the active group, drop group headers, mount `<ProjectGroupRail />` and keep shortcuts and drag order in line with the visible rows.
  - `src/renderer/src/components/sidebar/{SidebarSectionHeader,chrome/SidebarHeader,layout/SidebarLayoutInspector,project-admission/menu/AddProjectMenuOpenContent}.tsx` swap the Projects header buttons for `<ProjectsHeaderMenu />` and the group bubbles, and let the layout editor and Add project content open from that menu. `SidebarSectionHeader` takes `actionsFill` so the bubbles get the free width and a gap below.
  - `src/renderer/src/components/sidebar/{index.tsx,worktree-list/navigation/{sidebar-keyboard-cycle-state,sidebar-shortcut-step}.ts}` read `selectProjectsFolded`, which is always false in Custom style.
  - `src/renderer/src/components/sidebar/worktree-list/rows/custom-group-appearance.tsx` (`GroupMark` `solid`), `src/shared/repository/appearance/repo-badge-color.ts` (`inkOnRepoColor`) and `src/renderer/src/components/sidebar/worktree-list/rows/ProjectWindowMarkerRow.tsx` (`summarize` argument of `createProjectAggregateCountsSelector`) draw the filled bubble and count group statuses.
  - `src/shared/sidebar-list/{row-types,sections/project-group-tree,sections/project-group-sections,catalog/project-section-catalog-schema}.ts` carries group member colors and icon settings even when collapsed. `src/shared/project/groups/{project-group-types,project-groups}.ts`, `src/shared/rpc-contract/projects/repo-params.ts`, `src/main/ipc/repos/project-group-ipc-arg-schemas.ts`, `src/main/persistence/tracking-repos/project-group-operations.ts` and `src/renderer/src/store/project-groups/project-group-update-persistence.ts` validate and persist group appearance.
  - `src/renderer/src/components/sidebar/index.tsx`, `chrome/sidebar-header-actions.tsx`, `sidebar-section-fold.tsx`, `workspace-card/*`, `worktree-list/*`, `src/renderer/src/store/appearance/worktree-card-style.ts` — Custom boxed project-card sidebar style, clean child lineage tree, full-width children toggle, and `<SidebarOrcaDock />`.
  - `src/renderer/src/components/native-chat/pane/actions/NativeChatPaneHeader.tsx`, `messages/actions/NativeChatRowActionsProvider.tsx`, `messages/rows/NativeChatAssistantMessageRow.tsx`, `messages/reasoning/NativeChatTurnActivityLine.tsx` — per-chat / per-round Context X-Ray modals and playful activity status lines.
  - `src/renderer/src/components/new-workspace/*`, `src/renderer/src/hooks/composer-state/*`, `src/renderer/src/hooks/useComposerState.ts`, `src/shared/new-workspace/*` — separate workspace name field, auto-slugified branch names, and per-project default AI resolution.
  - `src/renderer/src/components/settings/editor/GeneralEditorSettingsSection.tsx`, `settings/repository/*`, `src/shared/settings/global-settings-types.ts`, `default-global-settings.ts`, `src/shared/repository/repo-types.ts`, `src/shared/rpc-contract/*` — custom editor, sidebar card style, and per-project default AI settings.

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
4. Creates/updates the Start Menu shortcut **`Orca Custom`** (`%APPDATA%\Microsoft\Windows\Start Menu\Programs\Orca Custom.lnk`) pointing to `<repo>\dist\win-unpacked\Orca.exe` so **Raycast** always launches your latest custom build without confusion.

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
   - Whether upstream Orca now natively implements any of our custom features listed in `src/custom/README.md` (TypeScript/JSON Schema LSP, Vim motions, Custom sidebar card style, per-project default AI, Mini Orca / Context X-Ray, Helium cookie import, etc.). If upstream implemented one natively, let me know before removing our custom version.
3. Rebase (or merge if rebase is messy) `upstream/main` into the current branch following the **Upstream First** conflict policy:
   - Always treat `upstream/main` as the source of truth in conflicts—**never** drop upstream performance optimizations, refactors, or bug fixes to preserve a custom patch.
   - Adopt the updated upstream code first, then re-apply/adapt our custom features cleanly on top of it.
   - If a custom feature conflicts structurally with an upstream optimization or refactor, keep the upstream change and flag it to me before forcing the old custom code back in.
4. Run `pnpm install` if `package.json` or `pnpm-lock.yaml` changed, then verify with `pnpm tc:node`, `pnpm tc:web`, and `pnpm exec oxlint src/custom`.
5. Update `src/custom/README.md` if any plug-in points changed, and summarize what came in from upstream plus any conflicts you resolved (explicitly noting how upstream changes were preserved).
```
