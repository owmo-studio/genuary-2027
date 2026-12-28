/**
 * How the photo becomes the silver plate. A digital photo is already finished, and nobody knows how each photographer
 * exposed theirs, so this part is a choice and not a measurement. The grains in front stay the same.
 */
export interface Exposure {
    /** How strongly the silver separates light from dark. Lumière's plates were steep, which kept their colours rich. */
    contrast: number;
    /** How strictly the plate keeps the three colours apart. 1 is what the dyes alone would do, which dulls strong reds. */
    purity: number;
    /** How strong warm colours and violets are, and how strong greens are. 1 leaves the photo alone. */
    glow: number;
    mute: number;
    /** Turns greens towards olive (above 0) or teal (below 0). */
    olive: number;
    /** Lets violet grains record some of a deep red, which turns it from brick towards crimson. */
    crimson: number;
    /** How much brighter deep reds are recorded, so that they glow instead of turning brown. */
    fire: number;
    /** Brightens the middle tones and leaves black and white where they are. 0 changes nothing. */
    lift: number;
    /** Light that the plate misses in the shadows, behind orange, green and violet grains. */
    shadow: [number, number, number];
    /** How much light each colour of grain lets the silver record. Uneven numbers give the whole plate a cast. */
    cast: [number, number, number];
    /** The clearest that the silver gets, so highlights stay below white. */
    clearest: number;
    /** How far the lens blurs the photo, as a share of the plate's height. */
    soft: number;
    /** The share of the light that spreads much wider than that, as a glow around bright parts. */
    halo: number;
}

const PLAIN: Exposure = {
    contrast: 1.35, purity: 1, glow: 1, mute: 1, olive: 0, crimson: 0, fire: 0, lift: 0, shadow: [0, 0, 0], cast: [1, 1, 1], clearest: 1, soft: 0, halo: 0,
};

export const EXPOSURES = {
    plain: PLAIN,
    /** Reds and violets glow against quiet greens, with little cast. */
    garden: {...PLAIN, fire: 1.5, lift: 0.9, halo: 0.12, crimson: 0.05, contrast: 1.45, purity: 2.3, glow: 1.5, mute: 0.6, shadow: [0.006, 0.01, 0.014], cast: [1.03, 1, 0.95], soft: 0.0012},
    /** Deep brown shadows, glowing oranges and olive greens. */
    ember: {...PLAIN, fire: 1.4, lift: 0.7, halo: 0.14, crimson: 0.02, contrast: 1.6, purity: 2.3, glow: 1.5, mute: 0.55, olive: 0.5, shadow: [0.004, 0.012, 0.019], cast: [1.14, 0.96, 0.8], clearest: 0.93, soft: 0.0016},
    /** A pink veil over the light parts, with soft contrast. */
    rose: {...PLAIN, fire: 1.1, lift: 0.9, halo: 0.16, crimson: 0.1, contrast: 1.3, purity: 1.9, glow: 1.35, mute: 0.5, olive: 0.2, shadow: [0.004, 0.014, 0.012], cast: [1.12, 0.88, 0.99], clearest: 0.9, soft: 0.0018},
    /** Cool teal greens and shadows, with the reds left to stand out. */
    glade: {...PLAIN, fire: 1.2, lift: 0.7, halo: 0.12, crimson: 0.05, contrast: 1.45, purity: 2.1, glow: 1.4, mute: 0.7, olive: -0.4, shadow: [0.016, 0.006, 0.01], cast: [0.92, 1.04, 0.98], clearest: 0.95, soft: 0.0014},
} satisfies Record<string, Exposure>;

const list = (v: number[]) => `vec3(${v.map(n => n.toFixed(4)).join(', ')})`;

export const exposureGLSL = (e: Exposure) => /* glsl */ `
const float CONTRAST = ${e.contrast.toFixed(4)}, CLEAREST = ${e.clearest.toFixed(4)}, SOFTNESS = ${e.soft.toFixed(6)}, PURITY = ${e.purity.toFixed(4)}, HALO = ${e.halo.toFixed(4)};
const vec3 MISSED = ${list(e.shadow)}, CAST = ${list(e.cast)};

// The photo's colours as they reach the plate.
vec3 toneScene(vec3 c) {
    float grey = dot(c, vec3(0.2126, 0.7152, 0.0722)), most = max(c.r, max(c.g, c.b));
    float green = clamp((c.g - max(c.r, 0.75 * c.b)) / max(most, 1e-4) * 3.0, 0.0, 1.0);
    c = max(grey + (c - grey) * mix(${e.glow.toFixed(4)}, ${e.mute.toFixed(4)}, green), vec3(0.0));
    c.r += ${Math.max(e.olive, 0).toFixed(4)} * green * c.g * 0.6;
    c.b += ${Math.max(-e.olive, 0).toFixed(4)} * green * c.g * 0.6;
    float red = smoothstep(0.35, 0.1, c.g / max(c.r, 1e-4)) * smoothstep(0.5, 0.2, c.b / max(c.r, 1e-4));
    c.b += ${e.crimson.toFixed(4)} * red * c.r;
    c.r *= 1.0 + ${e.fire.toFixed(4)} * red * smoothstep(0.7, 0.1, c.r);
    return c;
}

float liftTone(float x) { return ${e.lift > 0 ? `(1.0 - exp(-${e.lift.toFixed(4)} * x)) / ${(1 - Math.exp(-e.lift)).toFixed(6)}` : 'x'}; }
`;
