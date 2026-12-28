import {HEADER, MAIN, THINGS, type Kind} from './things';
import type {Thing} from './evening';

/** The part of the room in the picture: its centre, metres per pixel, and whether it's turned to suit a tall screen. */
export interface View {
    width: number;
    height: number;
    x: number;
    y: number;
    metres: number;
    tall: boolean;
}

export function makeProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    const places = new Map<string, WebGLUniformLocation | null>();
    return {
        program,
        at(name: string) {
            if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
            return places.get(name)!;
        },
        check(name: string) {
            if (gl.getProgramParameter(program, gl.LINK_STATUS)) return;
            const logs = gl.getAttachedShaders(program)!.map(shader => gl.getShaderInfoLog(shader));
            throw new Error(`${name}: ${gl.getProgramInfoLog(program)} ${logs.join(' ')}`);
        },
    };
}

const VERTEX = `#version 300 es
uniform vec2 at, size, turn, scale, centre;
uniform float tall;
out vec2 local;
void main() {
    vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
    local = corner * (size + .004);
    vec2 p = at - centre + vec2(turn.x * local.x - turn.y * local.y, turn.y * local.x + turn.x * local.y);
    if (tall > .5) p = vec2(-p.y, p.x);
    gl_Position = vec4(p * scale, 0, 1);
}`;

/** A relief map of the room: colour, shape (height, gloss, how solid it is) and slope. */
export interface Relief {
    view: View;
    textures: WebGLTexture[];
}

/**
 * Draws every object once into three textures: colour, shape (height, gloss, how solid it is) and slope.
 * After that the room is a relief map, and lighting it never touches the objects again.
 */
export function makeScene(gl: WebGL2RenderingContext) {
    const programs = new Map<Kind, ReturnType<typeof makeProgram>>();
    /** Gets the shaders ready for some things, a few at a time if asked. Only what somebody actually left out is ever compiled. */
    function prepare(things: Thing[], limit = Infinity) {
        const missing = [...new Set(things.map(thing => thing.kind))].filter(kind => !programs.has(kind)).slice(0, limit);
        for (const kind of missing) programs.set(kind, makeProgram(gl, VERTEX, HEADER + THINGS[kind] + MAIN));
        for (const kind of missing) programs.get(kind)!.check(kind);
    }

    const buffer = gl.createFramebuffer();

    return {
        prepare,
        draw(things: Thing[], view: View, old?: Relief): Relief {
            prepare(things);
            old?.textures.forEach(texture => gl.deleteTexture(texture));
            const {width, height, metres, tall} = view;
            gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
            const textures = [0, 1, 2].map(i => {
                const texture = gl.createTexture();
                gl.bindTexture(gl.TEXTURE_2D, texture);
                gl.texStorage2D(gl.TEXTURE_2D, i === 1 ? 7 : 1, gl.RGBA16F, width, height);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, i === 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, texture, 0);
                return texture;
            });
            gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
            gl.viewport(0, 0, width, height);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            for (const thing of things) {
                const {program, at} = programs.get(thing.kind)!;
                gl.useProgram(program);
                gl.uniform2f(at('at'), thing.x, thing.y);
                gl.uniform2f(at('size'), ...thing.size);
                gl.uniform2f(at('turn'), Math.cos(thing.turn), Math.sin(thing.turn));
                gl.uniform2f(at('scale'), 2 / (width * metres), 2 / (height * metres));
                gl.uniform2f(at('centre'), view.x, view.y);
                gl.uniform1f(at('tall'), tall ? 1 : 0);
                gl.uniform1f(at('px'), metres);
                gl.uniform1f(at('base'), thing.base);
                gl.uniform1f(at('seed'), thing.seed);
                gl.uniform1fv(at('a'), [...thing.a, 0, 0, 0, 0, 0, 0].slice(0, 6));
                thing.c.forEach((colour, i) => gl.uniform3f(at(`c${i + 1}`), ...colour));
                for (let i = thing.c.length; i < 3; i++) gl.uniform3f(at(`c${i + 1}`), 0, 0, 0);
                gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            }
            gl.disable(gl.BLEND);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            // The small copies give soft shading where things meet.
            gl.bindTexture(gl.TEXTURE_2D, textures[1]);
            gl.generateMipmap(gl.TEXTURE_2D);
            return {view, textures};
        },
        destroy() {
            gl.deleteFramebuffer(buffer);
            for (const {program} of programs.values()) gl.deleteProgram(program);
        },
    };
}
