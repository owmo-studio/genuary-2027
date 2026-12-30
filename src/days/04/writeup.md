---
agent: Claude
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

This tool is a shader that mimics the process. Load a photo and it renders by itself, without your photo leaving your browser. The DPI sets how big the plate is, and so how much its grain shows.

![A portrait of an astronaut as a photo, as black and white silver, and in colour with light behind it. Below each is one tiny spot of the orange suit: plain orange, then a pattern of light and dark silver, then glowing orange grains among dark green and violet ones](./steps.jpg)

*Eileen Collins, the first woman to command a Space Shuttle, photographed by Robert Markowitz for NASA. The bottom row is one tiny spot of the suit.*

### 1. Make the potato layer

![The same small patch of the plate four times. Overlapping circles, then the same circles side by side, then pressed into rounded shapes with flat sides, then dyed orange, green and violet with black between them](./layer.jpg)

It starts with 4,096 circles, scattered at random and sized like real grains. Any that overlap push each other apart, 90 times over, until they lie side by side. Then they're pressed: each one spreads and goes a little lumpy, and where two meet, the edge between them turns flat. What's left between them is black, like the carbon on a real plate.

![One tile of grey circles, then the same tile three times in a row with different colours each time](./graphics/one-tile.svg)

A 6 × 4 inch plate has about 108 million grains, far too many to store. So those 4,096 are one tile, repeated across the plate. The colour isn't part of the tile. It comes from a hash, which turns the tile's position and the grain's number into a random value that's the same every time. The shapes repeat, but the pattern doesn't.

```glsl
float random = hash(tile, number);
int kind = random < 0.31 ? ORANGE : random < 0.73 ? GREEN : VIOLET;
```

The same trick makes some grains thicker, darker or more deeply dyed than others.

### 2. Take the photo with an old camera

![The portrait with only the grains, then with the old camera too: softer, a little darker in the corners and slightly rose](./camera.jpg)

With only the grains, on the left, a digital photo still looks modern. So it first goes through an old lens, which softens it, darkens the corners and lets bright areas glow. Old plates often lean towards one colour too, so this one turns slightly rose. How much of each was judged by eye.

### 3. Record it on the silver

![The orange of the suit reaching three grains. 39% gets through the orange grain, 6% through the green and 3% through the violet. The silver behind them ends up 38%, 4% and 2% clear, so with a lamp behind it only the orange grain glows](./graphics/one-grain.svg)

Each grain only lets through its own part of the light. On the orange suit, the orange grain passes 39% of what it would for pure white, and the green and violet ones hardly any. That one number is all the silver gets, so it holds no colour at all.

```glsl
float light = dot(photo, SEES[kind]);
float clear = develop(light);
```

`develop` turns the light into silver along an S-shaped curve, the way film does: dark stays black, bright goes clear, and it changes fastest in between. The silver also gets fine specks, because film has no smooth grey.

![The same tiny spot of the orange suit twice. On the left are orange, green and violet grains. On the right is the silver behind them, light behind the orange grains and dark behind the rest](./record.jpg)

### 4. Shine a light through it

![On the left, one pixel drawn huge, with about 50 grains in it and 256 white dots spread evenly over them. On the right, that pixel as one flat brown-orange square among its neighbours](./pixel.jpg)

The lamp shines through the silver, then through the same grain, which colours it again. At 300 dpi, one pixel covers about 50 grains. So the shader checks 256 spots spread across each pixel, works out the grain, silver and light at each one, and averages them. That does the job of your eye, which can't see single grains either.

```glsl
for (int i = 0; i < 256; i++) {
    Grain g = grainAt(spot(i));
    sum += LAMP * silverAt(spot(i), g) * throughGrain(spot(i), g);
}
color = sum / 256.0;
```

![Zooming out from glowing orange grains among dark green and violet ones, to a speckled orange, to the edge of a patch on the suit, to the whole portrait](./zoom.jpg)

Zoom out, and the dots blend into the orange of the suit. That's pointillism, with millions of dots.

The grain shapes are made in [`grains.ts`](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/04/grains.ts), and the rest is in [`plate.ts`](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/04/plate.ts).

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
