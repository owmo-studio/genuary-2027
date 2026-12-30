---
agent: Claude
libraries: []
algorithmic: true
---

It's New Year's Eve, 1999, and nobody turned the computer off. The desktop works for two and a half seconds. Then the date rolls over to a year that doesn't exist, and the late 90s erupt from the screen.

![The same desktop before midnight, just after it and in full chaos](./stages.png)

## features

### What changes each time

- **Desktop:** one of six colour themes and seven kinds of wallpaper, with three to five programs left open from a set of ten.
- **Date:** one of six ways to get the year wrong, such as 1/1/19100.
- **Crash:** two kinds of failure take over, a few support them and some never happen.
- **Screen savers:** two or three open during the crash, from a set of six. One is usually a smiley that watches your mouse.
- **Cursor:** one of eight, and each wrecks what it touches.
- **Monitor:** each has its own amount of tearing, colour split and bad memory.

### What you can do

- **Before midnight:** drag, minimise, maximise and close windows. Open icons, move them or drop them in the Trash. Use the Begin menu and the taskbar.
- **After midnight:** all of it still works, badly. Dragged windows leave trails, and closing one brings more trouble.
- **Once it settles:** nothing new appears until you click.

## how it works

The desktop is never broken, only the picture of it is. A perfect copy keeps running out of sight while the crash wrecks what reaches the screen. Everything is drawn in code on a 640 × 480 canvas, then sent through a shader that acts as the monitor. That includes the icons, which are canvas shapes snapped to a short list of colours, and the 5 × 7 pixel font, which is stored as hex.

The snippets below are trimmed to the idea. The full versions are in [`crash.ts`](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/02/crash.ts), [`shell.ts`](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/02/shell.ts) and [`crt.ts`](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/02/crt.ts).

### 1. Keep a good copy

![An intact desktop beside a wrecked one. One window is repainted from the first to the second](./graphics/good-copy.svg)

The crash only ever draws on `wreck`. A coarse grid tracks how much of it is covered, and when that passes about 60%, the system repaints a window, the taskbar or a random patch from the good copy. That keeps roughly a third of the desktop readable, however long it runs.

```ts
function repaint() {
    const damaged = damage.filter(cell => cell === 1).length;
    if (damaged / damage.length < limit) return;
    const {x, y, w, h} = random.pick(desktop.landmarks);
    wreck.drawImage(desktop.canvas, x, y, w, h, x, y, w, h);
    mark(x, y, w, h, 0); // This area is clean again.
}
```

**Use it for** anything that decays or fills up over time but has to stay recognisable.

### 2. Copy pixels to the wrong place

![Three windows with moved pixels in orange: a strip shifted sideways, columns sliding down and a row stretched to the right](./graphics/wrong-place.svg)

Most of the glitches draw nothing new. They copy part of the canvas back on to itself at the wrong address, so they always match what's there and look like a fault, not an effect. In these graphics, orange marks the pixels that moved.

```ts
// Slip: a strip lands a few columns over.
const shift = random.integer(1, 5) * 8;
ctx.drawImage(canvas, x, y, w, h, x + shift, y, w, h);

// Melt: a column slides down over itself.
ctx.drawImage(canvas, x, y, w, h - drop, x, y + drop, w, h - drop);

// Smear: one column of pixels stretches sideways.
ctx.drawImage(canvas, x, y, 1, h, x, y, w, h);
```

Snapping to 8 or 16 pixels matters. Real video memory fails in blocks, and unaligned copies look like a blur.

**Use it for** glitches on any canvas. It needs detail to work with, so it does nothing on flat colour. Create the canvas with `willReadFrequently: true` to keep hundreds of small copies cheap.

### 3. Pace the chaos with a table

![Six failures over time. Slips start with the first glitch and fatal errors start last. All of them stop at 10.7 seconds](./graphics/pacing.svg)

Each failure has a rate and a point in the ramp where it starts. Small faults come first and the loud ones wait. Each artwork also gives every failure a strength, which can be zero, so crashes have different characters.

```ts
const FAILURES = {
    slips: {rate: 0.3, from: 0},
    popups: {rate: 0.08, from: 0.24},
    melt: {rate: 1.3, from: 0.55},
    fatal: {rate: 0.012, from: 0.7},
};

for (const [name, {rate, from}] of Object.entries(FAILURES)) {
    if (level < from) continue;
    const eased = ((level - from) / (1 - from)) ** 1.3;
    const chance = Math.min(1, rate * strength[name] * eased);
    if (random.chance(chance)) strike[name]();
}
```

After about eleven seconds the rates drop to zero. What still moves is drawn over the wreck without changing it, so it can loop forever without piling up.

**Use it for** any system that builds. The whole arc can be tuned from one table.

### 4. Forget to repaint

![A window dragged diagonally twice. Early on it leaves a few scraps behind, and later it leaves a solid trail](./graphics/trails.svg)

When a program froze in the 90s, dragging a window over it left a trail. Here, each tile behind a dragged window is either repainted from the good copy or skipped. The number skipped grows with the crash.

```ts
const isLost = (i, j) => (i * 73 + j * 151) % 100 < 12 + level * 80;

for (const {i, j, x, y, w, h} of tilesBehind(window)) {
    if (isLost(i, j)) continue;
    wreck.drawImage(desktop.canvas, x, y, w, h, x, y, w, h);
}
```

The choice comes from the tile's position, not a random number. A tile that fails keeps failing, so the trail holds together as the window moves.

**Use it for** drag trails, or for any reveal that should break up in patches.

### 5. Break the signal, then add the glass

![A desktop with misplaced tiles, then the same picture curved and covered in scanlines](./graphics/two-passes.svg)

The monitor is two shader passes. The first works at 640 × 480 and does the expensive part: dithering to the 216-colour web palette, torn rows and failing sections. The second runs at full size and only adds what belongs to the glass, such as the curve, scanlines and glow.

```glsl
// Pass 1, 640 × 480: a failing section reads the wrong tiles.
vec2 slip = floor(vec2(hash(tile), hash(tile.yx + 5.)) * 9.) - 4.;
p += slip * vec2(16., 8.);

// Pass 2, full size: curve the glass, then darken between the rows.
vec2 curved = n * (1. + vec2(.016, .024) * n.yx * n.yx);
float gap = .5 + .5 * cos(PI * (row - 1.));
color *= 1. - gap * mix(.62, .4, brightness);
```

The first version did all of this for every pixel on the display. Splitting it, and capping the resolution, took a 6K window from about 41 ms a frame to 5.

**Use it for** any low-resolution look on a large screen. The glow is almost free too, since it's read from the first pass's mipmaps.
