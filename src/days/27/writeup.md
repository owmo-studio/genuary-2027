---
agent: Codex
libraries: ["@owmo/path-marcher"]
algorithmic: true
---

I wanted a grid you could see from across the room but couldn't trace with a ruler. Looking at [Cynthia Fisher's mosaics](https://www.bigbangmosaics.com/exploration-of-the-grid-mosaic-series.html), I kept following the gaps. A line gets wider, pinches shut or runs straight into the side of another tile.

The round arrow makes a new mosaic. If you like one, save the link.

## cutting the tiles

If I nudge a tile to the left, I run the risk of hitting its neighbour. So I move the **corners** first. Where four tiles meet, all four move with the same corner. Then I cut each tile back a little differently at either end of the joint.

![Four tiles share a corner. Moving it up and to the right changes all four shapes. Trimming each separately opens an uneven gap.](./joint.svg)

I vary the spacing in waves so the rows bunch up, then open out again. I split some wide tiles in two and leave a few thin rows and columns where I can fit a raised strip across several cells.

Sometimes that's the whole piece. Other times I cut the space into sections and start a new grid in each one. The rows don't have to meet at the join. Around the outside, where there's nothing in the way, I can fit a much bigger piece.

## choosing the glazes

I wanted the colour to carry on across a join even when the rows didn't. So I draw a wavy dividing line across the **whole mosaic**. Which side a tile lands on usually decides which of two sets of glazes I use.

Each set runs from dark to light. I mix neighbouring colours along the run, nudging a whole row or column towards one end. A few tiles come out much darker, some get a glaze from the other set and every so often I slip in an offcut of an entirely different colour.

Choose a plan, then change the glazes. See if you can follow one of the little offcuts from one palette to the next.

<figure class="mosaic glazes" aria-label="Try different cuts and glazes on a flat plan of the mosaic">
    <div class="plans" role="group" aria-label="Plan">
        <label><input type="radio" name="plan" value="china"><canvas width="400" height="400" aria-hidden="true"></canvas>Pair</label>
        <label><input type="radio" name="plan" value="glass"><canvas width="400" height="400" aria-hidden="true"></canvas>Steps</label>
        <label><input type="radio" name="plan" value="sea" checked><canvas width="400" height="400" aria-hidden="true"></canvas>Quilt</label>
    </div>
    <div class="firing">
        <canvas width="860" height="860" role="img" aria-label="Tiles before lighting"></canvas>
        <div class="samples">
            <select aria-label="Glaze palette">
                <option>Cobalt &amp; honey</option>
                <option>Moss &amp; jade</option>
                <option>Rust &amp; ochre</option>
                <option>Clay &amp; slate</option>
                <option>Teal &amp; coral</option>
                <option>Plum &amp; peach</option>
            </select>
            <div>First set<span></span></div>
            <div>Second set<span></span></div>
            <div>Offcuts<span></span></div>
            <div>Raised strips<span></span></div>
        </div>
    </div>
</figure>

## catching the light

That's the flat plan. In [Path Marcher](https://github.com/owmo-studio/path-marcher) I give each tile a height, tip it slightly and round the edge where the top meets the side. Light from the upper left leaves a thin shadow along one edge of a raised strip.

I tried a glossy finish. The reflections took longer to settle than they were worth. The shadows still tell me which tiles sit higher, and with a matte glaze I can get away with four samples per pixel instead of 32.

I adapted the canvas from my *Impasto* project. The threads go over and under one another, with primer filling some of the dips. I leave more of the weave open near the cut edges.

## finding a tile

[This mosaic](?seed=seed%3A149) has **1,234 tiles**. Say I'm looking straight down at a narrow gap between two of them. How do I know whether I'd see the canvas at the bottom or the sloping edge of a tile?

Path Marcher sends a ray from the camera into the scene. At each point along the ray I need to answer one question: **how far can I go without passing through anything?**

I use the same signed distance function (SDF) for every tile. Give it a point and the measurements of one tile and it tells me how far the point is from that tile's surface. The distance is positive outside, zero on the surface and negative inside. If the nearest surface is two units away, I can move two units along the ray and ask again. I do this at every step, even after the ray bounces.

Checking all 1,234 tiles every time seemed like a good way to spend the rest of January.

I tried a **bounding volume hierarchy** (BVH). I put a box around the mosaic, split the tiles into two groups along the longer side and put a box around each group. I keep splitting until each little box holds four tiles or fewer. If a box is too far away, I can skip everything in it, including all the smaller boxes.

What worked better here was a **second grid**. The first one helped me cut the tiles. This one's just for finding them. It's perfectly regular, 156 squares across and 156 down. I lay it over the finished cuts and give each square a list of nearby tiles. The row and column tell me exactly where to find the list.

**Tap or drag on the left.** Switch methods to see which tiles get checked. They're the ones in colour. Try a narrow joint, then the bare canvas.

<figure class="mosaic search" aria-label="Compare three ways to search the same mosaic">
    <div class="views">
        <div><canvas width="720" height="720" tabindex="0" role="img" aria-label="Search point on the mosaic. Tap, drag or use the arrow keys to move it."></canvas>Whole mosaic</div>
        <div><canvas width="720" height="720" role="img" aria-label="Enlarged view of the search"></canvas>8× detail</div>
    </div>
    <div class="methods" role="group" aria-label="Search method">
        <label><input type="radio" name="search" value="all"><strong>Brute force</strong><span></span></label>
        <label><input type="radio" name="search" value="tree"><strong>BVH</strong><span></span></label>
        <label><input type="radio" name="search" value="grid" checked><strong>Lookup grid</strong><span></span></label>
    </div>
    <figcaption aria-live="polite"><span></span><code hidden></code></figcaption>
</figure>

In **Lookup grid**, move the point across a large tile. Watch the numbers under the diagram. The square changes, but the same tile number keeps turning up. **That's what I register in the grid: the tile's number, not its SDF.**

## two boxes, one SDF

Forget the wonky tiles for a minute. Here's the second row of a little 4 × 4 grid. Each square is ten units across. I've put two boxes on it. **Which box is closer to the dot?**

![Squares 4 to 7 contain the lists [], [0], [0, 1] and [1]. The dot in square 6 is closer to box 1 in square 7 than to box 0 in its own square.](./boxes.svg)

The dot is in square 6 with box 0. But box 1, entirely in the next square, is closer. That's why I want both numbers on the list for square 6.

There are two jobs here. **JavaScript** makes the boxes and fills in the lists once. A **shader**, a little program running on the graphics card, reads a list every time the ray takes a step. The trick is getting the measurements from one to the other.

If you'd like to try it, put the next five blocks in order in one JavaScript module on a blank page. I'm using Vite with `@owmo/path-marcher` installed.

### 1. write the distance function

I write the shader in a language called GLSL. I keep it in a JavaScript string so I can give it to Path Marcher later.

```js
import {createRenderer} from '@owmo/path-marcher';

const boxGLSL = `
float boxDistance(vec3 p, vec4 box) {
    vec3 centre = vec3(box.xy, 0.);
    vec3 halfSize = vec3(box.zw / 2., 1.);
    vec3 q = abs(p - centre) - halfSize;
    float outside = length(max(q, 0.));
    float inside = min(max(q.x, max(q.y, q.z)), 0.);
    return outside + inside;
}
`;
```

`p` is the point I'm testing. A `vec3` holds its three coordinates, x, y and z. A `vec4` holds four numbers. For `box` I've chosen the centre's x and y, then the width and height. Both boxes are two units deep, centred on z = 0.

I measure from the centre and subtract half the size along each axis. If I'm outside, the positive parts of `q` tell me how far past the edges I've gone. If I'm inside, the value closest to zero tells me how near I am to the nearest face.

So far I haven't made a single box. I've just written a way to measure one.

### 2. register the boxes

I keep two arrays. In `boxes` I look up a box by number and get its measurements. In `buckets` I look up a square by number and get the list of boxes to check.

I wrote `addBox` to fill in both. I add 2.5 units of **reach** to each side when I work out which squares to include. Those are the dashed lines in the drawing. The box itself stays the same size.

```js
const boxes = [];
const buckets = Array.from({length: 16}, () => []);
const cell = n => Math.max(0, Math.min(3, Math.floor(n / 10)));
const reach = 2.5;

function addBox(x, y, width, height) {
    const id = boxes.length;
    boxes.push([x, y, width, height]);

    const dx = width / 2 + reach;
    const dy = height / 2 + reach;
    for (let j = cell(y - dy); j <= cell(y + dy); j++) {
        for (let i = cell(x - dx); i <= cell(x + dx); i++) {
            buckets[j * 4 + i].push(id);
        }
    }
}

addBox(20, 15, 10, 4); // box 0
addBox(33, 15,  4, 4); // box 1
```

`cell` turns a position into a column or row. I start counting at zero, so the first row contains squares 0 to 3, the second 4 to 7 and so on.

Follow the second call to `addBox`. There's already one box, so the new one gets the number `1`. I store `[33, 15, 4, 4]` in `boxes[1]`.

Its left edge is at x = 31. With the extra reach I get as far left as 28.5, just across the line at 30. So I put `1` in both lists. Now `buckets[6]` is `[0, 1]` and `buckets[7]` is `[1]`.

### 3. give the shader both arrays

The shader can't read my JavaScript arrays. It **can** read a texture. I usually think of a texture as a picture, but I can use the four slots for red, green, blue and alpha to store measurements instead.

That's handy. One box fits in one pixel. I'll make the `boxes` texture one pixel wide, with a row for each box. I'll make `buckets` the same shape as the grid, one pixel per square.

```js
const lists = buckets.map(ids => {
    if (ids.length > 3) throw Error('This square needs more room');
    return [ids.length, ids[0] ?? 0, ids[1] ?? 0, ids[2] ?? 0];
});

function texture(width, height, rows) {
    return {
        width, height, format: 'rgba16f', filter: 'nearest',
        data: new Float32Array(rows.flat())
    };
}

const textures = {
    boxes: texture(1, boxes.length, boxes),
    buckets: texture(4, 4, lists)
};
```

I use the first slot in each square for the **count**. That leaves room for three box numbers. Here's exactly what the shader will read for the dot, counting columns and rows from zero.

| JavaScript | Texture (column, row) | Four numbers |
| --- | --- | --- |
| `lists[6]` | `buckets` (2, 1) | `2, 0, 1, 0` |
| `boxes[0]` | `boxes` (0, 0) | `20, 15, 10, 4` |
| `boxes[1]` | `boxes` (0, 1) | `33, 15, 4, 4` |

The `2` at the start of the first row says “read the next two numbers”. That's how I know the first zero is a box and the last zero is just padding.

### 4. look up a square and measure its boxes

Path Marcher calls a function named `map` at each step along a ray. This is where the two arrays and `boxDistance` finally meet. Each call to `texelFetch` reads one pixel at the given column and row.

I start with a distance of `reach` and a box number of −1, meaning “no box yet”. Then I try to beat that distance.

```js
const mapGLSL = `
SDF map(vec3 p) {
    SDF best = SDF(float(${reach}), vec3(-1.));
    ivec2 cell = ivec2(clamp(floor(p.xy / 10.), 0., 3.));
    ivec4 list = ivec4(texelFetch(buckets, cell, 0));

    for (int i = 1; i <= list.x; i++) {
        int id = list[i];
        vec4 box = texelFetch(boxes, ivec2(0, id), 0);
        float d = boxDistance(p, box);
        if (d < best.dist) {
            best = SDF(d, vec3(float(id), 0., 0.));
        }
    }
    return best;
}
`;
```

Try it at the dot, `p = (29, 15, 0)`.

1. Divide 29 and 15 by ten and round down. I'm in column 2, row 1. That's square `1 × 4 + 2 = 6`.
2. Read `buckets` at (2, 1). The count, `list.x`, is two, so I go round the loop twice, with `id` equal to 0 and then 1.
3. Box 0 ends at x = 25. That's four units away. Box 1 starts at x = 31. That's **two units away**.

On that second trip through the loop, `texelFetch(boxes, ivec2(0, 1), 0)` gives me the four numbers I put into `addBox(33, 15, 4, 4)`. So the call to `boxDistance(p, box)` is really **`boxDistance(p, vec4(33, 15, 4, 4))`**.

I keep the shortest distance and the box number together in `best`. At the dot I get a distance of 2 and box number 1. What if the list is empty? I can still move 2.5 units. Anything closer would have made the list. **I never step further than the reach I used to build the grid.**

### 5. put it together in Path Marcher

I give Path Marcher the two functions as one string in `scene.map`. When I call `createRenderer`, it uploads the data in `scene.textures` to the graphics card. That's why the shader can read `boxes` and `buckets` by name.

When a ray hits a box, I get its number back in `hit.matID.x` and use it to pick the colour.

```js
const canvas = document.createElement('canvas');
canvas.width = 600;
canvas.height = 180;
document.body.append(canvas);

const scene = {
    map: boxGLSL + '\n' + mapGLSL,
    textures,
    camera: {
        position: [20, 15, 20], lookAt: [20, 15, 0],
        orthoScale: 12
    },
    getMaterial: `
        Material getMaterial(Hit hit) {
            Material m = newMaterial();
            m.albedo = hit.matID.x == 0.
                ? vec3(.02, .4, .42)
                : vec3(.95, .35, .16);
            return m;
        }
    `
};

await createRenderer(canvas, {scene, maxSamples: 8}).render();
```

Try changing the second call to `addBox(35, 15, 4, 4)` and running it again. The orange box moves two units to the right. Its dashed outline no longer reaches square 6, so `buckets[6]` is down to `[0]`. I haven't changed a line of the shader.

## back to the mosaic

For a tile I use its four corners to find the squares it reaches. Some lists have more than three tiles, so I give each square [enough pixels for the longest list](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/27/indexing.ts). I only read another pixel if the count says I need it.

Instead of `boxes` I have a texture called `stones`. Each tile still gets one row. The first three pixels describe the shape. If the ray hits that tile, [the shader](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/27/scene.ts) reads the fourth for its colour and roughness.

```glsl
int id = int(hit.matID.x);
vec4 glaze = texelFetch(stones, ivec2(3, id), 0);
```

Originally I let a ray step as far as the height of the tallest strip. When I made the relief deeper, that put a lot of extra tiles on the lists. It was quicker to take a few more steps through empty air and check fewer tiles near the surface.

## was it faster?

The diagram counts checks at one point in the flat plan, with a fixed search distance. In 3D, finding a closer surface can let the BVH skip more boxes. So I [timed both versions](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/27/benchmark.ts) drawing the same mosaic on the GPU.

<figure class="mosaic timings" aria-label="GPU render times, shorter is faster">
    <div>BVH<span></span><strong>229 ms</strong></div>
    <div>Grid<span></span><strong>68 ms</strong></div>
    <figcaption>Apple M1 Pro · 512 × 512 · two samples per pixel for both tests. Median of five runs after warm-up, including reading the pixels back.</figcaption>
</figure>

**The pictures matched pixel for pixel.** The BVH saves a lot of distance checks, but I still have to walk down the tree. In [the lookup grid](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/27/indexing.ts) the average list has just **two tiles**, counting empty squares. The longest has 11. Up to three tile numbers and the count fit in a single texture read.

It helps that a mosaic is so shallow. Stack a hundred tiles on top of one another and they'd all be on the same list. [What if the grid had a third dimension?](https://github.com/owmo-studio/path-marcher/issues/148)
