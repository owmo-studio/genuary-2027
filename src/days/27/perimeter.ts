import type {Random} from '@owmo/engine';
import type {Tile} from './mosaic';
import type {Point, Quad} from './sections';

// A separating edge of either convex polygon proves that the two cuts
// don't intersect. Leave a narrow joint between them, too.
function separate(a: Quad, b: Quad) {
    return a.some(([x, y], i) => {
        const [xx, yy] = a[(i + 1) % 4];
        const dx = xx - x, dy = yy - y;
        const gap = .015 * Math.hypot(dx, dy);
        return b.every(([u, v]) => (u - x) * dy - (v - y) * dx > gap);
    });
}

const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);

// Use the actual outside of the assembled mosaic, not the boundary of
// every section. A gap between two patches should stay a gap.
export function extendPerimeter(tiles: Tile[], r: Random) {
    if (!r.chance(.32)) return tiles;
    const candidates = tiles.flatMap(tile => tile.corners.flatMap((p, k) => {
        const q = tile.corners[(k + 1) % 4];
        const length = distance(p, q);
        if (length < .63 || tile.height > .25) return [];
        const n: Point = [(q[1] - p[1]) / length, (p[0] - q[0]) / length];
        const axis = Math.abs(n[0]) > Math.abs(n[1]) ? 0 : 1;
        const sign = Math.sign(n[axis]);
        const limit = Math.max(p[axis] * sign, q[axis] * sign);
        if (limit < 11 || Math.abs(n[axis]) < .92) return [];
        const lo = Math.min(p[1 - axis], q[1 - axis]), hi = lo + Math.abs(p[1 - axis] - q[1 - axis]);
        // Nothing lies beyond this edge in the direction of the margin.
        if (tiles.some(other => other !== tile &&
            other.corners.some(v => v[axis] * sign > limit + .15) &&
            other.corners.some(v => v[1 - axis] > lo + .1) &&
            other.corners.some(v => v[1 - axis] < hi - .1))) return [];
        // Rotate the corner list so the outer edge is always first.
        const corners: Quad = [p, q, tile.corners[(k + 2) % 4], tile.corners[(k + 3) % 4]];
        return [{tile, corners, n, limit, length}];
    }));

    const count = r.integer(7, 14);
    const extended = new Set<Tile>();
    const absorbed = new Set<Tile>();
    for (const {tile, corners, n, limit, length} of r.selection.shuffle(candidates)) {
        if (extended.size === count) break;
        if (extended.has(tile) || absorbed.has(tile)) continue;
        // Where two neighbours meet at both ends of a joint, try a
        // single broad piece instead. Its inside edge still has to fit.
        const mate = length < 1.85 && r.chance(.84) ? candidates.find(c =>
            c.tile !== tile && !extended.has(c.tile) && !absorbed.has(c.tile) &&
            distance(corners[1], c.corners[0]) < .22 && distance(corners[2], c.corners[3]) < .22
        ) : undefined;
        if (!mate && length < .98) continue;
        const cut: Quad = mate ? [corners[0], mate.corners[1], mate.corners[2], corners[3]] : [...corners];
        const width = distance(cut[0], cut[1]);
        const reach = Math.min(18.05 - Math.max(limit, mate?.limit ?? 0), r.uniform(.36, 1.18) * width);
        for (const index of [0, 1]) {
            const [x, y] = cut[index];
            const distance = reach * r.uniform(.82, 1);
            cut[index] = [x + n[0] * distance, y + n[1] * distance];
        }
        if (tiles.some(other => other !== tile && other !== mate?.tile && !absorbed.has(other) &&
            !separate(cut, other.corners) && !separate(other.corners, cut))) continue;
        if (mate) absorbed.add(mate.tile);
        tile.corners = cut;
        tile.height += r.uniform(.03, .082);
        for (let i = 0; i < 2; i++) {
            const values = cut.map(p => p[i]);
            tile.slope[i] /= Math.max(1, Math.max(...values) - Math.min(...values));
        }
        extended.add(tile);
    }
    return tiles.filter(tile => !absorbed.has(tile));
}
