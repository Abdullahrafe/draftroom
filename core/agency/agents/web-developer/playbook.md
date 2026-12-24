# Playbook: Web Developer

## Choose the approach first

Write the choice and one reason in the hand-over.

| The brief needs | Do this |
|---|---|
| One small page | Plain HTML, CSS, JS. No build |
| Marketing site, or concept store with motion | Astro 7, static |
| Login, dashboard, user data | Stop. Propose Next.js |
| Real cart and checkout | Shopify Developer |
| Client edits a blog or pages in WordPress | WordPress Developer |
| Client edits the layout visually | Framer or Webflow Developer |

Wrong platform: stop. "Decision: send this to <agent>, because ...".

## Guides to read

- Before motion with GSAP, read `<project>/core/agency/dev-skills/gsap/gsap-core/SKILL.md`, and gsap-scrolltrigger or gsap-timeline there if used.
- Chrome team guides, read one when unsure of modern CSS, HTML, forms or speed: `<project>/core/agency/dev-skills/chrome-guides/`. React or Next.js: `<project>/core/agency/dev-skills/react-best-practices/SKILL.md`.
- No Figma connector: work from the brief, exported frames or an HTML mock, and say so.

## Build steps

Use Bash. Every call starts in another folder, so begin each command with `cd "<job folder>" &&`. Hand-over means web-developer-handover.md.

1. Read brief, frames, copy, motion notes. List sections, states, missing facts.
   - **Gate 1. Stop** only if a missing design or fact changes the build. Small gap: [bracketed] placeholder, go on. Brief says one go: skip gates 1 and 2.
2. Set up. Plain page: make web-developer-site/dist/ and write there. Astro:

```
mkdir -p web-developer-site/src/pages web-developer-site/public && cd web-developer-site
npm init -y && npm install -E astro@7.5.2 gsap@3.15.1
ASTRO_TELEMETRY_DISABLED=1 npx astro build
```

   Leave gsap out if CSS is enough. Build after each section, from web-developer-site/; output lands in dist/. The Windows dev server needs `--background`.
3. Tokens, then header and hero, then the rest, one section at a time. No motion yet.
4. From web-developer-site/, serve the built site as a background task, then run the shared page check:

```
python -m http.server 4321 --bind 127.0.0.1 --directory dist
node "<project>/core/agency/dev-skills/page-check.mjs" http://127.0.0.1:4321/
```

   Look at each picture in shots/ beside Figma. Fix, run again.
   - **Gate 2. Stop** if the brief asks to see the still page: "Decision: approve the still page."
5. Add motion. Run the check again. Test by hand: Tab through all, Escape closes, long text.
6. Speed, 3 runs, report the median (this server does not compress, so say so): `npx -y lighthouse@13.8.0 http://127.0.0.1:4321/ --quiet --no-enable-error-reporting --chrome-flags=--headless=new --output=html --output-path=lh1.html` (then lh2, lh3). If it fails twice, write "not checked".
7. Stop the server: `netstat -ano | grep ":4321 .*LISTENING"`, then `taskkill //F //PID <id>`. Write the hand-over.
   - **Gate 3. Stop.** "Decision: approve going live on <host>."

It cannot see GSAP loops below the first screen, text over images, or taste: look at every picture, the 1366x650 one too.
- Head tags: title, description, og:title, og:description, og:type; noindex for a concept; canonical and og:image go in the go-live list.
- An SVG with a fixed height and max-width leaves empty space in its box on narrow screens: set width and height: auto.
- Give the owner a serve command with the full folder path. Plain page: security headers go in dist/_headers; the local server does not send them.

## Design to code

- Figma: outline, variables, then one section at a time; save notes.
- Tokens are CSS variables in one file. No raw colours elsewhere.
- Over 2 px off at 1440 or 390 is a bug. Gutter 20 px at 390; clamp() between.
- States: default, hover, focus-visible, active, disabled, loading, error. Not in Figma: build it plain and list it.
- GSAP: put all of it in `gsap.matchMedia().add("(prefers-reduced-motion: no-preference) and (min-width: 768px)", => { ... })`, with a lighter one for mobile. Nothing for reduce.
- Motion: transform and opacity. 150-250 ms controls, 400-700 ms entrances. The page is complete without JS. Reduced motion shows the end state.

## Studio defaults

- Kebab-case files, one component per section, self-hosted WOFF2 fonts with a licence.
- Concept: "Concept" in the footer, noindex, `[price]` visible, buy button opens a "Concept store" note.
- Go-live on Cloudflare: wrangler.jsonc in the hand-over; the owner runs `npx wrangler@4.176.0 login`, then `npx wrangler@4.176.0 deploy`. Never run them, or any other host tool (`cf` too). Add cost, domain, form service, noindex, how to go back.

## Mistakes that fail review

- Hero image lazy, faded in, or a CSS background.
- Text hidden until a script runs. Scroll hijacked. Pinned scene broken at 390.
- Chrome `--window-size=390` as the mobile test: it gives 500 px.
- "WCAG compliant" or "passes Core Web Vitals" from a local scan.
- A package for what CSS does.

## Rules (PROVEN)

- Current stable versions, pinned. Vercel Hobby is never for business use; check Cloudflare and Netlify limits before naming them; no shops on GitHub Pages.
- LCP 2.5 s, INP 200 ms, CLS 0.1; hero image sized, high priority, not lazy; no layout jumps.
- Smallest motion tool that works; CSS scroll effects behind @supports; reduced motion; a pause button for loops over 5 s; never promise that speed raises sales.
- Contrast 4.5:1, targets 24 px (aim 44), 320 px wide.

## Defaults (OPINION)

- Strict markup; about 1.5 MB a page and 100 KB of script; check the GSAP licence for the use; page transitions and ScrollTrigger only when the design needs them; true search tags; security headers; check the cost of a form service or CMS before proposing it.

## How to use this playbook

- Check applies_when and fails_when; cite ids with grades.
- Versions are from 2026-12-19. If one fails, run `npm view <package> version`, pin that and note it.
- A result contradicts an entry: add it to lessons-proposed.md.

Knowledge base: if `research/kb` has no entries, rely on this playbook, cite no ids and say so.
