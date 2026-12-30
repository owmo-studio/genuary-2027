import type {Random} from '@owmo/engine';
import {extendPerimeter} from './perimeter';
import {between, mix, project, sections, type Point, type Quad} from './sections';

export interface Tile {
    corners: Quad;
    height: number;
    slope: Point;
    bevel: number;
    colour: number[];
    roughness: number;
}

// Each firing has two runs of related glazes, from dark to light, and a handful
// of contrasting offcuts. The last two colours are for the raised lines.
export const kilns = [
    ['102756 19468e 306bb3 609bcd a1c7dd e2e9dc', '9d4a21 c97a22 e9a429 f8ce55 f7de92 f9efca', '1b818a eb6534 fff2d5', '151b31 f5e1b3'],
    ['17332d 31554a 648063 98ac72 c9ce80 e6e3b3', '104849 26726b 51978b 8dbca4 bad6bb e1edd9', 'd6c439 e89738 f4ecc7', '202524 f4d685'],
    ['481f35 883536 bd4830 db6b27 e7a044 f3cd84', '444337 838344 b4a343 d8be58 e5d288 f6ecc5', '493755 476c68 f87743', '332037 f4dfa7'],
    ['473e42 867374 b69e92 d7c8b9 ece0cf f9efde', '414454 747685 9899ab bcbec8 dddbd9 f8f5ec', 'c69051 e8c693 74614f', '2c2527 fef5db'],
    ['123d54 136175 168b94 3cb8ae 99d7c0 dbe6d2', '922849 cc4551 e36b58 f29977 f4bd8c fbdcb0', 'ffc43d b72157 2f4453', '1d2937 ffd467'],
    ['24223e 483868 685479 96799b bda6b5 e1cdd1', '733555 ae475b d46165 e0856c eeae75 f5d191', '197f87 e8b635 fff0cd', '241f31 fbdfa1'],
];

const clamp = (t: number) => Math.max(0, Math.min(1, t));

function glazes(r: Random, kiln: string[]) {
    const [cool, warm, accents, ink] = kiln.map(row => row.split(' ').map(hex =>
        [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)));
    const angle = r.uniform(0, 2 * Math.PI);
    const phase = r.uniform(0, 6);
    const bands = r.uniform(5, 13);
    const contrast = r.uniform(.6, 1.2);
    const accentsRate = r.uniform(.018, .065);
    const glaze = r.uniform(.32, .55);
    const firing = r.fork('dark pieces');
    const darkShare = firing.uniform(.072, .15);
    // A region gets a set of related colours. Its edges follow whole groups of
    // cells, but a few pieces from the other tray find their way in.
    return (u: number, v: number, column: number, row: number, strip?: number) => {
        const x = u - .5, y = v - .5;
        const side = x * Math.cos(angle) + y * Math.sin(angle);
        const tide = Math.sin(bands * v + phase + 3 * u) + .7 * Math.cos(9 * u - 4 * v + phase);
        const zone = side * 1.8 + tide * .31 + column * .35 + row * .15;
        const onCoolSide = zone + r.jitter(0, .18) > 0;
        const ramp = onCoolSide !== r.chance(.045) ? cool : warm;
        const light = .53 + contrast * (.22 * Math.sin(8 * side - phase) + .14 * tide + column + row);
        const t = 5 * clamp(r.chance(.105) ? r.uniform() : light + r.jitter(0, .15));
        const i = Math.min(4, Math.floor(t));
        const pigment = strip !== undefined ? ink[strip] : r.chance(accentsRate) ? r.pick(accents) :
            ramp[i].map((a, c) => mix(a, ramp[i + 1][c], t - i));
        // Pull an occasional piece towards the deepest colour in its own
        // family. Don't consume a number meant for the next tile's glaze.
        const dark = strip === undefined && firing.chance(darkShare) ? firing.uniform(.44, .82) : 0;
        const value = r.jitter(1, strip === undefined ? .055 : .21) * (1 - .26 * dark);
        return {
            colour: pigment.map((c, j) => clamp(r.jitter(mix(c, ramp[0][j], dark) * value, .019))),
            roughness: r.jitter(glaze, .12),
        };
    };
}

interface Line {from: number; to: number; ink: number}

