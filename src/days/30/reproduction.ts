import type {Random} from '@owmo/engine';
import type {Edition} from './lineage';
import fragment from './reproduce.frag.glsl?raw';
import compression from './jpeg.frag.glsl?raw';

export const processes = [
    'JPEG', 'Four-colour halftone', 'Risograph', 'VHS dub',
    'Indexed GIF', 'Line engraving', 'Solarised print', 'Flatbed scanner',
] as const;
export type Process = typeof processes[number];

type GL = WebGL2RenderingContext;
type Compile = (source: string) => WebGLProgram;

function texture(gl: GL, filter: number) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
}

// Four separable 8-point transforms at the copier's resolution. Scratch
// buffers stay on the GPU, and are only allocated for a JPEG family.
function makeCompressor(gl: GL, compile: Compile, random: Random) {
    const program = compile(compression);
    const side = 64 * random.integer(5, 10);
    const strength = random.uniform(.75, 1.65);
    const framebuffer = gl.createFramebuffer();
    const scratch = Array.from({length: 2}, () => {
        const t = texture(gl, gl.NEAREST);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, side, side);
        return t;
    });
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, 'source'), 2);
    gl.uniform2f(gl.getUniformLocation(program, 'resolution'), side, side);
    const pass = gl.getUniformLocation(program, 'pass');
    const quantum = gl.getUniformLocation(program, 'quantum');
    const shift = gl.getUniformLocation(program, 'shift');
    return {
        compress(source: WebGLTexture, amount: number, dx: number, dy: number) {
            const scissor = gl.isEnabled(gl.SCISSOR_TEST);
            if (scissor) gl.disable(gl.SCISSOR_TEST);
            gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
            gl.viewport(0, 0, side, side);
            gl.useProgram(program);
            gl.uniform1f(quantum, strength * (.57 + 2.2 * amount));
            gl.uniform2f(shift, dx, dy);
            gl.activeTexture(gl.TEXTURE2);
            for (let i = 0; i < 4; i++) {
                gl.bindTexture(gl.TEXTURE_2D, i ? scratch[(i-1) % 2] : source);
                gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, scratch[i % 2], 0);
                gl.uniform1i(pass, i);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
            }
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.bindTexture(gl.TEXTURE_2D, scratch[1]);
            if (scissor) gl.enable(gl.SCISSOR_TEST);
        },
        destroy() {
            for (const t of scratch) gl.deleteTexture(t);
            gl.deleteFramebuffer(framebuffer);
            gl.deleteProgram(program);
        },
    };
}

/** Every family inherits a machine. Its response follows the edition history,
 * not the number of times the image happened to be drawn. */
export function makeReproduction(gl: GL, random: Random, compile: Compile, override?: Process) {
    // For the write-up, change only the process. Keep all subsequent rolls in sync.
    const inherited = random.pick(processes);
    const method = override ?? inherited;
    const peak = random.uniform(.63, .87);
    const settings = [random.uniform(), random.uniform(), random.uniform(), random.uniform()];
    gl.activeTexture(gl.TEXTURE1);
    const source = texture(gl, gl.LINEAR);
    const jpeg = method === 'JPEG' ? makeCompressor(gl, compile, random.fork('jpeg')) : null;
    gl.activeTexture(gl.TEXTURE3);
    const curve = texture(gl, gl.NEAREST);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGB8, 256, 1);
    const program = compile(fragment);
    gl.useProgram(program);
    const at = (name: string) => gl.getUniformLocation(program, name);
    gl.uniform1i(at('source'), 1);
    gl.uniform1i(at('compressed'), jpeg ? 2 : 1);
    gl.uniform1i(at('response'), 3);
    gl.uniform1i(at('method'), processes.indexOf(method));
    const machine = at('machine');
    const drift = at('drift');
    const strength = at('strength');
    const amount = at('amount');
    const tonalLoss = at('tonalLoss');
    const px = at('px');
    gl.activeTexture(gl.TEXTURE0);
    let size = 0;
    return {
        method,
        apply({print}: Edition, x: number, y: number, side: number) {
            if (print.strength < 1/255) return;
            gl.activeTexture(gl.TEXTURE3);
            gl.bindTexture(gl.TEXTURE_2D, curve);
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RGB, gl.UNSIGNED_BYTE, print.curve);
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, source);
            if (side !== size) {
                size = side;
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, side, side, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
            }
            // Re-copy the last impression, including its defects. Fade in each
            // pass; reconstruct at most four, irrespective of history length.
            const repeats = 1 + print.loss * 3;
            // JPEG mainly affects edges, so it needs more contrast than a
            // screen that covers the whole sheet to become readable as early.
            const power = (jpeg ? print.strength ** .69 : print.strength) * peak;
            for (let i = 0; i < repeats; i++) {
                const opacity = power * (i ? .65 * Math.min(1, repeats - i) : 1);
                if (opacity < 1/255) break;
                const dx = Math.sin(print.x + 2.4*i) * print.loss;
                const dy = Math.sin(print.y - 1.7*i) * print.loss;
                gl.activeTexture(gl.TEXTURE1);
                gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, x, y, side, side);
                jpeg?.compress(source, .65*print.influence + .35*print.loss, dx * 2, dy * 2);
                gl.viewport(x, y, side, side);
                gl.useProgram(program);
                // Keep the characteristic ink separation / scan lag readable
                // even when the processed impression is still faint.
                gl.uniform1f(strength, print.influence * peak);
                gl.uniform1f(amount, opacity);
                gl.uniform1f(tonalLoss, i ? 0 : print.loss);
                gl.uniform2f(drift, dx, dy);
                gl.uniform4f(machine, settings[0] + .047*dx, settings[1] + .05*dy, settings[2], settings[3]);
                gl.uniform1f(px, 1/side);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
            }
            gl.activeTexture(gl.TEXTURE0);
        },
        destroy() {
            jpeg?.destroy();
            gl.deleteTexture(source);
            gl.deleteTexture(curve);
            gl.deleteProgram(program);
        },
    };
}
