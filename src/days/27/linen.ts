import type {Random} from '@owmo/engine';
import type {SceneTexture} from '@owmo/path-marcher';

export const frame = 39;
const size = 1536;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const higher = (a: number, b: number, width: number) =>
    Math.max(a, b) + .25 * width * Math.max(0, 1 - Math.abs(a - b) / width) ** 2;

// Adapted from Impasto's src/file/canvas.js: a pair of interlaced yarns
// under a coat of primer. Bake the relief once instead of rebuilding each
// thread at every step of every ray. These threads are coarser and less
// evenly primed, especially where the cloth was cut.
export function linen(random: Random) {
    const heights = new Float32Array(size * size);
    const fibre = new Uint8Array(size * size);
    function weave(up: boolean, pitch: number, crossing: number) {
        const r = random.fork(up ? 'warp' : 'weft');
        for (let i = -1; i <= Math.ceil(size / pitch) + 1; i++) {
            const axis = (i + r.jitter(0, .095)) * pitch;
            const gauge = r.uniform(.85, 1.12);
            const slant = up ? .085 : .048;
            const thick = up ? .77 : .65;
            const lean = r.uniform(.83, 1.18);
            const bendScale = r.uniform(.83, 1.09);
            let width = gauge, shift = 0;
            let lastWidth = width, lastShift = shift;
            const span = Math.round(5 * crossing);
            for (let j = 0; j < size; j++) {
                if (j % span === 0) {
                    lastWidth = width;
                    lastShift = shift;
                    width = gauge * r.uniform(.86, 1.13) + (r.chance(.06) ? .19 : 0);
                    shift = r.jitter(0, .105);
                }
                const t = smooth(j % span / span);
                const sag = .23 * Math.sin(.008 * j + .21 * i) + .14 * Math.sin(.015 * j - .33 * i);
                const phase = Math.PI * (j / crossing + i + sag + (up ? 0 : 1));
                const wave = Math.cos(phase);
                const drift = lean * (.27 * Math.sin(.009 * j + .09 * i) + .41 * Math.sin(.003 * j - .13 * i));
                const centre = axis + pitch * (drift + lastShift + (shift - lastShift) * t + slant * Math.sin(phase));
                const scale = lastWidth + (width - lastWidth) * t;
                const radius = scale * pitch * thick;
                const bend = bendScale * wave * (1.5 - .5 * wave * wave);
                const top = (up ? .56 + .32 * bend : .53 + .24 * bend) * scale;
                for (let k = Math.max(0, Math.ceil(centre - radius)); k <= Math.min(size - 1, centre + radius); k++) {
                    const index = up ? j * size + k : k * size + j;
                    const u = (k - centre) / radius;
                    const ridge = .045 * Math.cos(15 * u + .16 * j);
                    const h = (top + ridge) * (1 - u * u) ** 2;
                    heights[index] = higher(heights[index], h, .16);
                    fibre[index] = Math.max(fibre[index], 255 * smooth((.66 - Math.abs(u)) * 6));
                }
            }
        }
    }
    weave(true, 8.2, 9.6);
    weave(false, 9.6, 8.2);

    const holes = document.createElement('canvas');
    holes.width = holes.height = size;
    const ctx = holes.getContext('2d')!;
    const gaps = ctx.createImageData(size, size);
    const data = new Uint8Array(size * size);
    const falloff = random.uniform(22, 43);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const border = Math.min(x, y, size - 1 - x, size - 1 - y);
        const cross = Math.sin(.047 * x + .023 * y) * Math.cos(.032 * y - .014 * x);
        const primer = smooth((border - 7) / falloff + .32 * cross);
        const h = higher(heights[i], primer * (.32 + .085 * cross), .25);
        data[i] = 255 * clamp(h);
        // The height texture starts at the bottom; the cut-out starts at the top.
        if (primer < 1) gaps.data[4 * ((size - 1 - y) * size + x) + 3] = (255 - fibre[i]) * (1 - primer);
    }
    ctx.putImageData(gaps, 0, 0);
    const texture: SceneTexture = {data, width: size, height: size, format: 'r8', filter: 'linear'};
    return {texture, holes};
}
