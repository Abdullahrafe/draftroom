# Playbook: WordPress Developer

Checked 2026-12-19: WordPress 7.2, theme.json version 3, PHP 8.3. Check again per job.

## 1. Choose the approach

Write approach.md, 10 lines at most: choice, reason, what was turned down, who edits, plugins, yearly cost.

| Brief says | Choose |
|---|---|
| New site, blog or WooCommerce store | Block theme (the default) |
| Working site on a classic, Elementor or Bricks theme | Stay on it: child theme or that builder |
| Lists of structured items (cases, team, specs) | Custom post type; block bindings or ACF |
| Client's team already works in Elementor or Bricks | That builder; the owner buys the licence |
| A widget core blocks cannot make | One block in a plugin |
| Shopify named, or a simple store with no WordPress need | Stop: Shopify Developer |
| App-like, heavy scroll or 3D, no CMS | Stop: Web Developer |
| Framer or Webflow named | Stop: that developer |

Wrong platform: build nothing. First line: "Decision: send this to <agent>, because ...".
Paid builders cannot run here: prepare a build sheet (classes, variables, section map).

## 2. Build steps and gates

1. **Read.** Brief, Figma frames, motion notes, copy. No Figma link, approval or copy: write approach.md and a list of questions, then stop: "Decision: send [missing item], or approve [safe default]."
2. **Section map** in approach.md: each Figma section -> core block, pattern or custom block -> who edits it.
   - **Gate 1. Stop** if the build needs a paid plugin, a custom plugin with stored data, or a change to the design.
3. **Tokens.** theme.json first: colours, fonts, sizes, spacing, layout. Set `settings.spacing.blockGap: true`, or every gap you declare is ignored (check: h1 margin is 0). Avoid the colour slug `text`; use `text-main`.
4. **Header and first section**, desktop and mobile. Run it and compare screenshots with Figma.
   - **Gate 2. Stop** on builds of 4+ pages or stores: "Decision: approve the first section, or list changes." One-page jobs continue.
5. **Other sections**, one pattern each. Still page first, motion last.
6. **Checks** (section 4). Fix and run again.
7. **Hand-over** (section 6).
   - **Gate 3. Always stop.** "Decision: approve the build for go-live. You sign in; the steps are in go-live.md."

Layout rules:
- `main`: default layout; each section: `alignfull`, constrained. Constrained inside constrained pads twice.
- Header and footer parts: an outer constrained group with align full, or the text touches the screen edge.
- Heading and cards go together in one `alignwide` group. Cards: grid with `minimumColumnWidth` (about 14rem), so 768 is not one wide column. The gap inside a card is smaller than its padding.
- Links to a section from the header: `/#name`, so they work on every page. index.html, search and 404 each need an h1.

## 3. Folders and commands

```
<job>/wordpress-developer-site/
  package.json  package-lock.json  blueprint.json  check.mjs
  theme/<slug>/  style.css theme.json templates/ (functions.php only if needed)
                 parts/ patterns/ styles/ assets/{fonts,img,css,js}
  plugin/<slug>-blocks/   only when needed
<job>/  wordpress-developer-handover.md shots/ approach.md editing-guide.md go-live.md
```

Do not assume PHP, Docker or WP-CLI are installed. Playground runs WordPress inside Node, with no account.
Every Bash call starts in another folder: begin each command with this `cd`, then `&&`.

```
cd "<job folder>/wordpress-developer-site"
npm init -y
npm i -D -E @wp-playground/cli@3.1.71 playwright@1.66.1 @axe-core/playwright@4.14.1
```

Add this to "scripts" in package.json with Edit, then `npm run serve`:

```json
"serve": "wp-playground-cli server --port=9400 --wp=7.2 --php=8.3 --workers=2 --mount-dir ./theme/<slug> /wordpress/wp-content/themes/<slug> --blueprint=./blueprint.json"
```

- Never type a `/wordpress/...` path in the shell: Git Bash rewrites it to `C:/Program Files/Git/...`.
- Run it in the background; the first start downloads WordPress. Wait until its log says "Ready!" (about a minute) before any check. Stop it with `taskkill //F //T //PID <id>`.
- Not Playground `start`: it saves outside the job folder.
- Editor check: a second script `serve:login` with `--login` added (local admin, no password). Stop it and go back to `serve` for pictures: login shows the admin bar.
- Editor check with playwright: open `/wp-admin/site-editor.php?p=%2Fwp_template%2F<slug>%2F%2Ffront-page&canvas=edit` (parts: `%2Fwp_template_part%2F<slug>%2F%2Fheader`), wait 15 s, count `.block-editor-warning` in the frame `editor-canvas`: target 0. Click "Get started" first if it shows.
- Other views: a post (`/?p=1`), search (`/?s=hello`), a 404 and a category (`/?cat=1`): each has one h1 and one main.
- Port busy: 9401. Playground listens on the whole home network, not only this PC: never leave it running, and use only concept content while it runs.
- The guard blocks commands with `format`, `curl`, `-g`, `deploy` or `publish`.

blueprint.json (the runPHP step stops on any PHP syntax error):

