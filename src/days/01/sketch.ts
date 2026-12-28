import {defineSketch} from '../../lib/sketch';
import {haveDinner, type Evening} from './evening';
import {makeLight} from './light';
import {makeScene, type Relief, type View} from './scene';
import {makeYears} from './years';

/** Seconds from one dinner to the next, and how much of that is spent opening and closing your eyes. */
const NIGHT = 56;
const BLINK = 0.022;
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

        const years = makeYears(random.fork('years'));
        const scene = makeScene(gl);
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const light = makeLight(gl, random.fork('window').pick([-1, 1]), still);
        const inputs = engine.inputsHandler;

        let wide: Relief | undefined;
        let near: Relief | undefined;
        /** How far in we're leaning, from 0 to 1, and where to. */
        let lean = 0;
        let isLeaning = false;
        /** Which evening it is, and how late. Add ?evening=4&night=0.9 to the address to start at another one. */
        const start = new URLSearchParams(location.search);
        let time = Number(start.get('evening') ?? 0) + Math.min(0.97, Number(start.get('night') ?? (still ? 0.97 : 0)));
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
        const dinner = (number: number) => haveDinner(random.fork(`evening ${number}`), years(number));
        /** Behind closed eyes, the table is laid again. */
        const visit = (next: number) => {
            number = next;
            evening = dinner(number);
            upcoming = undefined;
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

        /** A drag moves the night along, and on into the next one. A tap leans in, and another leans back. */
        let press: {id: number; x: number; y: number; time: number; isDrag: boolean} | undefined;
        const slack = 8 * (devicePixelRatio || 1);
        inputs.bind({input: 'pointerdown', command: {execute: pointer => void (press ??= {id: pointer!.id, x: pointer!.x, y: pointer!.y, time, isDrag: false})}});
        /** The whole width is the whole night. */
        const drag = ({x, y}: {x: number; y: number}) => {
            if (Math.hypot(x - press!.x, y - press!.y) > slack) press!.isDrag = true;
            if (press!.isDrag) time = Math.max(0, press!.time + (x - press!.x) / wide!.view.width);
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
                    near = scene.draw(evening.things, {...wide.view, ...spot, metres: wide.view.metres / CLOSER.zoom}, near);
                },
            },
        });

        engine.entityManager.register({
            resize({width, height}) {
                frame({width, height});
                if (near) near = scene.draw(evening.things, {...wide!.view, x: near.view.x, y: near.view.y, metres: wide!.view.metres / CLOSER.zoom}, near);
            },
            update({deltaTime}) {
                const step = Math.min(0.1, deltaTime / 1000);
                const pointer = press && inputs.pointers.find(({id}) => id === press!.id);
                if (pointer) drag(pointer);
                // The morning waits for anyone still looking closely.
                if (!press?.isDrag && !still) time = Math.max(time, isLeaning || lean > 0 ? Math.min(number + 1 - BLINK * 2, time + step / NIGHT) : time + step / NIGHT);
                if (Math.floor(time) !== number) visit(Math.floor(time));
                if (!still) seconds += step;
                // Get tomorrow's shaders ready one by one, so laying the table again doesn't take a noticeable pause.
                if ((rest += step) > 0.4) {
                    rest = 0;
                    scene.prepare((upcoming ??= dinner(number + 1)).things, 1);
                }
                const goal = isLeaning ? 1 : 0;
                lean = still ? goal : Math.min(1, Math.max(0, lean + Math.sign(goal - lean) * Math.min(step / CLOSER.seconds, Math.abs(goal - lean))));
                canvas.style.cursor = isLeaning ? 'zoom-out' : 'zoom-in';
            },
            execute() {
                // Thirty frames a second is plenty for candlelight and leaves.
                const now = `${Math.floor(seconds * 30)} ${time} ${lean}`.replace(/ (\d+\.\d{4})\d*/g, ' $1');
                if (now === drawn) return;
                drawn = now;
                const late = time - number;
                const eyes = Math.min(1, late / BLINK, (1 - late) / BLINK);
                light.draw(camera(), wide!, lean > 0 ? near : undefined, evening, Math.min(1, late / (1 - BLINK * 4)), eyes, seconds);
            },
            destroy() {
                scene.destroy();
                light.destroy();
            },
        });
    },
});
