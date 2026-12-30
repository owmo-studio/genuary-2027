import {bounds, type Lookup} from './indexing';
import type {Tile} from './mosaic';

/** Comparison for the GPU test. Store the tree in traversal order, with a
 * jump past the whole subtree on a miss. No stack in the fragment shader. */
export function bvh(tiles: Tile[]): Lookup {
    const boxes = tiles.map(bounds);
    const nodes: number[] = [];
    function branch(ids: number[]) {
        const start = nodes.length;
        const [x, y, xx, yy] = [0, 1, 2, 3].map(k => {
            const limits = ids.map(i => boxes[i][k]);
            return k < 2 ? Math.min(...limits) : Math.max(...limits);
        });
        nodes.push(x, y, xx, yy, -1, -1, -1, -1);
        if (ids.length <= 4) {
            ids.forEach((id, i) => nodes[start + 4 + i] = id);
            return;
        }
        const axis = xx - x > yy - y ? 0 : 1;
        const centre = (id: number) => boxes[id][axis] + boxes[id][axis + 2];
        ids.sort((a, b) => centre(a) - centre(b));
        const mid = Math.floor(ids.length / 2);
        branch(ids.slice(0, mid));
        branch(ids.slice(mid));
        nodes[start + 4] = -nodes.length / 8;
    }
    branch(tiles.map((_, i) => i));
    return {
        textures: {tree: {data: new Float32Array(nodes), width: 2, height: nodes.length / 8, format: 'rgba16f', filter: 'nearest'}},
        search: /* glsl */ `
            int node = 0;
            while (node < textureSize(tree, 0).y) {
                vec4 box = texelFetch(tree, ivec2(0, node), 0);
                ivec4 link = ivec4(texelFetch(tree, ivec2(1, node), 0));
                vec2 d = max(box.xy - p.xy, p.xy - box.zw);
                if (.95 * max(d.x, d.y) > best.dist) {
                    node = link.x < 0 ? -link.x : node + 1;
                    continue;
                }
                if (link.x >= 0) {
                    for (int i = 0; i < 4 && link[i] >= 0; i++) testTile(best, p, link[i]);
                }
                node++;
            }
        `,
    };
}

export const brute: Lookup = {
    textures: {},
    search: 'for (int i = 0; i < textureSize(stones, 0).y; i++) testTile(best, p, i);',
};
