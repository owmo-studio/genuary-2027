import {exposureGLSL, type Exposure} from './exposure';
import {GRAINS_PER_INCH, TILE, type Grains} from './grains';
import {SHOW_GLSL} from './plate';

/**
 * The grains' colours when the plate is looked at, which is long after it was exposed through fresh dyes. Violet fades
 * the most in light and orange the least, and the whole plate turns warmer. `fresh` comes from the dyes' measured
 * densities. `old` is matched by eye to a photo of an old plate, and `worn` lies partway, so both are estimates.
 */
export const DYES = {
    fresh: [[0.95, 0.034, 0.004], [0.01, 0.47, 0.01], [0.012, 0.08, 0.6]],
    worn: [[0.97, 0.06, 0.012], [0.05, 0.48, 0.012], [0.22, 0.16, 0.56]],
    old: [[0.98, 0.17, 0.03], [0.13, 0.5, 0.025], [0.5, 0.33, 0.6]],
};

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
    /** Small corrections to the lamp's red, green and blue, so that greys stay as neutral when the dyes get deeper. */
    lamp?: [number, number, number];
    /** How the photo is recorded in the silver. */
    exposure: Exposure;
    /** How far the dyes have faded since the plate was exposed. */
    dyes?: keyof typeof DYES;
    /** How deeply the grains are dyed, as a multiple of the measured densities. */
    depth?: number;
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
const vec3 SHOWN[3] = vec3[3](${DYES[look.dyes ?? 'fresh'].map(c => `vec3(${c.map(v => (v ** (look.depth ?? 1)).toFixed(6)).join(', ')})`).join(', ')});
const float LIGHT = ${look.light.toFixed(4)}, DEPTH = ${(look.depth ?? 1).toFixed(3)};
const vec3 LAMP = vec3(${(look.lamp ?? [1, 1, 1]).map(v => v.toFixed(4)).join(', ')});
const bool BARE = ${!!look.bare}, SMOOTH = ${!!look.smooth}, MICROSCOPE = ${!!look.microscope};
${exposureGLSL(look.exposure)}`;

/** How linear light becomes screen colours. The untouched reference shows its highlights exactly as they come, except through a microscope. */
export const showGLSL = (look: Look) => `const bool STRAIGHT = ${!look.microscope && look.exposure.densest === 0 && look.exposure.fog.every(v => v === 0)};
${SHOW_GLSL}`;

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
