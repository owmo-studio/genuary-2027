---
libraries: []
algorithmic: false
tag: tool
---

The Autochrome went on sale in 1907. The Lumière brothers' invention was one of the first practical ways to take a colour photo, and it led the field for nearly 30 years. It's a black and white glass plate behind a layer of dyed potato starch, with about four million grains to the square inch. This tool puts your photo on one.

![The sample photo as a silver plate, then in colour, then so close that one black mark on the ruler is made of coloured grains](./looks.jpg)

**Upload** a photo to see it as a silver plate, **Render** it to shine a lamp through the grains, then **Export** the picture. The DPI sets how big the plate is, and so how much its grain shows. Your photo never leaves your browser.

This video from Technology Connections is what started it:

<iframe src="https://www.youtube-nocookie.com/embed/hE3KjKg69ZA" title="The Autochrome; Color photos? Just add potatoes, by Technology Connections" loading="lazy" allow="fullscreen; encrypted-media; picture-in-picture" allowfullscreen style="display:block;width:100%;aspect-ratio:16/9;border:0"></iframe>

## how it works

It isn't a colour filter laid over a photo. The shader follows the real process: it records a black and white plate first, then finds the colour again by lighting it. The snippets are trimmed to the idea. The full versions are in [`plate.ts`](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/04/plate.ts) and [`exposure.ts`](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/04/exposure.ts).

### 1. Send the light through twice

![Orange light passes an orange grain, partly passes a green one and is stopped by a violet one, which leaves clear, grey and black silver. A lamp behind that silver lights the same grains, and they mix back to orange](./graphics/through-twice.svg)

Each speck of silver sits behind one grain, so it only records that grain's colour. When a lamp shines back through the plate, the same grain colours the light again. The silver has no colour in it at all, and neither does the first picture the tool shows you.

```glsl
Grain g = grainAt(p);

// Exposing: what this grain lets through to the silver.
float light = dot(photoAt(p), SEES[g.kind]);
float silver = develop(light);

// Looking: a lamp, through that silver, through the same grain.
vec3 color = LAMP * silver * DYES[g.kind];
```

**Use it for** any picture made from fixed coloured dots, such as an old television or a printed halftone.

### 2. Make millions of grains from one tile

![One tile of grey circles, then the same tile three times in a row with different colours each time](./graphics/one-tile.svg)

A 6 × 4 inch plate has about 96 million grains. The shader stores the outlines of 4,096, in a tile that repeats without a seam. Everything else about a grain comes from scrambling its place on the plate into random numbers: its colour, its thickness, how much dye it took up and how dark it is. The shapes repeat, but the pattern you see doesn't.

```glsl
vec2 tile = floor(p / 64.);
int number = grainNumber(p); // From a texture, 0 to 4095.

// The same place always gives the same grain.
vec3 random = hash(ivec3(tile, number));

int kind = random.x < .31 ? ORANGE : random.x < .73 ? GREEN : VIOLET;
```

Each pixel then averages 256 spots, so a full picture settles into soft colour instead of noise.

**Use it for** crowds, gravel, leaves or anything with too many pieces to store. Make every random choice from the piece's own place, and it looks the same at any zoom.

### 3. Turn the photo back into light

![A curve from black silver on the left, where there was little light, to clear film on the right, where there was a lot](./graphics/curve.svg)

A digital photo is already finished: the camera has squeezed its bright parts to fit a screen. The shader stretches them out again to estimate the light in the scene, then develops that light on an S-shaped curve, as film does.

```glsl
float develop(float light) {
    // Black silver where there was no light.
    float density = DARKEST / (1. + light / HALF);
    // The share of the lamp's light that gets through.
    return pow(10., -density);
}
```

**Use it for** a film look that holds up in the shadows and highlights. Work in density, then turn it back into light at the end.

### 4. Check it against real light

![The same grains drawn by the shader and by a path tracer, side by side](./check.jpg)

The shader is on the left and the path tracer is on the right. The shader looks straight through each grain, which is a shortcut. To see what that misses, the same plate is also built as a solid object in [Path Marcher](https://github.com/owmo-studio/path-marcher), a path tracer: slightly cloudy grains set in black carbon, with the silver and a lamp behind them. It follows light as it bends, scatters and gets lost between grains.

After tuning, the two are hard to tell apart: they match with a correlation of 0.996 in this close-up, where 1 would be identical. There's a reason. The Lumières [pressed their plates flat](https://resources.culturalheritage.org/pmgtopics/1993-volume-five/05_14_Lavedrine.html) so that the grains would scatter less light, and a grain that barely scatters is easy to fake. The tool uses the shader, because it takes seconds where the path tracer can take many minutes.

**Use it for** any fast effect that stands in for something physical. Build the slow version once, and tune the fast one to match.

## what's measured and what's a guess

| Part | Where it comes from |
| --- | --- |
| Grains per inch | Published: about four million to the square inch |
| Fresh dye colours | Measured by others on an unfaded plate, and traced from their graph |
| Grain shapes and dark gaps | Matched by eye to microscope photos of real plates |
| How far the dyes have faded | A guess. The tool shows a plate that has aged a little |
| The mix of colours | Green is the most common, as it was on most of the real plates that Lavédrine and Gandolfo studied. The exact shares are a guess |
| How the plate responds to light | A guess, tuned until the pictures looked right |

## references

- [Technology Connections](https://www.youtube.com/watch?v=hE3KjKg69ZA), the video above
- [National Science and Media Museum](https://blog.scienceandmediamuseum.org.uk/autochromes-the-dawn-of-colour-photography/), a history of the process, with the number of grains
- [Lyon Municipal Library](https://prod.bm-lyon.fr/dossiers/les-autochromes-lumiere-et-les-premiers-autochromistes-lyonnais), how plates were made, with the grains before and after pressing
- [Filmcolors](https://filmcolors.org/timeline-entry/1336/), microscope photos of real plates
- [Ciortan, Arteaga and Trumpy, 2025](https://colours-repository.iesl.forth.gr/records/nawny-jbp83/files/epj+%20paper.pdf), the dyes' measured colours, from Lavédrine and Gandolfo's 2013 book
- [Lavédrine and Gandolfo, 1993](https://resources.culturalheritage.org/pmgtopics/1993-volume-five/05_14_Lavedrine.html), what pressing the grains does to light
- [The Metropolitan Museum of Art](https://www.metmuseum.org/ru/perspectives/on-view-january-2530-original-autochromes-produced-using-the-first-color-photographic-process), original Autochromes
