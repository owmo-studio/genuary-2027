import {Engine, Random, type Configuration} from '@owmo/engine';

export interface SketchContext {
    engine: Engine;
    /** The engine's canvas. Hand it to P5, Three.js or any other library that can draw on an existing canvas. */
    canvas: HTMLCanvasElement;
    /** Seeded from the engine, so `?config={"seed":"abc"}` repeats a result. */
    random: Random;
}

export interface Sketch {
    /** Engine settings for this day. The canvas fills the frame unless you say otherwise. */
    config?: Configuration;
    /** Register entities here. The engine starts once this finishes. */
    setup(context: SketchContext): void | Promise<void>;
}

/** Every day exports one of these, so every day runs on @owmo/engine. */
export const defineSketch = (sketch: Sketch): Sketch => sketch;

export async function runSketch({config, setup}: Sketch) {
    const engine = new Engine();
    await engine.init({fitMode: 'fill', ...config});
    const random = new Random({seed: engine.state.seed});
    await setup({engine, canvas: engine.canvas, random});
    await engine.run();
}
