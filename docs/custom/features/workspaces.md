# Workspaces, Agents & Navigation

Per-project AI defaults, workspace creation, cookie import, and keyboard-first pickers.

## Per-Project Default AI (Agent / Model / Effort) & Hide Default Branch Override

- **How it works:** Adds a **Default AI** configuration per project under Project Settings (default chat agent, model, and reasoning effort) used when creating new chats or workspaces in that repo, plus a per-project option to hide the default branch worktree override in the sidebar.
- **Key files:**
  - `src/shared/agent-launch/choices/repo-agent-defaults.ts`, `src/renderer/src/lib/agent-session/launch/repo-agent-defaults-resolution.ts` — schema and resolution helpers.
  - `src/renderer/src/components/settings/repository/RepositoryAgentDefaultsSection.tsx` — Project Settings UI.
  - Wired into repo persistence/IPC (`repo-update-handler.ts`, `repo-hydration.ts`, `repo-sanitization.ts`, `repo-update-operations.ts`), new-workspace composer, and sidebar filters.

## Separate Workspace Name Field & Auto-Slugified Branch Names

- **How it works:** Separates the workspace display name from the git branch name in the New Workspace composer, automatically slugifying new branch names from the workspace title and preselecting the repo's default start-point branch (honoring explicit `worktreeBaseRef` first, then the primary worktree's checked-out branch resolved to `origin/<branch>` when available, falling back to git's default base ref probe).
- **Key files:**
  - `src/shared/new-workspace/branch-name-slug.ts`, `src/shared/new-workspace/composer-branch-selection.ts`.
  - `src/renderer/src/hooks/composer-state/workspace-start-point/use-default-origin-branch-preselect.ts`, `composer-source-state.ts`, `NewWorkspaceComposerNameSection.tsx`, `ComposerBranchChoice.tsx`.

## Helium Browser Cookie Import (Windows)

- **How it works:** Adds Windows profile detection for the **Helium** browser in Orca's browser cookie import flow.
- **Key file:** `src/main/browser/cookies/sources/browser-cookie-source-profiles.ts`.

## Keyboard-First Quick Open Ranking, Source Control Arrows & Chat Model Picker (`Shift+Alt+M`)

- **How it works:**
  - **Quick Open (`Ctrl+P`):** Scores separator-free queries (e.g. `useitem` → `use-item.ts`) as filename matches and merges history with a modest recency boost on non-empty queries so weak path matches from history never bury exact filename hits.
  - **Source Control (`Ctrl+Shift+G`):** Makes uncommitted, branch-change, and tree-directory rows keyboard-navigable with `ArrowUp`/`ArrowDown` (`j`/`k`), `Home`/`End`, `ArrowLeft`/`ArrowRight` (collapse/expand folders), and `Enter`/`Space` (open diff), auto-focusing the file list when opened with `Ctrl+Shift+G`.
  - **Chat Model Picker (`Shift+Alt+M`):** Opens/toggles the active native chat's model & effort switcher from anywhere in the chat, cycles `Tab`/`Shift+Tab` across **Models/Search → Effort Slider → AI Brands Rail** (`Shift+Tab` jumps straight from Models to the left Brands rail), live-previews each brand's models when arrowing on the rail (`Enter`/`ArrowRight` jumps into that brand's models), selects a newly highlighted model without closing on `Enter` or when pressing `Tab` forward to the Effort slider (pressing `Enter` on the already-selected model or on the Effort slider closes the popup), keeps keyboard focus on the effort slider across consecutive arrow-key adjustments while live option writes settle, and preserves the active effort level when switching models (whenever the target model supports it).
- **Shortcuts:** `Shift+Alt+M` (open/toggle chat model & effort picker; change it in Settings > Shortcuts), `Ctrl+Shift+G` (open & focus Source Control file list).
- **Files in `src/custom/`:**
  - `renderer/source-control-keyboard-nav.ts` — Source Control arrow/Enter navigation and `Ctrl+Shift+G` focus handoff.
  - `renderer/chat-model-picker-shortcut.ts` — global model picker toggle.
  - `shared/fork-keybinding-definitions.ts`, `renderer/fork-keybinding-match.ts` — list the fork's global shortcuts (model picker, left pane, right sidebar focus) in Settings > Shortcuts and match the chord saved there. A default gives way when the user already gave its chord to another action.
