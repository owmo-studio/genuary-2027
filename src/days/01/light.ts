import type {Evening} from './evening';
import {makeProgram, type Relief, type View} from './scene';

const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0, 1); }`;

const COMMON = `#version 300 es
precision highp float;
uniform sampler2D colours, shapes, slopes, nearColours, nearShapes, nearSlopes;
uniform vec2 screen;
uniform vec3 camera, wide, near; // Centre and metres per pixel: what's in the picture, the whole room, and the close-up.
uniform float tall, time, leaves;
uniform vec3 sky, beam, sun; // Skylight, the light through the window, and the direction it comes from.
uniform vec2 window;
uniform vec3 morning; // A place, and how much the leaves keep out of its light.
uniform int lit;
uniform vec4 flames[3]; // x, y, z, brightness
out vec4 result;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
// Evenly spread noise, so what it hides looks like paper and not like sand.
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec2 toRoom(vec2 uv) { vec2 p = (uv - .5) * screen * camera.z; return camera.xy + (tall > .5 ? vec2(p.y, -p.x) : p); }
vec2 toMap(vec2 p, vec3 map) { p -= map.xy; if (tall > .5) p = vec2(-p.y, p.x); return p / (screen * map.z) + .5; }
bool isOn(vec2 uv) { return uv.x > 0. && uv.y > 0. && uv.x < 1. && uv.y < 1.; }

// The close-up where there is one, and the whole room everywhere else. fine is how small a detail to look for, in metres.
vec4 shapeAt(vec2 p, float fine) {
    if (near.z > 0.) { vec2 uv = toMap(p, near); if (isOn(uv)) return textureLod(nearShapes, uv, max(log2(fine / near.z), 0.)); }
    return textureLod(shapes, toMap(p, wide), max(log2(fine / wide.z), 0.));
}

// Walk from a point towards a light across the relief map. Anything taller than the ray is in the way.
float shadow(vec2 p, float z, vec2 way, float climb, float reach, float blur, float jitter) {
    float s = camera.z * (1. + jitter * .8), stride = camera.z, dark = 0.;
    for (int i = 0; i < 60; i++) {
        float ray = z + s * climb;
        if (s > reach || ray > .33 || dark > .97) break;
        vec2 q = p + way * s;
        if (!isOn(toMap(q, wide))) break;
        vec4 there = shapeAt(q, min(stride * .57, .02));
        dark = max(dark, clamp((there.r - ray) / (blur * s + .0006), 0., 1.) * there.b);
        stride = s * .085 + camera.z * .7; s += stride;
    }
    return 1. - dark;
}

`;

// What each flame can see, one per colour channel. Walking to three flames for every pixel is most of the work,
// so each frame only does one of them.
const REACH = `${COMMON}
uniform int which;
void main() {
    vec2 p = toRoom(gl_FragCoord.xy / screen); float z = shapeAt(p, 0.).r;
    vec3 to = flames[which].xyz - vec3(p, z); float flat_ = max(length(to.xy), 1e-4);
    result = vec4(shadow(p, z + .0014, to.xy / flat_, to.z / flat_, flat_ - .017, .16, grain(gl_FragCoord.xy)));
}`;

const LIGHT = `${COMMON}
uniform sampler2D reach;
uniform int poured;
uniform vec4 glasses[8]; // x, y, radius, height
uniform vec3 drinks[8];
uniform vec3 cat; // Where it's asleep, and how far through a breath it is.
uniform float eyes;
uniform vec4 smoke[3]; // x, y, age from 0 to 1, how much

