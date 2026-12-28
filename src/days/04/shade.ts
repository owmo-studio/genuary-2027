import type {Grains} from './grains';
import {constants, grainTextures, middleOf, type Look} from './look';
import {PLATE_GLSL, SHOW_GLSL} from './plate';

const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;

/** The plain version: each sample looks straight through one grain, with no bending, scattering or leaking. */
export function shadePlate(gl: WebGL2RenderingContext, grains: Grains, photo: ImageBitmap, look: Look, {samples = 64, plate = false} = {}) {
    const [x, y] = middleOf(look);
    const compile = (type: number, source: string) => {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader) ?? 'Shader failed');
        return shader;
    };
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, `#version 300 es
precision highp float; precision highp int;
uniform highp sampler2D edges, grainIds, photo;
uniform vec2 size;
out vec4 colour;
${constants(look)}${PLATE_GLSL}${SHOW_GLSL}
void main() {
    vec3 sum = vec3(0.0);
    float turn = float(plateHash(uvec3(gl_FragCoord.xy, 3u)).x) / 4294967295.0;
    for (int i = 0; i < ${samples}; i++) {
        vec2 jitter = fract(vec2(0.7548777, 0.5698403) * float(i) + turn);
        vec2 p = (gl_FragCoord.xy + jitter - 0.5 - size * 0.5) / size.y * ${look.tall.toFixed(2)} + vec2(${x.toFixed(3)}, ${y.toFixed(3)});
        Grain g = grainAt(p);
        ${plate ? 'sum += vec3(silverAt(p, g));' : 'sum += backlight() * silverAt(p, g) * (g.edge < 0.0 ? exp(-g.absorbs * dyeAt(p, g) * thicknessAt(g)) : vec3(pinholeAt(p) < 0.0));'}
    }
    colour = vec4(showLinear(sum / ${samples}.0), 1.0);
}`));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) ?? 'Program failed');
    gl.useProgram(program);
    const {edges, grainIds} = grainTextures(grains);
    const bind = (unit: number, name: string, filter: number, wrap: number, upload: () => void) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, wrap);
        for (const way of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, way, filter);
        upload();
        gl.uniform1i(gl.getUniformLocation(program, name), unit);
    };
    bind(0, 'edges', gl.LINEAR, gl.REPEAT, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, edges.width, edges.height, 0, gl.RED, gl.FLOAT, edges.data));
    bind(1, 'grainIds', gl.NEAREST, gl.REPEAT, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, grainIds.width, grainIds.height, 0, gl.RG, gl.UNSIGNED_BYTE, grainIds.data));
    bind(2, 'photo', gl.LINEAR, gl.CLAMP_TO_EDGE, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, photo));
    const {width, height} = gl.canvas;
    gl.viewport(0, 0, width, height);
    gl.uniform2f(gl.getUniformLocation(program, 'size'), width, height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
}
