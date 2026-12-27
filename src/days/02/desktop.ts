import type {Random} from '@owmo/engine';
import {TASKS} from './copy';
import {text, textWidth} from './font';
import {icons, makeCanvas, memphis, type Ctx} from './shapes';
import type {Theme, Wallpaper} from './themes';
import {bevel, makeApp} from './windows';

export const W = 640;
export const H = 480;
export const TASKBAR = 26;

export interface Rect {
    x: number;
    y: number;
    w: number;
    h: number;
}

const scatter = (ctx: Ctx, random: Random, theme: Theme, count: number, sizes: [number, number]) => {
    // Best-candidate sampling: each shape takes the emptiest of several random spots.
    const placed: [number, number][] = [];
    const names = Object.keys(memphis);
    for (let i = 0; i < count; i++) {
        let best: [number, number] = [0, 0];
        let room = -1;
        for (let k = 0; k < 14; k++) {
            const spot: [number, number] = [random.uniform(W), random.uniform(H)];
            const gap = Math.min(...placed.map(p => Math.hypot(p[0] - spot[0], p[1] - spot[1])), 9999);
            if (gap > room) [best, room] = [spot, gap];
        }
        placed.push(best);
        ctx.save();
        ctx.translate(...best);
        ctx.rotate(random.uniform(Math.PI * 2));
        memphis[random.pick(names)](ctx, random.distribution.power(...sizes, 1.8), random.selection.sample([...theme.accents, theme.desk[1]], 3), random.integer(0, 9));
        ctx.restore();
    }
};

const wallpapers: Record<Wallpaper, (ctx: Ctx, theme: Theme, random: Random) => void> = {
    memphis(ctx, theme, random) {
        scatter(ctx, random, theme, 46, [12, 58]);
    },
    paper(ctx, theme, random) {
        ctx.fillStyle = random.pick(['#cccccc', '#99ccff', '#000000']);
        const gap = random.pick([14, 18, 24]);
        for (let x = 0; x < W; x += gap) ctx.fillRect(x, 0, 1, H);
        for (let y = 0; y < H; y += gap) ctx.fillRect(0, y, W, 1);
        scatter(ctx, random, theme, 40, [12, 48]);
    },
    split(ctx, theme, random) {
        ctx.strokeStyle = theme.desk[1];
        ctx.lineWidth = 12;
        for (let y = -20; y < H + 20; y += 28) {
            ctx.beginPath();
            for (let x = -20, i = 0; x < W + 20; x += 20, i++) ctx.lineTo(x, y + (i % 2) * 18);
            ctx.stroke();
        }
        const [a, b, c] = random.selection.sample(theme.accents, 3);
        const x = random.uniform(0.35, 0.65) * W;
        const y = random.uniform(0.3, 0.7) * H;
        for (const [color, points] of [
            [a, [x, 0, W, 0, W, y]],
            [b, [x * 0.4, H, x, y, W, H]],
            [c, [W, y - 60, W, H, x, y]],
        ] as [string, number[]][]) {
            ctx.beginPath();
            for (let i = 0; i < 6; i += 2) ctx.lineTo(points[i], points[i + 1]);
            ctx.fillStyle = color;
            ctx.fill();
        }
        scatter(ctx, random, theme, 16, [12, 32]);
    },
    grid(ctx, theme, random) {
        const horizon = Math.round(H * random.uniform(0.4, 0.55));
        const sky = ctx.createLinearGradient(0, 0, 0, horizon);
        sky.addColorStop(0, theme.desk[0]);
        sky.addColorStop(1, theme.accents[1]);
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, horizon);
        const sun = random.uniform(60, 100);
        const at = random.uniform(0.35, 0.75) * W;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, W, horizon);
        ctx.clip();
        ctx.beginPath();
        ctx.arc(at, horizon - sun * 0.4, sun, 0, Math.PI * 2);
        ctx.fillStyle = theme.accents[0];
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#330033';
        ctx.fillRect(0, horizon, W, H - horizon);
        ctx.strokeStyle = theme.accents[2];
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = -20; i <= 20; i++) {
            ctx.moveTo(at + i * 12, horizon);
            ctx.lineTo(at + i * 130, H);
        }
        for (let i = 0; i < 12; i++) {
            const y = horizon + (H - horizon) * (i / 12) ** 2;
            ctx.moveTo(0, y);
            ctx.lineTo(W, y);
        }
        ctx.stroke();
    },
    cup(ctx, theme, random) {
        // Dry brush strokes, like the ones on every paper cup.
        const slope = random.uniform(-0.3, 0.3);
        for (const [index, color] of [theme.accents[theme.name === 'Loose leaf' ? 0 : 2], '#663399'].entries()) {
            const top = H * random.uniform(0.3, 0.6) + index * 40;
            const reach = 80 - index * 45;
            const phase = random.uniform(6);
            for (let bristle = 0; bristle < reach; bristle++) {
                ctx.strokeStyle = color;
                ctx.lineWidth = random.uniform(0.5, 2.4);
                const start = random.uniform(-20, 90);
                const end = W - random.uniform(-20, 120);
                ctx.beginPath();
                for (let x = start; x < end; x += 8) {
                    const lift = Math.sin(x / (70 - index * 40) + phase) * (45 - index * 20);
                    ctx.lineTo(x, top + bristle * (index ? 0.6 : 1.1) + lift + (x - W / 2) * slope);
                }
                ctx.stroke();
            }
        }
    },
    sky(ctx, theme, random) {
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#0066cc');
        sky.addColorStop(1, theme.name === 'Bubble' ? '#ffccff' : '#99ffff');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);
        for (let i = 0; i < 9; i++) {
            const [x, y, size] = [random.uniform(W), random.uniform(H * 0.85), random.uniform(20, 46)];
            for (let j = 0; j < 9; j++) {
                const [cx, cy, r] = [x + random.uniform(-2, 2) * size, y + random.uniform(-0.35, 0.35) * size, size * random.uniform(0.5, 1)];
                const puff = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
                puff.addColorStop(0, 'rgba(255,255,255,.85)');
                puff.addColorStop(1, 'rgba(255,255,255,0)');
                ctx.fillStyle = puff;
                ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
            }
        }
    },
    tiles(ctx, theme, random) {
        const size = random.pick([40, 64, 80]);
        const names = random.selection.sample([...Object.keys(memphis)], 2);
        const symbols = random.selection.sample(['smiley', 'yinyang', 'alien', 'star', 'flower', 'peace'], 1);
        const colors = random.selection.sample(theme.accents, 3);
        for (let j = 0; j * size < H; j++) {
            for (let i = 0; i * size < W; i++) {
                if ((i + j) % 2) {
                    ctx.fillStyle = theme.desk[1];
                    ctx.fillRect(i * size, j * size, size, size);
                }
                ctx.save();
                ctx.translate((i + 0.5) * size, (j + 0.5) * size);
                if ((i + j) % 2) icons[symbols[0]](ctx, size * 0.3, colors, 0);
                else memphis[names[j % 2]](ctx, size * 0.32, colors, 1);
                ctx.restore();
            }
        }
    },
};

