// Every object is a small piece of GLSL that answers one question: seen from straight above,
// how high is it here, and what is it made of? Heights are in metres, with the tabletop at 0.

/** Shared by every object. `shape(p)` returns a height and fills in the material as it goes. */
export const HEADER = `#version 300 es
precision highp float;
in vec2 local;
uniform float base, seed, px, a[6];
uniform vec2 size, turn;
uniform vec3 c1, c2, c3;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outShape;
layout(location = 2) out vec4 outSlope;

// The material at the point being asked about.
vec3 color; float cover, body, gloss, solid;

const float PI = 3.14159265;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21) + seed * .137); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hash1(float n) { return hash(vec2(n * .713 + 2.1, n * 1.37 + .4)); }
float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 p) { float v = 0., g = .5; for (int i = 0; i < 4; i++) { v += g * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; g *= .5; } return v / .94; }
float ridge(vec2 p) { float v = 0., g = .5; for (int i = 0; i < 4; i++) { v += g * (1. - abs(noise(p) * 2. - 1.)); p = mat2(1.5, 1.1, -1.1, 1.5) * p; g *= .5; } return v / .94; }
mat2 rot(float t) { float c = cos(t), s = sin(t); return mat2(c, s, -s, c); }
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
float fill(float d) { return clamp(.5 - d / px, 0., 1.); }
float dome(float d, float r) { float t = clamp(1. + d / r, 0., 1.); return sqrt(max(0., 1. - t * t)); }
`;

export const MAIN = `
// The gentler of the two sides, so an edge isn't lit as if it were a ramp down to whatever lies below it.
float rise(float back, float here, float ahead) { float a = here - back, b = ahead - here; return abs(a) < abs(b) ? a : b; }
void main() {
    vec2 p = local;
    gloss = 0.; solid = 1.; cover = 0.; body = -1.; color = vec3(1);
    float h = shape(p);
    vec3 paint = color; float alpha = cover, bodied = body < 0. ? cover : body, shine = gloss, block = solid;
    if (alpha < .003 && bodied < .003) discard;
    float e = max(.0006, px * .7);
    vec2 slope = vec2(rise(shape(p - vec2(e, 0)), h, shape(p + vec2(e, 0))), rise(shape(p - vec2(0, e)), h, shape(p + vec2(0, e))));
    slope = clamp(slope / e, -5., 5.);
    slope = vec2(turn.x * slope.x - turn.y * slope.y, turn.y * slope.x + turn.x * slope.y);
    outColor = vec4(paint * alpha, alpha);
    outShape = vec4(base + h, shine, block, 1) * bodied;
    outSlope = vec4(slope, 0, 1) * bodied;
}
`;

const WOOD = `
vec3 wood(vec2 p, vec3 dark, vec3 light) {
    float rings = fbm(vec2(p.x * 3., p.y * 38.) + fbm(p * 5.) * 2.);
    float fine = noise(vec2(p.x * 40., p.y * 700.));
    return mix(dark, light, clamp(rings * 1.1 - .1 + (fine - .5) * .16, 0., 1.));
}
`;

const FOOD = `
// What a plate looks like after someone has pushed food around it.
float smear(vec2 p, float amount) {
    vec2 q = rot(seed * 7.) * p;
    float swipe = fbm(vec2(q.x * 22., q.y * 60.) + fbm(q * 30.) * 2.5);
    float pool = fbm(q * 26. + 9.);
    return smoothstep(.0, .3, amount - (swipe * .8 + pool * .4 - .08));
}
`;