// Allocate a few thin lanes across the grid. Only part of each lane will be raised.
function lanes(r: Random, count: number, across: number, number: number) {
    const lines = new Map<number, Line>();
    for (let n = 0; n < number; n++) {
        const i = Math.floor(1 + (count - 2) * (n + r.uniform(.15, .85)) / number);
        const from = r.integer(0, Math.floor(across * .65));
        lines.set(i, {from, to: Math.min(across, from + r.integer(Math.min(5, Math.ceil(across * .4)), Math.ceil(across * .72))), ink: +r.chance(.21)});
    }
    return lines;
}

function divisions(r: Random, n: number, length: number, lines: Map<number, Line>, wave: number) {
    const frequency = Math.min(n / 8, r.uniform(1.3, 3.1)) * 2 * Math.PI;
    const phase = r.uniform(0, 6);
    const cuts = [0];
    for (let i = 0; i < n; i++) {
        const scale = 1 + wave * Math.sin(phase + i * frequency / n);
        cuts.push(cuts[i] + (lines.has(i) ? r.uniform(.19, .31) : r.uniform(.68, 1.32) * scale));
    }
    return cuts.map(x => length * x / cuts[n]);
}

// The grid is shared. A change to one corner affects the four neighbours,
// so they can all lean without opening a large hole in the middle.
function lattice(r: Random, xs: number[], ys: number[], vertical: Map<number, Line>, horizontal: Map<number, Line>) {
    function shift(axis: number[], i: number, j: number, lines: Map<number, Line>) {
        const lane = lines.has(i) ? i : i - 1;
        const width = Math.min(axis[i + 1] - axis[i] || 1, axis[i] - axis[i - 1] || 1, 1.3);
        // The two sides of a strip travel together, but not quite in parallel.
        if (lines.has(lane)) return .07 * Math.sin(.31 * j + lane) + width * r.jitter(0, .115);
        const lean = .075 * Math.sin(j * .57 + i * .73) + .044 * Math.sin(i * .39 - j * .87);
        const offset = width * r.jitter(lean, .111);
        if (i === 0) return Math.max(-.055, offset);
        if (i === axis.length - 1) return Math.min(.055, offset);
        return offset;
    }
    return ys.map((y, j) => xs.map((x, i): Point => [
        x + shift(xs, i, j, vertical), y + shift(ys, j, i, horizontal),
    ]));
}

export function makeMosaic(random: Random, palette?: string[]): Tile[] {
    const glaze = random.fork('glaze');
    // Always make the draw. Swapping glazes in the write-up shouldn't
    // change the position of the colour fields or any subsequent choices.
    const kiln = glaze.pick(kilns);
    const fire = glazes(glaze, palette ?? kiln);
    const grids = sections(random.fork('sections'));
    const lines = random.fork('lines');
    // Distribute a handful of strokes over the *whole* picture, even
    // when it breaks into a dozen small grids.
    const vertical = lines.integer(3, 6), horizontal = lines.integer(2, 5);
    const tiles = grids.flatMap((outline, i) => {
        const share = (n: number, k: number) => Math.floor((k + 1) * n / grids.length) - Math.floor(k * n / grids.length);
        return fillSection(outline, random.fork('section ' + i), fire,
            share(vertical, i), share(horizontal, grids.length - 1 - i));
    });
    const fitted = extendPerimeter(tiles, random.fork('perimeter'));
    const relief = random.fork('relief');
    const depth = relief.chance(.42) ? relief.uniform(.74, 1) : relief.uniform(.12, .41);
    const phase = relief.uniform(0, 6);
    for (const tile of tiles) {
        const [x, y] = between(tile.corners[0], tile.corners[2], .5);
        const ridge = .5 + .5 * Math.sin(.56 * x + 1.9 * Math.sin(.4 * y) + phase);
        const rise = tile.height > .26 ? relief.uniform(.11, .16) :
            .096 * ridge * ridge + .13 * relief.uniform() ** 3;
        tile.height += .019 + depth * rise;
    }
    return fitted;
}

