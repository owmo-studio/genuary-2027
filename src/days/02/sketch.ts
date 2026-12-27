import {defineSketch} from '../../lib/sketch';
import {CALM, makeCrash} from './crash';
import {makeCrt} from './crt';
import {H, W, makeDesktop} from './desktop';
import {text} from './font';
import {makeMouse} from './mouse';
import {makeCanvas} from './shapes';
import {pickTheme} from './themes';

// The monitor's outer size in screen pixels. Its outermost edge runs off the canvas.
const CASE = {w: 680, h: 530, drop: 7};

function makeSticker() {
    const {canvas, ctx} = makeCanvas(118, 22);
    ctx.fillStyle = '#ffdd00';
    ctx.fillRect(0, 0, 118, 22);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 118, 11);
    text(ctx, 'REMEMBER', 59, 2, '#ffdd00', {align: 'center', bold: true});
    text(ctx, 'Turn off by 12/31/99', 59, 13, '#000000', {align: 'center'});
    return canvas;
}

export default defineSketch({
    setup({engine, canvas, random}) {
        const {theme, wallpaper} = pickTheme(random.fork('theme'));
        const desktop = makeDesktop(theme, wallpaper, random.fork('desktop'));
        const crash = makeCrash(theme, desktop, random.fork('crash'));
        const tube = random.fork('tube');
        const wear: [number, number, number] = [tube.uniform(0.3, 0.9), tube.uniform(0.15, 0.5), tube.uniform(0.3, 1.1)];
        const crt = makeCrt(canvas, tube.uniform(100), makeSticker());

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
                        crash.poke(x, y);
                        mouse.click(x, y);
                    },
                },
            });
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
                    stickerBox: [-306, 247, 118, 20],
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
