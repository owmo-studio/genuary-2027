import {H, W} from './desktop';

const VERTEX = `#version 300 es
void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(p * 2. - 1., 0., 1.);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uFrame;   // The desktop, 640 x 480
uniform sampler2D uOutside; // Everything that has left the screen
uniform sampler2D uSticker;
uniform vec2 uSize;         // Canvas size in device pixels
uniform vec2 uCentre;       // Centre of the glass
uniform float uScale;       // Device pixels per screen pixel
uniform vec4 uRoom;         // Area covered by uOutside, in screen pixels from the glass centre
uniform vec4 uStickerBox;
uniform float uTime;
uniform float uLevel;       // How far the crash has got
uniform float uFlash;
uniform float uRoll;
uniform float uSeed;
uniform vec3 uFault;        // Strength of tearing, bad tiles and colour split
out vec4 color;

const vec2 SCREEN = vec2(${W}., ${H}.);

float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * .1031 + fract(uSeed * .137));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}
float box(vec2 p, vec2 half_, float r) {
    vec2 q = abs(p) - half_ + r;
    return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
}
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
    if (hash(tile + slot * 3.1) < uFault.y * uLevel * step(.6, region)) {
        float kind = hash(tile.yx + slot);
        if (kind < .3) c = c.gbr;
        else if (kind < .55) c = 1. - c;
        else if (kind < .8) c = step(.5, c);
        else c = vec3(c.r, 0., c.b);
    }
    return c;
}

// Keeps pixels square and crisp, with edges one device pixel wide.
vec3 screen(vec2 p) {
    vec2 f = p - .5;
    vec2 i = floor(f);
    f = clamp((f - i - .5) * max(uScale, 1.) + .5, 0., 1.);
    ivec2 a = ivec2(i);
    return mix(mix(texel(a), texel(a + ivec2(1, 0)), f.x), mix(texel(a + ivec2(0, 1)), texel(a + 1), f.x), f.y);
}

vec4 outsideTexel(ivec2 p) {
    ivec2 size = textureSize(uOutside, 0);
    if (any(lessThan(p, ivec2(0))) || any(greaterThanEqual(p, size))) return vec4(0.);
    vec4 c = texelFetch(uOutside, p, 0);
    return c.a > .5 ? vec4(palette(c.rgb / c.a, p), 1.) : vec4(0.);
}
vec4 outside(vec2 p) {
    vec2 f = p - .5;
    vec2 i = floor(f);
    f = clamp((f - i - .5) * max(uScale, 1.) + .5, 0., 1.);
    ivec2 a = ivec2(i);
    return mix(mix(outsideTexel(a), outsideTexel(a + ivec2(1, 0)), f.x), mix(outsideTexel(a + ivec2(0, 1)), outsideTexel(a + 1), f.x), f.y);
}

vec3 glass(vec2 n) {
    vec2 p = (n * .5 + .5) * SCREEN;
    p.y = mod(p.y + uRoll * SCREEN.y, SCREEN.y);
    float row = floor(p.y);
    // Torn rows: a few bands lose sync and slide sideways.
    for (float i = 0.; i < 5.; i++) {
        float slot = floor(uTime * (.9 + i * .37) + i * 3.);
        float top = hash(vec2(slot, i)) * SCREEN.y;
        float size = 4. + 46. * pow(hash(vec2(i, slot + 9.)), 2.);
        if (row > top && row < top + size) p.x += (hash(vec2(slot, i + 4.)) - .5) * 210. * uFault.x * uLevel;
    }
    p.x += (hash(vec2(row, floor(uTime * 12.))) - .5) * uLevel * uFault.x * 1.4;
    p.x = mod(p.x, SCREEN.x);

    float split = .35 + uLevel * uFault.z * (1. + 1.5 * abs(n.x));
    vec3 c = vec3(screen(p + vec2(split, 0.)).r, screen(p).g, screen(p - vec2(split, 0.)).b);

    vec2 uv = p / SCREEN;
    vec3 glow = textureLod(uFrame, uv, 2.5).rgb * .55 + textureLod(uFrame, uv, 4.5).rgb * .45;
    // Scanlines need at least two device pixels per row, so they fade out on small screens.
    float lines = smoothstep(1.5, 2.6, uScale);
    float beam = 1. - lines * .34 * (.5 + .5 * cos(6.28318 * p.y));
    float grille = 1. - .1 * lines * step(2., mod(gl_FragCoord.x, 3.));
    c = c * beam * grille * 1.06 + glow * glow * .24;
    c += uFlash * .35;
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
    vec2 near = clamp(curved * .5 + .5, .01, .99);
    vec3 spill = textureLod(uFrame, near, 5.5).rgb;

    // The room: dark, apart from the light of the screen.
    vec3 room = textureLod(uFrame, clamp(n * .25 + .5, 0., 1.), 7.).rgb;
    float away = max(0., box(v, SCREEN * .5, 20.));
    vec3 base = vec3(.018, .016, .024) + room * .34 * exp(-away / 210.);

    // The case.
    float shell = box(v - vec2(0., 7.), vec2(346., 271.), 22.);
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
    vec2 s = (v - uStickerBox.xy) / uStickerBox.zw;
    if (all(greaterThan(s, vec2(0.))) && all(lessThan(s, vec2(1.)))) beige = texture(uSticker, s).rgb * .92;
    base = mix(base, beige, smoothstep(px, 0., shell));

    if (d < px) base = mix(glass(curved), base, smoothstep(0., px, d));

    // Pieces in the room cast a shadow on the monitor behind them.
    vec2 o = v - uRoom.xy;
    float shade = textureLod(uOutside, (o - vec2(7., 9.)) / uRoom.zw, 1.6).a;
    base *= 1. - .5 * shade;
    vec4 piece = outside(o);
    color = vec4(mix(base, piece.rgb / max(piece.a, .001), piece.a), 1.);
}`;

