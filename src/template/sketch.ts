import {defineSketch} from '../lib/sketch';

// An empty day: the engine is running, and nothing has been made yet.
export default defineSketch({
    setup({engine, canvas}) {
        const ctx = canvas.getContext('2d')!;

        engine.entityManager.register({
            execute({resolution: {width, height, devicePixelRatio: dpr}}) {
                ctx.fillStyle = '#102211';
                ctx.fillRect(0, 0, width, height);
                ctx.fillStyle = '#F5E5C8';
                ctx.font = `${13 * dpr}px Menlo, Monaco, Consolas, monospace`;
                ctx.fillText(`empty sketch  ${width} × ${height}`, 24 * dpr, 36 * dpr);
            },
        });
    },
});
