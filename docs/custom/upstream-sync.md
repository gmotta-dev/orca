# Syncing with Upstream Orca

Your remotes are configured as:

- `origin` → `https://github.com/gmotta-dev/orca.git` (your fork, working branch: `custom`)
- `upstream` → `https://github.com/stablyai/orca.git` (official Orca, push disabled)

## Pulling an official Orca update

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

# 8. Rebuild desktop Orca.exe with `pnpm custom:deploy` (see development.md)
```

## Conflict Resolution Policy (Upstream First)

When syncing with `upstream/main`, **upstream changes always take priority**:

- **Never discard upstream improvements** (especially performance optimizations, refactors, bug fixes, or security fixes) by resolving conflicts with `--ours` just to keep a custom patch intact.
- **Take `upstream/main` as the base first**, then **re-apply or adapt** our custom hook/behavior on top of the new upstream implementation.
- **Flag structural collisions**: if an upstream refactor or optimization conflicts fundamentally with a custom feature (or natively supersedes it), keep the upstream change and report it to the user so we can re-design or drop the custom patch cleanly instead of fighting upstream.
- **One exception, the root `README.md`:** it is the fork's own page and upstream edits theirs often, so always keep ours. During a rebase the sides are swapped, so use `git checkout --theirs README.md`; during a merge use `git checkout --ours README.md`. Then run `git add README.md`.

## AI Agent Prompt for Upstream Sync

Copy and paste this prompt to an AI coding agent whenever you want to pull the latest official Orca update and reconcile it with this fork:

```text
Read README.md, docs/custom/upstream-plugin-points.md, docs/custom/upstream-sync.md and the pages in docs/custom/features/ first to understand the custom features, upstream plug-in points, and the Conflict Resolution Policy in this Orca fork.

Please sync this fork with the latest official Orca release from `upstream/main`:
1. Make sure the `upstream` remote points to `https://github.com/stablyai/orca.git` and run `git fetch upstream`.
2. Inspect what changed upstream since our base commit, specifically checking:
   - Whether any of our plug-in points listed in `docs/custom/upstream-plugin-points.md` changed or will conflict.
   - Whether upstream Orca now natively implements any of our custom features documented in `docs/custom/features/` (TypeScript LSP, Vim motions, Custom sidebar card style, per-project default AI, Mini Orca / Context X-Ray, Helium cookie import, etc.). If upstream implemented one natively, let me know before removing our custom version.
3. Rebase (or merge if rebase is messy) `upstream/main` into the current branch following the **Upstream First** conflict policy:
   - Always treat `upstream/main` as the source of truth in conflicts—**never** drop upstream performance optimizations, refactors, or bug fixes to preserve a custom patch.
   - Adopt the updated upstream code first, then re-apply/adapt our custom features cleanly on top of it.
   - If a custom feature conflicts structurally with an upstream optimization or refactor, keep the upstream change and flag it to me before forcing the old custom code back in.
4. Run `pnpm install` if `package.json` or `pnpm-lock.yaml` changed, then verify with `pnpm tc:node`, `pnpm tc:web`, and `pnpm exec oxlint src/custom`.
5. Keep our root `README.md` on conflict, update `docs/custom/upstream-plugin-points.md` if any plug-in points changed, and summarize what came in from upstream plus any conflicts you resolved (explicitly noting how upstream changes were preserved).
```
