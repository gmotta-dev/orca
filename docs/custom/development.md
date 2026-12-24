# Development & Deploy

## Test changes in Dev mode (isolated profile)

```powershell
pnpm dev -- --seed-profile
```

_(Copies projects/settings from official Orca into an isolated dev profile without bots/automations so you can test safely alongside official Orca.)_

## Format, lint & typecheck

```powershell
pnpm exec oxfmt --write src/custom
pnpm exec oxlint src/custom
pnpm tc:node
pnpm tc:web
```

## Commit & push to your fork (`origin custom`)

```powershell
git status -sb
git add -A
git commit -m "feat(custom): describe your change"
git push
```

_(You work on the `custom` branch, which tracks `origin/custom` on `gmotta-dev/orca`. Husky runs format/lint checks automatically on commit.)_

## One-command deploy (`Orca Custom`)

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