// Four panes, seen as the patch of light they throw across the room.
float panes(vec2 p, vec2 way) {
    vec2 q = vec2(dot(p - window, vec2(-way.y, way.x)), dot(p - window, way));
    q /= vec2(.62, 1.05);
    vec2 soft = vec2(.02, .03);
    vec2 frame = smoothstep(1. + soft, 1. - soft, abs(q)) * smoothstep(.05 - soft * .6, .05 + soft * .6, abs(q));
    vec2 r = q * vec2(1.7, 1.3) + vec2(sin(time * .31), cos(time * .23)) * .05;
    float tree = smoothstep(.3, .5, noise(r * 3.1 + 7. + vec2(0, sin(time * .4) * .06)) * .65 + noise(r * 8.3 + vec2(sin(time * .7) * .16, 3.)) * .35 + .24 * (q.x + .4));
    tree = max(tree, morning.z * exp(-dot(p - morning.xy, p - morning.xy) / .035));
    return frame.x * frame.y * mix(1., tree, leaves);
}

void main() {
    vec2 uv = gl_FragCoord.xy / screen, p = toRoom(uv);
    vec2 fur = p - cat.xy;
    p -= fur * cat.z * smoothstep(.15, .06, length(fur));
    vec2 far = toMap(p, wide), close = toMap(p, near);
    bool isClose = near.z > 0. && isOn(close);
    vec3 colour = isClose ? textureLod(nearColours, close, 0.).rgb : textureLod(colours, far, 0.).rgb;
    vec2 slope = isClose ? textureLod(nearSlopes, close, 0.).xy : textureLod(slopes, far, 0.).xy;
    vec4 shape = shapeAt(p, 0.);
    float z = shape.r, gloss = shape.g;
    vec3 n = normalize(vec3(-slope, 1.));
    float jitter = grain(gl_FragCoord.xy);

    // Corners and gaps get less of the sky.
    float shade = 0.;
    for (float lod = 2.; lod < 6.5; lod += 1.) shade += clamp((shapeAt(p, .0016 * exp2(lod)).r - z) * 26. / (lod * lod), 0., 1.) * .3;
    shade = 1. / (1. + shade * 2.2);

    vec3 light = sky * shade * (.75 + .25 * n.z + .3 * dot(n.xy, sun.xy));
    // Metal and glass pick up the room: brighter where they tip towards the window.
    float metal = smoothstep(.88, .92, gloss);
    vec3 shine = sky * shade * (gloss * gloss * .05 + metal * .5 * smoothstep(-.1, .5, dot(n.xy, sun.xy) * 2.));

    if (beam.r + beam.b > .002) {
        vec2 way = normalize(sun.xy); float climb = sun.z / length(sun.xy);
        float gate = panes(p - way * z / climb, way);
        float facing = max(dot(n, sun), 0.);
        if (gate > .003) {
            float open = gate * shadow(p, z + .0004, way, climb, 1.7, .05, jitter);
            light += beam * open * facing;
            shine += beam * open * pow(max(dot(n, normalize(sun + vec3(0, 0, 1))), 0.), mix(12., 220., gloss)) * gloss * gloss * 3.;
        }
        // Light that goes through a glass gathers into a bright seam inside its own shadow.
        for (int i = 0; i < poured; i++) {
            vec4 g = glasses[i]; vec2 q = p - g.xy;
            float reach = g.w / climb, along = -dot(q, way) / reach, side = dot(q, vec2(-way.y, way.x)) / g.z;
            if (along < .04 || along > 1.05 || abs(side) > 1. || z > .03) continue;
            float width = .05 + .5 * abs(along - .62);
            float seam = exp(-side * side / (width * width)) * smoothstep(.04, .2, along) * smoothstep(1.05, .8, along);
            float curl = exp(-pow((along + side * side * .16 - .93) / .035, 2.)) * smoothstep(1., .6, abs(side));
            light += beam * panes(p - way * g.w * .5 / climb, way) * drinks[i] * (seam * .55 + curl * .5) * climb * 1.6;
        }
        // Light that has already bounced off the table and the walls.
        light += beam * .07 * shade;
    }

    vec3 glow = vec3(0); vec4 seen = texelFetch(reach, ivec2(gl_FragCoord.xy), 0);
    const vec3 FIRE = vec3(1., .56, .24);
    for (int i = 0; i < lit; i++) {
        vec4 f = flames[i]; vec3 to = vec3(f.xy, f.z) - vec3(p, z);
        float far = length(to);
        vec3 l = to / far;
        float power = f.w * .15 / (far * far + .014);
        light += FIRE * f.w * .05 * shade;
        float open = seen[i];
        light += FIRE * power * open * (max(dot(n, l), 0.) * .92 + .08);
        shine += FIRE * power * open * pow(max(dot(n, normalize(l + vec3(0, 0, 1))), 0.), mix(12., 260., gloss)) * gloss * gloss * 4.;
        float core = length(p - f.xy);
        glow += f.w * (vec3(1., .74, .38) * 9. * exp(-core * core / 2.6e-5) + FIRE * (.8 * exp(-core * core / 3e-4) + .06 * exp(-core * 14.)));
    }

    // A candle that has just gone out.
    vec3 haze = vec3(0);
    for (int i = 0; i < 3; i++) {
        if (smoke[i].w <= 0.) continue;
        float age = smoke[i].z, drift = age * .16; vec2 q = p - smoke[i].xy;
        float t = clamp(dot(q, vec2(.8, .6)) / max(drift, .001), 0., 1.);
        float bend = (noise(vec2(t * 3. - age * 5., float(i) * 9.)) - .5) * .06 * t;
        float across = dot(q, vec2(-.6, .8)) - bend, width = .003 + .02 * t * age;
        float past = length(q - vec2(.8, .6) * drift * t - vec2(-.6, .8) * bend);
        haze += (sky * 2. + vec3(.13, .12, .11)) * smoke[i].w * exp(-past * past / (width * width)) * (1. - .8 * t) * (.6 + .4 * noise(vec2(across * 300., t * 9.)));
    }

    // Steel has no colour of its own. Lying flat it shows the dark ceiling, and only its edges find the window.
    float steel = metal * smoothstep(.85, .95, shape.b), tip = dot(n.xy, normalize(sun.xy));
    light *= mix(1., .4 + 1.5 * smoothstep(.12, .4, tip) + .5 * smoothstep(-.2, -.5, tip), steel);

    vec3 c = colour * light + shine + glow + haze;
    // Between one evening and the next it's only dark.
    c *= 1.05 * eyes * eyes;
    c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
    vec2 v = uv - .5; c *= 1. - dot(v, v) * .55;
    c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
    result = vec4(c + (hash(gl_FragCoord.xy * .37 + 11.) - .5) * .014, 1);
}`;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, t: number) => {
    const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
    return x * x * (3 - 2 * x);
};
const mix3 = (a: number[], b: number[], t: number) => a.map((value, i) => lerp(value, b[i], t));

/** When the window goes from moonlight to sunlight. Both are dark at that moment. */
const MOONSET = 0.68;

/** One night, from the last of the candles to the morning. `night` runs from 0 to 1. */
function lightAt(night: number, side: number, season: number) {
    let sky = mix3([0.022, 0.03, 0.058], [0.036, 0.056, 0.108], smooth(0.08, 0.36, night));
    sky = mix3(sky, [0.12, 0.17, 0.26], smooth(0.58, 0.76, night));
    sky = mix3(sky, [0.15, 0.195, 0.29], smooth(0.76, 1, night));
    const isMoon = night < MOONSET;
    const strength = isMoon ? smooth(0.24, 0.36, night) * (1 - smooth(0.58, 0.67, night)) : smooth(0.71, 0.86, night);
    const colour = isMoon ? [0.27, 0.39, 0.62] : mix3([2.9, 1.05, 0.3], mix3([2.75, 2.2, 1.6], [2.95, 2.1, 1.2], season), smooth(0.74, 1, night));
    // The sun takes over from the moon while both are dark, a little at a time, because the sky's own light leans the same way.
    const handover = smooth(0.67, 0.71, night);
    const [moon, sun] = [smooth(0.24, MOONSET, night), smooth(0.7, 1, night)];
    const height = lerp(lerp(0.45, 0.7, moon), lerp(0.13, lerp(0.29, 0.46, season), sun), handover);
    const angle = lerp(lerp(2.2, 2.75, moon), lerp(2.95, lerp(2.2, 2.65, season), sun), handover);
    const direction = [Math.cos(angle) * side * Math.cos(height), Math.sin(angle) * Math.cos(height), Math.sin(height)];
    return {sky, beam: colour.map(value => value * strength), direction, leaves: (isMoon ? 0.55 : 0.9) * smooth(0.1, 0.5, season), drift: isMoon ? moon : sun};
}

export function makeLight(gl: WebGL2RenderingContext, side: number, still: boolean) {
    const light = makeProgram(gl, VERTEX, LIGHT);
    const reach = makeProgram(gl, VERTEX, REACH);
    light.check('light');
    reach.check('reach');
    const tint = (level: number, colour: number[]) => (level > 0.02 ? colour.map(value => 0.12 + value * 2.2) : [1, 1, 1]);

    const buffer = gl.createFramebuffer();
    let seen: WebGLTexture | undefined;
    let last = '';
    let drawnFrom: (Relief | undefined)[] = [];
    let turn = 0;

    /** What both passes need to know: the relief maps, where the camera is and which flames are lit. */
    function use({program, at}: typeof light, camera: View, wide: Relief, near: Relief | undefined, burning: number[]) {
        gl.useProgram(program);
        [...wide.textures, ...(near ?? wide).textures].forEach((texture, i) => {
            gl.activeTexture(gl.TEXTURE0 + i);
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.uniform1i(at(['colours', 'shapes', 'slopes', 'nearColours', 'nearShapes', 'nearSlopes'][i]), i);
        });
        gl.uniform2f(at('screen'), camera.width, camera.height);
        gl.uniform3f(at('camera'), camera.x, camera.y, camera.metres);
        gl.uniform3f(at('wide'), wide.view.x, wide.view.y, wide.view.metres);
        gl.uniform3f(at('near'), near?.view.x ?? 0, near?.view.y ?? 0, near?.view.metres ?? 0);
        gl.uniform1f(at('tall'), camera.tall ? 1 : 0);
        gl.uniform1i(at('lit'), burning.length / 4);
        if (burning.length) gl.uniform4fv(at('flames'), burning);
    }

    /** One flame's shadows a frame, or all of them when the picture itself has moved. */
    function look(camera: View, wide: Relief, near: Relief | undefined, burning: number[]) {
        const now = [camera.width, camera.height, camera.x, camera.y, camera.metres, burning.length].join();
        // The same view of a different table still needs all of its shadows again.
        const isSame = now === last && drawnFrom[0] === wide && drawnFrom[1] === near;
        drawnFrom = [wide, near];
        const count = burning.length / 4;
        gl.activeTexture(gl.TEXTURE6);
        if (!seen || !last.startsWith(`${camera.width},${camera.height},`)) {
            if (seen) gl.deleteTexture(seen);
            seen = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, seen);
            gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, camera.width, camera.height);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        }
        gl.bindTexture(gl.TEXTURE_2D, null);
        if (count) {
            use(reach, camera, wide, near, burning);
            gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, seen, 0);
            turn = (turn + 1) % count;
            for (let i = 0; i < count; i++) {
                if (isSame && i !== turn) continue;
                gl.colorMask(i === 0, i === 1, i === 2, false);
                gl.uniform1i(reach.at('which'), i);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
            }
            gl.colorMask(true, true, true, true);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }
        last = now;
        gl.activeTexture(gl.TEXTURE6);
        gl.bindTexture(gl.TEXTURE_2D, seen);
    }

    return {
        draw(camera: View, wide: Relief, near: Relief | undefined, {flames, morning, season, things}: Evening, night: number, eyes: number, seconds: number) {
            const glasses = things.filter(thing => thing.kind === 'glass').slice(0, 8);
            const cat = things.find(thing => thing.kind === 'cat');
            const {sky, beam, direction, leaves, drift} = lightAt(night, side, season);
            // A flame leans, dips and then drowns in its own wax.
            const burning = flames.flatMap(({x, y, z, out}, i) => {
                const life = 1 - smooth(out - 0.02, out, night);
                if (life <= 0) return [];
                const dying = smooth(out - 0.07, out, night);
                const t = seconds + i * 37;
                const flicker = 1 + 0.05 * Math.sin(t * 7.3) * Math.sin(t * 3.1) + 0.03 * Math.sin(t * 13.7) - dying * 0.35 * (0.5 + 0.5 * Math.sin(t * 17) * Math.sin(t * 5.3));
                return [x + 0.0016 * Math.sin(t * 2.3), y + 0.0016 * Math.cos(t * 1.9), z, life * flicker];
            });

            gl.viewport(0, 0, camera.width, camera.height);
            look(camera, wide, near, burning);

            const {at} = light;
            use(light, camera, wide, near, burning);
            // Only the cat is still breathing, about twenty-four times a minute.
            gl.uniform3f(at('cat'), cat?.x ?? 99, cat?.y ?? 99, still ? 0 : 0.02 * Math.sin(seconds * 1.26) ** 2);
            const smoke = flames.flatMap(({x, y, out}) => {
                const age = (night - out + 0.01) / 0.075;
                return [x, y, age, age > 0 && age < 1 ? smooth(0, 0.12, age) * (1 - age) ** 1.5 : 0];
            });
            gl.uniform4fv(at('smoke'), [...smoke, ...Array(12).fill(0)].slice(0, 12));
            gl.activeTexture(gl.TEXTURE0);
            gl.uniform1i(at('reach'), 6);
            gl.uniform1f(at('time'), seconds);
            gl.uniform1f(at('eyes'), eyes);
            gl.uniform1f(at('leaves'), leaves);
            gl.uniform3f(at('sky'), sky[0], sky[1], sky[2]);
            gl.uniform3f(at('beam'), beam[0], beam[1], beam[2]);
            gl.uniform3f(at('sun'), direction[0], direction[1], direction[2]);

            // The patch of light crosses the table, and stops with one of its four panes on that place.
            const panesAt = ([dx, dy]: number[]) => {
                const [wx, wy] = [dx / Math.hypot(dx, dy), dy / Math.hypot(dx, dy)];
                return [-1, 1].flatMap(a => [-1, 1].map(b => ({x: morning.x + wy * 0.32 * a - wx * 0.54 * b, y: morning.y - wx * 0.32 * a - wy * 0.54 * b})));
            };
            // Which pane is settled by where the light ends up. Choosing again as it moves would make the whole window jump.
            const last = panesAt(lightAt(night < MOONSET ? 0.67 : 1, side, season).direction).map(({x, y}) => Math.hypot(x, y));
            const pane = panesAt(direction)[last.indexOf(Math.min(...last))];
            gl.uniform3f(at('morning'), morning.x, morning.y, smooth(0.85, 1, night));
            gl.uniform2f(at('window'), lerp(side * 0.35, pane.x, drift), lerp(-0.12, pane.y, drift));

            gl.uniform1i(at('poured'), glasses.length);
            if (glasses.length) {
                gl.uniform4fv(at('glasses'), glasses.flatMap(({x, y, size, a}) => [x, y, size[0], a[4]]));
                gl.uniform3fv(at('drinks'), glasses.flatMap(({a, c}) => tint(a[0], c[2])));
            }
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        },
        destroy() {
            gl.deleteProgram(light.program);
            gl.deleteProgram(reach.program);
            gl.deleteFramebuffer(buffer);
            if (seen) gl.deleteTexture(seen);
        },
    };
}
