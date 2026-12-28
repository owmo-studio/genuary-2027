import {TILE} from './grains';

/**
 * What the plate is made of, shared by the plain shader and the path tracer, so both show the same grains.
 * Needs the textures `edges`, `grainIds` and `photo`, and the constants from look.ts.
 */
export const PLATE_GLSL = /* glsl */ `
// Light that gets through the middle of an average grain, in linear red, green and blue. Worked out from the densities
// of an unfaded plate's dyes: Fig. 5a in Ciortan, Arteaga and Trumpy, Eur. Phys. J. Plus 140:384 (2025).
// DEPTH dyes them more deeply than that plate's, which takes a power because the densities multiply.
const vec3 DYES[3] = vec3[3](pow(vec3(0.95, 0.034, 0.004), vec3(DEPTH)), pow(vec3(0.01, 0.47, 0.01), vec3(DEPTH)), pow(vec3(0.012, 0.08, 0.60), vec3(DEPTH)));
// How much of the scene's red, green and blue reaches the emulsion through each grain, from the same curves. It assumes
// that the yellow filter on the lens evened out the emulsion's extra sensitivity to blue, which is what it was for.
// It also saw little beyond 630 nm. That limit is an estimate, and matters: violet dye lets deep red through, so an
// emulsion that saw further would turn golds pink.
const vec3 SEES[3] = vec3[3](pow(vec3(0.86, 0.12, 0.02), vec3(DEPTH)), pow(vec3(0.071, 0.868, 0.061), vec3(DEPTH)), pow(vec3(0.036, 0.217, 0.747), vec3(DEPTH)));
// The mix, with green the most common.
const vec3 SHARES = vec3(0.31, 0.42, 0.27);
// Half the thickness of an average grain after pressing, and how round its rim stays.
const float THICK = 0.17, RIM = 0.11;

// How far the darkest grains fall below the rest. A microscope photo at 50x suggests twice this much, but that made the
// whole picture too noisy.
const float UNEVEN = 1.1, DARKER = 0.65;
const float KEPT_RIM = 0.42, KEPT_MIDDLE = 0.70, KEPT_WIDTH = 0.08;

// How far out from its middle a grain starts to fade, how uneven that outline is, and how strong its fine grit is.
const float FADE = 0.48, RAGGED = 0.45, PATCHY = 0.3;

struct Grain {
    float edge;   // distance to its outline, negative inside
    float out_;   // 0 in the middle, about 1 at the rim
    float kind;   // 0 orange, 1 green, 2 violet
    float number;
    float thick;  // half its height
    vec3 absorbs; // per unit of length
    float clears; // share of the silver's light that this grain passes on
};

uvec3 plateHash(uvec3 v) {
    v = v * 1664525u + 1013904223u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    v ^= v >> 16u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    return v;
}

float gritCell(vec2 p) { return float(plateHash(uvec3(ivec3(ivec2(floor(p)), 7) + 100000)).x) / 4294967295.0; }

// Smooth noise from 0 to 1, one bump per unit.
float gritAt(vec2 p) {
    vec2 f = fract(p);
    f *= f * (3.0 - 2.0 * f);
    return mix(mix(gritCell(p), gritCell(p + vec2(1.0, 0.0)), f.x), mix(gritCell(p + vec2(0.0, 1.0)), gritCell(p + 1.0), f.x), f.y);
}

Grain grainAt(vec2 p) {
    Grain g;
    vec2 shape = textureLod(edges, p / ${TILE}.0, 0.0).rg;
    g.edge = shape.x;
    g.out_ = shape.y;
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
    g.absorbs = -log(SHOWN[int(g.kind)]) / (2.0 * THICK) * (0.55 + 0.9 * random.z);
    // The silver didn't develop evenly either. Most grains come out bright, and some stay quite dark.
    float uneven = float(plateHash(h + 17u).x) / 4294967295.0;
    // A few are darker still. Every grain gets its own amount, because neighbours that darken together make clumps, and
    // those stay visible from much further away than single grains do.
    float darker = float(plateHash(h + 41u).x) / 4294967295.0;
    g.clears = exp(-UNEVEN * uneven * uneven - DARKER * pow(max(darker - 0.2, 0.0) / 0.8, 1.45));
    return g;
}

// Dye soaks into starch unevenly: fine specks, faint blotches, and stronger at the rim. The
// starch grew around a point in the middle, which photos through a microscope show as a dark dot.
float dyeAt(vec2 p, Grain g) {
    float turn = g.number * 2.4;
    p = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p;
    float blotches = gritAt(p * 5.0 + g.number) + 0.9 * gritAt(mat2(0.8, 0.6, -0.6, 0.8) * p * 19.0 - g.number) - 0.95;
    float specks = smoothstep(0.72, 0.95, gritAt(p * 11.0 + g.number * 1.7));
    return 1.0 + 0.4 * blotches + 0.5 * specks + 0.6 * smoothstep(0.6, 1.0, g.out_) + 0.9 * smoothstep(0.32, 0.1, g.out_);
}

// How far light travels straight through a grain at a point. The rim is thinner than the middle.
float thicknessAt(Grain g) {
    float in_ = max(-g.edge, 0.0), rim = max(RIM - in_, 0.0);
    return in_ <= 0.0 ? 0.0 : 2.0 * (g.thick - RIM + sqrt(max(RIM * RIM - rim * rim, 0.0)));
}

// Dark dips, at most one in each square, with a steep edge. Not every square has one, and no two are equally deep.
float pitAt(vec2 p, float share) {
    uvec3 h = plateHash(uvec3(ivec3(ivec2(floor(p)), 23) + 100000));
    vec3 random = vec3(h) / 4294967295.0;
    if (random.z > share) return 0.0;
    float size = 0.2 + 0.25 * float(h.x & 1023u) / 1023.0;
    return (0.45 + 0.5 * random.z / share) * smoothstep(size, 0.45 * size, length(fract(p) - mix(vec2(0.3), vec2(0.7), random.xy)));
}

// Starch is organic, so no grain ends in a clean line. Its light fades out towards the carbon along a ragged outline,
// and carbon dust and clumps inside leave darker patches and specks all over it.
float wornAt(vec2 p, Grain g) {
    float ragged = 0.6 * gritAt(p * 5.0 + 3.0) + 0.4 * gritAt(mat2(0.8, 0.6, -0.6, 0.8) * p * 13.0) - 0.5;
    float fade = smoothstep(1.0, FADE, g.out_ + RAGGED * ragged);
    // Most of a grain stays clear. Pits of several sizes are scattered over it, with clear starch between them.
    vec2 q = p + 0.035 * (vec2(gritAt(p * 14.0), gritAt(p * 14.0 + 60.0)) - 0.5);
    float pits = (1.0 - pitAt(q * 8.0, 0.32)) * (1.0 - pitAt(mat2(0.8, 0.6, -0.6, 0.8) * q * 15.0 + 9.0, 0.3)) * (1.0 - pitAt(mat2(0.28, 0.96, -0.96, 0.28) * q * 27.0 + 17.0, 0.26));
    return fade * pits * (1.0 - PATCHY * gritAt(p * 34.0 + 5.0));
}

// The plain shader's stand-in for the path tracer. Starch scatters some light into the carbon around it, most of all
// near the rim, where the grain is also thinner. Fitted to renders of the same grains.
vec3 throughGrain(vec2 p, Grain g) {
    float kept = mix(KEPT_RIM, KEPT_MIDDLE, smoothstep(0.0, -KEPT_WIDTH, g.edge));
    return wornAt(p, g) * kept * exp(-g.absorbs * dyeAt(p, g) * thicknessAt(g));
}

// White light through every grain together. The backlight is balanced against it, so that greys stay grey.
// It's always balanced for fresh dyes, so an old plate keeps the warm cast that fading gave it.
vec3 screenColour() { return DYES[0] * SHARES.x + DYES[1] * SHARES.y + DYES[2] * SHARES.z; }

// Film has no real grey, only black specks of silver with clear gaps between them. A darker tone has more of them.
// Each spot has a rank from 0 to 1 that never changes, and it's covered if that is above the share that stays clear.
float specksAt(vec2 p, float clear) {
    if (SMOOTH) return clear;
    // Clumps about half a micrometre wide, broken up by specks half that size.
    float noise = 0.6 * gritAt(p * 26.0) + 0.4 * gritAt(mat2(0.8, 0.6, -0.6, 0.8) * p * 51.0 + 31.0);
    float rank = 1.0 / (1.0 + exp((0.5 - noise) * 10.6));
    // Specks lie at several depths, so their edges look soft. The bends at both ends keep the average equal to the tone that was recorded.
    const float SOFT = 0.3;
    float level = clear < SOFT ? 2.0 * sqrt(SOFT * clear) - SOFT : clear > 1.0 - SOFT ? 1.0 + SOFT - 2.0 * sqrt(SOFT * (1.0 - clear)) : clear;
    float specks = clamp(0.5 + (level - rank) / (2.0 * SOFT), 0.0, 1.0);
    // Light passes many layers of them, which evens most of this out. Photos at 50x and 200x show no single specks.
    return mix(clear, specks, 0.28);
}

// What the emulsion recorded here: the photo's light after it came through the grain in front, turned into clear
// film where it was bright and black silver where it was dark. This is the black and white plate.
float silverAt(vec2 p, Grain g) {
    if (BARE) return 1.0;
    vec2 uv = p / PLATE + 0.5;
    if (uv != clamp(uv, 0.0, 1.0)) return 0.0;
    vec3 sensitivity = pow(SEES[int(g.kind)], vec3(PURITY));
    int kind = int(g.kind);
    vec3 light = toneScene(sceneLight(textureLod(photo, uv, 0.0).rgb));
    float exposed = dot(light, sensitivity) / dot(vec3(1.0), sensitivity);
    exposed = clamp(CAST[kind] * (exposed - MISSED[kind]) / (1.0 - MISSED[kind]), 0.0, 1.0);
    float clear = min(FOG[kind] + CLEAREST * develop(liftTone(exposed)), 1.0) * g.clears;
    // Little light got past the carbon, so the film behind it stays dark.
    clear *= smoothstep(0.03, -0.05, g.edge);
    return specksAt(p, clear);
}

// The lamp also makes up for what the darker grains hold back, so the whole picture keeps its brightness.
vec3 backlight() {
    vec3 c = screenColour();
    vec3 lamp = MICROSCOPE ? vec3(1.15, 1.0, 0.8) * 2.4 : dot(c, vec3(1.0 / 3.0)) / c;
    // Faded dyes let more light through. The lamp is dimmed to match, so plates of every age look equally bright.
    vec3 shown = SHOWN[0] * SHARES.x + SHOWN[1] * SHARES.y + SHOWN[2] * SHARES.z;
    const vec3 EYE = vec3(0.2126, 0.7152, 0.0722);
    return LIGHT * LAMP / 0.711 * lamp * dot(c * lamp, EYE) / dot(shown * lamp, EYE);
}
`;

/** Linear light to screen colours. */
export const SHOW_GLSL = /* glsl */ `
vec3 showLinear(vec3 c) {
    c = max(c, vec3(0.0));
    if (STRAIGHT) c = min(c, vec3(1.0));
    // Straight up to 0.7, then a soft shoulder that keeps the brightest grains from clipping.
    // All three channels shrink together, so a bright grain keeps its colour and never turns white.
    float most = max(c.r, max(c.g, c.b)), over = STRAIGHT ? 0.0 : max(most - 0.7, 0.0);
    c *= (min(most, STRAIGHT ? 1.0 : 0.7) + 0.3 * over / (over + 0.3)) / max(most, 1e-6);
    return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
`;
