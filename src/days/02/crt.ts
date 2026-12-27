import {MAX_FAULTS, type Fault} from './crash';
import {H, W} from './desktop';

const VERTEX = `#version 300 es
void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(p * 2. - 1., 0., 1.);
}`;

const HEADER = `#version 300 es
precision highp float;
precision highp int;
uniform float uTime;
uniform float uLevel;       // How far the crash has got
uniform float uSeed;
uniform vec3 uWear;         // Strength of tearing, bad tiles and colour split
out vec4 color;

const vec2 SCREEN = vec2(${W}., ${H}.);

float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * .1031 + fract(uSeed * .137));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}
`;

// The first pass is the failing graphics card. It works on the desktop's own 640 x 480 pixels, so its cost never grows with the window.
const SIGNAL = `${HEADER}
uniform sampler2D uFrame;   // The desktop
uniform vec4 uFaultBox[${MAX_FAULTS}];  // Failing sections, in screen pixels
uniform vec2 uFaultKind[${MAX_FAULTS}]; // What each one does, and its seed

float bayer(ivec2 p) {
    const int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
    return (float(m[(p.y & 3) * 4 + (p.x & 3)]) + .5) / 16.;
}
// Rounds a colour to the 216-colour web palette, with ordered dithering.
vec3 palette(vec3 c, ivec2 p) {
    return floor(c * 5. + bayer(p) * .96 + .02) / 5.;
}

vec3 texel(ivec2 p) {
    p = clamp(p, ivec2(0), ivec2(SCREEN) - 1);
    vec3 c = palette(texelFetch(uFrame, p, 0).rgb, p);
    // Bad video memory: whole tiles come back with their channels swapped, inverted or missing.
    vec2 tile = floor(vec2(p) / vec2(32., 16.));
    float slot = floor(uTime * .8 + hash(tile) * 7.);
    float region = hash(floor(tile / vec2(4., 5.)) + floor(uTime * .35) * 17.);
    if (hash(tile + slot * 3.1) < uWear.y * uLevel * step(.6, region)) {
        float kind = hash(tile.yx + slot);
        if (kind < .3) c = c.gbr;
        else if (kind < .55) c = 1. - c;
        else if (kind < .8) c = step(.5, c);
        else c = vec3(c.r, 0., c.b);
    }
    return c;
}

// Section failures that read the wrong part of memory.
vec2 misread(vec2 p, vec4 area, float kind, float seed) {
    vec2 q = p - area.xy;
    vec2 tile = floor(q / vec2(16., 8.));
    if (kind == 0.) return p + (floor(vec2(hash(tile + seed), hash(tile.yx + seed + 5.)) * 9.) - 4.) * vec2(16., 8.);
    if (kind == 1.) return vec2(area.x + mod(q.x + floor(q.y) * (3. + floor(hash(vec2(seed)) * 9.)), area.z), p.y);
    if (kind == 2.) return area.xy + floor(q / 8.) * 8. + 4.;
    if (kind == 3.) return vec2(p.x + (hash(vec2(floor(q.y / 2.), seed)) - .5) * 60., p.y);
    return p;
}
// Section failures that get the colours wrong.
vec3 miscolour(vec3 c, vec2 p, vec4 area, float kind, float seed) {
    vec2 q = floor(p - area.xy);
    vec2 tile = floor(q / 8.);
    vec3 loud = step(.5, vec3(hash(vec2(seed, 1.)), hash(vec2(seed, 2.)), hash(vec2(seed, 3.))));
    if (kind == 4.) {
        // Stuck columns.
        float column = floor(q.x / 2.);
        float h = hash(vec2(column, seed));
        return h < .45 ? step(.5, vec3(hash(vec2(column, 1.)), hash(vec2(column, 2.)), hash(vec2(column, 3.)))) : c;
    }
    if (kind == 5.) {
        // The same small sprite repeated through every other tile.
        vec2 cell = mod(q, 8.);
        cell.x = min(cell.x, 7. - cell.x);
        float lit = step(.5, hash(cell + floor(seed * 7.)));
        return hash(tile + seed) < .6 ? mix(vec3(0.), loud, lit) : c;
    }
    if (kind == 6.) return hash(vec2(floor(seed * 9.))) < .5 ? c.brg : 1. - c.gbr;
    if (kind == 7.) {
        // One bit per pixel.
        float light = dot(c, vec3(.3, .59, .11));
        return mix(vec3(0.), max(loud, vec3(.2, 0., .2)), step(bayer(ivec2(q)), light));
    }
    return c;
}

void main() {
    vec2 p = gl_FragCoord.xy;
    float row = floor(p.y);
    // Torn rows: a few bands lose sync and slide sideways.
    for (float i = 0.; i < 5.; i++) {
        float slot = floor(uTime * (.9 + i * .37) + i * 3.);
        float top = hash(vec2(slot, i)) * SCREEN.y;
        float size = 4. + 46. * pow(hash(vec2(i, slot + 9.)), 2.);
        if (row > top && row < top + size) p.x += round((hash(vec2(slot, i + 4.)) - .5) * 210. * uWear.x * uLevel);
    }
    p.x = mod(p.x, SCREEN.x);
    vec2 at = p;
    for (int i = 0; i < ${MAX_FAULTS}; i++) {
        vec4 area = uFaultBox[i];
        if (area.z > 0. && all(greaterThanEqual(at, area.xy)) && all(lessThan(at, area.xy + area.zw))) p = misread(p, area, uFaultKind[i].x, uFaultKind[i].y);
    }
    vec3 c = texel(ivec2(mod(p, SCREEN)));
    for (int i = 0; i < ${MAX_FAULTS}; i++) {
        vec4 area = uFaultBox[i];
        if (area.z > 0. && all(greaterThanEqual(at, area.xy)) && all(lessThan(at, area.xy + area.zw))) c = miscolour(c, at, area, uFaultKind[i].x, uFaultKind[i].y);
    }
    color = vec4(c, 1.);
}`;

