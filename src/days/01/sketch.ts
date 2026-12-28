import {defineSketch} from '../../lib/sketch';
import {haveDinner} from './evening';
import {makeLight} from './light';
import {makeScene, type Relief, type View} from './scene';

/** Seconds from the last of the candles to full morning. */
const NIGHT = 80;
/** How much closer a tap brings you, and how long it takes to lean in. */
const CLOSER = {zoom: 2.7, seconds: 1.1};

const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

export default defineSketch({
    config: {
        // Enough detail for a table, and less for phones. Big, dense screens would only spend more on the same picture.
        devicePixelRatio: Math.min(devicePixelRatio || 1, 2, Math.sqrt((matchMedia('(pointer: coarse)').matches ? 1e6 : 2e6) / (innerWidth * innerHeight))),
    },
    setup({engine, canvas, random}) {
        const gl = canvas.getContext('webgl2', {antialias: false, alpha: false, powerPreference: 'low-power'});
        if (!gl || !(gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float'))) throw new Error('This piece needs WebGL 2 with float textures.');
        gl.bindVertexArray(gl.createVertexArray());

        const evening = haveDinner(random);
        const scene = makeScene(gl, evening.things);
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const light = makeLight(gl, evening, random.fork('window').pick([-1, 1]), still);
        const inputs = engine.inputsHandler;

        let wide: Relief | undefined;
        let near: Relief | undefined;
        /** How far in we're leaning, from 0 to 1, and where to. */
        let lean = 0;
        let isLeaning = false;
        // Add ?night=0.9 to the address to start at another hour.
        let night = Number(new URLSearchParams(location.search).get('night') ?? (still ? 1 : 0));
        let seconds = 0;
        let drawn = '';

        const camera = (): View => {
            const view = wide!.view;
            if (!near) return view;
            const t = ease(lean);
            const metres = view.metres * (near.view.metres / view.metres) ** t;
            // Move so that the place being looked at holds still while everything grows around it.
            const k = (view.metres - metres) / (view.metres - near.view.metres);
            return {...view, metres, x: near.view.x * k, y: near.view.y * k};
        };

        /** A drag moves the night along. A tap leans in, and another leans back. */
        let press: {id: number; x: number; y: number; night: number; isDrag: boolean} | undefined;
        const slack = 8 * (devicePixelRatio || 1);
        inputs.bind({input: 'pointerdown', command: {execute: pointer => void (press ??= {id: pointer!.id, x: pointer!.x, y: pointer!.y, night, isDrag: false})}});
        /** The whole width is the whole night. */
        const drag = ({x, y}: {x: number; y: number}) => {
            if (Math.hypot(x - press!.x, y - press!.y) > slack) press!.isDrag = true;
            if (press!.isDrag) night = Math.min(1, Math.max(0, press!.night + (x - press!.x) / wide!.view.width));
        };
        inputs.bind({input: 'pointercancel', command: {execute: () => (press = undefined)}});
        inputs.bind({
            input: 'pointerup',
            command: {
                execute(pointer) {
                    if (pointer!.id !== press?.id || !wide) return;
                    drag(pointer!);
                    const isTap = !press.isDrag;
                    press = undefined;
                    if (!isTap) return;
                    isLeaning = !isLeaning;
                    if (!isLeaning) return;
                    const {width, height, tall} = wide.view;
                    const now = camera();
                    const [sx, sy] = [(pointer!.x - width / 2) * now.metres, (height / 2 - pointer!.y) * now.metres];
                    if (lean > 0) return;
                    // Stay inside the room as it was first drawn, so every shadow still has the thing that casts it.
                    const limit = (value: number, pixels: number) => Math.max(-1, Math.min(1, value / ((pixels / 2) * now.metres * (1 - 1 / CLOSER.zoom)))) * (pixels / 2) * now.metres * (1 - 1 / CLOSER.zoom);
                    const [lx, ly] = [limit(sx, width), limit(sy, height)];
                    const spot = tall ? {x: ly, y: -lx} : {x: lx, y: ly};
                    // The room is drawn again, once, at the size it will be seen.
                    near = scene.draw({...wide.view, ...spot, metres: wide.view.metres / CLOSER.zoom}, near);
                },
            },
        });

        engine.entityManager.register({
            resize({width, height}) {
                // Room for the chairs on every side.
                const [long, short] = [evening.table[0] * 2 + 0.76, evening.table[1] * 2 + 0.76];
                const metres = Math.max(long / Math.max(width, height), short / Math.min(width, height));
                wide = scene.draw({width, height, metres, tall: height > width, x: 0, y: 0}, wide);
                if (near) near = scene.draw({...wide.view, x: near.view.x, y: near.view.y, metres: metres / CLOSER.zoom}, near);
                drawn = '';
            },
            update({deltaTime}) {
                const step = deltaTime / 1000;
                const pointer = press && inputs.pointers.find(({id}) => id === press!.id);
                if (pointer) drag(pointer);
                if (!press?.isDrag && !still) night = Math.min(1, night + step / NIGHT);
                if (!still) seconds += step;
                const goal = isLeaning ? 1 : 0;
                lean = still ? goal : Math.min(1, Math.max(0, lean + Math.sign(goal - lean) * Math.min(step / CLOSER.seconds, Math.abs(goal - lean))));
                canvas.style.cursor = isLeaning ? 'zoom-out' : 'zoom-in';
            },
            execute() {
                // Thirty frames a second is plenty for candlelight and leaves.
                const now = `${Math.floor(seconds * 30)} ${night} ${lean}`.replace(/ (\d\.\d{4})\d*/g, ' $1');
                if (now === drawn) return;
                drawn = now;
                light.draw(camera(), wide!, lean > 0 ? near : undefined, night, seconds);
            },
            destroy() {
                scene.destroy();
                light.destroy();
            },
        });
    },
});