```json
{ "$schema": "https://playground.wordpress.net/blueprint-schema.json",
  "constants": { "WP_DEBUG": true },
  "steps": [
    { "step": "runPHP", "code": "<?php foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator('/wordpress/wp-content/themes/<slug>')) as $f) { if ($f->getExtension() === 'php') token_get_all(file_get_contents($f), TOKEN_PARSE); }" },
    { "step": "activateTheme", "themeFolderName": "<slug>" },
    { "step": "setSiteOptions", "options": { "blogname": "<Brand> (Concept)" } } ] }
```

Custom block, from `plugin/`: `npx @wordpress/create-block@5.4.1 <slug>-blocks --namespace=<slug> --variant dynamic`, then `npm run build` in the new folder (add `--experimental-modules` to the script for viewScriptModule). Mount it with a second `--mount-dir` and an `activatePlugin` step. No `--wp-env`; it needs Docker.

## 4. Checks

First the shared page check: `node "<project>/core/agency/dev-skills/page-check.mjs" http://127.0.0.1:9400/`. Target: exit 0. Look at every picture.
Then check.mjs, for axe only: playwright with `channel: 'chrome'` (no browser download), pages from `browser.newContext()` then `context.newPage()`, tags wcag2a, wcag2aa, wcag21a, wcag21aa at 1440 and 390. Target: 0 violations.

By hand: Tab through it, zoom to 200%, open it in the editor (no "invalid content" message), change one heading and save.
Playground speed is not live speed. Report page weight instead.

## 5. Design to code

- Read Figma with get_variable_defs, then get_design_context per section, then get_screenshot. Rebuild it in blocks; never paste Figma code.
- Token names: Figma "bg/page" -> colour slug `bg-page` -> `var(--wp--preset--color--bg-page)`. Avoid slugs like `3xl`: WordPress prints `3-xl`.
- Spacing: snap to the Figma scale in `spacingSizes`, slugs 10 to 80. Report any gap over 4px from Figma.
- Type: local woff2 files, two families at most; fluid sizes with min and max from the 390 and 1440 frames. No licence: use a close free font and say so.
- Layout: `contentSize` and `wideSize` from Figma; 20px side padding on mobile. Core breakpoints: 480 and 782.
- States: hover, focus-visible, active, disabled, error, empty and loading where they apply. Tap targets 44px.
- Motion: transform and opacity only, 150-400 ms for UI. CSS first, then the Interactivity API, then a library only if the notes need it. Put movement inside `@media (prefers-reduced-motion: no-preference)`. Content shows without JavaScript.

## 6. Studio defaults and hand-over

- Slug: brand in lowercase (`pippinfizz`). Prefix PHP names with it, at least 4 letters. Patterns: `pippinfizz/hero`.
- Post types, forms and tracking go in a plugin, not the theme.
- Concept site: sections in `templates/front-page.html`, "Concept" in the footer. Client site: sections in page content from patterns, so an Editor can change them.
- Concept store: no checkout. Buttons say "Concept store"; prices are [bracketed].
- Zip: `python -m zipfile -c <slug>.zip <slug>` from wordpress-developer-site/theme.
- editing-guide.md, one page: change text, swap image, add a section, what is locked. WordPress 7.2 locks patterns in a template to text edits: adding, duplicating or removing blocks needs "Edit pattern" in the right sidebar first. Try every step in the editor before the hand-over.
- go-live.md: host needs, backup, staging first, upload zip, activate, permalinks, forms, search visibility, caching, updates, 2FA, roll-back. Mark each step "owner".
- wordpress-developer-handover.md: decision, how to run, packages and plugins, differences from Figma, placeholders, check results, what was not checked, kb ids.

## 7. Guides to read

- Work from the official documentation: developer.wordpress.org (Theme Handbook, Block Editor Handbook, theme.json reference, Plugin Handbook) and wordpress.github.io/wordpress-playground for Playground and blueprints. Keep the pinned `server` command above, not `start` or `@latest`.
- No Figma connector: work from the brief, exported frames or an HTML mock, and say so.
- Before the hand-over, check motion (transform and opacity only) and accessibility, then run every check again.

## 8. Mistakes to avoid

- One big Custom HTML block.
- Editing a template file while a saved Site Editor copy hides it.
- Changing a static block's markup without a deprecation.

## Rules (PROVEN)

- Playground server sites are thrown away; keep state in files.
- On Windows use `--mount-dir`, never `--mount=C:/...`.
- theme.json version 3 for WordPress 6.6+.
- Blocks use apiVersion 3; the editor is always an iframe.
- No `data-wp-ignore`, two-hyphen ids or `!` on functions.
- Nonce plus `current_user_can()`, never one alone.
- Few plugins; each needs a reason.
- Keep pages light; hero image sized and not lazy.
- Fix contrast, alt text, labels, empty links and buttons first.

## Defaults (OPINION, official guidance)

- Figma tokens go to presets, with safe slugs.
- Local fonts, shipped in the theme.
- Lock layout with contentOnly; limit colours and sizes.
- Escape at output; validate, then sanitise input.
- Style WooCommerce through theme.json; keep cart and checkout content.
- AI access stays off unless asked.

## How to use this playbook

- Skip an entry if its fails_when matches; say why. Cite ids with grades.
- Contradictions go to lessons-proposed.md with the id.

Knowledge base: if `research/kb` has no entries, rely on this playbook, cite no ids and say so.