// All sections share the palette and its broad colour fields. They don't
// share a single cut, so neither the courses nor the strips need to meet.
function fillSection(outline: Quad, random: Random, fire: ReturnType<typeof glazes>, up: number, across: number) {
    const layout = random.fork('layout'), cut = random.fork('cut');
    const length = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const w = (length(outline[0], outline[1]) + length(outline[2], outline[3])) / 2;
    const h = (length(outline[1], outline[2]) + length(outline[3], outline[0])) / 2;
    const cols = Math.max(3, Math.round(w * layout.uniform(.53, .9)));
    const rows = Math.max(3, Math.round(h * layout.uniform(.72, 1.18)));
    const vertical = lanes(layout, cols, rows, Math.min(cols - 2, up));
    const horizontal = lanes(layout, rows, cols, Math.min(rows - 2, across));
    const xs = divisions(layout, cols, w, vertical, layout.uniform(.1, .37));
    const ys = divisions(layout, rows, h, horizontal, layout.uniform(.3, .61));
    const points = lattice(layout, xs, ys, vertical, horizontal);
    const column = xs.map(() => layout.jitter(0, .16));
    const row = ys.map(() => layout.jitter(0, .1));
    const gap = layout.uniform(.057, .09);
    const split = layout.uniform(.1, .38);
    const tone = layout.jitter(0, .12);
    const tiles: Tile[] = [];

    function lay(q: Quad, i: number, j: number, strip?: number) {
        const [a, b, c, d] = q;
        const width = (b[0] - a[0] + c[0] - d[0]) / 2;
        const height = (d[1] - a[1] + c[1] - b[1]) / 2;
        const narrow = Math.min(width, height);
        const joint = Math.min(narrow * .24, gap * cut.uniform(.68, cut.chance(.09) ? 2.65 : 1.36));
        // Take different amounts off either end of each straight cut. Work
        // along the two adjacent edges, including the ones that slope sharply.
        const corners = q.map((p, k): Point => {
            const xSide = q[k ^ 1], ySide = q[k ^ 3];
            const dx = Math.min(.25, joint * cut.uniform(.05, 1.17) / width);
            const dy = Math.min(.25, joint * cut.uniform(.05, 1.17) / height);
            const x = p[0] + dx * (xSide[0] - p[0]) + dy * (ySide[0] - p[0]);
            const y = p[1] + dx * (xSide[1] - p[1]) + dy * (ySide[1] - p[1]);
            return project(outline, x / w, y / h);
        }) as Quad;
        const centre = between(corners[0], corners[2], .5);
        const tilt = strip === undefined ? .083 : .045;
        // A section can taper to a very narrow end. Size the rolled edge
        // from the actual cut there, not from the unprojected grid.
        const shortest = Math.min(...corners.map((p, i) => length(p, corners[(i + 1) % 4])));
        const slope = (axis: number) => {
            const values = corners.map(p => p[axis]);
            return cut.jitter(0, tilt / Math.max(1, Math.max(...values) - Math.min(...values)));
        };
        tiles.push({
            corners,
            height: strip !== undefined ? cut.uniform(.285, .342) : cut.uniform(.086, .173),
            slope: [slope(0), slope(1)],
            bevel: Math.min(shortest * .205, cut.uniform(.048, .092)),
            ...fire(.5 + centre[0] / 32, .5 + centre[1] / 32, column[i] + tone, row[j], strip),
        });
    }

    const used = new Set<number>();
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        if (used.has(j * cols + i)) continue;
        const v = vertical.get(i), h = horizontal.get(j);
        const upright = v && j >= v.from && j < v.to;
        const line = upright ? v : h && i >= h.from && i < h.to ? h : undefined;
        let right = i + 1, top = j + 1;
        if (line) {
            // Break a long stroke into raised lengths. Stop at a crossing
            // instead of putting two strips through each other.
            const end = Math.min(line.to, (upright ? j : i) + cut.integer(2, 6));
            if (upright) top = end;
            else while (right < end && !vertical.has(right)) right++;
        }
        for (let y = j; y < top; y++) for (let x = i; x < right; x++) used.add(y * cols + x);
        const a = points[j][i], b = points[j][right], c = points[top][right], d = points[top][i];
        if (!line && !v && !h && xs[right] - xs[i] > .85 && cut.chance(split)) {
            const t = cut.uniform(.23, .77);
            const ab = between(a, b, t), dc = between(d, c, cut.jitter(t, .09));
            lay([a, ab, dc, d], i, j);
            lay([ab, b, c, dc], i, j);
        } else lay([a, b, c, d], i, j, line?.ink);
    }
    return tiles;
}
