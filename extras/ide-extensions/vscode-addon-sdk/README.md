# Myelin Addon SDK (VS Code / Cursor)

Authoring helper for Myelin Addon SDK packages (`docs/ADDONS.md` in the Myelin repo): IntelliSense, completions, `manifest.json` schema, snippets, and scaffold.

This is **not** the Kanban companion (`extras/ide-extensions/vscode`). No API token required.

## Install

```bash
cd extras/ide-extensions/vscode-addon-sdk
pnpm install --ignore-workspace
pnpm run package
# → myelin-addon-sdk-<version>.vsix
```

Command Palette → **Extensions: Install from VSIX…** → pick the `.vsix`.

Works in **VS Code** and **Cursor**.

## Features

| Feature | How |
|---------|-----|
| Completions for `target` / `region` / `type` / `.on('…')` | Open `frontend/main.js` under an addon package (`manifest.json` with `hostApi`) |
| Hover tooltips | Hover property names (`target`, `region`, `type`, …), values, and `MyelinAddon.*` members |
| Diagnostics | Squiggles for unknown `target` / `region` / `type`, missing `contribute` fields, bad menu `href`, odd event names |
| `MyelinAddon` typings | **Myelin Addon: Inject typings into workspace** (or scaffold copies `myelin-addon.d.ts`) |
| `manifest.json` validation | Schema for `extras/addons/*/manifest.json` (and common install paths) |
| Snippets | Prefix `mad-` — register, contribute, page, menu, save lifecycle, toast |
| Scaffold | **Myelin Addon: Scaffold package** → creates `extras/addons/<id>/` |
| Docs | **Myelin Addon: Open SDK docs** → opens `docs/ADDONS.md` when present |

## Regenerate catalog

After changing `lib/addons/constants.ts` or save entities in the Myelin repo:

```bash
pnpm run generate
```

Updates `data/catalog.json`, `types/myelin-addon.d.ts`, and `schemas/addon-manifest.schema.json`.

## Dev

```bash
pnpm install --ignore-workspace
pnpm run compile
# F5 from this folder (Extension Development Host)
```
