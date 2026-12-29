# Custom Sidebar

Everything here applies to the **Custom** card style.

## Live layout editor

In Custom card style, use Edit sidebar layout in the Projects header menu to inspect the project list. Click a part or choose it in the panel to edit its appearance across the list. Root and child worktree cards have separate layout, typography and state (normal, hover, selected) controls. Selection highlights tint the owning project card and any ancestor parent worktrees of the focused workspace, with dedicated color/opacity controls. Escape ends inspection. Undo, redo, per-field and section resets, full reset, named presets and versioned JSON copy/paste are available. Overrides and presets stay in local storage under `orca.custom.sidebar-layout.v1`. Project and tree spacing apply to project grouping. The space before a project (15px by default) is the same after a folded project and after an open project's last worktree; the first-worktree gap is added only under an open project.

## Horizontal nav & Bot Rail

In Custom style, top navigation shortcuts (`Tasks`, `Artifacts`, `Skills`, `Automations`, `Orca Mobile`) collapse into a single horizontal icon row (`SidebarHorizontalNav`, `SidebarTaskNavButton`), search stays right above Projects, and the Bots section renders as a compact inline avatar strip (`BotRail`) that opens the full Bots list in a side popover on hover or click.

Bot folders and group chats show as one circle holding up to three of their bots' faces in a sideways triangle (`BotCluster`), in the strip and in the panel; the folder's own icon shows only while it has no bots. The strip lists a folder once instead of each of its bots, and leaves out empty folders. Hovering a circle, or its row in the panel, opens a separate menu to the right with its bots (`BotClusterMenu`); clicking keeps it open. Folders never unfold inside the panel, whatever fold other styles saved, so a folder's bots have no chat tree there: open the bot to reach its chats. Right-click on a bot in the menu has the usual actions, Rename and Move to folder included. The pointer has to rest on another circle before the menu switches, so crossing one on the way does not. A corner badge shows the most urgent state among the bots: needs you (orange), working (blinking yellow dot), then unread (blue); a working bot blinks even when unread (`useBotMarks`). Preview with `pnpm fixtures:shot bots/BotRail`.

## Recent on prompt send

Accepted native chat prompts (including queued messages) refresh the owning workspace and its project immediately in Recent order. Each accepted prompt scrolls the project list to the top in every sort mode and keeps focus in the composer. Selecting a workspace or changing chat options does not trigger this update.

## One working mark

A working agent is a blinking yellow dot everywhere (`AgentWorkingDot`): tabs, worktrees, chats, bots, groups, Activity and native chat. `AgentWorkingSpinner` keeps upstream's name and call sites but draws that dot. All dots blink in step, stop offscreen, and stay lit under reduced motion. Still their own marks: monitoring (activity line), a program-reported percentage (ring), the composer's worker chip (dot grid), bot items' In progress glyph, and gray loading spinners. The mobile app keeps its spinner. Preview with `pnpm fixtures:shot agent/status/SpinnerAudit`.

## Projects section never folds

In Custom style the Projects header has no fold arrow, and a fold saved in another style is ignored (`selectProjectsFolded`).

## Project group rail

In Custom style, project groups are bubbles at the right of the Projects header (`ProjectGroupRail`, portaled there by the list); the ones that do not fit go behind a `+N` bubble, and the active group always stays in view. The group last worked in comes first: sending a chat message moves its group to the front at once, using the same `lastActivityAt` as the Recent sort (so a chat finishing or a workspace being created counts too). The order holds while a rail panel is open. The active bubble is filled with the group's color and its icon inverts. Clicking one lists only that group's projects (nested groups included); clicking it again lists every project. The list never draws group headers, except above folder workspaces that belong to the group itself. Hovering a bubble opens that group's projects and workspaces below the rail (`ProjectGroupTree`), drawn with the sidebar's own cards, tree lines, layout settings, right-click menus and chat hover card, so a workspace or chat opens without selecting the group. Its title (`ProjectGroupTitle`) shows the group's icon, name, project count and statuses over a wash of the group's color. Every project starts open there, and folding one does not fold it in the sidebar. It respects the sidebar's filters and sort but leaves out project actions, drag, and import or creation notices. It stays open when a terminal or chat takes focus while the pointer is on it or on the rail, so a click is never lost. It mounts only while open, and rows past the first 24 render at low priority. Hovering or clicking `+N` opens a panel with All projects and every group by name, with its project count. Bubbles carry the most urgent status of the group's workspaces, folder workspaces included, as Orca's standard glyph (needs you, failed, working, monitoring, finished and unseen, unconfirmed, interrupted); work that finished and was seen shows nothing. The panel lists every status with its count. Right-click on a bubble or a panel row opens the group menu (new workspace, icon, color, refresh, rename, delete). Opening or revealing a workspace outside the active group moves the rail to that workspace's group. The choice stays in local storage under `orca.custom.project-group-scope.v1`. Dedicated project windows and other card styles keep the original headers. Groups cannot be drag-reordered from the rail. Preview with `pnpm fixtures:shot sidebar/ProjectGroupRail`.

## Projects header menu

In Custom style, the Projects header keeps only its title, the group bubbles and a three-dot menu (`ProjectsHeaderMenu`) holding New workspace, Add project, View activity, Collapse/Expand all projects, Workspace options and Edit sidebar layout. The activity dot shows on the menu button. The Activity view, dedicated windows and other card styles keep the original buttons.

