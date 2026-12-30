import type {SceneTextures} from '@owmo/path-marcher';
import type {Tile} from './mosaic';

export interface Lookup {
    textures: SceneTextures;
    search: string;
}

// Even the highest corner of a leaning strip is below this ceiling.
export const ceiling = .6;
// With the deeper relief, a couple of shorter steps in open air cost less
// than including every tile within .6 of every sample near the surface.
export const stepLimit = .18;
export const reach = stepLimit / .95;
export const cellSize = .25;

export function bounds({corners}: Tile) {
    const xs = corners.map(p => p[0]), ys = corners.map(p => p[1]);
    // Allow for slight flaws in the cut and for rounding both the corners
    // and the bounds to half floats.
    return [Math.min(...xs) - .03, Math.min(...ys) - .03, Math.max(...xs) + .03, Math.max(...ys) + .03];
}

/** The layout grid doesn't survive cutting. This grid is only for searching. */
export function bins(tiles: Tile[]): Lookup {
    const size = cellSize;
    const side = 156;
    const cell = (x: number) => Math.max(0, Math.min(side - 1, Math.floor(x / size + side / 2)));
    const buckets = Array.from({length: side * side}, (): number[] => []);
    tiles.forEach((tile, id) => {
        const [x, y, xx, yy] = bounds(tile);
        // A tile outside that halo can't shorten the step, even for a shadow ray
        // travelling sideways. No step needs to stop at a cell wall.
        for (let j = cell(y - reach); j <= cell(yy + reach); j++) {
            for (let i = cell(x - reach); i <= cell(xx + reach); i++) buckets[j * side + i].push(id);
        }
    });
    // The common case (count and up to three IDs) needs just one fetch.
    const stride = Math.ceil((Math.max(...buckets.map(b => b.length)) + 1) / 4) * 4;
    const data = new Float32Array(stride * buckets.length);
    buckets.forEach((bucket, i) => {
        data[i * stride] = bucket.length;
        data.set(bucket, i * stride + 1);
    });
    // One count followed by the tile IDs. Half floats hold exact integers through 2048.
    if (tiles.length > 2049) throw Error('Tile IDs must fit in a half float.');
    return {
        textures: {buckets: {data, width: stride / 4 * side, height: side, format: 'rgba16f', filter: 'nearest'}},
        search: /* glsl */ `
            ivec2 bin = ivec2(floor(p.xy / ${size} + ${side / 2}.0));
            if (min(bin.x, bin.y) < 0 || max(bin.x, bin.y) >= ${side}) return best;
            bin.x *= textureSize(buckets, 0).x / ${side};
            ivec4 ids = ivec4(texelFetch(buckets, bin, 0));
            int count = ids.x;
            for (int i = 1; i <= count; i++) {
                if ((i & 3) == 0) ids = ivec4(texelFetch(buckets, bin + ivec2(i / 4, 0), 0));
                testTile(best, p, ids[i & 3]);
            }
        `,
    };
}
