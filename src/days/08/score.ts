// All measurements are in the machine's frame, with the spindle at (0, 0).
export const rail = 484;
export const nib = 49; // distance below the centre of the bridge
export const paperEdge = 274;
const margin = 38;
export const extent = paperEdge - margin;
export type Point = [number, number];
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));

export function rotate(x: number, y: number, angle: number): Point {
    return [Math.cos(angle) * x - Math.sin(angle) * y, Math.sin(angle) * x + Math.cos(angle) * y];
}

// The four halves of the sheet overlap. Each quarter gets two directions.
// The pen can only rule across the bridge, so turn the paper, not the pen.
const a = extent;
const passes = [
    {angle: -3 * Math.PI / 4, bounds: [-a, -a, a, 0]},
    {angle: -Math.PI / 2, bounds: [-a, -a, 0, a]},
    {angle: -Math.PI / 4, bounds: [-a, 0, a, a]},
    {angle: 0, bounds: [0, -a, a, a]},
];

export const score = passes.flatMap(({angle, bounds: [l, t, r, b]}, socket) => {
    const corners = [rotate(l, t, angle), rotate(r, t, angle), rotate(r, b, angle), rotate(l, b, angle)];
    const heights = corners.map(p => p[1]);
    const top = Math.min(...heights);
    const bottom = Math.max(...heights);
    const count = Math.round((bottom - top) / 12.2);

    // Clip horizontal rulings to the rotated rectangle. Return along the next line.
    return Array.from({length: count}, (_, i) => {
        const y = mix(top, bottom, (i + .5) / count);
        const cross: number[] = [];
        corners.forEach(([x0, y0], j) => {
            const [x1, y1] = corners[(j + 1) % corners.length];
            if ((y0 < y) !== (y1 < y)) cross.push(mix(x0, x1, (y - y0) / (y1 - y0)));
        });
        cross.sort((x, y) => x - y);
        if (i % 2) cross.reverse();
        const [from, to] = cross;
        return {socket, angle, from, to, y, seconds: .58 + Math.abs(to - from) / 314};
    });
});

export type Phase = 'draw' | 'feed' | 'exhibit' | 'load';
const ease = (t: number) => t * t * (3 - 2 * t);
// Park between the counter and the paper, just clear of the corner clips.
const park = {x: -174, y: -256, angle: 0};

export function duration(index: number, phase: Phase) {
    if (phase === 'draw') return score[index].seconds;
    if (phase === 'exhibit') return 12;
    if (phase === 'load') return 1.6;
    return score[index].socket === score[index + 1]?.socket ? .24 : 2.75;
}

// This is all the motor knows. It never reads back the position of the paper or feeds.
export function motor(index: number, phase: Phase, seconds: number) {
    const line = score[index];
    const t = clamp(seconds / duration(index, phase), 0, 1);
    if (phase === 'draw') {
        // Accelerate from rest, run at constant speed, brake at the far end.
        const f = t < .1 ? 5 * t * t : t > .9 ? .9 - 5 * (1 - t) ** 2 : t - .05;
        return {x: mix(line.from, line.to, f / .9), y: line.y, angle: line.angle, page: 0};
    }
    if (phase === 'exhibit') return {...park, page: 0};

    const loading = phase === 'load';
    const next = loading ? score[0] : score[index + 1];
    const from = loading ? park : {x: line.to, y: line.y, angle: line.angle};
    const to = next ? {x: next.from, y: next.y, angle: next.angle} : park;
    const u = ease(t);
    return {
        x: mix(from.x, to.x, u),
        y: mix(from.y, to.y, u),
        angle: mix(from.angle, to.angle, u),
        page: loading ? (t < .5 ? -ease(t * 2) : ease(2 - t * 2)) : 0,
    };
}