// The second pass is the monitor. It covers every pixel of the canvas, so it only reads the finished signal.
const MONITOR = `${HEADER}
uniform sampler2D uSignal;
uniform sampler2D uSticker;
uniform vec2 uSize;         // Canvas size in device pixels
uniform vec2 uCentre;       // Centre of the glass
uniform float uScale;       // Device pixels per screen pixel
uniform vec4 uStickerBox;   // Centre and half size
uniform vec2 uStickerLook;  // Tilt, and texture pixels per screen pixel

float box(vec2 p, vec2 half_, float r) {
    vec2 q = abs(p) - half_ + r;
    return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
}
// Keeps pixels square and crisp, with edges one device pixel wide. The texture filter does the blending.
vec3 screen(vec2 p) {
    vec2 f = p - .5;
    vec2 i = floor(f);
    f = clamp((f - i - .5) * max(uScale, 1.) + .5, 0., 1.);
    return textureLod(uSignal, (i + f + .5) / SCREEN, 0.).rgb;
}

vec3 glass(vec2 n) {
    vec2 p = (n * .5 + .5) * SCREEN;
    p.x += (hash(vec2(floor(p.y), floor(uTime * 12.))) - .5) * uLevel * uWear.x * 1.4;

    float split = .35 + uLevel * uWear.z * (1. + 1.5 * abs(n.x));
    vec3 c = vec3(screen(p + vec2(split, 0.)).r, screen(p).g, screen(p - vec2(split, 0.)).b);

    vec2 uv = p / SCREEN;
    vec3 glow = textureLod(uSignal, uv, 2.5).rgb * .55 + textureLod(uSignal, uv, 4.5).rgb * .45;
    // One scanline for every two rows of pixels keeps them visible at any size. Bright areas bloom and thin the gaps.
    float light = dot(c, vec3(.3, .59, .11));
    float gap = .5 + .5 * cos(3.14159 * ((n.y * .5 + .5) * SCREEN.y - 1.));
    float beam = 1. - gap * mix(.62, .4, light) * smoothstep(.7, 1.2, uScale);
    // Red, green and blue phosphor stripes.
    float stripe = mod(gl_FragCoord.x, 3.);
    vec3 phosphor = mix(vec3(1.), vec3(stripe < 1., stripe >= 1. && stripe < 2., stripe >= 2.) * .5 + .8, .55);
    // A faint band of light drifts down the tube.
    float hum = 1. + .05 * smoothstep(.25, 0., abs(fract((n.y * .5 + .5) - uTime * .09) - .5));
    c = c * beam * phosphor * hum * 1.24 + glow * glow * .3;
    c *= 1. - .3 * dot(n, n) * .5;
    // A soft window reflection.
    float shine = smoothstep(.55, 0., length((n - vec2(-.62, -.72)) * vec2(1., 1.5)));
    return c + shine * .07;
}

void main() {
    vec2 frag = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
    vec2 v = (frag - uCentre) / uScale;
    vec2 n = v / (SCREEN * .5);
    vec2 curved = n * (1. + vec2(.016, .024) * n.yx * n.yx);
    float px = 1. / uScale;

    float d = box(curved * SCREEN * .5, SCREEN * .5, 16.);
    // Most of the canvas is glass, and none of the case shows through it.
    if (d <= 0.) {
        color = vec4(glass(curved), 1.);
        return;
    }

    vec2 near = clamp(curved * .5 + .5, .01, .99);
    vec3 spill = textureLod(uSignal, near, 5.5).rgb;

    // The room: dark, apart from the light of the screen.
    vec3 room = textureLod(uSignal, clamp(n * .25 + .5, 0., 1.), 7.).rgb;
    float away = max(0., box(v, SCREEN * .5, 20.));
    vec3 base = vec3(.018, .016, .024) + room * .34 * exp(-away / 210.);

    // The case.
    float shell = box(v - vec2(0., 7.), vec2(346., 271.), 22.);
    if (shell >= px) {
        color = vec4(base, 1.);
        return;
    }
    vec3 beige = vec3(.83, .785, .665);
    beige *= .97 + .05 * hash(floor(v * 1.5));
    beige *= 1. - .12 * smoothstep(-240., 280., v.y);
    beige += smoothstep(-5., 0., shell) * mix(.1, -.22, smoothstep(-200., 200., v.y));
    // The bevel into the glass catches light on its lower and right sides.
    float rim = smoothstep(11., 9., d);
    vec2 side = abs(n.x) * SCREEN.x > abs(n.y) * SCREEN.x - 160. ? vec2(sign(n.x), 0.) : vec2(0., sign(n.y));
    float facing = dot(side, vec2(.35, .65));
    beige = mix(beige, beige * (.66 + .3 * facing) + spill * .4, rim);
    beige *= 1. - .8 * smoothstep(4., 0., d);
    // Power light.
    float led = length((v - vec2(300., 257.)) * vec2(.55, 1.)) - 2.6;
    beige = mix(beige, mix(vec3(.2, 1., .3), vec3(1., .55, .1), step(.5, uLevel)), smoothstep(px, 0., led));
    // The warning label: thin vinyl with a small shadow, under the same light as the case.
    vec2 s = v - uStickerBox.xy;
    s.y += s.x * uStickerLook.x;
    float edge = box(s, uStickerBox.zw, 1.4);
    if (edge < 3.) {
        beige *= 1. - .4 * smoothstep(1.8, -.4, box(s - vec2(.5, .8), uStickerBox.zw, 1.4));
        vec3 vinyl = textureLod(uSticker, s / uStickerBox.zw * .5 + .5, max(0., log2(uStickerLook.y / uScale))).rgb;
        vinyl *= .8 - .06 * s.y / uStickerBox.w + .04 * hash(floor(v * 2.));
        // Light catches the top edge, and a soft sheen crosses the surface.
        vinyl += .16 * smoothstep(-1.1, -.2, edge) * step(s.y, 0.) + .07 * smoothstep(26., 0., abs(s.x + s.y * 2. - 52.));
        // Wear along the edges.
        vinyl = mix(vinyl, vec3(.78, .74, .64), smoothstep(-1., 0., edge) * step(.6, hash(floor(v * .9))) * .25);
        beige = mix(beige, vinyl, smoothstep(px, 0., edge));
    }
    base = mix(base, beige, smoothstep(px, 0., shell));

    if (d < px) base = mix(glass(curved), base, smoothstep(0., px, d));

    color = vec4(base, 1.);
}`;

