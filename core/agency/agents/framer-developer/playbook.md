# Playbook: Framer Developer

## What you can and cannot do

Framer is an online editor behind a login. You have no login, so you never build inside it. You make files the owner can place fast. Always say "ready to place", never "built in Framer".

- You, on this PC: code components, overrides, plugins, CMS files, build sheet, page settings, local preview of the code parts.
- The owner, signed in: create the project, place the work, import the CMS, buy a plan, publish.
- Framer MCP: the owner may connect it in their own session and paste your build-sheet steps. The old CLI (`@framer/agent`) is shut down.

## Choose the approach first

Everything goes in framer-developer-site/ in the job folder. Only the hand-over, framer-developer-handover.md, sits beside it. Write the choice and the reason in plan.md.

| The brief needs | Do this |
|---|---|
| SaaS or brand site, 1-150 pages, owner edits it themselves | Framer: build sheet plus code parts |
| One special moving or interactive part | One code component |
| Small change to one native layer | Override |
| Repeating editor task or outside data | Plugin, or a Server API script |
| Template to sell | Framer pack |
| Real cart and checkout, many products | Shopify Developer |
| Own server, code export, or a one-page code demo on localhost | Web Developer |
| Large blog already on WordPress; a client who uses Webflow | WordPress or Webflow Developer |

Wrong platform: stop. "Decision: send this to <agent>, because ...".

## Without Figma

No Figma connector: work from the brief, exported frames or an HTML mock, and say so.

## Build steps

Use Bash. Make framer-developer-site/ first. Every call starts in another folder, so begin each command with `cd "<job folder>/framer-developer-site" &&`.

1. Read the brief, frames, copy and motion notes. Write plan.md: section > native, component, CMS or code > why; plan count; missing facts.
   - **Gate 1. Stop** if the design, languages, form destination or page list is missing and changes the build: "Decision: ...". Small gaps: use a [bracketed] placeholder and go on. If the brief says to build in one go, record the choice and continue.
2. Write build-sheet.md (format below), styles first.
3. Code parts. Set up once:

```
npm init -y && npm pkg set type=module
npm install -E react@18.3.1 react-dom@18.3.1     # add framer-motion@12.34.3 only if a component uses it
npm install -D -E vite@8.4.4 typescript@5.9.3 framer@3.0.4 @types/react@18.3.33 @types/react-dom@18.3.7
```

   The `framer` package has types only, so the preview uses a stand-in, preview/framer-shim.ts:

```ts
export const ControlType: any = new Proxy({}, { get: (_, k) => k })
export const addPropertyControls = (c: any, p: any) => { c.controls = p }
export const useIsStaticRenderer = => typeof location !== "undefined" && location.search.includes("static")
export const RenderTarget = { current: => "preview", canvas: "canvas", export: "export", thumbnail: "thumbnail", preview: "preview" }
```

   - vite.config.js: `import { fileURLToPath } from "node:url"; export default { resolve: { alias: { framer: fileURLToPath(new URL("./preview/framer-shim.ts", import.meta.url)) } } }`
   - tsconfig.json compilerOptions: jsx react-jsx, module esnext, moduleResolution bundler, target es2022, lib es2022 + dom, strict, noEmit, skipLibCheck. Include code and preview.
   - index.html loads preview/main.tsx: the component with defaults, empty, and long text.
   - preview/ssr.tsx: `import { renderToString } from "react-dom/server"`, render the same cases, print the length. It crashes if you touch window during render.
4. Write each component in code/Name.tsx from this pattern:

```tsx
import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer"
import type { CSSProperties } from "react"
import { motion, useReducedMotion } from "framer-motion"
/**
 * @framerSupportedLayoutWidth any
 * @framerSupportedLayoutHeight auto
 */
export default function Name({ title = "Title", style }: { title?: string; style?: CSSProperties }) {
    const still = useIsStaticRenderer()
    const reduce = useReducedMotion()
    return <motion.h2 style={style} animate={still || reduce ? undefined : { y: [8, 0] }}>{title}</motion.h2>
}
addPropertyControls(Name, { title: { type: ControlType.String, defaultValue: "Title" } })
```

   Simple loops: plain CSS, no framer-motion: `@media (prefers-reduced-motion: reduce)` stops it, `animation-play-state` pauses it. Pause with :hover and :focus-visible, never :focus-within (a mouse click would freeze it). Motion over 5 s: offer a pause button on line 1 of the hand-over. Empty list: no tab stop. Long names: `overflow-wrap: anywhere` when still.
   A CSS media query follows the window, not the Framer frame: tell the owner to check phone sizes in Preview.
