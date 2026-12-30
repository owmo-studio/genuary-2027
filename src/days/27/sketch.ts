import {createRenderer, type Renderer} from '@owmo/path-marcher';
import type {Random} from '@owmo/engine';
import {defineSketch} from '../../lib/sketch';
import {makeMosaic, type Tile} from './mosaic';
import {scene} from './scene';
import {frame, linen} from './linen';
import css from './sketch.css?inline';

// Include the margin in the camera, not in a second resampling of the print.
const coverage = .93;

// An uneven edge on the support, independent of the cuts in the mosaic.
function backing(random: Random) {
    const path = new Path2D();
    for (let edge = 0; edge < 4; edge++) {
        let inset = .003;
        for (let i = 0; i < 800; i++) {
            inset += (.003 - inset) * .06 + random.jitter(0, .00036);
            const t = i / 800;
            const d = Math.max(.0003, random.jitter(inset, .00135));
            if (edge === 0) path.lineTo(t, d);
            if (edge === 1) path.lineTo(1 - d, t);
            if (edge === 2) path.lineTo(1 - t, 1 - d);
            if (edge === 3) path.lineTo(d, 1 - t);
        }
    }
    path.closePath();
    return path;
}

// The same cuts and colours as the render, without the cost of lighting them.
function proof(tiles: Tile[], size: number) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#e9e3d8';
    ctx.fillRect(0, 0, size, size);
    ctx.translate(size / 2, size / 2);
    ctx.scale(size * coverage / frame, -size * coverage / frame);
    for (const {corners, colour, height} of tiles) {
        ctx.shadowColor = '#120e0977';
        ctx.shadowBlur = 2;
        ctx.shadowOffsetY = ctx.shadowOffsetX = height * 14;
        ctx.fillStyle = 'rgb(' + colour.map(v => Math.round(v * 255)).join(',') + ')';
        ctx.beginPath();
        for (const [x, y] of corners) ctx.lineTo(x, y);
        ctx.closePath();
        ctx.fill();
    }
    return canvas;
}

function renderProgress(margin: number) {
    const bar = document.createElement('div');
    bar.className = 'render-progress';
    bar.style.setProperty('--margin', Math.max(0, margin) + 'px');
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-label', 'Rendering mosaic');
    function show(percent: number) {
        if (bar.getAttribute('aria-valuenow') === String(percent)) return;
        bar.setAttribute('aria-valuenow', String(percent));
        bar.textContent = percent + '%';
        bar.style.setProperty('--progress', bar.textContent);
    }
    show(0);
    document.body.append(bar);
    bar.addEventListener('animationend', () => bar.remove(), {once: true});
    return {
        // Path Marcher reports submissions. Only the final GPU fence confirms 100%.
        update: (done: number) => show(Math.min(99, Math.floor(done * 100))),
        finish() {
            show(100);
            bar.classList.add('finished');
        },
        fail() {
            bar.setAttribute('role', 'status');
            bar.removeAttribute('aria-valuenow');
            bar.removeAttribute('aria-label');
            bar.textContent = 'Preview only';
            bar.classList.add('finished');
        },
        remove: () => bar.remove(),
    };
}

