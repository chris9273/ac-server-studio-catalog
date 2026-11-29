# AC Server Studio Catalog

Live mods catalog for [AC Server Studio](https://github.com/chris9273/ac-server-studio-tauri).

## Files

- `catalog.json` — Curated maps, traffic packs, and car packs fetched by AC Server Studio at runtime.
- `images/` — Preview card images referenced by `catalog.json`.
- `schema.json` — JSON Schema (Draft 2020-12) enforced on every push and PR via `.github/workflows/validate.yml`.
- `CLAUDE.md` — Guidelines for adding, updating, and removing catalog entries.

## Local Validation

```bash
npx ajv-cli validate --spec=draft2020 -c ajv-formats -s schema.json -d catalog.json
```
