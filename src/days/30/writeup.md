---
agent: Codex
libraries: []
algorithmic: true
---

I'm working on a piece called *Replica*. The first Edition is a copy of the Original. Each new Edition is a copy of the last, so small variations in reproduction build up over time. For today's prompt, I wanted to build a wild conceptual prototype of the idea.

Try **Make a copy** a few times, then **Skip 10**. Drag the slider back one copy and see if you can spot the difference. Now press and hold the picture to see the original.

You can also swipe or use the arrow keys. Hold Shift with either arrow key to jump ten copies. The round arrow replaces the series with a new one.

<figure class="replica proofs" aria-label="Six prints from one series">
    <div class="prints"></div>
    <div class="stages" role="group" aria-label="How much of the printing process to show">
        <label><input type="radio" name="stage" value="clean">No damage</label>
        <label><input type="radio" name="stage" value="wear">Layer wear</label>
        <label><input type="radio" name="stage" value="print" checked>Finished print</label>
    </div>
</figure>

Choose **No damage**. The little white shapes hardly move between copies 200 and 500. Switch back to **Finished print** and see if you can still find them.

## forking the random numbers

Say I use three random numbers to pick a shape's size, angle and colour. If I try a second size, I've used up the number meant for the angle. Now the angle gets the colour's number and the whole sequence shifts by one.

Try **Pick another size** a few times. Watch the angle and colour on the left.

<figure class="replica forks" aria-label="One sequence compared with three forks">
    <div class="pair"></div>
    <div class="tools">
        <button class="button" type="button">Pick another size</button>
        <button class="button secondary" type="button">Reset</button>
    </div>
</figure>

On the right I use `Random.fork()` from [my engine](https://github.com/owmo-studio/engine) to give each choice its own sequence. The original seed and the names of the forks determine which numbers I get.

```ts
const series = random.fork('series');
const copy = series.fork('copy 8');
const layer = copy.fork('layer 2');

const size = layer.fork('size');
const turn = layer.fork('rotation');
const ink = layer.fork('hue');
```

I can take a hundred numbers from `size` without using up a single one from `ink`. The same seed and the same forks give me the same run of prints every time.

**I still need copy 7 to make copy 8.** The fork only tells me what to change. So **Skip 10** makes all ten copies in order but only draws the last one. I keep the instructions for each in memory so you can go back.

## giving chance a direction

If the paper slips up a little in the copier, it might slip straight back down next time. But what if I'm feeding it in crooked?

Both lines get the same random nudge on each copy. The orange one also gets a **bias**, a preference for going one way. The bias drifts too, so the paper can creep up for a while, then start slipping down.

<figure class="replica walk" aria-label="A random walk with and without a bias">
    <div class="legend"><span>Without bias</span><span>With bias</span></div>
    <svg viewBox="0 0 500 182" preserveAspectRatio="none" role="img" aria-label="Height of the sheet over 100 copies"></svg>
    <div class="ticks"><span>Original</span><span>Copy 50</span><span>Copy 100</span></div>
    <div class="tools">
        <label for="bias">Bias</label>
        <input type="range" id="bias" min="0" max="100" value="100">
        <button type="button" class="button secondary">New walk</button>
    </div>
</figure>

Turn the bias down to zero and the lines overlap.

Each original gets its own set of **weights**. They decide how often each trait changes and by how much. One layer might slip on almost every copy but hardly ever change colour. The one above it might do the opposite.

The bias changes even when the trait stays put. Here's the short version:

```ts
bias = Math.max(-1, Math.min(1, stream.jitter(bias, .28)));
if (stream.chance(.18 + .54 * weight)) {
    value += step * weight * stream.jitter(bias, .32);
}
```

With a bias of 0.6, `jitter(bias, .32)` picks a number between 0.28 and 0.92. The step can be large or small, but for now it can only go one way.

## when the copier takes over

A sheet can slip back into place. It can't untear itself.

Choose **Layer wear** under the six prints to see how the sheets wear out. One might lose toner in streaks, another pick up a faint second impression.

I wanted the copier to pick up the dots in a halftone print as well as the picture they make. A bad JPEG ought to compress the mess the last JPEG made.

The first ten copies come out pretty well. Around copy 100 the shapes settle down and you start to notice how the copies are made. Eventually the copier's doing most of the drawing.

In an early version, almost every palette ended up as a black and white mess with a line through it. I'd much rather have a colour come out spectacularly wrong.

The copier keeps a table of 256 shades each of red, green and blue. Every so often it changes how it prints one colour. Say two shades of red, 121 and 122, both come out as 120. The next copy might turn 120 into 117, but those two reds are now the same for good.

**Here's the same patch before and after copying.** Each series normally sticks to one process. Here you can try all eight. Move the slider to see how many shades the table can still tell apart.

<figure class="replica machine" aria-label="Compare eight ways of copying the same detail">
    <div class="pair">
        <div><canvas width="256" height="256" role="img" aria-label="Close-up before reproduction"></canvas>Before</div>
        <div><canvas width="256" height="256" role="img" aria-label="Close-up after reproduction"></canvas>After</div>
    </div>
    <div class="tones" role="group" aria-label="Distinct outputs in the copier's table, out of 256 per channel">
        <div>Red <canvas width="256" height="1" aria-hidden="true"></canvas><span></span></div>
        <div>Green <canvas width="256" height="1" aria-hidden="true"></canvas><span></span></div>
        <div>Blue <canvas width="256" height="1" aria-hidden="true"></canvas><span></span></div>
    </div>
    <div class="tools">
        <label for="impression">Copy <output for="impression">160</output></label>
        <input type="range" id="impression" aria-label="Copy number" min="0" max="500" value="160">
        <select aria-label="Copy process"></select>
    </div>
    <figcaption></figcaption>
</figure>

Each copy inherits the table. For the texture, I feed the picture through [the shader](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/30/reproduce.frag.glsl) up to four times, each pass copying the last. That way I can copy the dots without drawing 500 pictures to get to number 500.

## making the original

I kept the stack of repeating shapes from my prototype. When I tried arranging them nicely I got much the same composition every time. Now each layer picks its shapes, spacing and angle without looking at the others.

I draw the shapes with **signed distance fields**. The distance to the edge is negative inside the shape, zero on the edge and positive outside.

```glsl
float d = die(p, form, roundness, weight);
if (hollow) d = abs(d + width) - width;
if (punched) d = -d;
```

![The same arch over a pattern of red suns, first solid, then just the outline, then a hole through which you can see the suns](./graphics/cutouts.svg)

The first line draws the arch. The second keeps a band just inside the edge. My favourite is the last one. Change the sign and the arch becomes a hole in the paper.

I borrowed the stepped edges, fans, fine lines and gradients from Art Deco posters. I space the inks around the OKLCH colour wheel, half a turn apart for a complementary pair or a third for a triad. I set lightness separately, with darker inks further back in the pile.

[The code that makes the next copy](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/30/lineage.ts) can turn the arch a few degrees without knowing what an arch looks like. It changes the angle. The shader draws the shape.
