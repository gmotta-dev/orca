# Source Control & Pull Requests

Merging, pulling, and choosing the PR base branch.

## PR "Merge & Update Branch" & Direct Source Control Pull Button

- **How it works:**
  - **Merge & Update Branch:** Adds a dedicated **Merge & update `<baseBranch>`** option in the PR merge dropdowns (right-sidebar Hosted Review panel and PR dialog). After `gh pr merge` succeeds, safely fast-forwards the local base branch without `git checkout`: if a worktree has that branch checked out and is clean, runs `git pull --ff-only`; otherwise runs `git fetch origin <branch>:<branch>`. Skips safely with a toast warning if the target worktree has uncommitted changes or cannot fast-forward.
  - **Direct Pull Button:** Adds a compact one-click **Pull** icon button next to the branch picker in the right-sidebar Source Control header (`model.runRemoteAction('pull')`).
- **Files in `src/custom/`:**
  - `shared/pr-base-branch-update-types.ts` — shared outcome type for post-merge base-branch updates.
  - `main/pr-post-merge-branch-update.ts` — safe `worktree-pull` / `fetch-ref` fast-forward helper.
  - `renderer/pr-base-branch-update-toast.ts` — toast notifications for updated/skipped base branches.

## Project-Default PR Base Branch, Header Base Picker Popover & Checks Tab Branch Flow

- **How it works:**
  - **Project-Default Base Resolution:** Aligns PR base branch defaults in both Source Control and Checks tabs with the New Workspace composer strategy: prefers explicit `worktree.baseRef`, then `repo.worktreeBaseRef` (project default branch), then the primary ("home") worktree's checked-out branch (validated on remote by the backend), before falling back to Git's `origin/HEAD` / `main` / `master`.
  - **Explicit Base Picker Before Unattended PR Creation:** Hides the duplicate header `Create PR` button when the full PR composer is already visible below, and wraps the Source Control header `Create PR` button (`create_pr_intent`) in a confirmation popover (`CreatePrBasePopover`) using `CreateFromPicker` so you always see `head → base`, can pick any target branch (or set a new project default), and confirm before creating.
  - **Open PR Branch Flow in Checks Tab:** Forwards `pr.baseRefName` onto `HostedReviewInfo` and renders a compact `head → base` indicator (`ChecksPanelReviewBranchFlow`) in the Checks tab header whenever a PR/MR is open.
- **Files in `src/custom/`:**
  - `renderer/pr-default-base-ref.ts` — `resolveProjectDefaultPrBaseRef` and `findMainWorktreeBranchForRepo` helpers.
  - `renderer/CreatePrBasePopover.tsx` — confirmation popover with `CreateFromPicker` for the Source Control header `Create PR` button.
  - `renderer/ChecksPanelReviewBranchFlow.tsx` — `head → base` row for the Checks tab open PR header.
