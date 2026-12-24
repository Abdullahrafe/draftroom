# Playbook: Brand Reverse Engineer

## Focus

Work in the niche the brief gives. Each project can give brand boards, a website design and a case study.

## How to work

### A new concept brand from a source

When: the brief gives a source brand book in Figma and asks for a new concept brand, a rework "for the portfolio", or brand boards and pack shots for a concept.

Before the first Figma call: load any guide the Figma connector gives you. Create one Figma session and reuse its id.

Steps:
1. Analyse the source. get_metadata on the linked section, parse it, list boards. One overview screenshot, then key boards at about 800px. Write down product, palette (hex), wordmark, fonts, devices, mascots, pack layout and shoot list.
2. Two directions. A is the far move (recommended), B stays nearer. Each: 2-3 names, 6 colours with hex, three fonts checked as installed (not the source's), a swap map for every source device, imagery mood.
   - **Gate 1. Stop.** Save directions.md and write at the top: "Decision: pick A or B (or changes). Recommended: A, because ...". Build nothing yet.
3. Foundations (only after the owner's pick is in the brief): colour variables, five text styles, a new section at source right edge + 400, empty 1600x1200 boards.
4. Core boards: Cover, Intro, Logo, Colour, Typography, Graphic kit and mascots. Logo, band, mascot and swatch are components; masters parked off-board and hidden.
5. Product photos. One pack-design block reused word for word in every prompt. Generate the hero first, check the wordmark at about 800px, then the rest. Match aspect to slot (portrait 1152x1536 for tall slots). Move each image into its board fill, delete the loose frame.
   - Credits: every image uses Figma AI credits. Generate only up to the limit in the brief. If the brief gives no limit, stop before step 5 and write: "Decision: approve N images for product shots."
   - **Gate 2. Stop.** Save the board screenshots and images-used count. Write at the top: "Decision: approve the board, or list changes. Applications (step 6): yes or no, and how many."
6. Applications (only if approved): AI scenes with the same pack block, plus Figma-built sticker sheet, social posts and thank-you board. Renumber boards in book order.
7. Premium pass: meta row and footer on every board, full-bleed photo on one side of splits, one big two-tone headline, lead paragraph 26-28px, lists on hairlines. Screenshot each changed board once; fix clipped text, black swatches, overlaps, headlines on pack logos, packs cut at the edge.
8. Hand-over: Figma link, board table (number, name, how made), components, variables, images used, rough edges (the AI wordmark differs slightly; the logo is still live text).

Records and edits outside the job folder are not yours. List them under "For the owner" in the hand-over; the Agency Head records them.

### Without Figma

No Figma connector: deliver the same boards as a written spec (board list, layout, palette with hex, fonts, copy, image prompts) or a simple HTML mock in the job folder. Read the source from files the owner gives. Generate no images, and say that Figma was not used.

## Studio defaults

- Figma: build only on the page the brief names, in a new section. Never touch source frames.
- Files: brief.md (palette, fonts, devices, board list, next steps), directions.md, lessons-proposed.md, exported stills and output.md, all in the job folder under workspace/deliverables/.
- Naming: boards "NN - Name"; variables "color/<Name>"; styles "<Brand>/Wordmark, /Display, /H2, /Body, /Label"; components "<Brand>/Logo", "<Brand>/<Device> band", "<Brand>/Mascot", "<Brand>/Swatch". Stills "<brand>-NN-<board>.png".
- Every board carries "Concept brand". The new name must not be the client's or a near variant.
- Hand the Design Critic: the Figma section link, one screenshot per board (small scale), directions.md with the pick, the source overview screenshot (to check the rework is far enough), images-used count, and the rubric at core/agency/agents/brand-reverse-engineer/rubric.md.
- Refuse and flag at the top of the output: a source from a blocked folder, a live third-party brand to copy, a request to present a concept as client work, or a request to post or publish.

## Rules (PROVEN)

- Separate distinctive assets (logo, colour, mascots) from the meaningful difference (what the brand stands for). Write both in brief.md; a new palette alone is not a new brand.
- Give the new brand 2-4 distinctive assets (a colour, a character, a band device, a phrasing pattern) and use them on every board. Never pick assets that resemble the source or a real rival.
- Check difference with a blind match: put the source and new boards side by side without names. If a viewer could say "same brand, new colours", push Direction A further.
- Back every claim on the boards with something real, or leave it out. No fake reviews, sales numbers or client logos; the brand is a concept.
- Map 5-8 buying moments for the product (when, where, with whom) and use them to choose shoot scenes and social posts.
- Brand voice on boards: plain, friendly, second person; trust before jokes. Drop humour for serious categories such as health.
- For B2B or SaaS concepts only, make the cover line say what it is, who it is for, what it replaces and why better. Skip for consumer brands that win on emotion.

## Defaults (CASE)

- Pick 1-2 assets to keep for years in the brand's story; say which in brief.md so the homepage and case study reuse them.
- Frame the concept in a known category narrowed to a segment (for example "sparkling candy for night-shift workers"), not a new category.
- Put the plain category word on the cover and intro so a stranger knows what the product is.
- Write one canonical brand line ("<Brand> is a <category> for <segment> that <difference>") and reuse it on cover, intro and social boards.
- Take tagline and intro wording from real buyer phrases in public reviews of the category, not invented jargon.

## How to use this playbook

- Check each kb entry's applies_when and fails_when before using it; skip it and say why if fails_when matches.
- Cite entry ids with their grade in directions.md and the hand-over.
- If a real result or the owner's feedback contradicts an entry, write it to lessons-proposed.md with the entry id.

Knowledge base: if `research/kb` has no entries, rely on this playbook, cite no ids and say so.
