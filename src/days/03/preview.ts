import {depth, place, printPitch, type Setup} from './optics';

const VERTEX = `#version 300 es
void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(p * 2. - 1., 0., 1.);
}`;

// Follows one ray per pixel to the sheet, through a lens and on to the print, using the same numbers as the export.
const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray uViews;
uniform int uCount;
uniform vec2 uCanvas;       // Device pixels
uniform vec2 uCentre;       // Where the middle of the print sits, from the top left
uniform float uScale;       // Device pixels per inch
uniform float uDistance;    // From the eye to the print, in inches
uniform mat3 uTurn;         // World to print
uniform vec2 uSize;         // Print size in inches
uniform float uThickness;
uniform float uLens;        // Lenses per inch
uniform float uPitch;       // Printed strips per inch
uniform float uDepth;       // From lens to print, as light sees it
uniform float uDots;        // Printed dots per inch
uniform float uShift;
uniform bool uAcross;       // Lenses run across the print
uniform float uReveal;      // How much of the print the lens sheet covers, from the left
uniform float uOverlay;     // Fades to the first and last views, one over the other
out vec4 color;

float box(vec2 p, vec2 r) {
    vec2 q = abs(p) - r;
    return length(max(q, 0.)) + min(max(q.x, q.y), 0.);
}

vec3 view(int i, vec2 uv, vec2 dx, vec2 dy) {
    if (!uAcross && uCount > 1) uv.x = .5 + (uv.x - .5) * (1. - abs(uShift)) + uShift * (float(i) / float(uCount - 1) - .5);
    return textureGrad(uViews, vec3(uv, float(i)), dx, dy).rgb;
}

// The average of the strips under a spot. strip is counted in lenses, with the first view on the right.
vec3 under(float strip, float spot, vec2 uv, vec2 dx, vec2 dy) {
    float n = float(uCount);
    float from = (strip - spot * .5) * n;
    float to = (strip + spot * .5) * n;
    vec3 sum = vec3(0.);
    float cell = floor(from);
    for (int k = 0; k < 66; k++) {
        if (cell >= to) break;
        float share = min(to, cell + 1.) - max(from, cell);
        int i = uCount - 1 - int(mod(cell + .5, n));
        sum += view(clamp(i, 0, uCount - 1), uv, dx, dy) * share;
        cell += 1.;
    }
    return sum / (to - from);
}

float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }

