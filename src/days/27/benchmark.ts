// Development only: /day/27/sketch/?benchmark&seed=seed%3A149
import {createRenderer, type SceneTexture} from '@owmo/path-marcher';
import {brute, bvh} from './bvh';
import {bins, type Lookup} from './indexing';
import type {Tile} from './mosaic';
import {scene} from './scene';

export async function benchmark(tiles: Tile[], cloth: SceneTexture) {
    const output = document.createElement('pre');
    output.style.cssText = 'position:fixed;inset:0;z-index:3;padding:20px;color:white;background:#242424;overflow:auto;white-space:pre-wrap;height:auto';
    document.body.append(output);
    const log = (line: string) => output.append(line + '\n');
    const canvas = document.createElement('canvas');
    try {
        const gl = canvas.getContext('webgl2', {preserveDrawingBuffer: true, antialias: false, depth: false, powerPreference: 'high-performance'})!;
        const info = gl.getExtension('WEBGL_debug_renderer_info');
        log(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
        log('Two samples, one bucket. Median draw + readback, excluding setup and warmup.');
        async function compare(set: Tile[], size: number, methods: Record<string, Lookup>) {
            canvas.width = canvas.height = size;
            log(set.length + ' tiles, ' + size + ' × ' + size);
            let reference: Uint8Array | undefined;
            for (const [name, lookup] of Object.entries(methods)) {
                const opts = scene(set, cloth, lookup);
                if (set !== tiles) opts.scene!.camera!.orthoScale = 8;
                const pixels = new Uint8Array(size * size * 4);
                const times = [];
                for (let trial = 0; trial < 6; trial++) {
                    await new Promise(resolve => setTimeout(resolve, 16));
                    let samples = 0;
                    const renderer = createRenderer(canvas, {...opts, tileSize: size, maxSamples: 2,
                        onProgress: p => samples = p.sweeps});
                    try {
                        const t = performance.now();
                        renderer.step();
                        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
                        gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
                        const ms = performance.now() - t;
                        if (samples !== 2 || gl.getError() !== gl.NO_ERROR || !pixels[3]) throw Error('Incomplete draw');
                        if (trial) times.push(ms);
                    } finally {
                        renderer.dispose();
                    }
                }
                reference ??= pixels;
                let mismatches = 0, largest = 0;
                for (let i = 0; i < pixels.length; i += 4) {
                    let delta = 0;
                    for (let k = i; k < i + 3; k++) delta = Math.max(delta, Math.abs(pixels[k] - reference[k]));
                    if (delta) mismatches++;
                    largest = Math.max(largest, delta);
                }
                const ms = times.sort((a,b) => a - b)[2].toFixed(2);
                log(name + ': ' + ms + ' ms, ' + mismatches + ' pixels differ, max ' + largest + '/255');
            }
        }
        const patch = tiles.filter(t => t.corners.some(p => Math.max(...p.map(Math.abs)) < 4));
        await compare(patch, 128, {brute, grid: bins(patch), bvh: bvh(patch)});
        const grid = bins(tiles);
        const {data, width, height} = grid.textures.buckets;
        const counts = (data as Float32Array).filter((_, i) => i % (4 * width! / height!) === 0);
        const average = counts.reduce((sum, n) => sum + n, 0) / counts.length;
        log('Full grid: ' + average.toFixed(2) + ' tiles per cell on average, ' + Math.max(...counts) + ' at most');
        await compare(tiles, 512, {grid, bvh: bvh(tiles)});
        log('Done');
    } catch (e) {
        log(String(e).slice(0, 2000));
    } finally {
        canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
    }
}
