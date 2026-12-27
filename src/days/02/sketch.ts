import {defineSketch} from '../../lib/sketch';
import {CALM, makeCrash} from './crash';
import {makeCrt} from './crt';
import {H, W, makeDesktop} from './desktop';
import {text} from './font';
import {makeCanvas, pixelIcon} from './shapes';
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
        const arrow = pixelIcon('icon-pointer', 18, []);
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
                        crash.poke(x, y);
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
                if (pointer?.isDown && (pointer.deltaX || pointer.deltaY)) {
                    const {x, y} = toScreen(pointer);
                    crash.drag(x, y);
                }
            },
            execute({resolution: {width, height}}) {
                crash.draw(frame.ctx);
                const pointer = inputs.pointer;
                if (pointer && pointer.pointerType !== 'touch') {
                    const {x, y} = toScreen(pointer);
                    frame.ctx.drawImage(arrow, Math.round(x) - 2, Math.round(y));
                }
                crt.draw(frame.canvas, {
                    size: [width, height],
                    centre: [view.x, view.y],
                    scale: view.scale,
                    stickerBox: [-306, 247, 118, 20],
                    time: crash.step / 60,
                    // Sync and colour faults hold back until the crash is well under way.
                    level: crash.level ** 1.8,
                    wear,
                    faults: crash.faults,
                });
            },
            destroy: () => crt.destroy(),
        });
    },
    // Extra steps let the crash keep its pace when frames are slow.
    config: {css: 'canvas { cursor: none; }', maxFixedSteps: 12},
});
