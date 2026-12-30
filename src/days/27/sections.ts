import type {Random} from '@owmo/engine';

export type Point = [number, number];
export type Quad = [Point, Point, Point, Point];

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const between = (a: Point, b: Point, t: number): Point => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
export const project = ([a, b, c, d]: Quad, u: number, v: number) => between(between(a, b, u), between(d, c, u), v);

// A sloping cut has a different position at either end. Each side of the
// cut can pull back independently, leaving a wedge of exposed linen.
function divide(r: Random, n: number, slope: number) {
    return Array.from({length: n + 1}, (_, i): Point => {
        if (i === 0 || i === n) return [i / n, i / n];
        const centre = (i + r.jitter(0, .155)) / n;
        const tilt = r.jitter(0, slope) / n;
        return [centre - tilt, centre + tilt];
    });
}

export function sections(r: Random): Quad[] {
    const style = r.pick(['whole', 'faults', 'quilt', 'pair', 'steps', 'quilt'] as const);
    const turn = r.chance();
    const half = style === 'whole' && r.chance() ? r.uniform(11.5, 14.5) : 16;
    const count = {whole: 1, faults: r.integer(3, 6), quilt: r.integer(2, 4), pair: 2, steps: r.integer(3, 5)}[style];
    const seams = divide(r, count, style === 'faults' ? .15 : .067);
    const joints = r.fork('join');
    const tight = joints.chance(style === 'faults' ? .2 : .54);
    const pad = tight ? .0028 : .008;
    const lift = tight ? .009 : .055;
    const openings = seams.map((_, i): Point => {
        if (i === 0 || i === count) return [0, 0];
        if (tight) return [.084, .084];
        const taper = style === 'faults' || style === 'pair';
        const space = taper ? joints.uniform(.56, 1.17) : joints.uniform(.16, .37);
        const pinch = taper ? joints.uniform(.06, .18) : space;
        return joints.chance() ? [space, pinch] : [pinch, space];
    });
    const out: Quad[] = [];
    for (let k = 0; k < count; k++) {
        const trim = style === 'steps' ? 7 : style === 'whole' ? 0 : style === 'pair' ? 4.5 : 2;
        const left = -16 + r.uniform(0, trim), right = 16 - r.uniform(0, trim);
        function end(x: number, i: number, direction: number): Point {
            const t = (x + 16) / 32;
            const y = mix(...seams[i], t);
            const other = mix(...seams[i + direction], t);
            const available = Math.abs(other - y) * 2 * half;
            const space = Math.min(mix(...openings[i], t), .19 * available);
            return [x, (2 * y - 1) * half + direction * space];
        }
        const band: Quad = [end(left, k, 1), end(right, k, 1), end(right, k + 1, -1), end(left, k + 1, -1)];
        const parts = style === 'quilt' ? r.integer(2, 3) : 1;
        const joins = divide(r, parts, .056);
        for (let i = 0; i < parts; i++) {
            const a = joins[i], b = joins[i + 1];
            const corners: Quad = parts === 1 ? band : [
                project(band, a[0] + pad, r.uniform(0, lift)),
                project(band, b[0] - pad, r.uniform(0, lift)),
                project(band, b[1] - pad, r.uniform(1 - lift, 1)),
                project(band, a[1] + pad, r.uniform(1 - lift, 1)),
            ];
            if (turn) for (const p of corners) [p[0], p[1]] = [-p[1], p[0]];
            // Start the local grid on the short side in some patches.
            if (parts > 1 && r.chance()) corners.push(corners.shift()!);
            out.push(corners);
        }
    }
    return out;
}