export default defineSketch({
    config: {fitMode: 'aspect', aspectRatio: 1, debounceResizeMs: 160, css},
    async setup({engine, canvas, random}) {
        const tiles = makeMosaic(random);
        if (import.meta.env.DEV && new URLSearchParams(location.search).has('benchmark')) {
            const {benchmark} = await import('./benchmark');
            return benchmark(tiles, linen(random.fork('weave')).texture);
        }
        const ctx = canvas.getContext('2d')!;
        const edge = backing(random.fork('linen'));
        canvas.style.touchAction = 'manipulation';
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', 'Off the grid. A mosaic of matte ceramic tiles on woven canvas.');

        // Start with the flat plan. On resize keep the last completed print.
        const print = proof(tiles, canvas.width);
        let finished = false;
        let prepared: ReturnType<typeof prepare> | undefined;
        let cancel: (() => void) | undefined;
        const stats = import.meta.env.DEV && new URLSearchParams(location.search).has('stats')
            ? document.body.appendChild(document.createElement('output')) : undefined;
        if (stats) {
            stats.style.cssText = 'position:fixed;bottom:8px;left:8px;padding:6px;height:auto;background:#171717dc;color:white;font:12px monospace;pointer-events:none';
        }

        function prepare() {
            const cloth = linen(random.fork('weave'));
            const options = scene(tiles, cloth.texture);
            options.scene!.camera!.orthoScale = frame / coverage;
            return {options, holes: cloth.holes};
        }

        function draw() {
            const size = canvas.width;
            const side = size * coverage;
            const margin = (size - side) / 2;
            ctx.clearRect(0, 0, size, size);
            ctx.save();
            ctx.translate(margin, margin);
            ctx.scale(side, side);
            ctx.save();
            ctx.shadowColor = '#0009';
            ctx.shadowOffsetX = side * .004;
            ctx.shadowOffsetY = side * .008;
            ctx.shadowBlur = side * .018;
            ctx.translate(.002, .003);
            ctx.fillStyle = '#928674';
            ctx.fill(edge);
            ctx.restore();
            ctx.clip(edge);
            ctx.save();
            ctx.resetTransform();
            ctx.drawImage(print, 0, 0, size, size);
            ctx.restore();
            if (finished && prepared) {
                ctx.globalCompositeOperation = 'destination-out';
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(prepared.holes, 0, 0, 1, 1);
            }
            ctx.restore();
        }

        // Fade the opaque plan off the finished print, never through black.
        function fadePlan() {
            const plan = document.createElement('canvas');
            plan.width = canvas.width;
            plan.height = canvas.height;
            plan.getContext('2d')!.drawImage(canvas, 0, 0);
            plan.className = 'flat-plan';
            plan.setAttribute('aria-hidden', 'true');
            plan.addEventListener('animationend', () => plan.remove(), {once: true});
            canvas.after(plan);
        }

        engine.entityManager.register({
            // The engine calls resize before the first frame, too.
            resize({width, height, devicePixelRatio: dpr}) {
                cancel?.();
                draw();
                const target = document.createElement('canvas');
                target.width = width;
                target.height = height;
                const progress = renderProgress((innerHeight - height * coverage / dpr) / 2);
                if (stats) stats.textContent = 'Rendering ' + width + ' × ' + height;
                let renderer: Renderer | undefined;
                let cancelled = false;
                const start = requestAnimationFrame(async () => {
                    // Let the plan paint before building the weave and lookup grid.
                    if (!prepared) {
                        await new Promise(requestAnimationFrame);
                        if (cancelled) return;
                    }
                    let last = 0;
                    try {
                        prepared ??= prepare();
                        const {options} = prepared;
                        const startTime = performance.now();
                        renderer = createRenderer(target, {
                            ...options,
                            progressive: false,
                            onProgress({done, sweeps}) {
                                if (cancelled) return;
                                progress.update(done);
                                if (sweeps <= last) return;
                                last = sweeps;
                                if (stats) stats.textContent = 'Path Marcher: ' + sweeps + '/' + options.maxSamples + ' submitted';
                            },
                        });
                        await renderer.render();
                        if (cancelled) return;
                        if (!finished) fadePlan();
                        print.width = width;
                        print.height = height;
                        print.getContext('2d')!.drawImage(target, 0, 0);
                        finished = true;
                        draw();
                        progress.finish();
                        if (stats) stats.textContent = `Path Marcher: ${width} × ${height} · ${tiles.length} tiles · ${last} spp complete · ${Math.round(performance.now() - startTime)} ms`;
                    } catch (error) {
                        if (cancelled) return;
                        progress.fail();
                        if (stats) stats.textContent = String(error).slice(0, 500);
                        console.error(error);
                    } finally {
                        renderer = undefined;
                        target.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
                    }
                });
                cancel = () => {
                    cancelled = true;
                    cancelAnimationFrame(start);
                    renderer?.dispose();
                    progress.remove();
                };
            },
            destroy() {
                cancel?.();
                stats?.remove();
            },
        });
    },
});
