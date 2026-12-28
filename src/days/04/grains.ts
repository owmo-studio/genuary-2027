/**
 * The starch grains of the plate. One square of packed grains tiles the whole plate. Only the shapes repeat, every
 * TILE grains: the colour, thickness and dye of each grain come from its place on the plate, in plate.glsl.ts.
 * One unit is the average distance between grains, 11 micrometres at 2,309 grains per inch.
 * Real plates had about 2,000 per inch. These sit a little closer, which makes a quieter picture.
 */

export const TILE = 64;
export const GRAINS_PER_INCH = 2309;
const TEXELS = 32;

export interface Grains {
    size: number;
    /** Distance to the edge of the nearest grain, negative inside it. */
    edge: Float32Array;
    /** How far out a point lies in that grain, from 0 in its middle to about 1 at its rim. */
    out: Float32Array;
    /** The number of that grain, in two bytes. */
    ids: Uint8Array;
}

function makeRandom(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** The shortest way across the tile, which wraps around. */
const wrap = (d: number) => d - TILE * Math.round(d / TILE);

export function makeGrains({seed = 7, spread = 1.22, gap = 0.0, corner = 0.05} = {}): Grains {
    const random = makeRandom(seed);
    const count = TILE * TILE;
    const x = new Float64Array(count), y = new Float64Array(count), r = new Float64Array(count);
    for (let i = 0; i < count; i++) {
        // Start loosely spread out, so that no large hole repeats across the plate.
        x[i] = (i % TILE) + 1.4 * random();
        y[i] = Math.floor(i / TILE) + 1.4 * random();
        // Lumière sieved for grains 10 to 15 micrometres wide. Most are in between, and a few smaller ones got through.
        // These sizes are for grains 12.7 micrometres apart, and the plate shrinks them all a little.
        // A few large ones did too, which stand out in microscope photos.
        const sieve = random();
        const micrometres = sieve < 0.16 ? 6.5 + 3.5 * random() : sieve < 0.985 ? 10 + 2.5 * (random() + random()) : 17 + 5 * random();
        r[i] = micrometres / 12.7 / 2;
    }

    // Push overlapping grains apart until they lie side by side, as they do in one layer on the glass.
    const cells: number[][] = Array.from({length: count}, () => []);
    const fill = () => {
        for (const cell of cells) cell.length = 0;
        for (let i = 0; i < count; i++) {
            x[i] = ((x[i] % TILE) + TILE) % TILE;
            y[i] = ((y[i] % TILE) + TILE) % TILE;
            cells[(Math.floor(y[i]) % TILE) * TILE + (Math.floor(x[i]) % TILE)].push(i);
        }
    };
    const near = (cx: number, cy: number) => cells[((cy + TILE) % TILE) * TILE + ((cx + TILE) % TILE)];
    for (let pass = 0; pass < 90; pass++) {
        fill();
        // Give each grain extra room at first, which closes most of the larger gaps.
        const room = pass < 60 ? 1.14 : 1;
        for (let i = 0; i < count; i++) {
            const cx = Math.floor(x[i]), cy = Math.floor(y[i]);
            for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) for (const j of near(cx + ox, cy + oy)) {
                if (j <= i) continue;
                const dx = wrap(x[j] - x[i]), dy = wrap(y[j] - y[i]);
                const distance = Math.hypot(dx, dy) || 1e-6;
                const overlap = (r[i] + r[j]) * room - distance;
                if (overlap <= 0) continue;
                const push = (0.45 * overlap) / distance;
                x[i] -= dx * push; y[i] -= dy * push;
                x[j] += dx * push; y[j] += dy * push;
            }
        }
    }
    fill();

    // Pressing spreads each grain, a little more one way than the other and never quite evenly.
    const bend = Array.from({length: count}, () => {
        const oval = random() < 0.12 ? 0.14 + 0.1 * random() : 0.1 * random(), three = 0.05 * random(), five = 0.05 * random();
        const a = random() * 7, b = random() * 7, c = random() * 7;
        return [oval * Math.cos(a), oval * Math.sin(a), three * Math.cos(b), three * Math.sin(b), five * Math.cos(c), five * Math.sin(c)];
    });
    for (let i = 0; i < count; i++) r[i] *= spread;

    const size = TILE * TEXELS;
    const edge = new Float32Array(size * size);
    const out = new Float32Array(size * size);
    const ids = new Uint8Array(size * size * 2);
    const close: number[] = [];
    for (let cy = 0; cy < TILE; cy++) for (let cx = 0; cx < TILE; cx++) {
        close.length = 0;
        for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) for (const i of near(cx + ox, cy + oy)) {
            const dx = Math.max(0, Math.abs(wrap(x[i] - cx - 0.5)) - 0.5), dy = Math.max(0, Math.abs(wrap(y[i] - cy - 0.5)) - 0.5);
            if (Math.hypot(dx, dy) - 1.3 * r[i] < 0.6) close.push(i);
        }
        for (let ty = 0; ty < TEXELS; ty++) for (let tx = 0; tx < TEXELS; tx++) {
            const px = cx + (tx + 0.5) / TEXELS, py = cy + (ty + 0.5) / TEXELS;
            let first = 9, second = 9, id = 0, middle = 0;
            for (const i of close) {
                const dx = wrap(px - x[i]), dy = wrap(py - y[i]);
                const distance = Math.sqrt(dx * dx + dy * dy);
                if (distance - 1.3 * r[i] > second) continue;
                const c = dx / (distance + 1e-6), s = dy / (distance + 1e-6);
                const c2 = c * c - s * s, s2 = 2 * c * s, c3 = c2 * c - s2 * s, s3 = s2 * c + c2 * s, c5 = c3 * c2 - s3 * s2, s5 = s3 * c2 + c3 * s2;
                const b = bend[i];
                const away = distance - r[i] * (1 + b[0] * c2 + b[1] * s2 + b[2] * c3 + b[3] * s3 + b[4] * c5 + b[5] * s5);
                if (away < first) { second = first; first = away; id = i; middle = distance / r[i]; } else if (away < second) second = away;
            }
            // Where two grains meet, they press flat against each other. Elsewhere the outline stays round.
            const wall = (first - second + gap) / 2;
            const h = Math.max(corner - Math.abs(first - wall), 0) / corner;
            const at = (cy * TEXELS + ty) * size + cx * TEXELS + tx;
            edge[at] = Math.max(first, wall) + (h * h * corner) / 4;
            out[at] = middle;
            ids[at * 2] = id & 255;
            ids[at * 2 + 1] = id >> 8;
        }
    }
    return {size, edge, out, ids};
}
