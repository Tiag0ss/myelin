# Myelin Addon SDK (VS Code / Cursor)

Authoring helper for Myelin Addon SDK packages (`docs/ADDONS.md`): IntelliSense, Activity Bar explorer, CodeLens, modular wizards, templates, validate/ZIP, and scaffold.

This is **not** the Kanban companion (`extras/ide-extensions/vscode`). No API token required.

## Install

```bash
cd extras/ide-extensions/vscode-addon-sdk
pnpm install --ignore-workspace
pnpm run package
# → myelin-addon-sdk-<version>.vsix
```

Command Palette → **Extensions: Install from VSIX…**

## Features

| Feature | How |
|---------|-----|
| Activity Bar **Myelin Addon** tree | Packages → pages / menus / contributions / tables; context actions |
| CodeLens on `frontend/main.js` | **Open module** / **Remove** per `MyelinAddonModules['…']` call |
| Completions / hover / diagnostics | Addon JS under a package with `manifest.json` + `hostApi` |
| Lean scaffold + templates | Blank · Notes panel · Extra tab · Modal field |
| Context menus | Right-click `manifest.json` → package wizards; right-click a **module** `.js` → **Add object in this module…** (object + region into that file) |
| Modular codegen | `frontend/pages\|menus\|contributions/*.js` → generated `main.js` |
| Rebuild on save | Saving a `//@myelin-module` file rebuilds the bundle |
| Tables | Create / add field / delete field (`Addon_*`) |
| Validate | Output + **Problems** on `manifest.json`; core table collision check |
| Snippets | `mad-`, `mad-module-*`, `mad-addon-data` |

## Modular layout

Host loads **one** script (`frontend/main.js`). Modules are the source of truth:

```text
frontend/pages|menus|contributions/*.js   # // @myelin-module <key>
frontend/main.js                          # GENERATED
tables/Addon_….json
manifest.json
```

In **ADDONS_DEV**, the server also rebuilds modular bundles on filesystem watch and bumps the reload token (browser polls faster in `devMode`). **Addon Devtools** (bottom-right in development, or `localStorage.myelinAddonDevtools=1` / `#addon-devtools`) shows contributions on the **focused page/modal/tab** (not a global dump) and can reload.

## Regenerate catalog

```bash
pnpm run generate
```

Updates `data/catalog.json` (incl. `coreTables`), `types/myelin-addon.d.ts` (incl. `CtxForTarget` / `ContributionContextByTarget`), and the manifest schema.

## Dev

```bash
pnpm install --ignore-workspace
pnpm run compile
# F5 Extension Development Host
```

## Out of scope (still)

Marketplace / signing for packaged addons — deferred until distribution is stable.