export interface Look {
    size: [number, number];
    centre: [number, number];
    scale: number;
    sticker: {x: number; y: number; w: number; h: number; tilt: number; detail: number};
    time: number;
    level: number;
    wear: [number, number, number];
    faults: Fault[];
}

/** Draws the desktop on a curved tube inside a beige monitor. */
export function makeCrt(canvas: HTMLCanvasElement, seed: number, sticker: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {alpha: false, antialias: false});
    if (!gl) throw new Error('This sketch needs WebGL 2');

    const build = (fragment: string) => {
        const program = gl.createProgram();
        for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
            const shader = gl.createShader(type)!;
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader error');
            gl.attachShader(program, shader);
        }
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Link error');
        gl.useProgram(program);
        gl.uniform1f(gl.getUniformLocation(program, 'uSeed'), seed);
        const uniforms = new Map<string, WebGLUniformLocation | null>();
        const at = (name: string) => {
            if (!uniforms.has(name)) uniforms.set(name, gl.getUniformLocation(program, name));
            return uniforms.get(name)!;
        };
        return {program, at};
    };
    const signal = build(SIGNAL);
    const monitor = build(MONITOR);
    gl.bindVertexArray(gl.createVertexArray());

    const makeTexture = (unit: number, filter: number) => {
        const texture = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
        return texture;
    };
    const [FRAME, STICKER, OUTPUT] = [0, 1, 2];
    const frameTexture = makeTexture(FRAME, gl.NEAREST);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H);
    const stickerTexture = makeTexture(STICKER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sticker);
    gl.generateMipmap(gl.TEXTURE_2D);
    const outputTexture = makeTexture(OUTPUT, gl.LINEAR_MIPMAP_LINEAR);
    gl.texStorage2D(gl.TEXTURE_2D, 10, gl.RGBA8, W, H);
    const output = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, output);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, outputTexture, 0);

    gl.useProgram(signal.program);
    gl.uniform1i(signal.at('uFrame'), FRAME);
    gl.useProgram(monitor.program);
    gl.uniform1i(monitor.at('uSignal'), OUTPUT);
    gl.uniform1i(monitor.at('uSticker'), STICKER);

    const faultBoxes = new Float32Array(MAX_FAULTS * 4);
    const faultKinds = new Float32Array(MAX_FAULTS * 2);

    return {
        draw(frame: HTMLCanvasElement, look: Look) {
            const use = ({program, at}: typeof signal) => {
                gl.useProgram(program);
                gl.uniform1f(at('uTime'), look.time);
                gl.uniform1f(at('uLevel'), look.level);
                gl.uniform3f(at('uWear'), ...look.wear);
            };
            use(signal);
            gl.activeTexture(gl.TEXTURE0 + FRAME);
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, frame);
            faultBoxes.fill(0);
            look.faults.forEach((fault, i) => {
                faultBoxes.set([fault.x, fault.y, fault.w, fault.h], i * 4);
                faultKinds.set([fault.kind, fault.seed], i * 2);
            });
            gl.uniform4fv(signal.at('uFaultBox'), faultBoxes);
            gl.uniform2fv(signal.at('uFaultKind'), faultKinds);
            gl.bindFramebuffer(gl.FRAMEBUFFER, output);
            gl.viewport(0, 0, W, H);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            // The smaller copies give the glow and the light in the room.
            gl.activeTexture(gl.TEXTURE0 + OUTPUT);
            gl.generateMipmap(gl.TEXTURE_2D);

            use(monitor);
            gl.uniform2f(monitor.at('uSize'), ...look.size);
            gl.uniform2f(monitor.at('uCentre'), ...look.centre);
            gl.uniform1f(monitor.at('uScale'), look.scale);
            const {x, y, w, h, tilt, detail} = look.sticker;
            gl.uniform4f(monitor.at('uStickerBox'), x, y, w / 2, h / 2);
            gl.uniform2f(monitor.at('uStickerLook'), tilt, detail);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.viewport(0, 0, ...look.size);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        },
        destroy() {
            for (const texture of [frameTexture, stickerTexture, outputTexture]) gl.deleteTexture(texture);
            gl.deleteFramebuffer(output);
            for (const {program} of [signal, monitor]) gl.deleteProgram(program);
        },
    };
}
