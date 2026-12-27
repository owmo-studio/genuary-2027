import {defineSketch} from '../../lib/sketch';
import {CALM, makeCrash} from './crash';
import {makeCrt} from './crt';
import {H, W, makeDesktop} from './desktop';
import {text} from './font';
import {icons, makeCanvas} from './shapes';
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
        const fault: [number, number, number] = [tube.uniform(0.3, 1), tube.uniform(0.2, 0.75), tube.uniform(0.5, 1.6)];
        const crt = makeCrt(canvas, tube.uniform(100), makeSticker());

        const frame = makeCanvas(W, H);
        const outside = makeCanvas(1, 1);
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
                const room = {x: -view.x / view.scale, y: -view.y / view.scale, w: Math.ceil(width / view.scale), h: Math.ceil(height / view.scale)};
                outside.canvas.width = room.w;
                outside.canvas.height = room.h;
                outside.ctx.imageSmoothingEnabled = false;
                crash.setRoom(room);
                if (still) while (crash.step < CALM + 260) crash.advance();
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
                crash.drawInside(frame.ctx);
                outside.ctx.clearRect(0, 0, outside.canvas.width, outside.canvas.height);
                crash.drawOutside(outside.ctx);

                const pointer = inputs.pointer;
                if (pointer && pointer.pointerType !== 'touch') {
                    const {x, y} = toScreen(pointer);
                    const isInside = x > 0 && y > 0 && x < W && y < H;
                    const target = isInside ? frame.ctx : outside.ctx;
                    target.save();
                    if (isInside) target.translate(Math.round(x) + 5, Math.round(y) + 9);
                    else target.translate(Math.round(pointer.x / view.scale) + 5, Math.round(pointer.y / view.scale) + 9);
                    icons.pointer(target, 9, [], 0);
                    target.restore();
                }

                const since = crash.step - CALM;
                crt.draw(frame.canvas, outside.canvas, {
                    size: [width, height],
                    centre: [view.x, view.y],
                    scale: view.scale,
                    room: [-view.x / view.scale, -view.y / view.scale, outside.canvas.width, outside.canvas.height],
                    stickerBox: [-306, 247, 118, 20],
                    time: crash.step / 60,
                    level: crash.level,
                    // One soft flash, and one roll of the picture as it loses sync.
                    flash: since > 16 ? Math.exp(-(since - 16) / 9) : 0,
                    roll: since > 30 && since < 66 ? ((since - 30) / 36) ** 2 : 0,
                    fault,
                });
            },
            destroy: () => crt.destroy(),
        });
    },
    // Extra steps let the crash keep its pace when frames are slow.
    config: {css: 'canvas { cursor: none; }', maxFixedSteps: 12},
});
