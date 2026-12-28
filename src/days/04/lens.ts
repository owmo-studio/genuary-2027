/** An old camera's lens. Distances are shares of the photo's height, so every size of photo looks the same. */
export interface Lens {
    /** Blur in the middle of the photo, and out in its corners. */
    soft: number;
    edge: number;
    /** The share of all light that scatters into a glow, and how far it spreads. */
    glow: number;
    wide: number;
    /** The share of light that the corners lose. */
    dim: number;
}

const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;

const shader = ({soft, edge, glow, wide, dim}: Lens) => `#version 300 es
precision highp float;
uniform sampler2D photo;
uniform vec2 size;
out vec4 colour;

// Averages spots scattered like a bell curve. Each one reads a smaller copy of the photo, which fills the space between them.
vec3 blurred(vec2 at, float spread) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < 64; i++) {
        float far = spread * sqrt(-2.0 * log(1.0 - (float(i) + 0.5) / 64.0)), turn = float(i) * 2.399963;
        sum += textureLod(photo, (at + far * vec2(cos(turn), sin(turn))) / size, log2(max(spread * 0.4, 1.0))).rgb;
    }
    return sum / 64.0;
}

void main() {
    // The canvas counts from the bottom and the photo from the top.
    vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y), out_ = at / size * 2.0 - 1.0;
    float corner = dot(out_, out_) / 2.0;
    float spread = mix(${soft.toFixed(5)}, ${edge.toFixed(5)}, min(corner * 1.3, 1.0));
    vec3 c = mix(blurred(at, spread * size.y), blurred(at, ${wide.toFixed(5)} * size.y), ${glow.toFixed(4)}) * (1.0 - ${dim.toFixed(4)} * corner);
    c = mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
    // A little noise, or the dark corners would show steps.
    colour = vec4(c + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0, 1.0);
}`;

/** The photo as an old lens would have thrown it onto the plate. This comes before the grains, so they stay sharp. */
export function throughLens(photo: ImageBitmap, lens: Lens): ImageBitmap {
    const canvas = new OffscreenCanvas(photo.width, photo.height);
    const gl = canvas.getContext('webgl2', {antialias: false, depth: false});
    if (!gl) throw Error('This browser can’t draw the plate. It needs WebGL 2.');
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, shader(lens)]] as const) {
        const part = gl.createShader(type)!;
        gl.shaderSource(part, source);
        gl.compileShader(part);
        gl.attachShader(program, part);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) ?? 'Program failed');
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, photo);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform2f(gl.getUniformLocation(program, 'size'), photo.width, photo.height);
    gl.viewport(0, 0, photo.width, photo.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // Chrome shows the plate's own WebGL a blank picture if this one is handed over directly, so copy it first.
    const copy = new OffscreenCanvas(photo.width, photo.height);
    copy.getContext('2d', {willReadFrequently: true})!.drawImage(canvas, 0, 0);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return copy.transferToImageBitmap();
}
