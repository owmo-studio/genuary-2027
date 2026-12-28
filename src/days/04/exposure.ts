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
    /** Squeezes the brightest parts of the finished picture, instead of showing them as they come. */
    shoulder?: boolean;
    /** How the plate treats each hue: 12 of them, every 30 degrees around OKLab. Each has a turn in degrees, how much of its strength is kept, and its brightness. */
    hues?: [turn: number, kept: number, bright: number][];
}

const PLAIN: Exposure = {
    squeezed: 0, densest: 0, half: 0.06, steep: 1.25, contrast: 1, purity: 1, glow: 1, mute: 1, olive: 0, crimson: 0, fire: 0, lift: 0,
    shadow: [0, 0, 0], fog: [0, 0, 0], cast: [1, 1, 1], clearest: 1,
};

/** An old plate's response: closed shadows, highlights that level off below white, and any skew between the three colours. All of it is judged by eye. */
const old = (light: number, clearest: number, fog: number, [orange, green, violet]: [number, number, number]): Exposure => ({
    ...PLAIN, densest: 2.4, half: 0.057, steep: 1, clearest, fog: [fog * orange, fog * green, fog * violet], cast: [light * orange, light * green, light * violet],
});

export const EXPOSURES = {
    /** No adjustments at all: the photo through the grains, and back. */
    plain: PLAIN,
    old: old(0.5, 0.94, 0.01, [1, 1, 1]),
    rose: old(0.5, 0.94, 0.01, [1, 0.86, 0.84]),
    /**
     * An alternative that the tool doesn't use: the photo as an old plate would have taken it. The scene's light comes back out of the digital photo, and the emulsion
     * turns it into silver. How the camera squeezed it and how the emulsion responded are estimates. Each hue is set so the
     * finished plate treats known colours as Flemming Sorvin's study of Autochromes found, and the uneven cast keeps middle greys neutral.
     */
    worn: {
        ...PLAIN, shoulder: true, squeezed: 1.2, densest: 2.4, half: 0.057, steep: 1, purity: 2.2, cast: [0.813, 0.906, 1.100],
        // Warm colours stay strong and turn towards orange. Greens, blues and violets are held back.
        hues: [
            [31.377, 0.781, 0.976], [19.973, 0.918, 0.982], [8.478, 0.913, 1.011], [-2.978, 0.945, 1.035],
            [2.769, 0.541, 1.027], [19.584, 0.5, 0.999], [23.053, 0.568, 0.98], [18.608, 0.615, 0.957],
            [11.097, 0.611, 0.922], [16.449, 0.56, 0.914], [19.183, 0.547, 0.937], [21.822, 0.538, 0.969],
        ],
    },
} satisfies Record<string, Exposure>;

const list = (v: number[]) => `vec3(${v.map(n => n.toFixed(4)).join(', ')})`;

// Works in OKLab, where a hue can turn or weaken without getting lighter or darker.
const hueGLSL = (hues: NonNullable<Exposure['hues']>) => /* glsl */ `
const vec3 HUES[12] = vec3[12](${hues.map(([turn, kept, bright]) => list([turn * Math.PI / 180, kept, bright])).join(', ')});

vec3 treatHue(vec3 c) {
    vec3 lms = pow(max(mat3(0.4122, 0.2119, 0.0883, 0.5363, 0.6807, 0.2817, 0.0514, 0.1074, 0.6300) * c, vec3(0.0)), vec3(1.0 / 3.0));
    vec3 lab = mat3(0.2105, 1.9780, 0.0259, 0.7936, -2.4286, 0.7828, -0.0041, 0.4506, -0.8087) * lms;
    float hue = mod(atan(lab.z, lab.y + 1e-7) * 6.0 / 3.14159265 + 12.0, 12.0);
    vec3 change = mix(HUES[int(hue) % 12], HUES[(int(hue) + 1) % 12], fract(hue));
    lab.x *= mix(1.0, change.z, min(length(lab.yz) / 0.08, 1.0));
    lab.yz = mat2(cos(change.x), sin(change.x), -sin(change.x), cos(change.x)) * lab.yz * change.y;
    lms = mat3(1.0, 1.0, 1.0, 0.3963, -0.1056, -0.0895, 0.2158, -0.0639, -1.2915) * lab;
    return max(mat3(4.0767, -1.2684, -0.0042, -3.3077, 2.6098, -0.7034, 0.2310, -0.3413, 1.7076) * (lms * lms * lms), vec3(0.0));
}
`;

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

${e.hues ? hueGLSL(e.hues) : ''}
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
    return ${e.hues ? 'treatHue(c)' : 'c'};
}

float liftTone(float x) { return ${e.lift > 0 ? `(1.0 - exp(-${e.lift.toFixed(4)} * x)) / ${(1 - Math.exp(-e.lift)).toFixed(6)}` : 'x'}; }
`;