void main() {
    vec2 frag = vec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y);
    vec2 at = (frag - uCentre) * vec2(1., -1.) / uScale;
    vec3 eye = uTurn * vec3(0., 0., uDistance);
    vec3 ray = uTurn * vec3(at, -uDistance);

    // The wall behind, with the print's shadow on it.
    float reach = max(uSize.x, uSize.y);
    vec2 screen = (frag - uCentre) / uCanvas.y;
    vec3 wall = mix(vec3(.118, .205, .162), vec3(.05, .105, .08), smoothstep(0., .95, length(screen * vec2(.8, 1.) + vec2(.12, .2))));
    float back = reach * .13;
    vec2 behind = (eye + ray * ((eye.z + back) / -ray.z)).xy;
    float shade = box(behind + vec2(-.03, .055) * reach, uSize * .5 - .03 * reach);
    wall *= mix(.42, 1., smoothstep(-.06 * reach, .11 * reach, shade));
    wall += (hash(dot(frag, vec2(1., 57.31))) - .5) / 255.;

    vec2 p = (eye + ray * (eye.z / -ray.z)).xy;
    float px = 1. / uScale;
    float edge = box(p, uSize * .5);
    vec2 uv = vec2(p.x, -p.y) / uSize + .5;
    vec2 dx = dFdx(uv), dy = dFdy(uv);

    // Along a is across the lenses, and the picture's own directions are kept in uv.
    float a = uAcross ? -p.y : p.x;
    float eyeA = uAcross ? -eye.y : eye.x;
    float slant = (eyeA - a) / eye.z;
    float lens = a * uLens + .5;
    float middle = (floor(lens) + .5 - .5) / uLens;
    float lensPixels = uScale / uLens;
    float close = smoothstep(1.4, 3., lensPixels);
    bool isCovered = p.x < (uReveal - .5) * uSize.x * 1.02;

    vec3 ink;
    if (isCovered) {
        // Each lens shows one strip across its whole width, so the picture is as fine as the lenses.
        vec2 seen = uv;
        float size = uAcross ? uSize.y : uSize.x;
        float quantised = mix(a, middle, close) / size + .5;
        if (uAcross) seen.y = quantised; else seen.x = quantised;
        // Written this way, the lens number cancels out and only the drift between lenses and strips is left.
        float here = mix(a, middle, close);
        float strip = here * (uPitch - uLens) - uDepth * uPitch * slant + .5;
        ink = under(strip, .07 + uPitch / uDots, seen, dx, dy);

        // Light on the ridges. From afar, they spread a highlight into a band across the sheet.
        float bump = smoothstep(3., 9., lensPixels);
        float curve = (fract(lens) - .5) * 1.5;
        vec3 toEye = normalize(eye - vec3(p, 0.));
        vec3 light = normalize(uTurn * vec3(-.35, .62, .72));
        vec3 half_ = normalize(light + toEye);
        vec2 slope = uAcross ? vec2(0., -curve) : vec2(curve, 0.);
        vec3 normal = normalize(vec3(slope * bump, 1.));
        float along = uAcross ? half_.x : half_.y;
        float band = exp(-pow(along * 5.2, 2.)) * (.1 + .035 * hash(floor(lens)));
        float glint = pow(max(0., dot(normal, half_)), 90.) * .55;
        ink *= mix(1., .66 + .42 * normal.z, bump);
        ink += mix(band, glint, bump) * vec3(1., .98, .94);
    } else {
        // The bare print: every view at once.
        float here = a * uPitch + .5;
        float print = (floor(here) + .5 - .5) / uPitch;
        float size = uAcross ? uSize.y : uSize.x;
        vec2 seen = uv;
        float quantised = mix(a, print, close) / size + .5;
        if (uAcross) seen.y = quantised; else seen.x = quantised;
        ink = under(here, clamp(uPitch * px, uPitch / uDots, 1.), seen, dx, dy);
        ink *= .96;
    }
    if (uOverlay > 0.) ink = mix(ink, (view(0, uv, dx, dy) + view(uCount - 1, uv, dx, dy)) * .5, uOverlay);
    // The sheet's own edge catches the light.
    float seam = abs(p.x - (uReveal - .5) * uSize.x * 1.02);
    if (uReveal > 0. && uReveal < 1.) ink = mix(ink, vec3(.95, 1., .98), smoothstep(px * 2., 0., seam - uThickness) * .7);
    ink = mix(ink, ink + .22, smoothstep(-px * 1.5, 0., edge) * step(edge, 0.) * (isCovered ? 1. : 0.));

    // The side of the sheet, seen when it turns.
    vec2 deep = (eye + ray * ((eye.z + uThickness) / -ray.z)).xy;
    float side = box(deep, uSize * .5);
    vec3 base = mix(vec3(.62, .72, .68), wall, smoothstep(0., px, side));
    color = vec4(mix(ink, base, smoothstep(0., px, edge)), 1.);
}`;

export interface Scene {
    size: [number, number];
    centre: [number, number];
    /** Device pixels per inch. */
    scale: number;
    yaw: number;
    pitch: number;
    reveal: number;
    overlay: number;
}

export function makePreview(canvas: HTMLCanvasElement) {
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
    const uniforms = new Map<string, WebGLUniformLocation | null>();
    const at = (name: string) => {
        if (!uniforms.has(name)) uniforms.set(name, gl.getUniformLocation(program, name));
        return uniforms.get(name)!;
    };

    let texture: WebGLTexture | null = null;
    let count = 0;
    const scratch = document.createElement('canvas');
    const ctx = scratch.getContext('2d')!;

    return {
        /** Uploads the views as they sit on the print. */
        load(images: ImageBitmap[], {width, height, fit}: Setup) {
            const longest = images.length > 16 ? 768 : 1200;
            const scale = longest / Math.max(width, height);
            scratch.width = Math.round(width * scale);
            scratch.height = Math.round(height * scale);
            gl.deleteTexture(texture);
            texture = gl.createTexture();
            count = images.length;
            if (!count) return;
            gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
            gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(longest)) + 1, gl.RGBA8, scratch.width, scratch.height, count);
            ctx.imageSmoothingQuality = 'high';
            images.forEach((image, i) => {
                ctx.fillStyle = '#fff';
                ctx.fillRect(0, 0, scratch.width, scratch.height);
                ctx.drawImage(image, ...place(image.width, image.height, scratch.width, scratch.height, fit));
                gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, scratch.width, scratch.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, scratch);
            });
            gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
            gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        },
        draw(setup: Setup, {size, centre, scale, yaw, pitch, reveal, overlay}: Scene) {
            gl.viewport(0, 0, ...size);
            gl.uniform1i(at('uCount'), count);
            gl.uniform2f(at('uCanvas'), ...size);
            gl.uniform2f(at('uCentre'), ...centre);
            gl.uniform1f(at('uScale'), scale);
            gl.uniform1f(at('uDistance'), setup.distance);
            const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
            // The print turns by yaw, then pitch. Undoing both takes the eye into the print's own space.
            gl.uniformMatrix3fv(at('uTurn'), false, [cy, 0, sy, sy * sp, cp, -cy * sp, -sy * cp, sp, cy * cp]);
            gl.uniform2f(at('uSize'), setup.width, setup.height);
            gl.uniform1f(at('uThickness'), setup.thickness);
            const strips = printPitch(setup);
            const behind = depth(setup);
            // A tested pitch says what the sheet really measures, so the preview uses that sheet.
            gl.uniform1f(at('uLens'), setup.tested ? setup.tested * (1 + behind / setup.distance) : setup.lpi);
            gl.uniform1f(at('uPitch'), strips);
            gl.uniform1f(at('uDepth'), behind);
            gl.uniform1f(at('uDots'), setup.dpi);
            gl.uniform1f(at('uShift'), setup.shift);
            gl.uniform1i(at('uAcross'), Number(setup.lenses === 'horizontal'));
            gl.uniform1f(at('uReveal'), reveal);
            gl.uniform1f(at('uOverlay'), overlay);
            if (count) gl.drawArrays(gl.TRIANGLES, 0, 3);
        },
        destroy() {
            gl.deleteTexture(texture);
            gl.deleteProgram(program);
        },
    };
}
