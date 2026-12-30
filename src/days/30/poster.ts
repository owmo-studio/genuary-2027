import type {Random} from '@owmo/engine';
import {makePalette} from './inks';
import {makeReproduction, type Process} from './reproduction';
import type {Edition} from './lineage';
import fragment from './plates.frag.glsl?raw';

const vertex = `#version 300 es
out vec2 pos;
void main() {
    vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
    pos = p * .5;
    gl_Position = vec4(p,0.,1.);
}`;

// Siblings for each die in plates.frag.glsl, from the rounded box to the four-point star.
const relatives = [
    [1, 2, 7, 10], [0, 3, 7, 8], [0, 5, 10, 11], [1, 4, 7, 10],
    [3, 7, 10, 11], [2, 3, 8, 9], [0, 2, 8, 11], [0, 1, 3, 4],
    [0, 1, 6, 9], [2, 5, 6, 8], [0, 2, 3, 7], [2, 4, 6, 10],
];

/** Each sheet rolls its own die, repeat and finish. There is no layout pass. */
function plates(random: Random) {
    const count = random.integer(4, 7);
    // One failure mode per plate, without replacement. See plates.frag.glsl.
    const faults = random.fork('faults').selection.shuffle([1, 2, 3, 4, 5, 6, 7]);
    return Array.from({length: count}, (_, i) => {
        const r = random.fork('plate ' + i);
        // As in Replica, any number of layers can be negative. Leave more of
        // the lower plates visible by making a solid sheet less likely near the top.
        const holes = r.fork('cutout').chance(.33 - .27 * i / (count - 1));
        const outline = !holes && r.chance(.25);
        const fine = !holes && r.chance(.28);
        const across = holes ? r.uniform(2.25, 4.6) : fine ? r.uniform(7, 13) : r.uniform(2.7, 6.8);
        const layer = {
            fault: faults[i],
            delay: .23 * r.fork('resistance').uniform() ** 2,
            across,
            stretch: r.uniform(.65, 1.32),
            angle: r.pick([0, 0, 0, Math.PI/4, r.uniform(-.6,.6)]),
            turn: Math.PI/2 * r.integer(0, 3),
            form: holes || outline ? r.pick([0, 0, 1, 2, 3, 7]) : r.integer(0, 11),
            pattern: holes ? r.pick([0, 0, 2]) : r.pick([0, 1, 1, 2, 3, 4, 5]),
            finish: holes ? r.pick([0, 0, 1, 2]) : r.pick([0, 0, 0, 1, 2, 3, 4, 5]),
            seed: r.uniform(1, 90),
            skip: holes ? 0 : r.uniform(.02, .32),
            hollow: outline,
            punched: holes,
            size: holes ? .9 : outline ? .8 : r.uniform(.42, .80),
        };
        const [second, third] = r.fork('siblings').selection.shuffle(relatives[layer.form]);
        return {...layer, second, third, diversity: r.fork('diversity').uniform(.31, .69)};
    });
}

// Stable, addressable randomness for the cells and the fibres of each plate.
// The same tiny texture supplies both discrete rolls and smooth fields.
function makeField(gl: WebGL2RenderingContext, random: Random) {
    const data = new Uint8Array(128 * 128 * 4);
    for (let i = 0; i < data.length; i++) data[i] = random.uniform(256);
    const field = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, field);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 128, 128, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return field;
}

function compile(gl: WebGL2RenderingContext, sourceCode: string) {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, sourceCode]] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const logs = gl.getAttachedShaders(program)!.map(shader => gl.getShaderInfoLog(shader));
        throw new Error(gl.getProgramInfoLog(program) + ' ' + logs.join(' '));
    }
    return program;
}

export function makePoster(gl: WebGL2RenderingContext, random: Random, process?: Process) {
    const layers = plates(random.fork('plates'));
    const palette = makePalette(random.fork('inks'), layers);
    const reproduction = makeReproduction(gl, random.fork('reproduction'), source => compile(gl, source), process);
    const program = compile(gl, fragment);
    gl.useProgram(program);
    const field = makeField(gl, random.fork('field'));
    const at = (name: string) => gl.getUniformLocation(program, name);
    gl.uniform1i(at('count'), layers.length);
    const pixel = at('px'), groundA = at('groundA'), groundB = at('groundB');
    const passes = layers.map((m, i) => {
        const slot = (name: string) => at('layers[' + i + '].' + name);
        gl.uniform3i(slot('forms'), m.form, m.second, m.third);
        gl.uniform1f(slot('diversity'), m.diversity);
        gl.uniform1i(slot('fault'), m.fault);
        gl.uniform1f(slot('delay'), m.delay);
        gl.uniform1i(slot('pattern'), m.pattern);
        gl.uniform1i(slot('finish'), m.finish);
        gl.uniform1i(slot('punched'), Number(m.punched));
        gl.uniform1i(slot('hollow'), Number(m.hollow));
        gl.uniform1f(slot('seed'), m.seed);
        gl.uniform1f(slot('skip'), m.skip);
        const pitch = slot('pitch'), offset = slot('offset'), angle = slot('angle'), stagger = slot('stagger');
        const size = slot('size'), rounding = slot('rounding'), turn = slot('turn'), weight = slot('weight');
        const dark = slot('dark'), light = slot('light'), leak = slot('leak'), shine = slot('shine');
        const wear = slot('wear');
        return (edition: Edition, inks: ReturnType<typeof palette>) => {
            const v = edition.layers[i].value;
            gl.uniform1f(wear, v.wear);
            const spacing = (.77 + .46*v.pitch) / m.across;
            gl.uniform2f(pitch, spacing, spacing * m.stretch);
            gl.uniform2f(offset, v.x - .5, v.y - .5);
            gl.uniform1f(angle, m.angle + (v.turn - .5)*.42);
            gl.uniform1f(stagger, v.stagger - .5);
            const radius = m.size * (.67 + .63*v.size);
            const ratio = (v.aspect - .5) * (m.punched ? .5 : 1.35);
            gl.uniform2f(size, radius * Math.min(1, 1+ratio), radius * Math.min(1, 1-ratio));
            gl.uniform1f(rounding, v.round);
            gl.uniform1f(turn, m.turn + (v.rotation-.5) * (m.punched ? .4 : 1.85));
            gl.uniform1f(weight, v.weight);
            gl.uniform1f(shine, v.sheen * Math.PI * 2);
            gl.uniform3fv(dark, inks[i+1].dark);
            gl.uniform3fv(light, inks[i+1].light);
            gl.uniform3fv(leak, inks[i+1].leak);
        };
    });
    return {
        count: layers.length,
        method: reproduction.method,
        draw(edition: Edition, x: number, y: number, side: number) {
            gl.useProgram(program);
            gl.viewport(x, y, side, side);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.uniform1f(pixel, 1/side);
            const inks = palette(edition);
            gl.uniform3fv(groundA, inks[0].dark);
            gl.uniform3fv(groundB, inks[0].light);
            for (const set of passes) set(edition, inks);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            reproduction.apply(edition, x, y, side);
        },
        destroy() {
            gl.deleteProgram(program);
            gl.deleteTexture(field);
            reproduction.destroy();
        },
    };
}
