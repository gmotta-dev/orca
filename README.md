# Orca Custom

A personal fork of [Orca](https://github.com/stablyai/orca), the open source agent IDE, with a stronger code editor, a redesigned sidebar and keyboard-first workflows.

Custom code lives in `src/custom/`, split by Electron layer (`main`, `preload`, `renderer`, `shared`), with small hooks in upstream files. For everything that comes from Orca itself, see the [official README](https://github.com/stablyai/orca#readme) and [docs](https://orca.dev/docs).

## Quick Start

```powershell
pnpm install
pnpm dev -- --seed-profile   # run in an isolated dev profile
pnpm custom:deploy           # build, install and relaunch Orca Custom (Windows)
```

## Features

| Area                                                               | What it adds                                                                                                       |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| [Code intelligence](./docs/custom/features/code-intelligence.md)   | TypeScript LSP, references panel, live TypeScript and ESLint diagnostics, project-wide type check, C# highlighting |
| [Editor and layout](./docs/custom/features/editor.md)              | Vim extras, relative line numbers, unsaved changes panel, collapsible left pane, Markdown reading widths           |
| [Sidebar](./docs/custom/features/sidebar.md)                       | Custom card style, project group rail, bot rail, live layout editor, full icon library                             |
| [Workspaces and navigation](./docs/custom/features/workspaces.md)  | Default AI per project, automatic branch names, Quick Open ranking, chat model picker, Helium cookie import        |
| [Source control and PRs](./docs/custom/features/source-control.md) | Merge and update branch, one-click pull, project-default PR base, base branch picker                               |
| [Mini Orca](./docs/custom/features/mini-orca.md)                   | Sidebar pet, Context X-Ray diagnostics, Windows notifications and taskbar badge                                    |

## Main Shortcuts

| Shortcut                    | Action                                        |
| --------------------------- | --------------------------------------------- |
| `F12` / `Ctrl+Click` / `gd` | Go to definition                              |
| `Shift+F12` / `gr`          | Find all references                           |
| `K`                         | Show types and docs (Vim)                     |
| `Shift+H` / `Shift+L`       | Previous / next editor tab (Vim)              |
| `Ctrl+H`                    | Switch focus between editor and right sidebar |
| `Ctrl+Alt+X`                | Collapse or restore the left pane             |
| `Ctrl+Shift+G`              | Open and focus Source Control                 |
| `Shift+Alt+M`               | Open the chat model and effort picker         |

`Ctrl+H`, `Ctrl+Alt+X`, `Ctrl+Shift+G` and `Shift+Alt+M` can be changed in Settings > Shortcuts. The remaining Vim mappings are in [Editor and layout](./docs/custom/features/editor.md).

## Maintaining the Fork

- [Development and deploy](./docs/custom/development.md): dev mode, checks, commits and `pnpm custom:deploy`.
- [Upstream sync](./docs/custom/upstream-sync.md): pulling official updates, conflict policy and a ready-made agent prompt.
- [Upstream plug-in points](./docs/custom/upstream-plugin-points.md): every upstream file this fork touches.

## License

[MIT](./LICENSE), same as upstream Orca.
