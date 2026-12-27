import {defineSketch} from '../../lib/sketch';
import {CALM, makeCrash} from './crash';
import {makeCrt} from './crt';
import {H, W, makeDesktop} from './desktop';
import {makeMouse} from './mouse';
import {makeCanvas} from './shapes';
import {makeShell} from './shell';
import {pickTheme} from './themes';

// The monitor's outer size in screen pixels. Its outermost edge runs off the canvas.
const CASE = {w: 680, h: 530, drop: 7};

/** The warning label that shops really did stick on computers. It's printed, so it has smooth type, unlike anything on the screen. */
function makeSticker() {
    const [height, detail] = [14, 6];
    const [bold, plain] = ['800 7.6px Arial, Helvetica, sans-serif', '600 7.6px Arial, Helvetica, sans-serif'];
    const probe = makeCanvas(1, 1).ctx;
    const measure = (font: string, value: string) => {
        probe.font = font;
        return probe.measureText(value).width;
    };
    const [title, message] = ['REMEMBER', 'Turn your computer off before midnight 12/31/99'];
    const split = measure(bold, title) + 10;
    const width = Math.ceil(split + measure(plain, message) + 10);
    const {canvas, ctx} = makeCanvas(width * detail, height * detail);
    ctx.scale(detail, detail);
    ctx.fillStyle = '#f2c81c';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#1c1a17';
    ctx.fillRect(0, 0, split, height);
    ctx.textBaseline = 'middle';
    ctx.font = plain;
    ctx.fillText(message, split + 5, height / 2 + 0.5);
    ctx.font = bold;
    ctx.fillStyle = '#f2c81c';
    ctx.fillText(title, 5, height / 2 + 0.5);
    return {canvas, width, height, detail};
}

export default defineSketch({
    setup({engine, canvas, random}) {
        const {theme, wallpaper} = pickTheme(random.fork('theme'));
        const desktop = makeShell(theme, makeDesktop(theme, wallpaper, random.fork('desktop')), random.fork('shell'));
        const crash = makeCrash(theme, desktop, random.fork('crash'));
        const tube = random.fork('tube');
        const wear: [number, number, number] = [tube.uniform(0.3, 0.9), tube.uniform(0.15, 0.5), tube.uniform(0.3, 1.1)];
        const sticker = makeSticker();
        const crt = makeCrt(canvas, tube.uniform(100), sticker.canvas);

        const frame = makeCanvas(W, H);
        const mouse = makeMouse(theme, random.fork('mouse'), crash.scar, crash.date);
        let drawn = '';
        /** Steps since the mouse last moved or clicked. */
        let idle = 0;
        let last = '';
        const view = {scale: 1, x: 0, y: 0};

        // Anyone who asks for less motion gets the finished crash as a still.
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

        const toScreen = (pointer: {x: number; y: number}) => ({x: (pointer.x - view.x) / view.scale + W / 2, y: (pointer.y - view.y) / view.scale + H / 2});
        const inputs = engine.inputsHandler;
        if (!still) {
            inputs.bind({
                input: 'pointerdown',
                command: {
                    execute(pointer) {
                        const {x, y} = toScreen(pointer!);
                        idle = 0;
                        const isOnGlass = x > 0 && y > 0 && x < W && y < H;
                        if (!isOnGlass || !desktop.press(x, y, pointer!.pointerType === 'touch')) crash.poke(x, y);
                        mouse.click(x, y);
                    },
                },
            });
            for (const input of ['pointerup', 'pointercancel'] as const) {
                inputs.bind({
                    input,
                    command: {
                        execute(pointer) {
                            const {x, y} = toScreen(pointer!);
                            idle = 0;
                            if (input === 'pointerup') desktop.move(x, y);
                            desktop.release(input === 'pointerup' && pointer!.pointerType === 'touch');
                        },
                    },
                });
            }
        }

        engine.entityManager.register({
            resize({width, height}) {
                view.scale = Math.min(width / CASE.w, height / CASE.h);
                view.x = width / 2;
                view.y = height / 2 - CASE.drop * view.scale;
                if (still) while (crash.step < CALM + 700) crash.advance();
            },
            fixedUpdate() {
                if (still) return;
                crash.advance();
                const pointer = inputs.pointer;
                const at = pointer && toScreen(pointer);
                const place = at ? `${at.x} ${at.y}` : '';
                idle = place === last ? idle + 1 : 0;
                last = place;
                const isOnGlass = !!at && at.x > 0 && at.y > 0 && at.x < W && at.y < H;
                // The drawn cursor only exists on the glass. The real one takes over on the case.
                canvas.style.cursor = isOnGlass ? 'none' : '';
                crash.lookAt(at);
                if (at) desktop.move(at.x, at.y);
                mouse.advance(at, crash.isGlitching);
            },
            execute({resolution: {width, height}}) {
                // On a fast display there can be frames where nothing has moved, so there's nothing to draw.
                // Once the crash has settled and nobody is touching it, half the frames are enough.
                const beat = crash.isSettled && idle > 90 ? crash.step >> 1 : crash.step;
                const now = `${beat} ${width} ${height}`;
                if (now === drawn) return;
                drawn = now;
                crash.draw(frame.ctx);
                mouse.draw(frame.ctx);
                crt.draw(frame.canvas, {
                    size: [width, height],
                    centre: [view.x, view.y],
                    scale: view.scale,
                    // On the flat strip below the bevel, and not quite straight.
                    sticker: {x: -308 + sticker.width / 2, y: 261, w: sticker.width, h: sticker.height, tilt: -0.004, detail: sticker.detail},
                    time: crash.step / 60,
                    // Sync and colour faults arrive at once with the first glitches, then grow.
                    level: crash.isGlitching ? 0.22 + crash.level ** 1.3 * 0.78 : 0,
                    wear,
                    faults: crash.faults,
                });
            },
            destroy: () => crt.destroy(),
        });
    },
    config: {
        // Extra steps let the crash keep its pace when frames are slow.
        maxFixedSteps: 12,
        // Four canvas pixels for each of the desktop's is plenty. Very large, dense displays would only spend more on the same picture.
        devicePixelRatio: Math.min(devicePixelRatio || 1, 4 / Math.min(innerWidth / CASE.w, innerHeight / CASE.h)),
    },
});
