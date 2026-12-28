import {TILE} from './grains';

/**
 * What the plate is made of, shared by the plain shader and the path tracer, so both show the same grains.
 * Needs the textures `edges`, `grainIds` and `photo`, and the constant PLATE: its size in grains.
 */
export const PLATE_GLSL = /* glsl */ `
// Light that gets through the middle of an average grain, in linear red, green and blue.
const vec3 DYES[3] = vec3[3](vec3(0.82, 0.085, 0.02), vec3(0.17, 0.36, 0.055), vec3(0.085, 0.085, 0.45));
// The mix: 3 orange to 4 green to 3 violet.
const vec3 SHARES = vec3(0.3, 0.4, 0.3);
// Half the thickness of an average grain after pressing, and how round its rim stays.
const float THICK = 0.17, RIM = 0.11;

const float KEPT_RIM = 0.42, KEPT_MIDDLE = 0.70, KEPT_WIDTH = 0.08;

struct Grain {
    float edge;   // distance to its outline, negative inside
    float kind;   // 0 orange, 1 green, 2 violet
    float number;
    float thick;  // half its height
    vec3 absorbs; // per unit of length
};

uvec3 plateHash(uvec3 v) {
    v = v * 1664525u + 1013904223u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    v ^= v >> 16u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    return v;
}

float edgeAt(vec2 p) { return textureLod(edges, p / ${TILE}.0, 0.0).r; }

float gritCell(vec2 p) { return float(plateHash(uvec3(ivec3(ivec2(floor(p)), 7) + 100000)).x) / 4294967295.0; }

// Smooth noise from 0 to 1, one bump per unit.
float gritAt(vec2 p) {
    vec2 f = fract(p);
    f *= f * (3.0 - 2.0 * f);
    return mix(mix(gritCell(p), gritCell(p + vec2(1.0, 0.0)), f.x), mix(gritCell(p + vec2(0.0, 1.0)), gritCell(p + 1.0), f.x), f.y);
}

// Distance to the nearest pinhole that the carbon missed. Few of them fall in a gap, where light leaks through.
float pinholeAt(vec2 p) {
    vec2 cell = floor(p);
    vec3 random = vec3(plateHash(uvec3(ivec3(ivec2(cell), 11) + 100000))) / 4294967295.0;
    if (random.z > 0.25) return 1.0;
    return length(p - cell - 0.2 - 0.6 * random.xy) - 0.05 - 0.2 * random.z;
}

Grain grainAt(vec2 p) {
    Grain g;
    g.edge = edgeAt(p);
    vec2 number = floor(textureLod(grainIds, p / ${TILE}.0, 0.0).rg * 255.0 + 0.5);
    g.number = number.x + 256.0 * number.y;
    // A grain on the seam belongs to the tile that its middle is in, or it would change colour halfway.
    vec2 home = floor(p / ${TILE}.0);
    vec2 side = vec2(mod(g.number, ${TILE}.0), floor(g.number / ${TILE}.0));
    vec2 within = p - home * ${TILE}.0;
    home += step(vec2(${TILE / 2}.0), within - side) - step(vec2(${TILE / 2}.0), side - within);
    uvec3 h = plateHash(uvec3(ivec3(ivec2(home), int(g.number)) + 100000));
    vec3 random = vec3(h) / 4294967295.0;
    g.kind = random.x < SHARES.x ? 0.0 : random.x < SHARES.x + SHARES.y ? 1.0 : 2.0;
    g.thick = THICK * (0.8 + 0.4 * random.y);
    // No two grains took up quite the same amount of dye.
    g.absorbs = -log(DYES[int(g.kind)]) / (2.0 * THICK) * (0.7 + 0.6 * random.z);
    return g;
}

// Dye soaks into starch unevenly: fine specks, faint blotches, and a little stronger toward the rim.
float dyeAt(vec2 p, Grain g) {
    float turn = g.number * 2.4;
    p = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p;
    float blotches = gritAt(p * 5.0 + g.number) + 0.9 * gritAt(mat2(0.8, 0.6, -0.6, 0.8) * p * 19.0 - g.number) - 0.95;
    float specks = smoothstep(0.72, 0.95, gritAt(p * 11.0 + g.number * 1.7));
    return 1.0 + 0.4 * blotches + 0.5 * specks + 0.45 * smoothstep(-0.2, -0.02, g.edge);
}

// How far light travels straight through a grain at a point. The rim is thinner than the middle.
float thicknessAt(Grain g) {
    float in_ = max(-g.edge, 0.0), rim = max(RIM - in_, 0.0);
    return in_ <= 0.0 ? 0.0 : 2.0 * (g.thick - RIM + sqrt(max(RIM * RIM - rim * rim, 0.0)));
}

// The plain shader's stand-in for the path tracer. Starch scatters some light into the carbon around it, most of all
// near the rim, where the grain is also thinner. Fitted to renders of the same grains.
vec3 throughGrain(vec2 p, Grain g) {
    float kept = mix(KEPT_RIM, KEPT_MIDDLE, smoothstep(0.0, -KEPT_WIDTH, g.edge));
    return kept * exp(-g.absorbs * dyeAt(p, g) * thicknessAt(g));
}

// White light through every grain together. The backlight and the exposure are balanced against it, so that greys stay grey.
vec3 screenColour() { return DYES[0] * SHARES.x + DYES[1] * SHARES.y + DYES[2] * SHARES.z; }

// Film has no real grey, only black specks of silver with clear gaps between them. A darker tone has more of them.
// Each spot has a rank from 0 to 1 that never changes, and it's covered if that is above the share that stays clear.
float specksAt(vec2 p, float clear) {
    if (SMOOTH) return clear;
    // Clumps about 1 micrometre wide, broken up by specks half that size.
    float noise = 0.6 * gritAt(p * 13.0) + 0.4 * gritAt(mat2(0.8, 0.6, -0.6, 0.8) * p * 27.0 + 31.0);
    float rank = 1.0 / (1.0 + exp((0.5 - noise) * 10.6));
    // Specks lie at several depths, so their edges look soft. The bends at both ends keep the average equal to the tone that was recorded.
    const float SOFT = 0.22;
    float level = clear < SOFT ? 2.0 * sqrt(SOFT * clear) - SOFT : clear > 1.0 - SOFT ? 1.0 + SOFT - 2.0 * sqrt(SOFT * (1.0 - clear)) : clear;
    return clamp(0.5 + (level - rank) / (2.0 * SOFT), 0.0, 1.0);
}

// What the emulsion recorded here: the photo's light after it came through the grain in front, turned into clear
// film where it was bright and black silver where it was dark. This is the black and white plate.
float silverAt(vec2 p, Grain g) {
    if (BARE) return 1.0;
    vec2 uv = p / PLATE + 0.5;
    if (uv != clamp(uv, 0.0, 1.0)) return 0.0;
    vec3 sensitivity = DYES[int(g.kind)] / screenColour();
    vec3 light = textureLod(photo, uv, 0.0).rgb;
    float exposed = dot(light, sensitivity) / dot(vec3(1.0), sensitivity);
    float clear = 0.01 + 0.97 * pow(exposed, CONTRAST);
    // Little light got past the carbon, so the film behind it stays dark.
    clear *= max(smoothstep(0.03, -0.05, g.edge), smoothstep(0.02, -0.02, pinholeAt(p)));
    return specksAt(p, clear);
}

vec3 backlight() { vec3 c = screenColour(); return LIGHT * dot(c, vec3(1.0 / 3.0)) / c; }
`;

/** Linear light to screen colours. */
export const SHOW_GLSL = /* glsl */ `
vec3 showLinear(vec3 c) {
    c = max(c, vec3(0.0));
    // Straight up to 0.7, then a soft shoulder that keeps the brightest grains from clipping.
    vec3 over = max(c - 0.7, vec3(0.0));
    c = min(c, vec3(0.7)) + 0.3 * over / (over + 0.3);
    return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
`;
