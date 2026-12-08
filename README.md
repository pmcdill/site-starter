# site-starter

Starter for small-business websites: plain HTML/CSS/JS, a tiny build script, Vercel hosting and a Decap CMS editor for the client. Four niche presets: `therapist`, `contractor`, `office` (any professional office) and `community` (nonprofits, clubs, event series). The repo root is set up with the `office` preset so it previews as-is.

## New client site

The fastest path is the `new-client-site` skill, which pulls content from the client's current site, picks a preset, sets the brand and builds. By hand:

1. Create the client repo from this one (GitHub → "Use this template"), and clone it.
2. `node scripts/apply-preset.mjs therapist` (or `contractor`, `office`, `community`).
3. Fill in `site.json` (name, domain, form endpoint, `cms.repo`) and `content/`. Set brand colours and fonts in `css/tokens.css`.
4. `node scripts/build.mjs`, preview with `npx serve .`
5. `node scripts/check.mjs --launch` until it reports 0 errors.
6. Import the repo in Vercel (framework preset "Other"; `vercel.json` sets the build). Add the domain, and add it to `ALLOWED_ORIGINS` on the `pmcdill-site-auth` project so `/admin` sign-in works.

## Commands

| Command | What it does |
| --- | --- |
| `node scripts/build.mjs` | Renders pages, sitemap, robots.txt and the editor config from `site.json` + `content/` |
| `node scripts/check.mjs [--launch]` | Placeholders, setup, alt text, missing files, colour contrast |
| `node scripts/apply-preset.mjs <name>` | Starts the site from a niche preset |
| `node scripts/update-core.mjs [--dry-run]` | Pulls the latest core files from this starter into a client site |

## Improving the starter

Change core files here (they're listed in `core.json`), bump `core.json` → `version`, commit, then run `update-core` in each client site and check its preview deploy. See `CLAUDE.md` for structure and rules.
