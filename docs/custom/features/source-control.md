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
  - **One Create PR Button:** Source Control shows a single `Create PR` button. While the branch still needs a commit/push it sits in the header; once the full PR form is on screen, the form's own button replaces it. The header button opens `CreatePrBasePopover` (`head → base`, `CreateFromPicker` with set-as-default, labels). If the form is ready but hidden (viewing a single commit), the header button returns and its popover edits the form's base and submits its title, description, draft and stack choice. The commit area's `Create PR` button and the `Create PR` / `Push before PR` menu items open the same popover instead of creating immediately. A picked base that is not on the remote stops with a notice instead of silently falling back to the default branch.
  - **Open PR Branch Flow in Checks Tab:** Forwards `pr.baseRefName` onto `HostedReviewInfo` and renders a compact `head → base` indicator (`ChecksPanelReviewBranchFlow`) in the Checks tab header whenever a PR/MR is open.
- **Files in `src/custom/`:**
  - `renderer/pr-default-base-ref.ts` — `resolveProjectDefaultPrBaseRef` and `findMainWorktreeBranchForRepo` helpers.
  - `renderer/CreatePrBasePopover.tsx` — confirmation popover with `CreateFromPicker` for the Source Control header `Create PR` button.
  - `renderer/use-commit-surface-shown.ts` — whether the commit box or PR form is on screen, which decides if the header offers `Create PR`.
  - `renderer/ChecksPanelReviewBranchFlow.tsx` — `head → base` row for the Checks tab open PR header.

## PR Labels at Creation

- **How it works:** GitHub PRs get a searchable, multi-select **Labels** field in the header `Create PR` popover and in the PR form of both the Source Control and Checks tabs. The selection is shared per host, repo and branch, so every surface shows the same labels; it survives a failed or cancelled create and clears once the PR exists. It is kept in memory only.
  - Labels are listed from and applied to the repository the PR opens on (`origin`), never the project's issue source, which can be a fork's upstream.
  - Labels are added right after the PR is created. If that fails, the PR is still linked and a toast names the labels to add. GitHub Actions should listen to `pull_request: types: [labeled]`; the `opened` event fires before the labels exist.
  - Not covered: the mobile app's create sheet, and GitLab, Bitbucket, Azure DevOps and Gitea reviews.
- **Files in `src/custom/`:**
  - `renderer/PrLabelsField.tsx` — the label picker.
  - `renderer/pr-create-options-store.ts` — per-branch label and stack selection.
  - `renderer/pr-label-creation.ts` — wraps the store's review creation to apply labels.
  - `renderer/pr-label-apply.ts` — adds the labels to the created PR.

## Pull Request Panel (Checks Tab)

- **How it works:** the open PR's panel is one header, one merge block and folding sections.
  - **Header:** `#22 Open · updated 5 minutes ago` (exact time on hover), the title, `head → base`, and the PR's labels. `+ Label` opens the same searchable list as PR creation and adds or removes a label right away; a failed edit is undone with a toast. GitHub only.
  - **Merge status:** sits above the merge button for GitHub and GitLab and says whether the PR conflicts with its base (with the conflicting files and **Resolve**), how many commits it is behind the last fetched base, and whether local and PR commits differ. Unpushed commits offer **Push**, unpulled ones **Pull**, and a diverged branch **Review** in Source Control.
  - **Checking for conflicts:** while GitHub has not decided, direct merge stays disabled and Orca asks again after 2.5, 5 and 10 seconds. If GitHub still has no answer the row says the status is unavailable and the merge button follows upstream's rules again.
  - **Files:** the PR's changed files with line counts. A row opens that file's diff and the header icon opens all of them. Unfolded by default up to 10 files; lists the first 200.
  - **Commits:** up to the latest 100, unpushed ones marked. A row opens the commit's diff.
  - **Checks and Comments:** Checks stays folded until a check fails or is cancelled. A fold the user changes is kept until Orca restarts for Files and Commits.
  - Files and Commits come from local Git (`origin/<base>`, or the project base branch's remote), so they cost no API calls and work on remote hosts. They describe the local branch: unpushed commits are included and labelled, and a base that was never fetched shows a notice instead. They are hidden once the PR is merged or closed.
  - Not covered: the mobile app and the folder-workspace PR list.
- **Files in `src/custom/`:**
  - `renderer/use-pr-overview.ts` — the panel's data and actions, built from the upstream panel model.
  - `renderer/use-pr-changes.ts`, `renderer/pr-local-sync.ts` — files and commits from Git, and the local/PR commit difference.
  - `renderer/use-pr-mergeability.ts` — rechecks an undecided conflict status.
  - `renderer/PrMergeStatus.tsx`, `renderer/PrChangesSections.tsx`, `renderer/PrPanelSection.tsx`, `renderer/PrStateLine.tsx`, `renderer/PrLabelsRow.tsx` — the UI.
  - `renderer/PrLabelPicker.tsx`, `renderer/pr-label-apply.ts` — label list and updates, shared with PR creation.
