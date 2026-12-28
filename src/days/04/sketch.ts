import {defineSketch} from '../../lib/sketch';
// Eileen Collins in 1998, by NASA/Robert Markowitz. Public domain: GPN-2000-001177 in Great Images in NASA.
import sample from './astronaut.jpg?url';
import {writePng} from '../03/png';
import {makeGrains} from './grains';
import {makePanel, type PanelState} from './panel';
import {throughLens} from './lens';
import {AGES, inches, readPhoto, wholePlate, type Age, type Photo} from './photo';
import {shadePlate} from './shade';

/** Samples per pixel. Each one looks at a different spot, and a pixel covers several grains. */
const SAMPLES = 256;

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
        /** The photo after the lens, which only changes with the photo or the look. */
        let taken: {from: ImageBitmap; age: Age; image: ImageBitmap} | undefined;
        /** The black and white plate, drawn at the size it has on screen. */
        let silver: HTMLCanvasElement | undefined;
        let lit: Lit | undefined;
        let isSaving = false;
        let isSample = false;
        let isStale = true;
        let problem = '';
        let reading = 0;

        const release = () => {
            if (lit) letGo(lit.canvas);
            lit = undefined;
        };
        const forget = () => {
            if (taken && taken.image !== taken.from) taken.image.close();
            taken = undefined;
        };
        const throughAge = ({image: from}: Photo, age: Age) => {
            if (taken?.from !== from || taken.age !== age) {
                forget();
                const {lens} = AGES[age];
                taken = {from, age, image: lens ? throughLens(from, lens) : from};
            }
            return taken.image;
        };
        const isDone = () => !!lit && lit.drawn === lit.squares && !lit.busy;

        const state = (): PanelState => {
            if (problem) return {message: problem, isProblem: true, next: 'upload', canRender: !!photo, canExport: isDone()};
            if (!photo) return {message: 'Opening the photo…', canRender: false, canExport: false};
            if (isSaving) return {message: 'Saving the picture…', canRender: false, canExport: false};
            if (lit && !isDone()) return {message: 'Rendering…', canRender: false, canExport: false, progress: lit.drawn / lit.squares};
            const dpi = panel.dpi();
            const about = `${photo.size.join(' × ')} px, about ${inches(photo, dpi).map(side => Number(side.toFixed(1))).join(' × ')} in at ${dpi} dpi`;
            if (!lit) return {message: `${isSample ? 'Sample photo, ' : ''}${about}${photo.isShrunk ? ' (made smaller to fit)' : ''}`, next: isSample ? 'upload' : 'render', canRender: true, canExport: false};
            return {message: `Finished, ${about}`, next: 'export', canRender: true, canExport: true};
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
                    lit = {canvas: own, gl, dpi, drawn: 0, ...shadePlate(gl, grains, throughAge(photo, panel.age()), wholePlate(photo, dpi, panel.age()), {samples: SAMPLES})};
                } catch (error) {
                    fail(error);
                }
            },
            export: () => void save(),
            // A different look, or size in inches, needs different grains or silver, so any picture is out of date.
            change() {
                release();
                isStale = true;
            },
        });

        async function expose(name: string, blob: Blob, sample = false) {
            const turn = ++reading;
            try {
                const next = await readPhoto(name, blob);
                if (turn !== reading) return next.image.close();
                release();
                forget();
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
            if (!lit || !photo || isSaving || !isDone()) return;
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
                if (lit?.busy && lit.gl.getSyncParameter(lit.busy, lit.gl.SYNC_STATUS) === lit.gl.SIGNALED) {
                    lit.gl.deleteSync(lit.busy);
                    lit.busy = undefined;
                }
                if (lit && !lit.busy && lit.drawn < lit.squares) {
                    lit.draw(lit.drawn++);
                    lit.busy = lit.gl.fenceSync(lit.gl.SYNC_GPU_COMMANDS_COMPLETE, 0) ?? undefined;
                    lit.gl.flush();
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
                        const {squares, draw} = shadePlate(made.gl, grains, throughAge(photo, panel.age()), wholePlate(photo, panel.dpi(), panel.age()), {samples: 256, plate: true});
                        for (let i = 0; i < squares; i++) draw(i);
                        silver = made.canvas;
                    } catch (error) {
                        silver = undefined;
                        fail(error);
                    }
                }
                ctx.imageSmoothingQuality = 'high';
                // What isn't rendered yet is see-through, so the colour spreads over the silver plate.
                if (silver) ctx.drawImage(silver, x, y, w, h);
                if (lit) ctx.drawImage(lit.canvas, x, y, w, h);
            },
            destroy() {
                reading++;
                release();
                if (silver) letGo(silver);
                forget();
                photo?.image.close();
                panel.destroy();
            },
        });

        await expose('astronaut.jpg', await (await fetch(sample)).blob(), true);
    },
});
