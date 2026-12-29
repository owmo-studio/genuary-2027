---
libraries: []
algorithmic: false
tag: tool
---

This video by Technology Connections is why I made this. It's about the Autochrome, a way of taking colour photos from 1907 that relied on potatoes.

<iframe src="https://www.youtube-nocookie.com/embed/hE3KjKg69ZA" title="The Autochrome; Color photos? Just add potatoes, by Technology Connections" loading="lazy" allow="fullscreen; encrypted-media; picture-in-picture" allowfullscreen style="display:block;width:100%;aspect-ratio:16/9;border:0"></iframe>

An Autochrome is a glass plate covered in millions of tiny grains of potato starch, dyed orange, green and violet. The Lumière brothers invented it, and it was the first practical way to take a colour photo.

![Four steps, each with a slice through the same plate: glass, then an orange, a green and a violet grain, then silver. Coloured grains are sprinkled onto glass. A photographer points a camera at a woman in a red dress, and red light only gets through the orange grain. The plate is developed, and the silver turns clear behind the orange grain and dark behind the others. Held up to a window, only the orange grain lights up, and the picture is in colour](./graphics/how-it-worked.svg)

The silver only records light and dark. The colour comes from the grains, and it has to be the exact same ones: they filter the light going in, then colour it again on the way out.

## how the tool does it

This tool is a shader that mimics the process. Upload a photo and it renders by itself, without your photo leaving your browser. The DPI sets how big the plate is, and so how much its grain shows.

![A portrait of an astronaut as a photo, as black and white silver, and in colour with light behind it. Below each is one tiny spot of the orange suit: plain orange, then a pattern of light and dark silver, then glowing orange grains among dark green and violet ones](./steps.jpg)

*Eileen Collins, the first woman to command a Space Shuttle, photographed by Robert Markowitz for NASA. The bottom row is one tiny spot of the suit.*

### 1. Take the photo with an old camera

The photo is softened a little, darkened in the corners and turned slightly rose, to look like it came through an old lens. How much was judged by eye.

### 2. Record it on the silver

The light goes through a layer of random orange, green and violet grains. For each grain, the shader keeps one number: how much light got through.

```glsl
Grain g = grainAt(p);
float silver = dot(photoAt(p), SEES[g.kind]);
```

### 3. Shine a light through it

A simulated lamp shines through that silver and the same grains. Each pixel blends many of them together, just as your eye would, and the colour comes back.

```glsl
vec3 color = LAMP * silver * DYES[g.kind];
```

The full shader is in [`plate.ts`](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/04/plate.ts).

## references

- [NASA](https://images.nasa.gov/), the portrait of Eileen Collins (GPN-2000-001177), in the public domain
- [Technology Connections](https://www.youtube.com/watch?v=hE3KjKg69ZA), the video above
- [National Science and Media Museum](https://blog.scienceandmediamuseum.org.uk/autochromes-the-dawn-of-colour-photography/), a history of the process, with the number of grains
- [Lyon Municipal Library](https://prod.bm-lyon.fr/dossiers/les-autochromes-lumiere-et-les-premiers-autochromistes-lyonnais), how plates were made, with the grains before and after pressing
- [Filmcolors](https://filmcolors.org/timeline-entry/1336/), microscope photos of real plates
- [Ciortan, Arteaga and Trumpy, 2025](https://colours-repository.iesl.forth.gr/records/nawny-jbp83/files/epj+%20paper.pdf), the dyes' measured colours, from Lavédrine and Gandolfo's 2013 book
- [Lavédrine and Gandolfo, 1993](https://resources.culturalheritage.org/pmgtopics/1993-volume-five/05_14_Lavedrine.html), what pressing the grains does to light
- [Grace Nuth](https://www.gracenuth.com/blog/hazydreamofautochrome), a collection of Autochromes, used to judge the old look
- [The Metropolitan Museum of Art](https://www.metmuseum.org/ru/perspectives/on-view-january-2530-original-autochromes-produced-using-the-first-color-photographic-process), original Autochromes
