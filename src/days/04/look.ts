import {exposureGLSL, type Exposure} from './exposure';
import {GRAINS_PER_INCH, TILE, type Grains} from './grains';

/** What part of the plate to show, and how it's lit. Every distance is in grains. */
export interface Look {
    /** The plate's size in inches. */
    plate: [number, number];
    /** The middle of the view, from 0 to 1 across and up the photo. */
    middle: [number, number];
    /** How many grains fit in the height of the picture. */
    tall: number;
    /** Brightness of the lamp behind the plate. */
    light: number;
    /** How the photo is recorded in the silver. */
    exposure: Exposure;
    /** Leaves the silver out, as on a plate that hasn't been coated yet. */
    bare?: boolean;
    /** Replaces the silver's specks with a flat grey of the same density, to compare. */
    smooth?: boolean;
    /** Lights the plate with a warm microscope lamp, instead of light that turns the whole screen neutral. */
    microscope?: boolean;
}

export const plateSize = ({plate}: Look) => plate.map(side => side * GRAINS_PER_INCH) as [number, number];
export const middleOf = (look: Look) => plateSize(look).map((side, i) => (look.middle[i] - 0.5) * side) as [number, number];

export const constants = (look: Look) => `
const vec2 PLATE = vec2(${plateSize(look).map(side => side.toFixed(1)).join(', ')});
const float LIGHT = ${look.light.toFixed(4)};
const bool BARE = ${!!look.bare}, SMOOTH = ${!!look.smooth}, MICROSCOPE = ${!!look.microscope};
// The untouched reference shows its highlights exactly as they come. Microscope views always soften them.
const bool STRAIGHT = ${!look.microscope && look.exposure.densest === 0 && look.exposure.fog.every(v => v === 0)};
${exposureGLSL(look.exposure)}`;

/** The grain tile as textures, in the form that Path Marcher takes. */
export function grainTextures({size, edge, out, ids}: Grains) {
    const edges = new Float32Array(size * size * 2);
    for (let i = 0; i < size * size; i++) {
        edges[i * 2] = edge[i];
        edges[i * 2 + 1] = out[i];
    }
    return {
        edges: {data: edges, width: size, height: size, format: 'rg16f', wrap: 'repeat'},
        grainIds: {data: ids, width: size, height: size, format: 'rg8', wrap: 'repeat', filter: 'nearest'},
    } as const;
}
export {TILE};
