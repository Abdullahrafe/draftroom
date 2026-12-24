---
name: studio-image-gen
description: Generate realistic product images in Figma with GPT Image 2.5 while keeping a real product (bottle, box, can, jar) and its label and logo accurate. The real product render is used as the reference ("product paste method"), then the label and logo are checked and fixed. Use this whenever a scene, hero, CTA, card or ad image needs the client's real product in it, whenever someone says the product "doesn't look real", "looks pasted", "looks flat" or "lost consistency", or asks to "keep the product in the image", "use the product as reference" or "paste the product into the image gen", even if they don't name this skill.
---

# Reference image generation

The goal is a photo where the client's real product looks like it was shot in the scene, and every word and the logo on its label are exactly right. There are two ways to get there. Each fails in a different place, so the checks at the end matter as much as the generation.

## Without Figma

This method needs the Figma connector (optional; the user adds it). Without it, generate nothing: write the prompt, placement notes, sizes and checks as a spec or HTML mock in the job folder, and say that no image was made.

## Why this method exists (what goes wrong without it)

- **Product pasted on a generated backdrop** reads as fake: wrong light, no shared shadows or reflections.
- **Text-only prompts** lose the product's consistency. The label layout drifts and the logo mark gets invented.
- **Over-styled generations** look CG: a glowing flat label, glitter inside the glass, neon edges. People see this straight away.

So the product has to be **generated into the scene from the real render**, and the label has to be **checked against the real asset** afterwards.

## Always

- Model: **GPT Image 2.5** (`gpt-image-2.5-flare`), unless the user picks another.
- Only real product renders and the real vector logo are the source of truth. Never redraw a logo.
- Be honest about which path actually used the reference (see the tested limit below). Never claim the reference was used when you can't show it was.
- Additive: new images go in new nodes. Hide replaced layers, don't delete them. Save local copies of every generation.

## Path A: true reference (Figma's own image tool). Preferred.

The Figma MCP `generate_image` does not take a reference image (see the limit below). The real reference method runs in **Figma's own AI image tool** in the Figma app, where the real render is selected as the input. The owner does this themselves, or a session with computer use drives the Figma desktop app.

1. **Build the reference** (MCP `use_figma`): a temporary frame with the scene or backdrop plus the real product render at its final size and position, flattened with `exportAsync` PNG at 2x, then `figma.createImage`, then a rectangle filled with it. Give it a unique name, for example `REF <project> <subject>`. Place it somewhere empty.
2. **Open it in the Figma app**: open the right file, click the **layer search** magnifier at the top of the Layers panel and type the unique name; clicking the result selects the image and zooms to it. The MCP selection does not carry over to the app, and Ctrl+F searches text, not layer names.
3. With the image selected, the floating image toolbar shows **Crop, Select area, Remove background, Edit with prompt, More**. Click **Edit with prompt**. The same actions are in the toolbar **Actions** menu (Ctrl+E): Image editing, then *Make an image* or *Edit image with prompt*.
4. In the "Describe your edit" box, the selected image is already attached as an **Image** chip. Check the model shows **GPT Image 2.5**. Type the prompt from the recipe below (keep the product, label, logo and layout; change only the realism and lighting) and press the send arrow.
5. Wait about 20-30 s until a toast says "Image edited". The image fill is replaced in place, on the same node.
6. Read it back through the MCP (`get_screenshot` at full size), save a local copy, rename the node (for example `Figma Edit with prompt v1`), and run the checks.

Figma AI uses the file's AI credits, so run one edit at a time and look at it before running another.

## Path B: MCP only (fallback when Path A isn't possible)

**Tested limit:** `generate_image` with `nodeId` only replaces the image in that node. It does not read the image already there, so any closeness comes from the prompt alone.

1. Describe the product in full photographic detail (prompt recipe below), including every label line and the exact logo shape.
2. Generate 2 variants (two nodes, two parallel calls), download both, and look at both at full size.
3. Pick the most realistic one. Expect the logo mark to be wrong, and fix it as described in "Fix a wrong logo mark".
4. Place it in the design and run the checks.

## Prompt recipe (both paths)

Write the prompt as **keep vs change**:

- **Keep (identical to the reference):** the product, cap, closure, material, proportions, and every label element listed line by line in reading order. Describe the logo mark by geometry and say what it is not.
- **Change (integration only):** contact shadow, a soft reflection on the surface, rim light, background light refracting through glass, matching colour temperature and grain.
- **Realism cues:** real studio photograph on an 85-100mm macro lens, not a 3D render; real material behaviour (thick glass with realistic refraction and thin highlight streaks); real contents, never glitter or sparkles; a matte printed paper label that wraps the curve, with shading falling off at the edges and fine paper texture, not glowing; one big soft key light plus a restrained coloured rim light, with no neon outline; shallow depth of field and subtle grain.
- **Layout:** say where the product sits and what stays empty for text (for example "left half empty for copy").

Avoid words that pull towards CG: "glowing", "neon", "3D render", "sparkling", "hyper".

## Checks (every image, before it's used)

1. Open the full-resolution file (download it and read it). The thumbnail isn't enough.
2. Compare the label line by line with the real render: spelling, order, alignment, band, box.
3. Compare the logo mark shape with the real vector logo. A wrong mark is a reject or a fix.
4. Check realism: no glow on the label, no glitter, the shadow touches the surface, and the light direction matches the scene.
5. If a generation ignores the reference (different product, different layout), reject it, rename the node `REJECTED ...` and say so.

## Fix a wrong logo mark

This works when the label faces the camera.

1. Sample the label paper and ink colours from the generated image with 1x1 px exports (frame 1x1, image offset by `-x, -y`, `exportAsync`, read the RGBA bytes). Sample on both sides of the mark, because paper shading changes across the label.
2. Cover the generated mark with a "paper patch": a rectangle with a horizontal gradient between the sampled paper colours, 1-2 px layer blur, and a small corner radius.
3. Clone the real logo, hide its text so only the mark is left, scale it to match the wordmark, recolour it to the sampled ink, set opacity about 0.96, and align it to the wordmark with a small gap.
4. Group this as "Label logo fix (real mark ...)" above the image, and move it with the image whenever the image moves.

## Placing it in the design

- Use the image as a full-bleed `FILL` scene inside the card or section. Keep copy on the empty side.
- If the product crowds the top, make the image rectangle taller than the card and shift it instead of shrinking the product.
- Hide the previous visual layers and give them names that say why ("(composite)", "(CG look)").
- Save local copies (`images/<name>-gpt25-v<N>.png`) and log the node IDs plus which path was used in output.md.

## Project rules

- Never use files or products from a blocked folder listed in office.config.json.
- Save outputs in the job folder, workspace/deliverables/<job>/, only.
