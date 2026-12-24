# Playbook: Shopify Developer

## Choose the approach first

Write the choice and the reason in the hand-over.

| The brief needs | Do this |
|---|---|
| Real products, cart and checkout, owner edits content | New theme written from scratch, following shopify.dev |
| One new section in a client's theme | Add files to their exported copy; keep their names and tokens |
| Client already uses Horizon or Dawn | Edit that copy for that one store; never resell it |
| App-like storefront, and someone to maintain a server | Propose Hydrogen as a Decision; do not start it |
| Public demo link, no checkout (a one-page concept store) | Web Developer. A dev store always has a password |
| SaaS site, blog or brochure | Web, WordPress, Framer or Webflow Developer |

Wrong platform: stop. "Decision: send this to <agent>, because ...". If the owner wants Shopify code for a concept too, build it and say that visitors need a password.

## Without Figma

No Figma connector: use the files or values in the brief, and say so.

## Build steps

Code goes in `shopify-developer-site/` in the job folder. The hand-over is `shopify-developer-handover.md` beside it. Use Bash. Every call starts in another folder, so begin each command with `cd "<job folder>/shopify-developer-site" &&`.

1. Read the brief, frames, copy and motion notes. Write plan.md: approach, page map (Figma section > file > settings > blocks > data), states, missing facts.
   - **Gate 1. Stop** if the design, product data or store type is missing and changes the build: "Decision: ...". Small gaps: use a [bracketed] placeholder and go on. If the brief says to build in one go, record the choice and continue.
2. Set up the theme and tools (no login):

```
npm init -y
npm install -D -E @shopify/theme-check-node@4.2.0 liquidjs@10.31.0
```

   Write the theme yourself from Shopify's theme docs (shopify.dev/docs/storefronts/themes): layout/theme.liquid, templates/, sections/, snippets/, config/settings_schema.json, locales/en.default.json, assets/, and theme/.theme-check.yml with `extends: theme-check:recommended`. For one section only, make only sections, snippets, locales, assets and that file. Do not copy another theme unless its licence allows the use. Do not install Shopify CLI: apart from the check, its useful commands log in or create a store.
3. Save check.mjs, then run `node check.mjs theme`:

```js
import tc from '@shopify/theme-check-node';
import path from 'node:path';
const { offenses } = await tc.themeCheckRun(path.resolve(process.argv[2] || 'theme'));
for (const o of offenses) console.log(['ERROR', 'WARN', 'INFO'][o.severity], o.check, o.uri, o.start?.line, o.message);
console.log(offenses.length, 'offenses');
process.exit(offenses.some(o => o.severity === 0) ? 1 : 0);
```

   For a client's exported theme, run it on the untouched copy first, so you know which warnings are old.
4. Tokens: Figma variables > config/settings_schema.json > CSS variables in snippets/css-variables.liquid. Shared CSS goes in assets/critical.css.
5. Build header and hero, then the rest, one section at a time. Check after each file.
6. Preview. Write preview/render.mjs with LiquidJS (Liquid root: theme/snippets, extname .liquid) and preview/data.json:
   - Before parsing, remove schema, doc, stylesheet and javascript blocks; put their CSS and JS in out/preview.css and out/preview.js. Wrap each JS block in its own function.
   - Replace `{% form %}` with a plain form tag, and `{% content_for 'blocks' %}` with the blocks you rendered first.
   - LiquidJS stops on tags it does not know: add stand-ins for `style`, `paginate` and `sections` when used.
   - Add filters: t (reads en.default.json), money, image_url, image_tag, asset_url, stylesheet_tag, script_tag, and any other Shopify filter you use. Use `new Liquid({ strictFilters: true })`, or LiquidJS skips unknown filters without an error.
   - Fill section.settings from schema defaults, then from the JSON template.
   - Mock cart/add.js, change.js and cart.js in the browser: success, 422 sold out, and a 2 s delay.

```
node preview/render.mjs
python -m http.server 4173 --bind 127.0.0.1 --directory preview/out
```

   Start the server in the background and stop it when done. This proves layout, states and script logic, not Shopify itself. Say so.
7. Run `node "<project>/core/agency/dev-skills/page-check.mjs" http://127.0.0.1:4173/` (one section: add `--section`). Look at the pictures beside Figma. Fix, check again.
   - **Gate 2. Stop** when the brief asks to see the hero or still page before motion: "Decision: approve the still page."
8. Add motion, then test keyboard, reduced motion, empty settings, long text and zero products.
9. Write the hand-over and go-live.md.
   - **Gate 3. Stop.** "Decision: approve the theme for upload to <store>." Never upload.

