# Genuary 2027

Owen Moore's entries for [Genuary 2027](https://genuary.art/), built as one static site for GitHub Pages.

## Commands

- `npm install`: install the dependencies.
- `npm run dev`: work on the site. Days that don't exist yet open with the empty template.
- `npm run new-day -- 5`: create `src/days/05/` from the template. The script fills in the agent when it detects Codex or Claude Code. Pass a name explicitly for any agent, e.g. `npm run new-day -- 5 Codex`.
- `npm run draft`: build and serve the site with all 31 days open.
- `npm run check`: check the types.
- `npm run build`: build the published site into `dist/`. Only days that exist are linked.

## Publishing

Every push to `main` builds the site and publishes it to [owmo-studio.github.io/genuary-2027](https://owmo-studio.github.io/genuary-2027/).

## A day

Each day is a folder with two files:

- `sketch.ts` exports `defineSketch({config, setup})`. The site creates the [@owmo/engine](https://github.com/owmo-studio/engine) instance and passes it to `setup`, so every piece runs on it. Install any other library and draw with it on the engine's canvas.
- `writeup.md` explains how the piece works. List extra libraries under `libraries`. Set `algorithmic: true` for a work generated from a seed. For anything else, name the kind of work with `tag`, such as `tag: tool`.

For algorithmic art, use the `random` passed to `setup`. The site puts the seed in the address (e.g. `day/27/?seed=glass`) and passes it to the engine. Sharing that link replays the same work, not the viewer’s interactions. Day 30 also records the selected edition as `&copy=10`.

Work with one AI coding agent per artwork. The `agent` field in the write-up’s frontmatter names that agent, and the page lists it under `@owmo/engine` in “Made with”.

If a write-up needs its own code, such as a calculator, put it in a `writeup.ts` beside it and the day's page loads it.

The artwork runs on its own page, framed by the day's page, so its styles and code can't affect the site around it.

## Changelog

- **Day 8 — Sol LeWitt would NEVER:** The RM–04 replaces the draft’s power switch with a belt drive and speed dial. Press the dial centre to stop or restart. The pen can stay at a new height and the bridge has movable spring stops. Reload to restore the original calibration. With no intervention the same four passes are drawn.
- **Algorithmic art:** Reloading or opening the full window now replays the seed in the URL. Use the round arrow for a new work and a new URL. Existing engine `?config=` links still work. Tool pages are unchanged.
- **Day 27 — Off the grid:** The flat plan appears immediately and fades into the finished mosaic. Seeds from the draft keep their grid sections and palette, with a coarser weave, sharper edges, darker pieces and more relief. Some seeds now fit larger tiles along the outside. The matte glaze replaces the glossy coat and renders at four samples per pixel instead of 32. Resizing renders the same mosaic at the new canvas resolution. Use the full-window button instead of clicking to zoom. No seed conversion is needed.
- **Day 30:** The same seed now gives a square print with more varied shapes and depth-ordered colours. The square keeps the centre of the former portrait frame without stretching the shapes. Each series inherits a reproduction process, and repeated copying gradually slows the composition’s movement. A shared link rebuilds the series up to the selected copy.
- **Agent credits:** For days started with the old template, add `agent: Claude`, `agent: Codex` or the name of the agent you used to the frontmatter in `writeup.md`. Drafts can use `agent: ""`, but publishing requires a name. Days 1–4 already have their credits.
