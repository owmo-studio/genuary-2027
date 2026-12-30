import {bvh} from './bvh';
import {bins, cellSize, reach} from './indexing';
import type {Tile} from './mosaic';
import type {Point} from './sections';

export type Box = [number, number, number, number];

/** Inspect the two real indexes before uploading them. In this plan view
 * we keep the initial search distance throughout, rather than evaluating
 * the 3D SDFs and shrinking it as each closer surface is found. */
export function probe(tiles: Tile[]) {
    const grid = bins(tiles).textures.buckets;
    const cells = grid.data as Float32Array;
    const side = grid.height!;
    const stride = grid.width! * 4 / side;
    const tree = bvh(tiles).textures.tree.data as Float32Array;

    return ([x, y]: Point) => {
        const i = Math.floor(x / cellSize), j = Math.floor(y / cellSize);
        const index = (j + side / 2) * side + i + side / 2;
        const start = index * stride;
        const cell: Box = [i * cellSize, j * cellSize, (i + 1) * cellSize, (j + 1) * cellSize];
        const bucket = cells.subarray(start + 1, start + 1 + cells[start]);

        // Same traversal as the shader: a negative link skips a subtree.
        // Otherwise the four slots contain tile numbers padded with -1.
        const boxes: Box[] = [], leaves: Box[] = [], ids: number[] = [];
        for (let k = 0; k < tree.length;) {
            const [left, bottom, right, top, link] = tree.subarray(k, k + 5);
            const box: Box = [left, bottom, right, top];
            boxes.push(box);
            if (Math.max(left - x, bottom - y, x - right, y - top) > reach) {
                k = link < 0 ? -link * 8 : k + 8;
                continue;
            }
            if (link >= 0) {
                leaves.push(box);
                for (let n = k + 4; n < k + 8 && tree[n] >= 0; n++) ids.push(tree[n]);
            }
            k += 8;
        }
        return {cell, index, bucket, boxes, leaves, ids};
    };
}