const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** The computer as it should look. It stays intact behind the crash, so the system can keep trying to repaint itself. */
export function makeDesktop(theme: Theme, wallpaper: Wallpaper, random: Random) {
    const {canvas, ctx} = makeCanvas(W, H);
    ctx.fillStyle = theme.desk[0];
    ctx.fillRect(0, 0, W, H);
    wallpapers[wallpaper](ctx, theme, random.fork('wallpaper'));

    const labels: [string, string][] = [['computer', 'My PC'], ['folder', 'My Stuff'], ['globe', 'Internet'], ['floppy', 'Floppy A:'], ['disc', 'CD-ROM D:'], ['bin', 'Trash']];
    labels.forEach(([name, label], i) => {
        const y = 28 + i * 66;
        ctx.save();
        ctx.translate(36, y);
        icons[name](ctx, 16, ['#3366cc', '#ffcc00', '#ff3399'], 0);
        ctx.restore();
        const width = textWidth(label) + 6;
        ctx.fillStyle = theme.title[0];
        ctx.fillRect(Math.round(36 - width / 2), y + 20, width, 11);
        text(ctx, label, 36, y + 22, theme.name === 'Bubble' ? '#ffffff' : theme.titleInk, {align: 'center'});
    });

    const layout = random.fork('windows');
    const names = layout.selection.sample(['files', 'browser', 'audio', 'player', 'prompt', 'chat', 'defrag', 'mines', 'paint', 'demo'], layout.integer(3, 5));
    const windows: Rect[] = [];
    for (const name of names) {
        const sprite = makeApp(theme, name, layout.fork(name));
        const area = {x: 76, y: 8, w: W - 84, h: H - TASKBAR - 16};
        let best: Rect | undefined;
        let least = Infinity;
        for (let i = 0; i < 40; i++) {
            const spot = {x: layout.integer(area.x, area.x + area.w - sprite.width), y: layout.integer(area.y, area.y + area.h - sprite.height), w: sprite.width, h: sprite.height};
            const covered = windows.reduce((sum, other) => sum + overlap(spot, other), 0);
            if (covered < least) [best, least] = [spot, covered];
        }
        ctx.fillStyle = 'rgba(0,0,0,.4)';
        ctx.fillRect(best!.x + 4, best!.y + 4, best!.w, best!.h);
        ctx.drawImage(sprite, best!.x, best!.y);
        windows.push(best!);
    }

    bevel(ctx, theme, [0, H - TASKBAR, W + 1, TASKBAR + 1]);
    bevel(ctx, theme, [3, H - TASKBAR + 3, 58, 20]);
    theme.accents.slice(0, 4).forEach((color, i) => {
        ctx.fillStyle = color;
        ctx.fillRect(8 + (i % 2) * 6, H - TASKBAR + 7 + Math.floor(i / 2) * 6, 5, 5);
    });
    text(ctx, 'Begin', 24, H - TASKBAR + 10, '#000000', {bold: true});
    layout.selection.sample(TASKS, 3).forEach((label, i) => {
        bevel(ctx, theme, [68 + i * 92, H - TASKBAR + 3, 88, 20], i === 0);
        text(ctx, label, 76 + i * 92, H - TASKBAR + 10, '#000000', {max: 74});
    });

    const clock = {x: W - 148, y: H - TASKBAR + 3, w: 144, h: 20};
    return {
        canvas,
        windows,
        clock,
        /** The parts worth repainting: windows, the taskbar and the column of icons. */
        landmarks: [...windows, {x: 0, y: H - TASKBAR, w: W, h: TASKBAR}, {x: 0, y: 0, w: 74, h: 400}] as Rect[],
        setClock(value: string) {
            bevel(ctx, theme, [clock.x, clock.y, clock.w, clock.h], true);
            text(ctx, value, clock.x + clock.w / 2, clock.y + 7, '#000000', {align: 'center'});
        },
    };
}
