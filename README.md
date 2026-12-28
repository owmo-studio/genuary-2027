# Genuary 2027

Owen Moore's entries for [Genuary 2027](https://genuary.art/), built as one static site for GitHub Pages.

## Commands

- `npm install`: install the dependencies.
- `npm run dev`: work on the site. Days that don't exist yet open with the empty template.
- `npm run new-day -- 1`: create `src/days/01/` from the template.
- `npm run draft`: build and serve the site with all 31 days open.
- `npm run check`: check the types.
- `npm run build`: build the published site into `dist/`. Only days that exist are linked.

## Publishing

Every push to `main` builds the site and publishes it to [owmo-studio.github.io/genuary-2027](https://owmo-studio.github.io/genuary-2027/).

## A day

Each day is a folder with two files:

- `sketch.ts` exports `defineSketch({config, setup})`. The site creates the [@owmo/engine](https://github.com/owmo-studio/engine) instance and passes it to `setup`, so every piece runs on it. Install any other library and draw with it on the engine's canvas.
- `writeup.md` explains how the piece works. List extra libraries under `libraries`. Set `algorithmic: true` if every refresh makes a new work, and the page tags it as algorithmic art. For anything else, name the kind of work with `tag`, such as `tag: tool`.

If a write-up needs its own code, such as a calculator, put it in a `writeup.ts` beside it and the day's page loads it.

The artwork runs on its own page, framed by the day's page, so its styles and code can't affect the site around it.
