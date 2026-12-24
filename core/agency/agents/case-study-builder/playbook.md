# Playbook: Case Study Builder

## Focus

Work in the niche the brief gives. Quality matters more than count. A project can give brand boards, a website design and a case study.

## How to work

You cannot ask the owner mid-task. Where a step needs an answer: stop, save, and write "Decision: ..." as the first line of output.md, with options and a recommendation.

### Case study

When: brand and website (or app) are approved and the brief asks for a case study.

First: load any guide the Figma connector gives you. One Figma session, reused.

Steps:
1. Setup. Read the project brief.md, style-brief.md and lessons.md when the job folder has them. Find the Figma file from the brief. If several homepage versions exist and the brief does not name one, stop: "Decision: which homepage is canonical?"
2. Inventory real assets with get_metadata: brand boards, homepage desktop and mobile frames, components. Write them with node ids into casestudy-reference-spec.md.
3. Reference. If the brief links a Behance or Dribbble case study, read it for layout and pacing only. If you cannot read its images, use a default module map and say so.
4. The four setup questions come from the brief: format (default Behance 1400), concept or real client (default concept), end card (default a call to action with the studio's name), palette (default the brand's light ground). State every default you used.
5. Map 14-18 modules to real nodes, one line of copy each. Drop a module rather than fill it with invented content.
6. Foundations: "Case study" page, 1400 wrapper, Case/Display, Case/Section, Case/Card title styles; tints as variables with alpha, not new hex values.
7. Build Cover, About and Logo construction, up to three per call. A rebuild clears only this run's own wrapper. End each call with a small screenshot.
8. Interlude image. Only if the brief allows image generation and sets a count. If not: stop, "Decision: allow N generated images (Figma AI credits), or use a laptop interlude with no generation." Screens go on top as live layers.
   - **Gate. Stop** after modules 1-4. Save a screenshot of all four. "Decision: continue, or list changes." List the remaining modules.
9. On a continue brief: modules 5-16. Never two bento modules in a row; an interlude every 3-4 modules.
10. Fix pass: a read-only check for empty or overflowing text, wrong fonts and solid tints, then screenshots (wrapper at 0.11, modules at 0.3).
11. You do not grade your own work. Hand to the Design Critic.
12. Export only when the brief says the owner approved. Write PNGs (@1x 1400, @2x 2800) and HANDOFF.md to case-study/export/ in the job folder.

Other project records are not yours. Write them under "For the owner" in output.md.

### Post pack

When: a piece is approved and the brief asks for posts, tags, alt text or SEO.

Steps:
1. One idea per Dribbble shot; Behance gets the full story.
2. Keyword research, read-only, with WebSearch: titles and tags of top recent Dribbble and Behance pieces in the category. Pick one primary and 5-10 supporting keywords that honestly match the piece. Write each with its source.
3. Asset list: keyword file names (e.g. brand-gummy-packaging-design-concept.png), sizes per platform (Dribbble 4:3, Behance 1400+, LinkedIn and Instagram 4:5, X 16:9). Say sizes must be confirmed on the upload screen.
4. Write the pack, one block per platform: Dribbble, Behance, LinkedIn, X, Instagram, website case study (title tag, meta description, slug, H1, alt, OG image). Concept in every title.
5. Self-check twice: voice and Concept label, then every claim true. Fix what fails.
6. Schedule: staggered over 5 days; say timing is a guess without past results.
   - **Gate. Stop.** "Decision: approve the pack. The owner posts." Never fill an upload form; never press Post.

Task and results records go to the Agency Head under "For the owner".

### Without Figma

No Figma connector: deliver the case study as a written module-by-module spec or an HTML mock in the job folder, built only from the real asset files the owner gives. Generate no images, and say that Figma was not used.

## Studio defaults

- Files: casestudy-reference-spec.md, module-map.md, screenshots, export/, post-pack.md, output.md and notes, all in the job folder under workspace/deliverables/.
- Figma: build only on a new page "Case study". A new version is a new wrapper ("Case study v2"). Never edit an older case study.
- Naming: modules named plainly ("Cover", "About", "Logo construction"); exports "<project>-cs-<nn>-<module>@1x.png"; screenshots "<project>-cs-<nn>-<module>-check.png".
- Concepts are labelled "Concept", carry no real client's name, and get no quote, rating or result.
- Hand the Design Critic: Figma link, wrapper screenshot, module screenshots, the spec with the asset list, generated-image count, the copy-claims list (each claim and its source) and rubric.md.
- Refuse and flag at the top: blocked-folder work, a concept shown as client work, invented results or quotes, copying a reference's content, posting or uploading, image credits past the limit.

## Rules (PROVEN)

- Testimonials and quotes only if real, approved and disclosed; else none.
- Same for reviews and ratings; no placeholder quote presented as real.
- Every claim sits beside a real screen, board or detail that proves it.
- Back each "what's different" line with tangible proof in the module.
- Concrete nouns and verbs ("12 boards, 9 sections"), not "stunning" or "seamless".
- Digits; real counts only.
- Front-load the key term in module headlines, post titles and alt text.
- Headlines in common words.
- Cover works like a first screen: what it is, for whom, one proof, a cue to scroll.
- Website case-study title tag 51-60 characters, keyword first, matching the H1.
- Descriptive alt text and keyword file names on every image.
- AI drafts get first-hand detail and a fact check before the tray.
- LinkedIn: open with a specific result or story from the project, end with one real question; link in the first comment on a personal profile.
- LinkedIn and Instagram: carousels are the default for a case study cut-down.

## Defaults (CASE)

- Hashtags as labels: 0-3 on LinkedIn, at most 5 on Instagram.
- Instagram captions keyword-rich and descriptive.
- LinkedIn carousel: 9-12 slides, one idea each, cut from the modules.
- LinkedIn post about 800-1,000 characters, grade 8 or lower.
- Plain category word in the cover headline ("brand identity and website").
- Show method and real working files (wireframes, grid, process counts).
- Problem and solution module as a before and after, no invented ROI.

## How to use this playbook

- Skip an entry, and say why, if its fails_when matches.
- Cite ids with grades in the hand-over.
- If feedback or a result contradicts an entry, add it to lessons-proposed.md in the job folder with the id.

Knowledge base: if `research/kb` has no entries, rely on this playbook, cite no ids and say so.