export const THINGS = {
    floor: `${WOOD}
        float shape(vec2 p) {
            cover = 1.; gloss = .22;
            if (a[0] > .5) {
                vec2 q = rot(PI / 4.) * p / .3, id = floor(q), f = abs(fract(q) - .5);
                float grout = smoothstep(.488, .478, max(f.x, f.y));
                color = mix(c1, c2, mod(id.x + id.y, 2.)) * (.85 + .3 * hash(id)) * (.8 + .35 * fbm(p * 9.));
                color = mix(c1 * .4, color, grout);
                return grout * .002;
            }
            float row = floor(p.y / .13), x = p.x + hash1(row) * 3.;
            vec2 id = vec2(floor(x / 1.7), row);
            vec2 f = vec2(fract(x / 1.7) * 1.7, fract(p.y / .13) * .13);
            float gap = smoothstep(.0, .003, min(min(f.x, 1.7 - f.x), min(f.y, .13 - f.y)));
            color = wood(p + hash(id) * 9., c1, c2) * (.72 + .5 * hash(id + 3.)) * mix(.25, 1., gap);
            return gap * .002;
        }`,

    chair: `${WOOD}
        // The seat faces +y. The back stands behind it.
        float shape(vec2 p) {
            float seat = box(p - vec2(0, .0), vec2(.2 + p.y * .1, .2), .05);
            float h = -.29 + .012 * (1. - dome(seat, .2));
            color = a[0] > .5 ? mix(c3, c3 * 1.25, step(.5, fract((p.x + p.y) * 45.)) * step(.5, fract((p.x - p.y) * 45.))) : wood(p.yx, c1, c2);
            if (a[0] > .5 && seat > -.03) color = c1;
            cover = fill(seat); gloss = .25;
            float bend = p.y + .215 - p.x * p.x * .55;
            float back = max(abs(bend) - .014, abs(p.x) - .205) - .004;
            if (back < px) { h = .1 + .012 * dome(back, .012); color = wood(p, c1, c2) * 1.1; cover = max(cover, fill(back)); gloss = .35; }
            return h;
        }`,

    coat: `
        // Left over the back of a chair.
        float shape(vec2 p) {
            float d = box(p + vec2(0, .0), vec2(.225, .075 + .012 * sin(p.x * 26. + seed)), .035) + (fbm(p * 12.) - .5) * .03;
            float fold = ridge(vec2(p.x * 17., p.y * 5.));
            cover = fill(d); color = mix(c1 * .72, c1, fold) * (.9 + .2 * step(.5, fract(p.x * 160.)));
            float sleeve = seg(p, vec2(.17, .02), vec2(.225, .17)) - .034 - .006 * fold;
            if (sleeve < d) { cover = max(cover, fill(sleeve)); d = sleeve; }
            return (p.y < 0. ? .0 : -p.y * 1.4) + fold * .02 - .03 * smoothstep(-.03, 0., d);
        }`,

    table: `${WOOD}
        float edge(vec2 p) { return a[0] > .5 ? length(p) - a[1] : box(p, vec2(a[1], a[2]), .03); }
        float shape(vec2 p) {
            float d = edge(p); solid = 1.;
            if (a[3] < .5) { // Bare boards.
                float row = floor(p.y / .19 + .5), f = abs(fract(p.y / .19 + .5) - .5) * .19;
                float gap = smoothstep(.0, .0022, .095 - f);
                color = wood(p + row * 3.7, c1, c2) * (.86 + .28 * hash1(row)) * mix(.35, 1., gap);
                cover = fill(d); gloss = .42;
                return -.0015 * (1. - gap) - .012 * (1. - dome(d, .012)) * step(-.012, d);
            }
            // A cloth. It was folded in a drawer, so it still has the creases.
            float drape = smoothstep(.25, .75, fbm(p * 8. + 3.));
            float hem = d - .016 - .016 * drape;
            cover = fill(hem);
            vec2 q = p + (vec2(fbm(p * 6.), fbm(p * 6. + 7.)) - .5) * .006;
            vec2 thread = vec2(noise(vec2(p.x * 900., p.y * 60.)), noise(vec2(p.x * 60., p.y * 900.)));
            vec3 cloth = c1;
            if (a[3] < 1.5) { float s = abs(d + .1); cloth = mix(c1, c2, max(smoothstep(.013, .012, s), smoothstep(.0025, .002, abs(s - .022)))); }
            else if (a[3] < 2.5) { vec2 g = step(.5, fract(q / .062)); cloth = mix(c1, c2, (g.x + g.y) * .5); }
            else if (a[3] < 3.5) { float g = fract(q.x / .17); cloth = mix(c1, c2, max(smoothstep(.29, .285, abs(g - .5)) * smoothstep(.2, .205, abs(g - .5)), smoothstep(.02, .015, abs(g - .5)))); }
            else if (a[3] < 4.5) { // Running stitches.
                vec2 g = abs(fract(q / .09) - .5) * .09, dash = step(.38, fract(q.yx / .0112));
                cloth = mix(c1, c2, max(fill(g.x - max(.0008, px * .55)) * dash.x, fill(g.y - max(.0008, px * .55)) * dash.y));
            }
            color = cloth * (.86 + .14 * (thread.x + thread.y)) * (.96 + .08 * fbm(p * 3.));
            vec2 fold = vec2(a[1], a[0] > .5 ? a[1] : a[2]) * .5;
            vec2 c = abs(abs(q) - fold); vec2 mid = abs(q);
            float crease = exp(-c.x * c.x / 2e-5) + exp(-c.y * c.y / 2e-5) + exp(-mid.x * mid.x / 2e-5) + exp(-mid.y * mid.y / 2e-5);
            float h = crease * .0011 + fbm(p * 7.) * .005 + ridge(p * 3.3 + 4.) * .004 - .008;
            return h - max(d, 0.) * (3.5 - 2. * drape);
        }`,

    plate: `${FOOD}
        float shape(vec2 p) {
            float R = size.x - .004, r = length(p) / R;
            float rim = smoothstep(.6, .96, r);
            float h = .004 + .017 * rim - .006 * smoothstep(.97, 1., r);
            float ring = a[1] < .5 ? 0. : a[1] < 1.5 ? smoothstep(.02, .012, abs(r - .965)) : a[1] < 2.5 ? smoothstep(.012, .006, abs(r - .7)) + smoothstep(.03, .02, abs(r - .93))
                : smoothstep(.09, .06, length(vec2((fract(atan(p.y, p.x) / PI * 9.) - .5) * .35, r - .83)));
            color = mix(c1, c2, clamp(ring, 0., 1.) * .85);
            float food = smear(p, a[0]) * smoothstep(.92, .6, r);
            color = mix(color, c3 * (.7 + .6 * fbm(p * 70.)), food * .92);
            cover = fill((r - 1.) * R); gloss = .75;
            return h + food * (.0008 + .0022 * fbm(p * 90.));
        }`,

    bowl: `${FOOD}
        float shape(vec2 p) {
            float R = size.x - .003, r = length(p) / R;
            float inner = .05 * smoothstep(.25, .97, r) + .008;
            color = mix(c1, c2, smoothstep(.03, .015, abs(r - .95)));
            float level = .008 + a[0] * .034, wet = smoothstep(.0, .003, level - inner);
            float film = smear(p, .42) * smoothstep(.95, .7, r);
            color = mix(color, c3, max(film * .75, wet));
            cover = fill((r - 1.) * R); gloss = .8;
            return mix(inner, level, wet) - .01 * smoothstep(.965, 1., r);
        }`,

    dish: `${FOOD}
        // The serving dish in the middle, mostly empty.
        float shape(vec2 p) {
            vec2 q = p / (size - .004); float r = length(q);
            float h = .006 + .03 * smoothstep(.68, .96, r) - .008 * smoothstep(.96, 1., r);
            float ears = 0.;
            color = mix(c1, c2, smoothstep(.03, .02, abs(r - .95)));
            float food = smear(p * .8, a[0]) * smoothstep(.9, .7, r);
            color = mix(color, c3 * (.6 + .7 * fbm(p * 60.)), food * .95);
            cover = fill((r - 1.) * size.y); gloss = .7;
            return h + food * .004 * (.5 + fbm(p * 50.));
        }`,

    glass: `
        float shape(vec2 p) {
            float R = size.x - .003, r = length(p);
            float rim = smoothstep(.0022, .0008, abs(r - R + .0012));
            float drink = R * (.35 + .55 * a[0]);
            float wet = a[0] > .02 ? smoothstep(.0, -.002, r - drink) : 0.;
            float foot = a[1] < .5 ? smoothstep(.0016, .0005, abs(r - R * .82)) * .35 + smoothstep(.004, .002, r) * .3 : smoothstep(.0014, .0004, abs(r - R * .8)) * .3;
            color = mix(vec3(.75, .82, .82), c3 * (.8 + .3 * r / R), wet);
            float dregs = a[0] <= .02 && a[3] > .5 ? smoothstep(.012, .006, r + .004 * noise(p * 300.)) : 0.;
            color = mix(color, c3, dregs);
            // Somebody wore lipstick.
            float kiss = a[2] * smoothstep(.36, .2, abs(atan(p.x, -p.y))) * smoothstep(.0045, .002, abs(r - R + .003));
            color = mix(color, vec3(.42, .02, .035), kiss);
            cover = max(max(rim * .8, wet * .93), max(max(foot, dregs * .9), max(kiss * .85, .07 * fill(r - R))));
            body = fill(r - R); gloss = 1.; solid = .2 + .4 * wet;
            float bowl = r / R;
            return a[4] * (.92 + .08 * smoothstep(.75, 1., bowl)) - (1. - bowl * bowl) * .004;
        }`,

    fork: `
        float shape(vec2 p) {
            float handle = seg(p, vec2(0, -.09), vec2(0, .03)) - mix(.0058, .0022, smoothstep(-.09, .02, p.y));
            float head = box(p - vec2(0, .062), vec2(.0112 - .003 * smoothstep(.05, .04, p.y), .03), .008);
            float x = abs(abs(p.x) - .0056);
            float slot = max(min(abs(p.x), x) - .0011, .052 - p.y);
            slot = max(slot, .052 - p.y);
            float slots = min(max(abs(p.x) - .0012, .052 - p.y), max(abs(abs(p.x) - .0058) - .0012, .052 - p.y));
            float d = min(handle, max(head, -slots));
            cover = fill(d); color = c1; gloss = .92;
            return .003 + a[0] * (p.y + .09) + .002 * dome(d, .006) + .0025 * smoothstep(.03, .06, p.y);
        }`,

    knife: `
        float shape(vec2 p) {
            float handle = box(p + vec2(0, .062), vec2(.0062, .042), .006);
            float blade = max(box(p - vec2(-.001, .038), vec2(.0082, .064), .008), -(length(p - vec2(-.045, .1)) - .036));
            float d = min(handle, blade);
            cover = fill(d); color = handle < blade ? c2 : c1; gloss = handle < blade ? .5 : .95;
            return .003 + a[0] * (p.y + .1) + (handle < blade ? .005 : .0014) * dome(d, .006);
        }`,

    spoon: `
        float shape(vec2 p) {
            float handle = seg(p, vec2(0, -.09), vec2(0, .04)) - mix(.0055, .002, smoothstep(-.09, .03, p.y));
            vec2 q = (p - vec2(0, .062)) / vec2(.0165, .026); float r = length(q);
            float d = min(handle, (r - 1.) * .0165);
            cover = fill(d); color = c1; gloss = .95;
            return .003 + a[0] * (p.y + .09) + (r < 1. ? .006 * r * r : .003 * dome(d, .005));
        }`,

    napkin: `
        float shape(vec2 p) {
            float stripe = 0., d, h;
            if (a[0] > .5) { // Still folded. Nobody used it.
                d = box(p, size - .004, .003);
                stripe = smoothstep(.0035, .003, abs(abs(p.x) - size.x * .68));
                h = .007 - .003 * smoothstep(-.004, 0., d) + .0008 * step(0., p.x);
            } else {
// Dropped: a square folded roughly in four, with the layers slipping off each other.
                vec2 q = p + (vec2(fbm(p * 13.), fbm(p * 13. + 5.)) - .5) * .034;
                float R = size.x * .62, lift = 0.; d = 1.;
                for (float i = 0.; i < 3.; i++) {
                    vec2 o = (vec2(hash1(i + 1.), hash1(i + 5.)) - .5) * size.x * .5;
                    vec2 l = rot(seed + i * (.5 + hash1(i + 9.) * .7)) * (q - o);
                    float layer = box(l, vec2(R, R * (.62 + .3 * hash1(i + 13.))), .008);
                    if (layer < 0. || i < .5) {
                        lift = i * .0045 + .004 * smoothstep(0., -.01, layer);
                        stripe = smoothstep(.0028, .0022, abs(abs(l.x) - R * .8));
                    }
                    d = min(d, layer);
                }
                vec2 l = rot(seed * 1.7) * q;
                float folds = ridge(vec2(l.x * 26., l.y * 7.)), soft = fbm(l * 15.);
                h = .003 + lift + .009 * folds * folds + .02 * soft * smoothstep(0., -.03, d);
                color = c1 * (.8 + .22 * folds);
            }
            color = mix(a[0] > .5 ? c1 : color, c2, stripe * .8);
            cover = fill(d);
            if (a[1] > .0) color = mix(color, c3, smoothstep(.62, .7, fbm(p * 24. + 3.)) * a[1]);
            return h;
        }`,

    candle: `
        float shape(vec2 p) {
            float r = length(p), stick = .0105;
            float holder = r - size.x + .002;
            float h = .006 + .008 * smoothstep(.01, .0, abs(holder + .004)) + .02 * smoothstep(.02, .015, r);
            color = c2; gloss = .8; cover = fill(holder);
            float wax = r - stick - .003 * noise(vec2(atan(p.y, p.x) * 2., 1.)) ;
            if (wax < 0.) { h = a[0] - .004 * smoothstep(.007, .0, r) - .01 * smoothstep(-.002, 0., wax); color = c1; gloss = .4; }
            float drip = length(p - vec2(cos(seed), sin(seed)) * .021) - .007 - .003 * noise(p * 300.);
            if (drip < 0. && wax > 0.) { h = .02 * dome(drip, .008) + .008; color = c1; gloss = .4; }
            if (r < .0012) { h = a[0] + .004; color = vec3(.02); }
            return h;
        }`,

    bottle: `
        float shape(vec2 p) {
            float r = length(p), R = size.x - .002;
            float h = r < .0145 ? .3 : r < R ? mix(.27, .2, smoothstep(.0145, R * .92, r)) - .05 * smoothstep(R * .9, R, r) : 0.;
            color = r < .009 ? vec3(.004) : r < .0145 ? c1 * 1.8 : c1;
            cover = fill(r - R) * (r < .0145 ? 1. : .94); body = fill(r - R); gloss = 1.; solid = .8;
            return h;
        }`,

    flower: `
        float shape(vec2 p) {
            float t = atan(p.y, p.x) + .3 * noise(p * 60.), r = length(p) / size.x, n = a[0];
            float petal = abs(cos(t * n * .5 + seed));
            float R = .55 + .4 * pow(petal, .5);
            float heart = smoothstep(.24, .2, r);
            color = mix(mix(c2, c1, smoothstep(.1, .7, r)) * (.72 + .35 * petal), c3 * (.6 + .8 * noise(p * 900.)), heart);
            cover = fill((r - R) * size.x);
            return .012 * petal * (1. - r * .6) + .014 * heart - .02 * r * r;
        }`,

    leaf: `
        float shape(vec2 p) {
            vec2 q = p / size; float w = .75 * (1. - q.y * q.y) * (1. - .3 * q.y);
            float d = (abs(q.x) - w) * size.x * .8;
            cover = fill(d); color = c1 * (.75 + .35 * smoothstep(.0, .12, abs(q.x)) + .15 * noise(p * 200.)); gloss = .35;
            return .006 * abs(q.x) + .01 * q.y * a[0] + .004;
        }`,

    ring: `
        // Where a glass stood.
        float shape(vec2 p) {
            float r = length(p), w = noise(p * 90. + 3.);
            float line = smoothstep(.0032, .0008, abs(r - size.x + .008 + .001 * w) - .0012 * w);
            float broken = smoothstep(.25, .6, noise(vec2(atan(p.y, p.x) * 1.4 + seed, seed)));
            color = c3; cover = line * a[0] * (.35 + .65 * broken); body = 0.;
            return 0.;
        }`,

    spill: `
        float shape(vec2 p) {
            vec2 q = p / size; float t = atan(q.y, q.x);
            float d = length(q) - .62 - .5 * (fbm(vec2(cos(t), sin(t)) * 1.5 + seed) - .5) - .16 * (noise(p * 60.) - .5);
            float inside = smoothstep(.02, -.02, d), edge = smoothstep(.1, .0, abs(d + .03));
            color = c3 * (1. - .25 * edge); cover = inside * (a[0] * (.75 + .25 * fbm(p * 30.)) + edge * .2); body = 0.;
            if (a[1] > .5) { // Salt, because somebody always knows about the salt.
                float pile = smoothstep(.95, .2, length(q + vec2(.08, -.05)) + (fbm(p * 45.) - .5) * 1.1) * smoothstep(1., .8, max(abs(q.x), abs(q.y)));
                float grain = noise(p * 1300.);
                float salt = smoothstep(.0, .6, pile * 1.5 - grain * .8);
                color = mix(color, mix(c3 * 1.7 + .12, vec3(.86, .82, .8), .35 + .65 * pile * grain), salt); cover = max(cover, salt); body = salt;
                return pile * .006 + grain * .0016;
            }
            return 0.;
        }`,

    crumb: `
        float shape(vec2 p) {
            float d = length(p) - size.x * (.5 + .45 * noise(p / size.x * 1.6 + seed));
            cover = fill(d); color = c1 * (.7 + .5 * noise(p * 900.));
            return size.x * .9 * dome(d, size.x * .7);
        }`,

    board: `${WOOD}
        float shape(vec2 p) {
            float d = min(box(p, size - vec2(.04, .003), .02), box(p - vec2(size.x - .05, 0), vec2(.045, .02), .015));
            d = max(d, -(length(p - vec2(size.x - .024, 0)) - .007));
            cover = fill(d); color = wood(p, c1, c2);
            float cuts = smoothstep(.93, .97, noise(vec2(p.x * 160. + p.y * 30., p.y * 9.)));
            color *= 1. - cuts * .2; gloss = .15;
            return .018 - .004 * smoothstep(-.004, 0., d);
        }`,

    loaf: `
        float shape(vec2 p) {
            float r = size.y - .004;
            float d = max(seg(p, vec2(-size.x + r + .004, 0), vec2(size.x, 0)) - r + .004 * noise(p * 40.), p.x - a[0] - .002 * noise(p * 200.));
            float slash = smoothstep(.006, .001, abs(fract((p.x + p.y * .7) / .045) - .5) * .045) * smoothstep(r, r * .4, abs(p.y));
            float crumbly = smoothstep(.007, .001, a[0] - p.x);
            float flour = smoothstep(.5, .75, fbm(p * 50.)) * .5;
            color = mix(mix(c1, c2, smoothstep(-r, 0., d) * .4 + fbm(p * 28.) * .5), c3, max(max(slash * .75, flour), crumbly));
            cover = fill(d);
            return .055 * dome(max(abs(p.y) - r, -r) , r) * (1. - .08 * slash) + .003 * fbm(p * 90.);
        }`,

    slice: `
        float shape(vec2 p) {
            float d = max(length(p * vec2(1., 1.15)) - size.x * .92, -(length(p - vec2(a[0], size.y * .9)) - size.x * .62 - .004 * noise(p * 260.)));
            cover = fill(d); float crust = smoothstep(-.006, -.002, length(p * vec2(1., 1.15)) - size.x * .92);
            float holes = smoothstep(.62, .75, noise(p * 230.)) * .5;
            color = mix(c3 * (1. - holes * .5), c1, crust);
            return .011 - holes * .003 - .004 * smoothstep(-.003, 0., d);
        }`,

    fishbone: `
        float shape(vec2 p) {
            float x = p.x / size.x, d = abs(p.y + .004 * sin(x * 3.)) - .0016;
            d = max(d, abs(x) - .78);
            float len = .023 * smoothstep(-.72, -.3, x) * smoothstep(.9, -.2, x) + .003;
            float slant = p.x - abs(p.y) * .8;
            float ribs = max(max(abs(fract(slant / .0078) - .5) * .0078 - .0008, abs(p.y) - len), abs(x + .02) - .7);
            if (hash1(floor(slant / .0078) + step(0., p.y) * 50.) < .12) ribs = 1.;
            d = min(d, ribs);
            vec2 q = p - vec2(size.x * .8, 0);
            float head = max(abs(q.y) - .0175 * sqrt(clamp((.033 - q.x) / .05, 0., 1.)), -q.x - .017 + q.y * q.y * 20.);
            float tail = max(max(abs(p.y) - (-p.x - size.x * .74) * .85, p.x + size.x * .74), -(p.x + size.x * .97 - abs(p.y) * .3));
            color = c1; float h = .0035;
            if (head < d) { d = head; color = mix(c2, c1, .35 + .4 * fbm(p * 140.)); h = .012 * dome(head, .02) + .002;
                color *= 1. - .5 * smoothstep(.0012, .0004, abs(q.x + .006 - q.y * q.y * 20.)); color *= 1. - .6 * smoothstep(.0008, .0002, abs(q.y + .004)) * step(.018, q.x);
                float eye = length(q - vec2(.009, .003)); if (eye < .0034) color = eye < .0018 ? vec3(.01) : vec3(.6, .57, .46); gloss = .6; }
            if (tail < d) { d = tail; color = c2 * (.7 + .5 * noise(vec2(p.x * 20., p.y * 900.))); h = .002; }
            cover = fill(d);
            return h + .001;
        }`,

    mussel: `
        float shape(vec2 p) {
            vec2 q = p / size; float w = .78 * sqrt(max(0., 1. - q.y * q.y)) * (.72 + .28 * q.y);
            float d = (abs(q.x) - w) * size.x;
            float r = length(vec2(q.x / max(w, .05), q.y));
            cover = fill(max(d, abs(p.y) - size.y));
            gloss = .8;
            float lines = noise(vec2(length(q - vec2(0, -1.)) * 26., 1.));
            if (a[0] > .5) { color = mix(vec3(.62, .66, .74), c1 * 1.4, smoothstep(.55, 1., r)); return .003 + .011 * r * r; }
            color = c1 * (.55 + .9 * lines);
            return .015 * sqrt(max(0., 1. - r * r)) + .001;
        }`,

    bone: `
        float shape(vec2 p) {
            float d = seg(p, vec2(-.03, 0), vec2(.03, .002)) - .0042 - .0018 * abs(p.x) / .03;
            d = min(d, min(length(p - vec2(-.034, .006)) - .0085, length(p - vec2(-.034, -.005)) - .0075));
            d = min(d, min(length(p - vec2(.034, .007)) - .007, length(p - vec2(.035, -.004)) - .0075));
            cover = fill(d); float meat = smoothstep(.45, .7, fbm(p * 90.));
            color = mix(c1, c2, meat * .85); gloss = .35;
            return .013 * dome(d, .008) + .002 * meat;
        }`,

    lemon: `
        float shape(vec2 p) {
            float r = length(p) / size.x, d = max((r - 1.) * size.x, a[0] > .5 ? -p.y : -1.);
            float t = atan(p.y, p.x) / PI * 4.5;
            float seam = smoothstep(.06, .1, abs(fract(t) - .5) * r) ;
            seam = smoothstep(.1, .0, abs(fract(t) - .5)) * step(.12, r);
            float flesh = smoothstep(.84, .8, r);
            color = mix(r > .93 ? c1 : vec3(.86, .82, .62), c2 * (.8 + .3 * noise(vec2(t * 14., r * 5.))), flesh * (1. - seam * .8));
            cover = fill(d); gloss = .55;
            return .011 + .0016 * flesh * (1. - seam) - .003 * smoothstep(-.002, 0., d);
        }`,

    peel: `
        // One long strip. Whoever did this was showing off.
        float shape(vec2 p) {
            float t = atan(p.y, p.x), r = length(p), best = 1.; float along = 0.;
            for (int i = 0; i < 3; i++) {
                float turn = t + PI + 2. * PI * float(i);
                float R = .009 + turn * .0033;
                float w = .0082 * smoothstep(a[0], a[0] - 2.5, turn) * smoothstep(.0, 2., turn) + .0006;
                float d = turn > a[0] ? 1. : abs(r - R - .003 * sin(turn * 2.3 + seed)) - w;
                if (d < best) { best = d; along = turn; }
            }
            cover = fill(best); gloss = .4;
            float inside = smoothstep(-.35, .35, sin(along * 1.1 + seed));
            color = mix(c1 * (.85 + .25 * noise(p * 700.)), vec3(.84, .74, .55), inside);
            return .004 + .011 * (.5 + .5 * sin(along * 1.9 + seed)) + .003 * dome(best, .008);
        }`,

    pit: `
        float shape(vec2 p) {
            float d = (length(p / vec2(1., .8)) - .0048);
            float stem = a[0] > .5 ? abs(length(p - vec2(.03, -.02)) - .034) - .0007 : 1.;
            stem = max(stem, max(p.y - .012, -p.x + .0));
            color = d < stem ? c1 : c2; cover = fill(min(d, stem)); gloss = .5;
            return d < stem ? .007 * dome(d, .005) : .002;
        }`,

    pea: `
        float shape(vec2 p) { float d = length(p) - size.x + .001; cover = fill(d); color = c1 * (.85 + .2 * noise(p * 500.)); gloss = .55; return size.x * 1.4 * dome(d, size.x); }`,

    paper: `
        // A child drew everyone at the table.
        float line(float d) { return smoothstep(.0019, .0009, d); }
        float shape(vec2 p) {
            float d = box(p, size - .003, .001);
            cover = fill(d); vec3 ink = vec3(.93, .91, .86);
            float wax = .55 + .45 * noise(p * 1100.);
            vec2 w = p + (vec2(noise(p * 90.), noise(p * 90. + 4.)) - .5) * .004;
            float grass = line(abs(w.y + size.y * .74 + .004 * sin(w.x * 700.)) - .003);
            ink = mix(ink, vec3(.09, .35, .08), grass * wax);
            vec2 s = w - vec2(size.x * .76, size.y * .66);
            float sun = max(line(abs(length(s) - .009)), line(length(s) - .007) * .8);
            float ray = step(.012, length(s)) * step(length(s), .019) * smoothstep(.2, .1, abs(fract(atan(s.y, s.x) / PI * 4.5) - .5));
            ink = mix(ink, vec3(.95, .62, .04), max(sun, ray) * wax);
            float n = a[0];
            for (float i = 0.; i < n; i++) {
                bool small = abs(i - a[1]) < .5;
                vec2 q = w - vec2((i + .5) / n * 2. * size.x * .84 - size.x * .84, -size.y * .7);
                float k = small ? .62 : .92 + .2 * hash1(i + 3.); q /= k;
                float m = min(abs(length(q - vec2(0, .062)) - .0085), seg(q, vec2(0, .0535), vec2(0, .026)));
                m = min(m, min(seg(q, vec2(0, .026), vec2(-.007, .0)), seg(q, vec2(0, .026), vec2(.007, .0))));
                // They are all holding hands.
                m = min(m, min(seg(q, vec2(0, .045), vec2(-.0125, .034)), seg(q, vec2(0, .045), vec2(.0125, .034))));
                m = min(m, min(length(q - vec2(-.003, .064)), length(q - vec2(.003, .064))) + .0002);
                m = min(m, max(abs(length(q - vec2(0, .0625)) - .0045), q.y - .0605));
                float g = i / n + .11; vec3 crayon = .42 * (.5 + .5 * cos(6.283 * (g * 1.0 + vec3(.0, .36, .62)))) + .03;
                ink = mix(ink, crayon, line(m * k) * wax);
            }
            color = ink;
            return .0012 + .006 * smoothstep(size.x * .55, size.x, p.x * sign(a[2])) * a[2] * a[2];
        }`,

    crayon: `
        float shape(vec2 p) {
            float d = max(box(p, vec2(size.x - .002, .0042), .001), abs(p.y) - .0042 * smoothstep(size.x, size.x - .012, p.x) - .0008);
            cover = fill(d); float band = step(abs(p.x + .004), size.x * .62);
            color = c1 * mix(1., .72, band); return .008 * dome(d, .0045); }`,

    spectacles: `
        float shape(vec2 p) {
            vec2 q = vec2(abs(p.x) - .033, p.y);
            float lens = length(q / vec2(1.12, 1.)) - .0215, rim = abs(lens) - .0016;
            float bridge = max(abs(length(p - vec2(0, -.002)) - .011) - .0014, .002 - p.y);
            float arm = min(seg(p, vec2(-.058, .008), vec2(.046, -.018)), seg(p, vec2(.058, .008), vec2(-.046, -.022))) - .0016;
            float d = min(min(rim, bridge), arm);
            color = c1; gloss = .9;
            cover = max(fill(d), .1 * fill(lens)); body = max(fill(d), fill(lens));
            solid = mix(.12, 1., fill(d));
            return min(rim, bridge) < arm ? .024 : .016;
        }`,

    card: `
        float shape(vec2 p) {
            float d = box(p, size - .002, .0035); cover = fill(d); gloss = .4;
            if (a[0] > .5) { vec2 g = abs(fract(rot(PI / 4.) * p / .0062) - .5); color = mix(c1, vec3(.88, .86, .8), max(step(.4, max(g.x, g.y)), step(-.0045, d))); }
            else {
                color = vec3(.9, .88, .83); float n = a[1];
                for (float i = 0.; i < n; i++) {
                    vec2 q = p - vec2(n > 3. ? (mod(i, 2.) - .5) * .026 : 0., n > 3. ? (floor(i / 2.) - floor((n - 1.) / 2.) * .5) * .021 : (i - (n - 1.) * .5) * .023);
                    float pip = a[2] > .5 ? abs(q.x) * 1.25 + abs(q.y) - .0082 : min(length(q - vec2(0, .0035)) - .0036, min(length(vec2(abs(q.x) - .0037, q.y + .0018)) - .0036, max(abs(q.x) - .0011, abs(q.y + .004) - .005)));
                    color = mix(color, a[2] > .5 ? vec3(.55, .02, .03) : vec3(.02), fill(pip));
                }
            }
            return .0008 + a[3] * .0008;
        }`,

    cake: `
        float shape(vec2 p) {
            float r = length(p), R = size.x - .003, t = mod(atan(p.y, p.x) + 2. * PI, 2. * PI);
            float gone = a[0] * 2. * PI;
            float cut = r * sin(min(min(t, abs(t - gone)), PI / 2.));
            bool missing = t < gone;
            float d = max(r - R, missing ? .004 : -cut);
            float wave = .5 + .5 * sin(atan(p.y, p.x) * 17.);
            float piping = smoothstep(.013, .004, abs(r - R + .014)) * (.4 + .6 * wave);
            color = mix(c1, c2, piping) * (.92 + .14 * fbm(p * 60.));
            color = mix(color, c3, smoothstep(.005, .003, -d) * step(cut, R - r + .001));
            cover = fill(d);
            return .062 + .008 * piping + .0025 * fbm(p * 45.) - .01 * smoothstep(-.004, 0., d);
        }`,

    cup: `
        float shape(vec2 p) {
            float r = length(p), S = size.x - .003, R = S * .56;
            float h = .004 + .008 * smoothstep(S * .5, S, r); color = c1; cover = fill(r - S); gloss = .8;
            color = mix(color, c2, smoothstep(.0025, .0015, abs(r - S + .004)));
            float handle = max(abs(length(p - vec2(R + .006, 0)) - .012) - .0035, R - p.x - .002);
            if (handle < 0.) { h = .045; color = c1; }
            if (r < R) { float in_ = r / R; h = .062 - .05 * smoothstep(1., .55, in_); color = c1;
                float dregs = smoothstep(.62 + .1 * noise(p * 90.), .5, in_); color = mix(color, c3, max(dregs, .5 * smoothstep(.05, .02, abs(in_ - .74)))); }
            return h;
        }`,

    cat: `
        // The only one still here. Curled up, nose to tail.
        float shape(vec2 p) {
            p *= 1.08; p.y *= 1.1;
            float t = atan(p.y, p.x), r = length(p);
            // Hair lies along the body, sweeping slightly outwards.
            float sweep = r + t * .006 + .006 * fbm(p * 45.);
            float fur = noise(vec2(t * 11., sweep * 620.)) * .5 + noise(vec2(t * 24. + 7., sweep * 1100.)) * .3 + noise(p * 300.) * .2;
            // The spine is most of a circle, thick at the hips and narrower at the shoulders.
            float along = clamp((t + 2.5) / 5., 0., 1.), thick = mix(.052, .041, along) + .006 * sin(along * 6.);
            float ends = max(abs(t) - 2.5, 0.) * r;
            float spine = length(vec2(r - .064, ends)) - thick;
            float belly = r - .062;
            float d = min(spine, belly);
            float h = max(.105 * dome(spine, thick), .052);
            float bands = fbm(vec2(t * 4.2 + 9. * r + 1.6 * fbm(p * 30.), r * 16.)) * .75 + .25 * fur;
            color = mix(c1, c2, smoothstep(.42, .62, bands) * smoothstep(.04, .08, r) * .6);
            color = mix(color, c3, smoothstep(.055, .015, r) * .22);
            color *= .72 + .5 * fur;
            // The tail comes round the outside.
            float tt = mod(t + 2.2, 2. * PI) - PI, ta = clamp((tt + 1.35) / 2.7, 0., 1.);
            float tail = length(vec2(r - mix(.114, .098, ta), max(abs(tt) - 1.35, 0.) * r)) - mix(.0145, .011, ta);
            if (tail < 0. ) { h = .03 + .03 * dome(tail, .014); color = mix(c1, c2, .75 * smoothstep(.35, .65, .5 + .5 * sin(tt * 16.))) * (.72 + .5 * fur); }
            d = min(d, tail);
            // The head rests on the hips.
            vec2 q = rot(-2.75) * p - vec2(.066, .012); q = rot(-1.0) * q;
            float head = length(q * vec2(.94, 1.)) - .037;
            float muzzle = length((q - vec2(.027, 0)) * vec2(.85, 1.)) - .0175;
            float skull = min(head, muzzle);
            vec2 e = vec2(q.x + .014, abs(q.y) - .0255);
            float ear = max(-e.x - .015, dot(vec2(e.x, abs(e.y + .3 * e.x)), normalize(vec2(.62, 1.))) - .0085) - .0015;
            if (skull < 0.) {
                h = .088 + .034 * dome(head, .037) + .012 * dome(muzzle, .017);
                color = mix(c1, c3, smoothstep(.012, .034, q.x) * .85) * (.75 + .45 * fur);
                color = mix(color, c2, .7 * smoothstep(.0028, .001, abs(abs(q.y) - .0065)) * step(q.x, .0) * step(-.026, q.x));
                // Fast asleep.
                float lid = abs(length(vec2(q.x - .009, abs(q.y) - .0145)) - .0065);
                color = mix(color, vec3(.03, .02, .02), smoothstep(.0014, .0006, lid) * step(.009, q.x));
                color = mix(color, vec3(.42, .16, .14), smoothstep(.0035, .002, length(q - vec2(.043, 0))));
            }
            if (ear < 0.) { h = .128 - .4 * abs(e.y); color = mix(c1 * .8, vec3(.4, .2, .17), smoothstep(-.003, -.006, ear) * .7) * (.8 + .3 * fur); }
            d = min(d, min(skull, ear));
            cover = fill(d + .0016 * fur); return h + .0035 * fur;
        }`,

    fallen: `${WOOD}
        // A chair on its back. Somebody stood up too fast.
        float shape(vec2 p) {
            float x = abs(p.x);
            float post = box(vec2(x - .185, p.y + .2), vec2(.013, .22), .008);
            float rail = box(p + vec2(0, .4 - p.x * p.x * .5), vec2(.2, .026), .012);
            float bar = max(abs(fract(p.x / .062 + .5) - .5) * .062 - .006, max(x - .16, max(p.y, -p.y - .4)));
            float seat = box(p - vec2(0, .012), vec2(.2, .017), .008);
            float leg = box(vec2(x - .17 + (p.y - .03) * .03, p.y - .23), vec2(.0135, .2), .01);
            float brace = box(p - vec2(0, .28), vec2(.16, .008), .004);
            float d = min(post, bar), h = .03 + .01 * dome(d, .01);
            if (rail < px) { d = min(d, rail); h = .045 + .008 * dome(rail, .02); }
            if (brace < px) { d = min(d, brace); h = .36; }
            if (leg < px) { d = min(d, leg); h = .37 + .012 * dome(leg, .012); }
            if (seat < px) { d = min(d, seat); h = .4 + .006 * dome(seat, .012); }
            color = wood(p.yx, c1, c2); gloss = .3;
            cover = fill(d); return h;
        }`,

    shards: `
        float shape(vec2 p) {
            // The foot of the glass is still whole.
            vec2 q = p - vec2(-.035, .02); float r = length(q);
            float foot = max(smoothstep(.0016, .0005, abs(r - .031)), smoothstep(.005, .003, r) * .7);
            color = vec3(.8, .87, .87); gloss = 1.; solid = .3;
            cover = foot * .8; body = max(fill(r - .032), 0.);
            float h = .003 + .012 * smoothstep(.006, .002, r);
            for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) {
                vec2 id = floor(p / .017) + vec2(i, j), o = vec2(hash(id), hash(id + 7.));
                float far = length((id + .5) * .017 + vec2(.01, 0.)) / size.x;
                if (hash(id + 3.) < far * 1.15 || r < .034) continue;
                vec2 l = rot(o.x * 6.28) * (p - (id + .2 + .6 * o) * .017) / (.35 + hash(id + 11.));
                float d = max(max(dot(l, vec2(.5, .87)), dot(l, vec2(-.87, .5))), dot(l, vec2(.35, -.94))) - .0052;
                if (d > px) continue;
                float edge = smoothstep(.0014, .0002, abs(d + .0007));
                cover = max(cover, .16 + .74 * edge); body = 1.;
                h = .004 + dot(l, o - .5) * .9;
            }
            return h;
        }`,

    pizza: `
        // Two squares of cardboard: the box and its lid.
        float shape(vec2 p) {
            float s = size.x * .5; vec2 q = vec2(abs(p.x) - s, p.y);
            float d = box(q, vec2(s - .002, size.y - .003), .004), wall = smoothstep(.013, .007, -d);
            float card = noise(vec2(p.x * 30., p.y * 420.));
            color = c1 * (.86 + .16 * card); cover = fill(d); gloss = .12;
            float grease = smoothstep(.5, .62, fbm(p * 17.)) * smoothstep(s, s * .5, length(q));
            color *= 1. - .38 * grease; gloss += grease * .4;
            float h = .003 + (p.x < 0. ? .024 : .02) * wall;
            if (p.x > 0.) return h;
            q = p + vec2(s, 0.); float r = length(q), t = atan(q.y, q.x) / (2. * PI) + .5, n = floor(t * 8.);
            if (n / 8. < a[0]) {
                float cut = abs(fract(t * 8.) - .5) * 2.;
                float gap = (1. - cut) * r * .39, slice = max(r - .148 - .004 * noise(p * 60.), .0022 - gap);
                if (slice < 0.) {
                    float crust = smoothstep(.125, .134, r);
                    float cheese = fbm(p * 60.);
                    color = mix(mix(vec3(.78, .46, .1), vec3(.55, .09, .02), smoothstep(.48, .66, cheese)), vec3(.62, .33, .11) * (.7 + .5 * noise(p * 130.)), crust);
                    vec2 g = p / .043, id = floor(g); vec2 o = fract(g) - .5 - (vec2(hash(id), hash(id + 5.)) - .5) * .4;
                    float meat = smoothstep(.31, .28, length(o)) * step(.35, hash(id + 2.)) * (1. - crust);
                    color = mix(color, vec3(.36, .03, .015) * (.8 + .5 * noise(p * 260.)), meat); gloss = .5;
                    h = .007 + .007 * crust * dome(max(r - .148, .125 - r), .012) + .002 * cheese + .0016 * meat;
                }
            }
            return h;
        }`,

    crust: `
        float shape(vec2 p) {
            vec2 q = p + vec2(0, .135); float r = length(q), t = atan(q.x, q.y);
            float d = max(abs(r - .135) - .0085 - .002 * noise(p * 130.), (abs(t) - a[0]) * .135);
            cover = fill(d); color = c1 * (.65 + .6 * fbm(p * 90.)); return .014 * dome(d, .009); }`,

    carton: `
        float shape(vec2 p) {
            vec2 b = a[1] > .5 ? size * .68 : size - .004; float d = box(p, b, .004);
            float card = noise(vec2(p.x * 12., p.y * 300.)) * .5 + fbm(p * 7.) * .5;
            color = c1 * (.82 + .26 * card); cover = fill(d); gloss = .1;
            if (a[1] > .5) { // Open, with its flaps folded out.
                float flapX = box(vec2(abs(p.x) - b.x * 1.21, p.y), vec2(b.x * .2, b.y - .006), .003), flapY = box(vec2(p.x, abs(p.y) - b.y * 1.21), vec2(b.x - .006, b.y * .2), .003);
                float flap = min(flapX, flapY);
                if (d > -.006) { cover = max(cover, fill(flap)); color *= d > 0. ? .94 : 1.1; return a[0] - max(d, 0.) * 1.1; }
                color *= .7; return .02;
            }
            float tape = fill(abs(p.y) - .025);
            color = mix(color, c2, tape * .7); gloss = mix(gloss, .7, tape);
            color *= 1. - .5 * smoothstep(.0014, .0006, abs(p.y));
            // Marker pen, in a hurry.
            vec2 w = p - vec2(-b.x * .1, b.y * .5); float word = max(abs(w.y + (.004 + .013 * noise(vec2(w.x * 60., 3.))) * sin(w.x * 210. + 2.5 * sin(w.x * 71. + seed))) - .0017, abs(w.x) - b.x * .42);
            color = mix(color, vec3(.02, .02, .03), fill(word) * .85);
            return a[0] + tape * .0006 - .004 * smoothstep(-.006, 0., d);
        }`,

    papercup: `
        float shape(vec2 p) {
            float r = length(p) / size.x, inner = smoothstep(.9, .86, r);
            float wet = smoothstep(.02, .0, r - (.62 + .2 * a[0])) * step(.01, a[0]);
            color = mix(c1 * mix(1., .72, inner), c3, wet); cover = fill((r - 1.) * size.x + .001); gloss = .15 + .7 * wet;
            return mix(.09, mix(.012, .012 + .07 * a[0], wet), inner);
        }`,

    coin: `
        float shape(vec2 p) {
            float r = length(p) / (size.x - .001), rim = smoothstep(.8, .86, r);
            cover = fill((r - 1.) * size.x); color = c1 * (.8 + .3 * noise(p * 700.)); gloss = .92;
            return .0018 + .0004 * rim + .0004 * smoothstep(.45, .6, noise(p * 420.)) * (1. - rim);
        }`,

    book: `
        // Open where they stopped.
        float shape(vec2 p) {
            float d = box(p, size - .005, .002), x = abs(p.x) / size.x;
            float page = box(p, size - vec2(.009, .008), .001);
            color = c1; cover = fill(d); gloss = .1;
            if (page > 0.) return .003;
            color = vec3(.84, .79, .67);
            vec2 q = vec2(abs(p.x) - size.x * .5, p.y); float row = floor(q.y / .0052);
            float ink = step(abs(fract(q.y / .0052) - .5), .2) * step(.34, noise(vec2(p.x * 330., row * 7.))) * step(abs(q.x), size.x * .35 - .02 * step(.86, hash1(row)) * step(0., p.x)) * step(abs(q.y), size.y * .74);
            color = mix(color, vec3(.12, .1, .09), ink * .62);
            color *= 1. - .55 * exp(-x * 18.);
            return .006 + .013 * sqrt(clamp(x * 4., 0., 1.)) * (1. - .55 * x);
        }`,

    feeder: `
        // A baby's bottle on its side, with a little left in it.
        float shape(vec2 p) {
            float w = .021 + .0025 * smoothstep(.0, .02, abs(p.y + .022));
            float glass = box(p + vec2(0, .022), vec2(w, .052), .012), collar = box(p - vec2(0, .038), vec2(.021, .0095), .003);
            float teat = min(box(p - vec2(0, .053), vec2(.011, .009), .008), box(p - vec2(0, .064), vec2(.0052, .012), .005));
            float d = min(glass, min(collar, teat)), h = .038 * dome(glass, .022);
            vec3 milk = vec3(.8, .77, .68);
            float level = smoothstep(.0012, -.0012, p.x - .004 - .002 * sin(p.y * 40.));
            color = mix(vec3(.55, .62, .62), milk, level * smoothstep(-.001, -.004, glass)); gloss = .85; solid = .8;
            for (float i = 0.; i < 5.; i++) color = mix(color, c1 * .6, fill(max(abs(p.y + .05 - i * .012) - .0006, abs(p.x - .009) - .004 - .003 * mod(i, 2.))) * .8);
            if (teat < px) { color = vec3(.62, .4, .2); h = .012 + .014 * dome(teat, .009); gloss = .6; }
            if (collar < px) { color = c1 * (.85 + .25 * step(.5, fract(p.x * 190.))); h = .04 * dome(collar, .02) + .004; gloss = .4; }
            cover = fill(d); return h;
        }`,

    dummy: `
        float shape(vec2 p) {
            float plate = length(p * vec2(.8, 1.15)) - .0175 + .003 * smoothstep(.012, .0, abs(p.x)), ring = abs(length(p - vec2(0, -.014)) - .0125) - .0022;
            float knob = length(p) - .006, d = min(plate, ring);
            color = c1; gloss = .7; cover = fill(d);
            float h = .008 + .005 * dome(plate, .012);
            float holes = length(vec2(abs(p.x) - .0125, p.y)) - .0025;
            if (holes < 0.) color *= .25;
            if (ring < px) { color = c2; h = .016 + .003 * dome(ring, .003); }
            if (knob < px) { color = c2; h = .018 + .003 * dome(knob, .006); }
            return h;
        }`,

    sock: `
        float shape(vec2 p) {
            float leg = box(p - vec2(-.008, .014), vec2(.0125, .022), .005), foot = seg(p, vec2(-.008, -.012), vec2(.016, -.016)) - .0125;
            float d = min(leg, foot), rib = step(.5, fract(p.x * 260.));
            color = c1 * (.88 + .16 * noise(p * vec2(500., 260.)));
            if (p.y > .02) color = c2 * (.8 + .25 * rib);
            if (length(p - vec2(.024, -.017)) < .0105 || length(p - vec2(-.013, -.017)) < .008) color = c2;
            cover = fill(d); gloss = .05; return .002 + .008 * dome(d, .009) + .0012 * fbm(p * 200.);
        }`,

    cork: `
        float shape(vec2 p) { float d = box(p, vec2(.021, .0105), .002); cover = fill(d); color = mix(c1 * (.7 + .5 * noise(p * 420.)), c3, smoothstep(.013, .017, p.x)); return .02 * dome(max(abs(p.y) - .0105, -.0105), .0105); }`,

    matches: `
        float shape(vec2 p) {
            float d = box(p, vec2(.026, .018), .001); cover = fill(d); color = abs(p.y) > .0155 ? vec3(.06, .03, .025) : mix(c1, c2, smoothstep(.011, .0105, length(p)));
            return .013 - .002 * smoothstep(-.001, 0., d); }`,

    match: `
        float shape(vec2 p) { float d = box(p, vec2(.021, .001), .0004); cover = fill(d); color = mix(vec3(.62, .44, .25), vec3(.012), smoothstep(.002, .01, p.x)); return .002; }`,

    key: `
        float shape(vec2 p) {
            float ring = abs(length(p - vec2(-.03, 0)) - .0135) - .0009, d = ring;
            for (float i = 0.; i < 2.; i++) {
                vec2 q = rot(-.35 + i * .8) * (p - vec2(-.018, 0));
                float k = max(length(q - vec2(.011, 0)) - .0105, -(length(q - vec2(.005, 0)) - .0028));
                k = min(k, box(q - vec2(.034, 0), vec2(.016, .0032 - .0014 * step(.5, fract(q.x * 260.)) * step(0., q.y)), .0005));
                d = min(d, k);
            }
            cover = fill(d); color = c1; gloss = .9; return .003 + .001 * dome(d, .002); }`,
} satisfies Record<string, string>;

export type Kind = keyof typeof THINGS;
