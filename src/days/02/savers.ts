import type {Random} from '@owmo/engine';
import {text, textWidth} from './font';
import {makeCanvas, pixelIcon, type Ctx} from './shapes';
import type {Theme} from './themes';
import {BAR, makeWindow} from './windows';

export const SAVERS = ['stars', 'ribbons', 'bounce', 'plasma', 'tunnel', 'friend'] as const;
export type SaverKind = (typeof SAVERS)[number];

export interface Saver {
    w: number;
    h: number;
    /** Draws one frame. `look` is where the mouse is, relative to the window. */
    draw(target: Ctx, x: number, y: number, step: number, look?: {x: number; y: number}): void;
}

const TAU = Math.PI * 2;
/** Triangle wave between 0 and `size`, for things that bounce. */
const bounce = (n: number, size: number) => size - Math.abs((n % (size * 2)) - size);

function pixelLine(ctx: Ctx, x1: number, y1: number, x2: number, y2: number) {
    const count = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
    for (let i = 0; i <= count; i++) ctx.fillRect(Math.round(x1 + ((x2 - x1) * i) / count), Math.round(y1 + ((y2 - y1) * i) / count), 1, 1);
}

/** A window with a screen saver running in it. Every frame depends only on the time, so it cycles forever and adds nothing. */
export function makeSaver(kind: SaverKind, theme: Theme, random: Random): Saver {
    const [w, h] = kind === 'friend' ? [132, 128] : [random.integer(20, 25) * 8, random.integer(14, 17) * 8];
    const titles: Record<SaverKind, string> = {stars: 'Star Voyage', ribbons: 'Mesmerize', bounce: 'Bouncy Fun!', plasma: 'Lava Party', tunnel: 'Come Closer', friend: 'Your New Friend'};
    const frame = makeWindow(theme, titles[kind], [w, h], (ctx, box) => {
        ctx.fillStyle = '#000000';
        ctx.fillRect(...box);
    });
    const view = makeCanvas(w, h);
    const {ctx} = view;
    const colors = theme.accents.filter(color => color !== '#000000');

    const stars = Array.from({length: 90}, () => ({x: random.uniform(-1, 1), y: random.uniform(-1, 1), z: random.uniform(), color: random.pick(['#ffffff', '#ffffff', ...colors])}));
    const corners = Array.from({length: 4}, () => ({a: random.integer(1, 4), b: random.integer(1, 4), p: random.uniform(TAU), q: random.uniform(TAU)}));
    const words = random.selection.shuffle(['Y2K LOVES YOU', 'HAVE FUN!', 'STAY FOREVER', 'SMILE! :)', 'NO EXIT! YAY!']);
    const face = pixelIcon('icon-evil', 40, colors);

    // The two full-window effects are drawn at a quarter of the detail, once per frame of their cycle.
    const plates = kind === 'plasma' || kind === 'tunnel' ? Array.from({length: 24}, (_, n) => {
        const plate = makeCanvas(w / 4, h / 4);
        const phase = n / 24;
        for (let y = 0; y < h / 4; y++) {
            for (let x = 0; x < w / 4; x++) {
                const [dx, dy] = [x - w / 8, y - h / 8];
                const r = Math.hypot(dx, dy) + 0.5;
                if (kind === 'plasma') {
                    const v = Math.sin(x / 5 + phase * TAU) + Math.sin(y / 4 - phase * TAU) + Math.sin(r / 3 - phase * TAU * 2);
                    plate.ctx.fillStyle = `hsl(${Math.round((v * 60 + phase * 360) / 15) * 15}, 100%, 55%)`;
                } else {
                    const ring = Math.floor((24 / r + phase * 2) * 1) + Math.floor(((Math.atan2(dy, dx) / TAU + 0.5) + 2 / r) * 12);
                    plate.ctx.fillStyle = r < 3 ? '#ff0000' : (ring & 1) === 0 ? colors[0] : '#330033';
                }
                plate.ctx.fillRect(x, y, 1, 1);
            }
        }
        return plate.canvas;
    }) : [];

    const paint: Record<SaverKind, (step: number, look: {x: number; y: number}) => void> = {
        stars(step) {
            for (const star of stars) {
                const z = 1 - ((star.z + step / 150) % 1);
                const size = z < 0.25 ? 3 : z < 0.55 ? 2 : 1;
                ctx.fillStyle = star.color;
                ctx.fillRect(Math.round(w / 2 + (star.x / z) * w * 0.3), Math.round(h / 2 + (star.y / z) * h * 0.3), size, size);
            }
        },
        ribbons(step) {
            for (let echo = 7; echo >= 0; echo--) {
                const t = ((step - echo * 5) / 480) * TAU;
                const points = corners.map(({a, b, p, q}) => [(0.5 + 0.48 * Math.sin(t * a + p)) * w, (0.5 + 0.48 * Math.sin(t * b + q)) * h]);
                ctx.fillStyle = colors[echo % colors.length];
                points.forEach((point, i) => {
                    const next = points[(i + 1) % points.length];
                    pixelLine(ctx, point[0], point[1], next[0], next[1]);
                });
            }
        },
        bounce(step) {
            const word = words[Math.floor(step / 240) % words.length];
            const [x, y] = [bounce(step * 1.5, w - 40), bounce(step * 1.1, h - 54)];
            ctx.drawImage(face, Math.round(x), Math.round(y));
            const color = colors[Math.floor(step / 12) % colors.length];
            text(ctx, word, w / 2, h - 11, color, {align: 'center', bold: true});
        },
        plasma: step => ctx.drawImage(plates[Math.floor(step / 4) % 24], 0, 0, w, h),
        tunnel(step) {
            ctx.drawImage(plates[Math.floor(step / 3) % 24], 0, 0, w, h);
            const word = words[Math.floor(step / 180) % words.length];
            text(ctx, word, w / 2 + 1, h / 2 + 18, '#000000', {align: 'center', bold: true});
            text(ctx, word, w / 2, h / 2 + 17, '#ffffff', {align: 'center', bold: true});
        },
        /** A big smile that watches the mouse. Every so often it shows its real face. */
        friend(step, look) {
            const cycle = step % 420;
            const isEvil = cycle > 330 && cycle < 395;
            ctx.fillStyle = isEvil ? '#990000' : colors[1];
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = isEvil ? '#000000' : colors[0];
            for (let j = 0; j < h; j += 16) for (let i = (j / 16) % 2 ? 16 : 0; i < w; i += 32) ctx.fillRect(i, j, 16, 16);
            const [cx, cy, r] = [w / 2, 54, 46];
            const ball = (x: number, y: number, size: number, color: string) => {
                ctx.fillStyle = color;
                for (let row = -size; row < size; row += 2) {
                    const half = Math.round(Math.sqrt(size * size - (row + 1) ** 2) / 2) * 2;
                    ctx.fillRect(x - half, y + row, half * 2, 2);
                }
            };
            ball(cx, cy, r, '#000000');
            ball(cx, cy, r - 3, '#ffff00');
            for (const side of [-1, 1]) {
                const [ex, ey] = [cx + side * 16, cy - 10];
                if (cycle % 130 > 123) {
                    ctx.fillStyle = '#000000';
                    ctx.fillRect(ex - 9, ey, 18, 3);
                    continue;
                }
                const angle = Math.atan2(look.y - ey, look.x - ex);
                const reach = Math.min(5, Math.hypot(look.x - ex, look.y - ey) / 10);
                ball(ex, ey, 11, '#000000');
                ball(ex, ey, 9, isEvil ? '#000000' : '#ffffff');
                ball(Math.round(ex + Math.cos(angle) * reach), Math.round(ey + Math.sin(angle) * reach), 4, isEvil ? '#ff0000' : '#000000');
            }
            // The grin, with rather too many teeth when nobody should be looking.
            for (let x = -28; x <= 28; x += 2) {
                const drop = Math.round((Math.sqrt(1 - (x / 30) ** 2) * (isEvil ? 24 : 16)) / 2) * 2;
                ctx.fillStyle = '#000000';
                ctx.fillRect(cx + x, cy + 10, 2, drop);
                if (isEvil) {
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(cx + x, cy + 10, 2, Math.min(drop, 8 - (Math.abs(x) % 8)));
                    ctx.fillRect(cx + x, cy + 10 + Math.max(0, drop - (Math.abs(x + 4) % 8)), 2, Math.min(drop, Math.abs(x + 4) % 8));
                }
            }
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, h - 18, w, 18);
            const word = isEvil ? 'I LIVE HERE NOW' : ['HI THERE!', 'YOU LOOK GREAT!', 'LET US PLAY!'][Math.floor(step / 420) % 3];
            text(ctx, word, w / 2, h - 13, isEvil ? '#cc0000' : '#0000cc', {align: 'center', bold: textWidth(word, true) < w - 6});
        },
    };

    return {
        w: frame.width,
        h: frame.height,
        draw(target, x, y, step, look = {x: w / 2 + Math.sin(step / 40) * 80, y: h / 2 + Math.cos(step / 55) * 40}) {
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, w, h);
            paint[kind](step, look);
            target.drawImage(frame, x, y);
            target.drawImage(view.canvas, x + 4, y + BAR + 5);
        },
    };
}
