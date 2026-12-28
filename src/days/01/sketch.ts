import {defineSketch} from '../../lib/sketch';
import type {Evening} from './evening';
import {makeLight} from './light';
import {makeScene, type Relief, type View} from './scene';
import {makeYears} from './years';

/** Seconds from one dinner to the next, and how much of that is spent opening and closing your eyes. */
const NIGHT = 36;
const BLINK = 0.022;
/** How much closer a tap brings you, and how long it takes to lean in. */
const CLOSER = {zoom: 2.7, seconds: 1.1};

interface Spot {
    x: number;
    y: number;
}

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

        const years = makeYears(random);
        const scene = makeScene(gl);
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const light = makeLight(gl, random.fork('window').pick([-1, 1]), still);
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
        let time = Math.floor(asked('evening', 0)) + Math.min(0.97, asked('night', still ? 0.97 : 0));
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
        const visit = (next: number) => {
            number = next;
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
        let press: {id: number; x: number; y: number; time: number; across: number; isDrag: boolean} | undefined;
        let tapped = -Infinity;
        let isMain = true;
        // Drags only go sideways, so on a phone let an upward swipe scroll the page.
        canvas.style.touchAction = 'pan-y';
        const listening = new AbortController();
        canvas.addEventListener('pointerdown', ({button}) => (isMain = button === 0), {capture: true, signal: listening.signal});
        canvas.addEventListener('contextmenu', () => (press = undefined), {signal: listening.signal});
        inputs.bind({
            input: 'pointerdown',
            command: {
                execute(pointer) {
                    // A second finger means neither of them is a tap or a drag.
                    press = press || !isMain ? undefined : {id: pointer!.id, x: pointer!.x, y: pointer!.y, time, across: innerWidth, isDrag: false};
                },
            },
        });
        /** The whole width is the whole night. */
        const drag = ({x, y}: Spot) => {
            // The window changed size under the finger, so where it started no longer means anything.
            if (press!.across !== innerWidth) return void (press = undefined);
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

        engine.entityManager.register({
            resize({width, height}) {
                press = undefined;
                frame({width, height});
                if (near) look(near.view);
            },
            update({deltaTime}) {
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