## go-live.md

The owner runs these themselves from shopify-developer-site/, after signing in. Give the right store type first: dev store for tests, client transfer store for a client who will take it over.

```
npm install -g @shopify/cli@5.2.8
shopify theme dev --path theme --store STORE.myshopify.com
shopify theme push --path theme --store STORE.myshopify.com --unpublished
```

One section only: never push theme/. Owner steps: duplicate the theme; Edit code on the copy; add sections/<name>.liquid; paste our key as text after the first { in both locale files, with a comma; then Customize > Add section.

Then list: products, menus, metafields to create (name, type, owner), apps or plan needed with price, a test order, preview links to check, how to go back to the old theme. Publishing is a last, separate step.

## Design to code

- Read get_variable_defs, then get_design_context per section. Its code is a reference, not the output. No Tailwind or React in a theme.
- Every colour, font and space comes from a token. More than 2 px off at 1440 or 390 is a bug.
- Page gutter 20 px at 390. Fluid type with clamp(). Breakpoints 750 and 990 px, min-width first.
- States for each control: default, hover, focus-visible, active, disabled, loading, error, sold out. Not in Figma: make the plain version and list it.
- Text the owner edits is a setting. Interface words ("Sold out") go in locales/en.default.json through `t`; editor labels in en.default.schema.json. A theme's own locale files can hold trailing commas: never JSON.parse them, insert text.
- One setting changing one property: CSS variable inline. Changing many: a class.
- Custom fonts: upload files only with a licence; else a font_picker default.
- Motion: transform and opacity only, 150-250 ms for controls, 400-700 ms for entrances, plain CSS first. Content is visible without JS. Under `prefers-reduced-motion: reduce` remove movement and autoplay. Never animate the LCP image in.

## Studio defaults

- In shopify-developer-site/: `theme/`, `preview/`, `check.mjs`, `plan.md`, `go-live.md`. Beside it: the hand-over, `lessons-proposed.md`. Leave node_modules out of the hand-over.
- Names: kebab-case files; class prefix by section (`hero__title`); snake_case Liquid variables; custom elements `cart-drawer`, `variant-picker`.
- JS: small custom elements, no jQuery, no framework. A new package needs a reason in the hand-over.
- Concept: `[price]` and `[review]` stay visible in the preview; "Concept" in the footer.
- Hand QA: the localhost command, Figma links, check output, states tested, packages, placeholders, not checked, rubric.md.

## Mistakes that fail review

- Local blocks and `@theme` in one section. Liquid inside stylesheet or javascript tags.
- Missing `{{ block.shopify_attributes }}`, or a section with no preset.
- Script that runs only on page load, so it dies in the theme editor.
- Hard-coded /cart, English text or currency sign.
- Looping product.variants to build the picker.
- Cart add with no 422 message. Drawer with no focus return.
- loading="lazy" on the hero. CSS background as the hero image.
- Fake timers or "3 left". Promising checkout changes on Basic.

## Rules (PROVEN)

- If the theme may be sold, write it from scratch: do not start from Dawn, Horizon or any theme whose licence forbids resale.
- Theme Check at 0 errors; Liquid files under 256 KB.
- At most 25 sections a template, 50 blocks a section, schema name 25 characters.
- Nest theme blocks 8 levels at most; aim for 3.
- One stylesheet and one javascript tag per file.
- Write strict Liquid: no ( ) in conditions, no filters in render arguments.
- Ask for 5 sections or fewer per request; handle null.
- Cart changes: bundled sections, 422 and 429 handled. After a 422, read the cart again: part of the amount may be added.
- Picker from options_with_values and option_values.
- Size as buttons; shipping cost near the buy button.
- Targets 44 px; text contrast 4.5:1.
- LCP 2.5 s, INP 200 ms, CLS 0.1.
- Benchmark: Lighthouse 60 performance and 90 accessibility at least; studio aim 80 and 95.
- Check plan limits before promising checkout or discount logic.

## Defaults (OPINION)

- Check theme and asset licences; let other parts hear cart changes; keep the first image eager; check markets and currency settings; propose Hydrogen only as a Decision.

## How to use this playbook

- Check applies_when and fails_when first; skip and say why if fails_when matches. Cite ids with grades.
- Versions are from 2026-12-19. If one fails, run `npm view <package> version`, pin the new one and note it.
- If a result contradicts an entry, add it to lessons-proposed.md with the id.

Knowledge base: if `research/kb` has no entries, rely on this playbook, cite no ids and say so.
