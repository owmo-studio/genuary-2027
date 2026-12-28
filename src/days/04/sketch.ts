import {CONTEXT_ATTRIBUTES, type Renderer} from '@owmo/path-marcher';
import {defineSketch} from '../../lib/sketch';
import sample from '../03/samples/depth_06.jpg?url';
import {writePng} from '../03/png';
import {makeGrains} from './grains';
import {makePanel, type PanelState} from './panel';
import {inches, readPhoto, wholePlate, type Photo} from './photo';
import {shadePlate} from './shade';
import {tracePlate} from './trace';

/** Samples per pixel. The noise is well below the grain by then. */
const SAMPLES = 256;

interface Lit {
    canvas: HTMLCanvasElement;
    renderer?: Renderer;
    dpi: number;
    /** Samples that every pixel has so far. */
    samples: number;
    share: number;
    /** Milliseconds since the first pass, and the share that was done by then. Starting up is slow, so it isn't counted. */
    spent: number;
    from: number;
}

const makeContext = (width: number, height: number) => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [width, height];
    const gl = canvas.getContext('webgl2', CONTEXT_ATTRIBUTES);
    if (!gl) throw Error('This browser can’t draw the plate. It needs WebGL 2.');
    return {canvas, gl};
};
const letGo = (canvas: HTMLCanvasElement) => canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();

