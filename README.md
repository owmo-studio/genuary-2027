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
- `writeup.md` explains how the piece works. List extra libraries under `libraries`. Set `algorithmic: true` if every refresh makes a new work, and the page tags it as algorithmic art. For anything else, name the kind of work with `tag`, such as `tag: tool`.

Work with one AI coding agent per artwork. The `agent` field in the write-up’s frontmatter names that agent, and the page lists it under `@owmo/engine` in “Made with”.

If a write-up needs its own code, such as a calculator, put it in a `writeup.ts` beside it and the day's page loads it.

The artwork runs on its own page, framed by the day's page, so its styles and code can't affect the site around it.

## Changelog

- **Day 30:** The same seed now gives a square print with more varied shapes and depth-ordered colours. The square keeps the centre of the former portrait frame without stretching the shapes. Each series inherits a reproduction process, and repeated copying gradually slows the composition’s movement. Reload to start a fresh series. Editions are kept in memory only.
- **Agent credits:** For days started with the old template, add `agent: Claude`, `agent: Codex` or the name of the agent you used to the frontmatter in `writeup.md`. Drafts can use `agent: ""`, but publishing requires a name. Days 1–4 already have their credits.
