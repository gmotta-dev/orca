# Mini Orca — Personal Companion & AI Workflow Profiler

## Overview

- **How it works:** Adds a live **Mini Orca** pet dock in the sidebar with aquarium effects, XP/mood progression, and project/workflow diagnostics; per-chat and per-round **Context X-Ray** modals on native chat headers and assistant replies (with Antigravity/Claude/Codex transcript parsing, path attribution, **Most repeated commands & files (2×+)** frequency ranking, and a one-click **Copy for AI** structured audit prompt button in all three X-Ray views); playful native-chat activity lines; and custom Windows Mini Orca toast notifications + Windows taskbar unread badge.
- **Key files:**
  - `src/main/ipc/pets/context-xray-*.ts`, `src/main/ipc/pets/pet.ts`, `src/shared/pets/orca-tamagotchi-types.ts`.
  - `src/main/ipc/notifications/mini-orca-toast-window.ts`, `mini-orca-toast-html.ts`, `src/main/dock/windows-taskbar-badge.ts`.
  - `src/renderer/src/components/orca-tamagotchi/*`, `src/renderer/src/components/native-chat/pane/actions/NativeChatOrca*.tsx`, `src/renderer/src/components/native-chat/messages/actions/NativeChatTurnOrca*.tsx`, `native-chat-playful-status.ts`.

## Why This Exists

Mini Orca started as a fun, personalized Tamagotchi mascot docked at the bottom of Orca's left sidebar — and evolved into a **local AI workflow profiler** for optimizing how AI agents (Claude Code, Codex, and Antigravity / Gemini) operate across personal projects.

The goal is twofold:

1. **Personal identity & delight:** An original, animated SVG Mini Orca that reacts live to your agents (swimming faster when coding, alerting when an agent needs input, celebrating completions, and parking to nap when idle), levels up steadily over days/weeks of real usage, and unlocks cosmetic accessories.
2. **Actionable AI workflow visibility (zero AI tokens):** Understand _what agents are actually doing behind the scenes_ — whether they read your `SKILL.md` files and documentation, which files or terminal logs eat the most context, where they waste turns/retries, and where time goes — so you can continuously refine your engineering kit, docs, skills, and prompts.

## Design Principles