export default defineSketch({
    config: {devicePixelRatio: Math.min(devicePixelRatio || 1, 2)},
    async setup({engine, canvas}) {
        const ctx = canvas.getContext('2d')!;
        const grains = makeGrains();
        let photo: Photo | undefined;
        /** The black and white plate, drawn at the size it has on screen. */
        let silver: HTMLCanvasElement | undefined;
        let lit: Lit | undefined;
        let isSaving = false;
        let isSample = false;
        let isStale = true;
        let before = 0;
        let problem = '';
        let reading = 0;

        const release = () => {
            lit?.renderer?.dispose();
            if (lit) letGo(lit.canvas);
            lit = undefined;
        };
        /** Frees what the path tracer used. The picture stays on its canvas. */
        const finish = (done: Lit) => {
            done.renderer?.dispose();
            done.renderer = undefined;
        };

        const minutes = (ms: number) => (ms < 50_000 ? `about ${Math.max(5, Math.ceil(ms / 5000) * 5)} seconds left` : `about ${Math.round(ms / 60_000) || 1} min left`);
        const state = (): PanelState => {
            if (problem) return {message: problem, isProblem: true, next: 'upload', canRender: !!photo, canExport: !!lit?.samples && !lit.renderer};
            if (!photo) return {message: 'Opening the photo…', canRender: false, canExport: false};
            if (isSaving) return {message: 'Saving the picture…', canRender: false, canExport: false};
            if (lit?.renderer) {
                const left = lit.spent > 3000 ? `, ${minutes((lit.spent / (lit.share - lit.from)) * (1 - lit.share))}` : '';
                return {message: `Sample ${Math.min(SAMPLES, lit.samples + 1)} of ${SAMPLES}${left}`, canRender: false, canExport: false, progress: lit.share};
            }
            const dpi = panel.dpi();
            const about = `${photo.size.join(' × ')} px, about ${inches(photo, dpi).map(side => Number(side.toFixed(1))).join(' × ')} in at ${dpi} dpi`;
            if (!lit) return {message: `${isSample ? 'Sample photo, ' : ''}${about}${photo.isShrunk ? ' (made smaller to fit)' : ''}`, next: isSample ? 'upload' : 'render', canRender: true, canExport: false};
            if (lit.dpi !== dpi) return {message: `This was rendered at ${lit.dpi} dpi. Render again for ${dpi} dpi.`, next: 'render', canRender: true, canExport: true};
            return {message: lit.samples < SAMPLES ? `Stopped at sample ${lit.samples} of ${SAMPLES}` : `Finished, ${about}`, next: 'export', canRender: true, canExport: true};
        };

        const fail = (error: unknown) => {
            console.error(error);
            problem = error instanceof Error && error.message.startsWith('This browser') ? error.message : 'That didn’t work on this computer. Try a smaller photo.';
        };

        const panel = makePanel({
            upload: file => void expose(file.name, file),
            render() {
                if (!photo) return;
                problem = '';
                release();
                try {
                    const dpi = panel.dpi();
                    const {canvas: own, gl} = makeContext(...photo.size);
                    const next: Lit = {canvas: own, dpi, samples: 0, share: 0, spent: 0, from: 0};
                    next.renderer = tracePlate(gl, grains, photo.image, wholePlate(photo, dpi), {
                        samples: SAMPLES,
                        onProgress: share => (next.share = share),
                        onSweep: samples => {
                            if (!next.samples) next.from = next.share;
                            next.samples = samples;
                        },
                    });
                    lit = next;
                } catch (error) {
                    fail(error);
                }
            },
            stop() {
                if (!lit) return;
                // Before the first pass is done there is nothing to keep.
                if (!lit.samples) return release();
                finish(lit);
            },
            export: () => void save(),
            // A different size in inches has a different number of grains. A finished picture stays until the next render.
            dpi: () => (isStale = true),
        });

        async function expose(name: string, blob: Blob, sample = false) {
            const turn = ++reading;
            try {
                const next = await readPhoto(name, blob);
                if (turn !== reading) return next.image.close();
                release();
                photo?.image.close();
                photo = next;
                isSample = sample;
                problem = '';
                isStale = true;
            } catch {
                if (turn === reading) problem = `${name} couldn’t be opened. Try a JPEG or PNG.`;
            }
        }

        async function save() {
            if (!lit || !photo || isSaving) return;
            isSaving = true;
            const {canvas: picture, dpi} = lit;
            try {
                const copy = document.createElement('canvas');
                const rows = 256;
                [copy.width, copy.height] = [picture.width, rows];
                const reader = copy.getContext('2d', {willReadFrequently: true})!;
                let data = new Uint8ClampedArray();
                let top = -1;
                const file = await writePng(picture.width, picture.height, dpi, (row, y) => {
                    const start = Math.floor(y / rows) * rows;
                    if (start !== top) {
                        top = start;
                        reader.drawImage(picture, 0, -start);
                        data = reader.getImageData(0, 0, picture.width, rows).data;
                    }
                    for (let x = 0, from = (y - start) * picture.width * 4, to = 0; x < picture.width; x++, from += 4) {
                        row[to++] = data[from];
                        row[to++] = data[from + 1];
                        row[to++] = data[from + 2];
                    }
                });
                const link = document.createElement('a');
                link.href = URL.createObjectURL(file);
                link.download = `autochrome_${photo.name.replace(/\.\w+$/, '')}_${dpi}dpi.png`;
                link.click();
                setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
            } catch (error) {
                fail(error);
            } finally {
                isSaving = false;
            }
        }

        let last = '';
        let resized = 0;
        engine.entityManager.register({
            execute({resolution: {width, height, devicePixelRatio: dpr}}) {
                const now = performance.now();
                const passed = now - before;
                before = now;
                if (lit?.renderer) {
                    // A hidden tab doesn't render, so long gaps don't count towards the estimate.
                    if (lit.samples) lit.spent += Math.min(passed, 2000);
                    try {
                        if (lit.renderer.step()) {
                            lit.samples = SAMPLES;
                            finish(lit);
                        }
                    } catch (error) {
                        release();
                        fail(error);
                    }
                }
                panel.show(state());

                ctx.fillStyle = '#0b0d0b';
                ctx.fillRect(0, 0, width, height);
                if (!photo) return;
                const room = {w: width - 32 * dpr, h: height - (panel.height() + 40) * dpr};
                const fit = Math.max(0, Math.min(room.w / photo.size[0], room.h / photo.size[1]));
                const [w, h] = photo.size.map(side => Math.max(1, Math.round(side * fit)));
                const [x, y] = [Math.round((width - w) / 2), Math.round((height - panel.height() * dpr - h) / 2)];

                // Wait for a window that is being resized to settle before drawing the plate again.
                const size = `${w}x${h}`;
                if (size !== last) [last, resized] = [size, performance.now()];
                if (isStale || (silver && (silver.width !== w || silver.height !== h) && performance.now() - resized > 150)) {
                    isStale = false;
                    try {
                        if (silver) letGo(silver);
                        const made = makeContext(w, h);
                        shadePlate(made.gl, grains, photo.image, wholePlate(photo, panel.dpi()), {samples: 24, plate: true});
                        silver = made.canvas;
                    } catch (error) {
                        silver = undefined;
                        fail(error);
                    }
                }
                ctx.imageSmoothingQuality = 'high';
                const shown = lit?.samples ? lit.canvas : silver;
                if (shown) ctx.drawImage(shown, x, y, w, h);
            },
            destroy() {
                reading++;
                release();
                if (silver) letGo(silver);
                photo?.image.close();
                panel.destroy();
            },
        });

        await expose('toolbox.jpg', await (await fetch(sample)).blob(), true);
    },
});
