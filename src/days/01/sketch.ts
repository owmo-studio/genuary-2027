import {defineSketch} from '../../lib/sketch';
import type {Evening} from './evening';
import {makeLight} from './light';
import {makeScene, type Relief, type View} from './scene';
import {makeYears} from './years';

/** Seconds from one dinner to the next, and how much of that is spent opening and closing your eyes. */
const NIGHT = 36;
const BLINK = 0.022;
/** Enough pixels for a table, and fewer on phones. Big, dense screens would only spend more on the same picture. */
const PIXELS = matchMedia('(pointer: coarse)').matches ? 1e6 : 2e6;
/** The last evening the address can ask for, so a slip of the finger can't ask for a million. */
const LATEST = 500;
/** How much closer a tap brings you, and how long it takes to lean in. */
const CLOSER = {zoom: 2.7, seconds: 1.1};

interface Spot {
    x: number;
    y: number;
}

const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

export default defineSketch({
    config: {
        devicePixelRatio: Math.min(devicePixelRatio || 1, 2),
    },
    setup({engine, canvas, random}) {
        const gl = canvas.getContext('webgl2', {antialias: false, alpha: false, powerPreference: 'low-power'});
        if (!gl) throw new Error('This piece needs WebGL 2.');
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const side = random.fork('window').pick([-1, 1]);
        /** Everything that lives on the graphics card. */
        const build = () => {
            if (!(gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float'))) throw new Error('This piece needs float textures.');
            gl.bindVertexArray(gl.createVertexArray());
            return {scene: makeScene(gl), light: makeLight(gl, side, still)};
        };
        let {scene, light} = build();

        const years = makeYears(random);
        const inputs = engine.inputsHandler;

        let wide: Relief | undefined;
        let near: Relief | undefined;
        /** How far in we're leaning, from 0 to 1, and where to. */
        let lean = 0;
        let isLeaning = false;
        /** Somewhere else to look, once we've leaned back from here. */
        let next: Spot | undefined;
        /** Which evening it is, and how late. Add ?evening=4&night=0.9 to the address to start at another one. */
        const start = new URLSearchParams(location.search);
        const asked = (name: string, otherwise: number) => Math.max(0, Number(start.get(name) ?? otherwise) || 0);
        let time = Math.floor(Math.min(LATEST, asked('evening', 0))) + Math.min(0.97, asked('night', still ? 0.97 : 0));
        let evening: Evening;
        let upcoming: Evening | undefined;
        let rest = 0;
        let number = -1;
        let seconds = 0;
        let drawn = '';

        /** Room for the chairs on every side. */
        const frame = ({width, height}: {width: number; height: number}) => {
            const [long, short] = [evening.table[0] * 2 + 0.76, evening.table[1] * 2 + 0.76];
            const metres = Math.max(long / Math.max(width, height), short / Math.min(width, height));
            wide = scene.draw(evening.things, {width, height, metres, tall: height > width, x: 0, y: 0}, wide);
            drawn = '';
        };
        /** Behind closed eyes, the table is laid again. */
        const visit = (night: number) => {
            number = night;
            evening = years(number);
            upcoming = undefined;
            next = undefined;
            isLeaning = false;
            lean = 0;
            near?.textures.forEach(texture => gl.deleteTexture(texture));
            near = undefined;
            if (wide) frame(wide.view);
        };
        visit(Math.floor(time));

        const camera = (): View => {
            const view = wide!.view;
            if (!near) return view;
            const t = ease(lean);
            const metres = view.metres * (near.view.metres / view.metres) ** t;
            // Move so that the place being looked at holds still while everything grows around it.
            const k = (view.metres - metres) / (view.metres - near.view.metres);
            return {...view, metres, x: near.view.x * k, y: near.view.y * k};
        };

        /** Stay inside the room as it was first drawn, so every shadow still has the thing that casts it. */
        const within = ({x, y}: Spot): Spot => {
            const {width, height, metres, tall} = wide!.view;
            const [across, down] = (tall ? [height, width] : [width, height]).map(pixels => (pixels / 2) * metres * (1 - 1 / CLOSER.zoom));
            return {x: Math.max(-across, Math.min(across, x)), y: Math.max(-down, Math.min(down, y))};
        };
        /** The room is drawn again, once, at the size it will be seen. */
        const look = (spot: Spot) => {
            near = scene.draw(evening.things, {...wide!.view, ...within(spot), metres: wide!.view.metres / CLOSER.zoom}, near);
            drawn = '';
        };
        const tap = (pointer: Spot) => {
            isLeaning = !isLeaning;
            next = undefined;
            if (!isLeaning) return;
            const {x, y, width, height, metres, tall} = camera();
            const [sx, sy] = [(pointer.x - width / 2) * metres, (height / 2 - pointer.y) * metres];
            const spot = within(tall ? {x: x + sy, y: y - sx} : {x: x + sx, y: y + sy});
            if (lean === 0) return look(spot);
            // Still leaning back from somewhere else. Close by, just return to it. Otherwise finish leaning back first.
            if (Math.hypot(spot.x - near!.view.x, spot.y - near!.view.y) < 0.12) return;
            isLeaning = false;
            next = spot;
        };

        /** A drag moves the night along, and on into the next one. A tap leans in, and another leans back. */
        let press: {id: number; x: number; y: number; time: number; place: string; isDrag: boolean} | undefined;
        const place = () => {
            const {left, width} = canvas.getBoundingClientRect();
            return `${left} ${width} ${innerWidth}`;
        };
        let tapped = -Infinity;
        /** Noted as it happens, because the engine passes a press on with the next frame. */
        let down = {isMain: true, place: ''};
        // Drags only go sideways, so on a phone let an upward swipe scroll the page.
        canvas.style.touchAction = 'pan-y';
        const listening = new AbortController();
        canvas.addEventListener('pointerdown', ({button}) => (down = {isMain: button === 0, place: place()}), {capture: true, signal: listening.signal});
        canvas.addEventListener('contextmenu', () => (press = undefined), {signal: listening.signal});
        inputs.bind({
            input: 'pointerdown',
            command: {
                execute(pointer) {
                    // A second finger means neither of them is a tap or a drag.
                    press = press || !down.isMain ? undefined : {id: pointer!.id, x: pointer!.x, y: pointer!.y, time, place: down.place, isDrag: false};
                },
            },
        });
        /** The whole width is the whole night. */
        const drag = ({x, y}: Spot) => {
            // The window changed size under the finger, so where it started no longer means anything.
            if (press!.place !== place()) return void (press = undefined);
            if (!press!.isDrag) {
                if (Math.hypot(x - press!.x, y - press!.y) <= (8 * canvas.width) / canvas.clientWidth) return;
                // The night went on while the finger was still, so carry on from now.
                Object.assign(press!, {isDrag: true, time});
            }
            time = press!.time + (x - press!.x) / wide!.view.width;
            // There's nothing before the first evening. Turning round there should work straight away.
            if (time < 0) {
                time = 0;
                Object.assign(press!, {x, time});
            }
        };
        inputs.bind({input: 'pointercancel', command: {execute: pointer => void (pointer!.id === press?.id && (press = undefined))}});
        inputs.bind({
            input: 'pointerup',
            command: {
                execute(pointer) {
                    if (pointer!.id !== press?.id || !wide) return;
                    drag(pointer!);
                    const isTap = press?.isDrag === false;
                    press = undefined;
                    // The second half of a double click would only undo the first.
                    if (!isTap || performance.now() - tapped < 350) return;
                    tapped = performance.now();
                    tap(pointer!);
                },
            },
        });

        const redraw = () => {
            press = undefined;
            const scale = Math.min(1, Math.sqrt(PIXELS / (canvas.width * canvas.height)));
            if (scale < 0.99) [canvas.width, canvas.height] = [canvas.width, canvas.height].map(pixels => Math.max(1, Math.round(pixels * scale)));
            frame(canvas);
            if (near) look(near.view);
        };
        // Phones take the graphics card away from pages in the background. Get everything out again, on the same evening.
        canvas.addEventListener('webglcontextlost', event => event.preventDefault(), {signal: listening.signal});
        canvas.addEventListener(
            'webglcontextrestored',
            () => {
                ({scene, light} = build());
                wide = undefined;
                redraw();
            },
            {signal: listening.signal},
        );

        engine.entityManager.register({
            resize() {
                if (!gl.isContextLost()) redraw();
            },
            update({deltaTime}) {
                if (gl.isContextLost() || !wide) return;
                const step = Math.min(0.1, deltaTime / 1000);
                const pointer = press && inputs.pointers.find(({id}) => id === press!.id);
                if (pointer) drag(pointer);
                // The morning waits for anyone still looking closely.
                if (!press?.isDrag && !still) {
                    const morning = number + 1 - BLINK * 2;
                    if (!isLeaning && lean === 0) time += step / NIGHT;
                    // If their eyes were already closing, open them again.
                    else time = time > morning ? Math.max(morning, time - step / 12) : Math.min(morning, time + step / NIGHT);
                }
                if (Math.floor(time) !== number) visit(Math.floor(time));
                if (!still) seconds += step;
                // Get tomorrow's shaders ready one by one, so laying the table again doesn't take a noticeable pause.
                if ((rest += step) > 0.4) {
                    rest = 0;
                    scene.prepare((upcoming ??= years(number + 1)).things, 1);
                }
                const goal = isLeaning ? 1 : 0;
                lean = still ? goal : Math.min(1, Math.max(0, lean + Math.sign(goal - lean) * Math.min(step / CLOSER.seconds, Math.abs(goal - lean))));
                if (lean === 0 && next) {
                    look(next);
                    next = undefined;
                    isLeaning = true;
                }
                canvas.style.cursor = press?.isDrag ? 'ew-resize' : isLeaning || next ? 'zoom-out' : 'zoom-in';
            },
            execute() {
                if (gl.isContextLost() || !wide) return;
                // Thirty frames a second is plenty for candlelight and leaves.
                const now = `${Math.floor(seconds * 30)} ${time} ${lean}`.replace(/ (\d+\.\d{4})\d*/g, ' $1');
                if (now === drawn) return;
                drawn = now;
                const late = time - number;
                // With reduced motion the night doesn't move on by itself, so it mustn't stop in the dark.
                const eyes = still ? 1 : Math.min(1, late / BLINK, (1 - late) / BLINK);
                light.draw(camera(), wide!, lean > 0 ? near : undefined, evening, Math.min(1, late / (1 - BLINK * 4)), eyes, seconds);
            },
            destroy() {
                listening.abort();
                scene.destroy();
                light.destroy();
            },
        });
    },
});