- **100% local, zero AI tokens:** All metrics are derived from local JSONL transcripts (`~/.claude`, `~/.codex`, and Orca's `agy-sessions`) cached in memory by `(mtimeMs, size)`.
- **English UI everywhere:** All user-facing labels, ranks, tooltips, and tabs are written in concise English matching Orca's native style.
- **Clean signal by default:**
  - Bots and Orca automations are ignored by default (configurable in **Filters**).
  - Individual projects (e.g. work repos) can be ignored from stats, Context X-Ray, XP, and live sidebar reactions.
  - Git worktrees always roll up into their parent repository/project rather than appearing as separate projects.
- **Fresh start & granular resets:** Tracks activity from `startedAtMs` (starting at Lv. 1 / 0 XP) with a global **Reset progress** button in **Filters** and a per-project **Reset tracking** button inside each project's detail view (neither deletes local transcript files).
- **Lazy by default:** Both the global dashboard modal (`OrcaTamagotchiModal`) and the per-chat diagnostics modal (`NativeChatOrcaModal`) are code-split via `React.lazy` and only mount/scan/compute heavy diagnostics when opened.
- **Calm, earned progression:** XP is tuned for agentic tool loops (`+3 XP` per turn, `+1 XP` per 250k tokens, `+40 XP` per active day, `+3 XP` pet, `+8 XP` fish treat) with a smooth curve (`250 * level^1.55`).
- **Non-intrusive UX:** Docked cleanly above `SidebarToolbar` (preserving project list scroll), collapsible to a 1-line strip, and pauses swimming when sleeping, waiting, hidden, or under `prefers-reduced-motion`.

## Architecture & File Map

- **Shared contracts:**
  - `src/shared/pets/orca-tamagotchi-types.ts` — `ContextXRaySnapshot`, `ContextXRaySession`, ranges, categories, and accessory IDs.
- **Main process (local transcript scanner + IPC):**
  - `src/main/ipc/pets/context-xray-classifier.ts` — cross-platform tool/path classification (`skills`, `docs`, `codeRead`, `codeEdit`, `terminal`, `chat`) and Antigravity double-JSON-quoted path unescaping.
  - `src/main/ipc/pets/context-xray-metrics.ts` — per-session accumulator helpers.
  - `src/main/ipc/pets/context-xray-parsers.ts` — JSONL parsers for Claude, Codex, and Antigravity (including exact token counts).
  - `src/main/ipc/pets/context-xray-attribution.ts` — maps repos, folder workspaces, worktrees, and `priorWorktreeIds` to canonical projects and flags bot/automation sessions.
  - `src/main/ipc/pets/context-xray-scanner.ts` & `context-xray-turn-scanner.ts` — file discovery, `(mtimeMs, size)` cache, cost estimation, `scanContextXRaySnapshot(store)`, and single-file per-round `scanTurnXRaySnapshot(req)`.
  - `src/main/ipc/pets/pet.ts` & `src/main/ipc/register-core-handlers/lazy-rare-ipc-handlers.ts` — registers `pet:getContextXRay` and `pet:getTurnXRay`.
- **Preload bridge:**
  - `src/preload/api/pets/pet-api.ts` & `src/preload/api/pets/pet-bridge.ts` — exposes `window.api.pet.getContextXRay()` and `window.api.pet.getTurnXRay()`.
- **Renderer (Mini Orca dock + expanded analytics modal):**
  - `src/renderer/src/components/orca-tamagotchi/MiniOrcaSvg.tsx` & `orca-tamagotchi.css` — original part-animated SVG mascot.
  - `src/renderer/src/components/orca-tamagotchi/orca-tamagotchi-prefs.ts` — persisted `localStorage` preferences, XP curve, ranks, and accessory unlocks.
  - `src/renderer/src/components/orca-tamagotchi/orca-tamagotchi-logic.ts`, `orca-tamagotchi-xray.ts` & `orca-tamagotchi-ai-report.ts` — session filtering, XP analytics, streaks, Context X-Ray aggregation (including repeated-call frequency), and compact Markdown AI audit prompt formatting.
  - `src/renderer/src/components/orca-tamagotchi/CopyXRayAiPromptButton.tsx` — one-click **Copy for AI** clipboard action shared across Project, Chat, and Round X-Ray headers.
  - `src/renderer/src/components/orca-tamagotchi/orca-tamagotchi-live-mood.ts` & `useOrcaTamagotchiState.ts` — live agent observation (respecting ignored projects/bots) and idle-to-sleep timer.
  - `src/renderer/src/components/orca-tamagotchi/SidebarOrcaDock.tsx` — left-sidebar footer dock (mounted in `src/renderer/src/components/sidebar/index.tsx`), lazy-loading the dashboard modal on click.
  - `src/renderer/src/components/orca-tamagotchi/OrcaTamagotchiModal.tsx`, `OrcaOverviewTab.tsx`, `OrcaProjectsTab.tsx`, `OrcaProjectDetailView.tsx`, `OrcaDetailsTabs.tsx` — expanded 4-tab (`Overview | Projects | Sessions | Filters`) analytics & diagnostics dialog.
  - `src/renderer/src/components/native-chat/pane/actions/NativeChatOrcaButton.tsx` & `NativeChatOrcaModal.tsx` — per-chat Mini Orca `X-Ray` button in `NativeChatPaneHeader` that lazy-loads a conversation-scoped X-Ray & Project Impact dialog on click.
  - `src/renderer/src/components/native-chat/messages/actions/NativeChatTurnOrcaAction.tsx` & `NativeChatTurnOrcaModal.tsx` — per-reply Mini Orca icon button on every finished assistant response row that lazy-loads a single-round X-Ray & chat-share dialog on click.
- **Unit tests:**
  - `src/main/ipc/pets/context-xray-classifier.test.ts`
  - `src/renderer/src/components/orca-tamagotchi/orca-tamagotchi-logic.test.ts`

## Implemented Diagnostics (V2)

1. **Unified `Projects` tab (4 tabs total: `Overview | Projects | Sessions | Filters`):**
   - Sleek Linear-style rows showing project name, agents used, sessions/turns, docs/skills %, cache reuse %, mini context-mix bar, waste signal count, total tokens, and estimated cost.
   - Clicking any project row opens its **Expanded Project Detail** view (`← All Projects`).
2. **Workflow Optimization Diagnostics (inside Expanded Project Detail):**
   - **Context Health & Cache:** Total tokens, cache reuse %, peak context tokens per turn, and average tokens per turn.
   - **Where Time Went:** Step-to-step LLM Thinking vs. Tools/Terminal split (idle gaps > 5m excluded) + average duration per turn.
   - **Waste & Thrashing Signals:** Repeated file re-reads (3×+ in a session), edit loops (5×+ edits on the same file), and failed terminal commands (`exit code !== 0` / `is_error`).
   - **Most Repeated Commands & Files (2×+):** Ranked by call frequency (with estimated token weight and failed counts) so high-frequency noisy commands/files surface even when individual outputs are small.
   - **Top Context Consumers:** Ranked list of the heaviest files and terminal outputs consuming context in that project.
   - **Context X-Ray & Docs/Skills ROI:** Proportional category bar plus the exact `SKILL.md` and `*.md` docs read across sessions.
   - **Copy for AI:** One-click button in Project, Chat, and Round X-Ray headers that copies a compact, structured Markdown diagnostic prompt ready to paste into any AI chat for root-cause auditing.