## Project headers

Custom project and group headers use 36px neutral pills with a theme-aware inset hairline and 28px circular marks tinted at 16%. A project avatar (GitHub, favicon, or an upload from the Avatar tab or the project card's Image tab) fills the whole circle with no tint or padding. An upload from the Icon tab sits inside the tinted circle at Icon size, like any icon. `RepoIcon.fill` marks avatar uploads; uploads saved without it draw as icons. The size slider in Project Settings and the project card (`RepoIconSizeControl`) scales a Lucide icon, emoji or image from 50% to 250% inside its circle, with a live preview. It saves as `RepoIcon.scale`; picking another icon starts again at 100%. Letters, group icons and marks outside the circle keep their size. Group pictures keep the tint, which shows the selected group. Workspace Options handles project filtering. The list uses the full sidebar width.

## Compact worktree rows, native chat icons, hover popover & project tree lines

In Custom style, worktree rows render as single-line cards connected to their project headers by curved Git-branch tree lines (`[data-custom-project-tree-row]`, with nested indentation inside project groups and a branch from each parent workspace to its children). An inline count and chevron beside the parent title expand or collapse children without adding a second row. Inline chat trees are hidden from the sidebar; instead, each worktree row shows a leading rollup status dot (`working` yellow, `needs` orange, `failed` red, `done` blue for finished and not seen yet, `idle` gray, `none` hollow) and up to 3 native `<AgentTypeIcon />` brand icons on the right (`CustomWorktreeChatIcons`, no overflow counter), one per chat: a running subagent belongs to its parent's icon. A dot on the icon's bottom-right corner (`ChatIconStatus`) shows that chat's state: blinking yellow working, orange needs you, red failed, blue finished and not seen yet; a seen or idle chat has no dot and is dimmed. The hover popover's chat list uses the same dots. Hovering a worktree opens Orca's right-side hover popover (`WorktreeCardIdentityHover`) listing its PR/review status, branch metadata, and all chats (`WorktreeCardLineActivity`).

## Project & group appearance + full Lucide catalog

Custom headers retain inline counts and right-aligned collapse chevrons. Worktree hover and selection use borderless pills with 7px below the project header and 4px between rows. Both Project Settings (`RepositoryIconTabs`) and project-group menus (`ProjectGroupHeaderMenuContent`) share `IconLibraryPicker` — a lazy-loaded, searchable full Lucide icon catalog (`LucideLibrary`, with Portuguese search aliases) plus drag-and-drop/file upload (PNG, SVG, WebP, JPG up to 256 KB) normalized on canvas to a 128×128 transparent PNG.

## Key files

- `src/custom/renderer/{ProjectGroupRail,ProjectGroupPanel,ProjectGroupTree,ProjectGroupTreeHeader,ProjectGroupMenu,ProjectGroupStatusMark,ProjectsHeaderMenu}.tsx`, `src/custom/renderer/{project-group-entries,project-group-scope-store,projects-header-store}.ts`, `src/custom/shared/{project-group-scope,project-group-status,project-group-rail-fit}.ts`.
- `src/custom/renderer/{ChatIconStatus,RepoCircleMark,RepoIconSizeControl}.tsx`.
- `src/custom/renderer/{BotCluster,BotClusterMenu}.tsx`, `src/custom/renderer/{bot-marks,use-bot-rail-clusters}.ts`.
- `src/renderer/src/components/sidebar/chrome/{SidebarNav,SidebarHorizontalNav,SidebarTaskNavButton}.tsx`, `SidebarMainBotsSlot.tsx`, `src/renderer/src/components/bots/{BotRail,BotNoFolderDropZone,SidebarBotsSection,SidebarBotsSectionContent,SidebarBotsSectionDialogs,SidebarBotsSectionGate,BotGroupRow,BotFolderRow,BotSidebarRow}.tsx`, `src/renderer/src/components/bots/use-bot-sidebar-list.ts`.
- `src/renderer/src/components/sidebar/worktree-list/{listing/WorktreeList,rows/custom-project-boxes,rows/custom-group-appearance,rows/SectionHeader,rows/ProjectGroupHeaderMenuContent,rows/virtual-row-dispatch,rows/custom-row-layout,viewport/VirtualizedWorktreeViewport,viewport/WorktreeViewport,viewport/custom-header-height}.ts*`.
- `src/renderer/src/components/sidebar/workspace-card/{activity/CustomWorktreeChatIcons,activity/WorktreeCardAgents,details/CustomWorktreeHoverContent,details/worktree-card-details-items,surface/worktree-card-surface,surface/worktree-card-title-status,surface/worktree-card-title-status-row,template/build-workspace-card-facts,template/card-identity-parts}.ts*`.
- `src/renderer/src/components/repo/{IconLibraryPicker,LucideLibrary,repo-icon}.tsx`, `src/renderer/src/components/settings/repository/identity/{RepositoryIconPicker,RepositoryIconTabs}.tsx`.
- `src/shared/project/groups/{project-group-types,project-groups}.ts`, `src/shared/rpc-contract/projects/repo-params.ts`, `src/shared/sidebar-list/catalog/project-section-catalog-schema.ts`, `src/main/ipc/repos/project-group-ipc-arg-schemas.ts`.
- `src/renderer/src/store/appearance/worktree-card-style.ts`, `src/renderer/src/assets/main.css`.
