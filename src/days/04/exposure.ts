/**
 * How the photo becomes the silver plate. A digital photo is already finished, and nobody knows how each photographer
 * exposed theirs, so this part is a choice and not a measurement. The grains in front stay the same.
 */
export interface Exposure {
    /** How strongly a camera squeezed the highlights when it made the photo. The scene's light is worked back from it. 0 trusts the photo. */
    squeezed: number;
    /** Develops like an emulsion, with the darkest silver this dense. 0 records light exactly as it came. */
    densest: number;
    /** The light that leaves the emulsion half developed, as a share of white. Lower means a longer exposure. */
    half: number;
    /** How steeply the emulsion goes from black to clear around that point. */
    steep: number;
    /** Extra contrast on top of that. 1 adds none. */
    contrast: number;
    /** How strictly the plate keeps the three colours apart. 1 is what the dyes alone would do. */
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
    /** Light that still gets through the blackest silver, behind each colour of grain. It tints the shadows. */
    fog: [number, number, number];
    /** How much light each colour of grain lets the silver record. Uneven numbers give the whole plate a cast. */
    cast: [number, number, number];
    /** The clearest that the silver gets, so highlights stay below white. */
    clearest: number;
}

const PLAIN: Exposure = {
    squeezed: 0, densest: 0, half: 0.06, steep: 1.25, contrast: 1, purity: 1, glow: 1, mute: 1, olive: 0, crimson: 0, fire: 0, lift: 0,
    shadow: [0, 0, 0], fog: [0, 0, 0], cast: [1, 1, 1], clearest: 1,
};

export const EXPOSURES = {
    /** No adjustments at all: the photo through the grains, and back. The reference that every other look is judged against. */
    plain: PLAIN,
    /**
     * The photo as a plate would have taken it. The scene's light comes back out of the digital photo, and the emulsion
     * turns it into silver. How the camera squeezed it and how the emulsion responded are estimates. Colours are kept
     * further apart than the dyes alone would, to make up for what fading takes away.
     */
    worn: {...PLAIN, squeezed: 1.2, densest: 2.4, half: 0.057, steep: 1, purity: 2.2, glow: 1.2, mute: 0.95, fire: 0.25, crimson: 0.03},
} satisfies Record<string, Exposure>;

const list = (v: number[]) => `vec3(${v.map(n => n.toFixed(4)).join(', ')})`;

export const exposureGLSL = (e: Exposure) => /* glsl */ `
const float CONTRAST = ${e.contrast.toFixed(4)}, CLEAREST = ${e.clearest.toFixed(4)}, PURITY = ${e.purity.toFixed(4)};
const vec3 MISSED = ${list(e.shadow)}, CAST = ${list(e.cast)}, FOG = ${list(e.fog)};

// Highlights lie further apart in the scene than in a digital photo of it.
vec3 sceneLight(vec3 c) {
    float most = max(c.r, max(c.g, c.b));
    return ${e.squeezed > 0 ? `c * -log(1.0 - ${(1 - Math.exp(-e.squeezed)).toFixed(6)} * most) / (${e.squeezed.toFixed(4)} * max(most, 1e-4))` : 'c'};
}

// The share of clear film, after the negative has been reversed. Density follows the logarithm of the light in an
// S-shaped curve: black silver in the shadows, then a steep climb, then clear film that can't get any clearer.
float develop(float x) {
    x = pow(x, CONTRAST);
    ${e.densest > 0 ? `return pow(10.0, -${e.densest.toFixed(4)} / (1.0 + pow(max(x, 1e-5) / ${e.half.toFixed(4)}, ${e.steep.toFixed(4)})) + ${(e.densest / (1 + (1 / e.half) ** e.steep)).toFixed(6)});` : 'return x;'}
}

// The photo's colours as they reach the plate.
vec3 toneScene(vec3 c) {
    float grey = dot(c, vec3(0.2126, 0.7152, 0.0722)), most = max(c.r, max(c.g, c.b));
    float green = clamp((c.g - max(c.r, 0.75 * c.b)) / max(most, 1e-4) * 3.0, 0.0, 1.0);
    // Deep reds only. Gold has far more green in it, and has to stay golden.
    float red = smoothstep(0.2, 0.06, c.g / max(c.r, 1e-4)) * smoothstep(0.5, 0.2, c.b / max(c.r, 1e-4));
    c = max(grey + (c - grey) * mix(${e.glow.toFixed(4)}, ${e.mute.toFixed(4)}, green), vec3(0.0));
    c.r += ${Math.max(e.olive, 0).toFixed(4)} * green * c.g * 0.6;
    c.b += ${Math.max(-e.olive, 0).toFixed(4)} * green * c.g * 0.6;
    c.b += ${e.crimson.toFixed(4)} * red * c.r;
    c.r *= 1.0 + ${e.fire.toFixed(4)} * red * smoothstep(0.7, 0.1, c.r);
    return c;
}

float liftTone(float x) { return ${e.lift > 0 ? `(1.0 - exp(-${e.lift.toFixed(4)} * x)) / ${(1 - Math.exp(-e.lift)).toFixed(6)}` : 'x'}; }
`;