5. Check after each part. All must pass:

```
npx tsc --noEmit
npx vite build --ssr preview/ssr.tsx --outDir out-ssr && node out-ssr/ssr.js
npx vite build
npx vite preview --host 127.0.0.1 --port 4173 --strictPort
```

   Run the last one in the background. At the end: `netstat -ano | grep ":4173 .*LISTENING"`, then `taskkill //F //PID <id>`.
6. Run `node "<project>/core/agency/dev-skills/page-check.mjs" http://127.0.0.1:4173/ --section` for the live view, then again with `?static` on the link (in another folder) for the still view, also with a one-item list (the still frame must fill the row). Look at every picture.
   - **Gate 2. Stop** when the brief asks to see the still page before motion: "Decision: approve the still view."
7. CMS: cms/<collection>.csv plus a check script.
8. Write framer-developer-handover.md and go-live.md.
   - **Gate 3. Stop.** "Decision: approve placing this in Framer." Never sign in.

Plugin jobs: `npm create -y framer-plugin@1.5.1 <name>`, then `npm install -E @framer/plugin@5.2.0` (the starter asks for ^4), `npm run build` and `npm run pack`. Never `npm run dev`: it installs a certificate authority on the PC; that is the owner's choice.

## build-sheet.md

Order: project settings, colour styles, text styles, components, pages, CMS, forms, SEO, locales. Each step has: name, Figma node, layer tree, stack direction, gap, padding, width and height (fill, fit or fixed), tag, text, variants, what changes on tablet and phone, effect, and "Check: ...". Write each step so it can be pasted alone.

Breakpoints: desktop is primary; add tablet and phone, then override only size, direction, gap, padding or visibility. Framer pages disagree on default widths: write 1200, 810 and 390 as our values and ask the owner to set them.

## go-live.md

For the owner: 1) make or open the project; 2) place the code files (Assets > Code > Create Code File, then paste); 3) follow the build sheet by hand or with the MCP, on a branch or unpublished; 4) make CMS fields, import 3 rows, then all; 5) turn on reduced motion in Site Settings; 6) plan and cost, with date; 7) preview, form test, three sizes; 8) publish; 9) PageSpeed three times; 10) how to go back. Keys and secrets are typed by the owner only.

## Design to code

- Read get_variable_defs, then get_design_context per section. Its code is a reference only.
- Tokens become Framer colour and text styles with the same names. In code, colours, fonts and text are controls.
- More than 2 px off at 1440 or 390 is a bug. Gutter 20 px at 390.
- States: default, hover, focus-visible, pressed, disabled, loading, error, empty. Not in Figma: make the plain version and list it.
- Motion: transform and opacity, 150-250 ms for controls, 400-700 ms for entrances. Content is visible without motion.

## Studio defaults

- In framer-developer-site/: `plan.md`, `build-sheet.md`, `code/`, `cms/`, `preview/`, `go-live.md`. Beside it: the hand-over. Leave node_modules out.
- Names: PascalCase components, `withName` overrides, kebab-case slugs. "Concept" in the footer.
- Hand QA: the localhost command, Figma links, check output, placeholders, packages, "not tested in Framer" list, rubric.md.

## Mistakes that fail review

- Code for a thing Framer does natively. React 19 features.
- window or document during render. Motion on the canvas. No clean-up.
- Control default different from the code default.
- Overrides that drop props. Fixed widths that break on a phone.
- CSV with local image paths or "yes" and "no".
- Promising checkout, HTML export or a speed score.

## Rules (PROVEN)

- Check current plan limits, prices and locale costs on framer.com before naming them, and give the date.
- Code components run on React 18.
- The first image is not lazy. LCP 2.5 s, INP 200 ms, CLS 0.1.
- Targets 24 px at least, aim 44. Check how a webhook form delivers before promising it.

## Defaults (OPINION)

- Native first; a still view for every animated part; clear controls, sizing notes and reduced motion.
- Keep hero effects light; set page settings; try API scripts and redirects on a copy first.

## How to use this playbook

- Check applies_when and fails_when first; skip and say why if fails_when matches. Cite ids with grades.
- Versions are from 2026-12-19. If one fails, run `npm view <package> version`, pin it and note it.
- If a result contradicts an entry, add it to lessons-proposed.md with the id.

Knowledge base: if `research/kb` has no entries, rely on this playbook, cite no ids and say so.
