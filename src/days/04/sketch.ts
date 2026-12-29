import {defineSketch} from '../../lib/sketch';
// Eileen Collins in 1998, by NASA/Robert Markowitz. Public domain: GPN-2000-001177 in Great Images in NASA.
import sample from './astronaut.jpg?url';
import {writePng} from '../03/png';
import {makeGrains} from './grains';
import {makePanel, type PanelState} from './panel';
import {throughLens} from './lens';
import {inches, LENS, readPhoto, wholePlate, type Photo} from './photo';
import {shadePlate} from './shade';

/** Samples per pixel. Each one looks at a different spot, and a pixel covers several grains. */
const SAMPLES = 256;
/** How long a new photo shows before the plate starts to cover it, in milliseconds. */
const HOLD = 600;

interface Lit {
    canvas: HTMLCanvasElement;
    gl: WebGL2RenderingContext;
    dpi: number;
    squares: number;
    draw(square: number): void;
    /** Squares drawn so far. */
    drawn: number;
    /** Signals when the graphics card has caught up. */
    busy?: WebGLSync;
}

const makeContext = (width: number, height: number) => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [width, height];
    const gl = canvas.getContext('webgl2', {antialias: false, depth: false, preserveDrawingBuffer: true});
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
        /** The photo as it was opened, which the plate fills in over. */
        let original: ImageBitmap | undefined;
        let lit: Lit | undefined;
        let startAt = 0;
        /** The plate being saved, which has to outlive a change of photo or DPI. */
        let saving: Lit | undefined;
        let isSample = false;
        let isBefore = false;
        let problem = '';
        let reading = 0;

        const release = () => {
            if (lit && lit !== saving) letGo(lit.canvas);
            lit = undefined;
        };
        const isDone = () => !!lit && lit.drawn === lit.squares && !lit.busy;

        const state = (): PanelState => {
            const canCompare = isDone();
            const canExport = canCompare && !saving;
            const view = {canCompare, isBefore, canExport};
            if (problem) return {...view, message: problem, isProblem: true, next: 'upload'};
            if (!photo) return {...view, message: 'Opening the photo…'};
            const dpi = panel.dpi();
            const next = isSample ? 'upload' : canExport ? 'export' : undefined;
            if (lit && !canCompare) return {...view, next, message: `Rendering at ${dpi} dpi…`};
            if (saving) return {...view, message: 'Saving the picture…'};
            const about = `${photo.size.join(' × ')} px, about ${inches(photo, dpi).map(side => Number(side.toFixed(1))).join(' × ')} in at ${dpi} dpi`;
            return {...view, next, message: `${isSample ? 'Sample photo, ' : ''}${about}${photo.isShrunk ? ' (made smaller to fit)' : ''}`};
        };

        const fail = (error: unknown) => {
            console.error(error);
            problem = error instanceof Error && error.message.startsWith('This browser') ? error.message : 'That didn’t work on this computer. Try a smaller photo.';
        };

        /** Drops any picture in progress and starts again with the current photo and DPI. */
        const start = (hold = 0) => {
            release();
            if (!photo) return;
            problem = '';
            isBefore = false;
            startAt = performance.now() + hold;
            try {
                const dpi = panel.dpi();
                const {canvas: own, gl} = makeContext(...photo.size);
                lit = {canvas: own, gl, dpi, drawn: 0, squares: 0, draw() {}};
                Object.assign(lit, shadePlate(gl, grains, photo.image, wholePlate(photo, dpi), {samples: SAMPLES}));
            } catch (error) {
                release();
                fail(error);
            }
        };

        const panel = makePanel({
            upload: file => void expose(file.name, file),
            // Only changes what's on screen. Saving always gives the finished plate.
            compare() {
                isBefore = !isBefore;
            },
            export: () => void save(),
            // A different size in inches has a different number of grains, so any picture is out of date.
            dpi: () => start(),
        });

        async function expose(name: string, blob: Blob, sample = false) {
            const turn = ++reading;
            try {
                const next = await readPhoto(name, blob);
                if (turn !== reading) return next.image.close();
                const image = throughLens(next.image, LENS);
                photo?.image.close();
                original?.close();
                original = next.image;
                photo = {...next, image};
                isSample = sample;
                start(HOLD);
            } catch (error) {
                if (turn !== reading) return;
                if (error instanceof Error && error.message.startsWith('This browser')) fail(error);
                else problem = `${name} couldn’t be opened. Try a JPEG or PNG.`;
            }
        }

        async function save() {
            if (!lit || !photo || saving || !isDone()) return;
            saving = lit;
            const {canvas: picture, dpi} = lit;
            const name = photo.name.replace(/\.\w+$/, '');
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
                link.download = `autochrome_${name}_${dpi}dpi.png`;
                link.click();
                setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
            } catch (error) {
                fail(error);
            } finally {
                if (saving !== lit) letGo(picture);
                saving = undefined;
            }
        }

        engine.entityManager.register({
            execute({resolution: {width, height, devicePixelRatio: dpr}}) {
                if (lit?.gl.isContextLost()) {
                    release();
                    fail(Error('The graphics card stopped.'));
                }
                if (lit?.busy && lit.gl.getSyncParameter(lit.busy, lit.gl.SYNC_STATUS) === lit.gl.SIGNALED) {
                    lit.gl.deleteSync(lit.busy);
                    lit.busy = undefined;
                }
                if (lit && !lit.busy && lit.drawn < lit.squares && performance.now() >= startAt) {
                    lit.draw(lit.drawn++);
                    lit.busy = lit.gl.fenceSync(lit.gl.SYNC_GPU_COMMANDS_COMPLETE, 0) ?? undefined;
                    lit.gl.flush();
                }
                panel.show(state());

                ctx.fillStyle = '#0b0d0b';
                ctx.fillRect(0, 0, width, height);
                if (!photo || !original) return;
                const room = {w: width - 32 * dpr, h: height - (panel.height() + 40) * dpr};
                const fit = Math.max(0, Math.min(room.w / photo.size[0], room.h / photo.size[1]));
                const [w, h] = photo.size.map(side => Math.max(1, Math.round(side * fit)));
                const [x, y] = [Math.round((width - w) / 2), Math.round((height - panel.height() * dpr - h) / 2)];

                ctx.imageSmoothingQuality = 'high';
                // What isn't rendered yet is see-through, so the plate fills in over the original.
                if (isBefore || !isDone()) {
                    // It's stored upside down for the shader.
                    ctx.setTransform(1, 0, 0, -1, 0, 2 * y + h);
                    ctx.drawImage(original, x, y, w, h);
                    ctx.resetTransform();
                }
                if (lit && !isBefore) ctx.drawImage(lit.canvas, x, y, w, h);
            },
            destroy() {
                reading++;
                release();
                photo?.image.close();
                original?.close();
                panel.destroy();
            },
        });

        await expose('astronaut.jpg', await (await fetch(sample)).blob(), true);
    },
});
