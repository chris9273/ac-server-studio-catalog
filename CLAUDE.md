# AC Server Studio Catalog — Agent Guide

This repository is the live mods catalog for **AC Server Studio**. Every installed copy of the app fetches `catalog.json` from `main` at startup and when opening the Mods & Downloads page.

> **Never commit broken JSON or unverified download links.** The GitHub Action in `.github/workflows/validate.yml` validates `catalog.json` against `schema.json` on every push.

## Adding a Mod

1. **Read the mod's official page** (OverTake.gg, GitHub, official site).
2. **Choose a slug `id`**: lowercase letters, digits, and hyphens only (`^[a-z0-9][a-z0-9-]{1,63}$`).
   - Maps: `map-<slug>` (e.g., `map-fdr`)
   - Traffic packs: `<slug>-traffic-pack`
   - Car packs: `<slug>-car-pack`
3. **Download a card screenshot into `images/<id>.jpg`** (or `.png` / `.webp`):
   - Prefer the mod author's own preview screenshot (landscape 16:9, ~800–1280px wide, < 300 KB).
   - Credit the author in the `author` field.
4. **Add the entry to `catalog.json`**:
   - `summary`: One crisp sentence (10–180 chars) describing what the mod is and why players want it. Plain English, no hype or emojis.
   - `description`: 2–3 sentences covering key highlights (length, road type, AI traffic compatibility, FPS/LOD notes).
   - `siteUrl` / `siteLabel`: Official mod page URL (must be `https://`) and short display name (e.g., `OverTake.gg`).
   - `directDownloadUrl` *(optional)*: Only include if the author publishes a direct archive download URL from an allowlisted host in the AC Server Studio backend (`files.shutokorevivalproject.com`, `drive.usercontent.google.com`, `github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`). Never re-upload a mod without the author's permission.
   - `cmDownloadUrl` *(optional)*: URL written into AssettoServer's `cfg/cm_content/content.json` so Content Manager can prompt joining players to download missing content. Direct file links work best.
   - `cmVersionSource`: `"ui_json"` (default — reads `version` from the installed mod's `ui_car.json` / `ui_track.json`), `"fixed"` (uses `cmVersion`), or `"none"`.
   - `installNotes`: 2–3 concise bullet points telling the user how to install and configure the mod.
   - `tags`: 2–4 short labels (no emojis).
   - `installRules`: Plain-data matching rules (all case-insensitive):
     - Cars: `carPrefixes`, `carIds`, `carSubstrings`
     - Tracks: `trackPrefixes`, `trackIds`, `trackSubstrings`
     - At least one rule is required.
5. **Update `updatedAt`** to today's date (`YYYY-MM-DD`).
6. **Validate** before committing (ensure valid JSON, unique `id`, `images/<id>.*` exists, and `schema.json` passes).

## Updating or Removing a Mod

- **Update**: Edit the entry in `catalog.json` and bump `updatedAt`. Keep the `id` stable so existing references don't break.
- **Remove**: Delete the entry from `catalog.json` and remove its unused file from `images/`. Bump `updatedAt`.

## Rules

- Do not add `assettoserver-win64` here — AssettoServer stays built into the app.
- Never store tokens, secrets, or machine-specific paths in this repo.
- Keep commits clean with no attribution lines.