export interface Look {
    size: [number, number];
    centre: [number, number];
    scale: number;
    room: [number, number, number, number];
    stickerBox: [number, number, number, number];
    time: number;
    level: number;
    flash: number;
    roll: number;
    fault: [number, number, number];
}

/** Draws the desktop on a curved tube inside a beige monitor, with the escaped pieces in front of it. */
export function makeCrt(canvas: HTMLCanvasElement, seed: number, sticker: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {alpha: false, antialias: false});
    if (!gl) throw new Error('This sketch needs WebGL 2');

    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader error');
        gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Link error');
    gl.useProgram(program);
    gl.bindVertexArray(gl.createVertexArray());

    const at = (name: string) => gl.getUniformLocation(program, name);
    const uniforms = Object.fromEntries(['uSize', 'uCentre', 'uScale', 'uRoom', 'uStickerBox', 'uTime', 'uLevel', 'uFlash', 'uRoll', 'uFault'].map(name => [name, at(name)]));
    gl.uniform1f(at('uSeed'), seed);

    const textures = ['uFrame', 'uOutside', 'uSticker'].map((name, unit) => {
        const texture = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.uniform1i(at(name), unit);
        return texture;
    });
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const upload = (unit: number, source: HTMLCanvasElement) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        gl.generateMipmap(gl.TEXTURE_2D);
    };
    upload(2, sticker);

    return {
        draw(frame: HTMLCanvasElement, outside: HTMLCanvasElement, look: Look) {
            upload(0, frame);
            upload(1, outside);
            gl.viewport(0, 0, ...look.size);
            gl.uniform2f(uniforms.uSize, ...look.size);
            gl.uniform2f(uniforms.uCentre, ...look.centre);
            gl.uniform1f(uniforms.uScale, look.scale);
            gl.uniform4f(uniforms.uRoom, ...look.room);
            gl.uniform4f(uniforms.uStickerBox, ...look.stickerBox);
            gl.uniform1f(uniforms.uTime, look.time);
            gl.uniform1f(uniforms.uLevel, look.level);
            gl.uniform1f(uniforms.uFlash, look.flash);
            gl.uniform1f(uniforms.uRoll, look.roll);
            gl.uniform3f(uniforms.uFault, ...look.fault);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        },
        destroy() {
            textures.forEach(texture => gl.deleteTexture(texture));
            gl.deleteProgram(program);
        },
    };
}
