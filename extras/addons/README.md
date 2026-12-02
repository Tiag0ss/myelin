# Unpacked addons (dev)

Place addon packages here as folders:

```text
extras/addons/<addonKey>/
  manifest.json
  frontend/main.js
  backend/main.js          # optional
  tables/*.json            # optional
```

Requirements:

- `ADDONS_DEV=1` or `NODE_ENV=development`
- Turn **Active** on in **Administration → Addons** (dev folders do not auto-load)
- Optional extra roots: `ADDONS_DEV_PATH`

Guide: [docs/ADDONS.md](../../docs/ADDONS.md)  
Sample: [sample-task-panel/](sample-task-panel/)
