import type {Random} from '@owmo/engine';
import {garbage} from './copy';
import {H, W} from './desktop';
import {text, textWidth} from './font';
import {makeCanvas, pixelIcon, type Ctx} from './shapes';
import type {Theme} from './themes';

const INKS: Record<string, string> = {'#': '#000000', o: '#ff9933', O: '#cc6600', w: '#ffffff', p: '#ff99cc', g: '#33cc33', e: '#999999', y: '#ffff00', r: '#ff3300', b: '#333366'};

/** Builds a bitmap from rows of characters, one per pixel. */
function bitmap(rows: string[], scale = 2) {
    const {canvas, ctx} = makeCanvas(Math.max(...rows.map(row => row.length)) * scale, rows.length * scale);
    rows.forEach((row, y) =>
        [...row].forEach((key, x) => {
            if (!INKS[key]) return;
            ctx.fillStyle = INKS[key];
            ctx.fillRect(x * scale, y * scale, scale, scale);
        }),
    );
    return canvas;
}

const CAT = [
    '................#..#..',
    '##..............#oo#..',
    '#o#............#oooo#.',
    '.#o#...........#o#o##.',
    '..#o##########.#ooop#.',
    '..#oooooooooo##oowww#.',
    '...#oOooOooOooooo###..',
    '...#oOooOooOoooo#.....',
    '...#ooooooooooww#.....',
    '...#oooooooowwww#.....',
];
const CAT_LEGS = [
    ['..#oo###oo####oo#.....', '.#oo#..#o#...#oo#.....', '.#w#...#w#....#w#.....', '..#.....#......#......'],
    ['...#oo#oo####oo#......', '....#oo#o#..#o#oo#....', '.....#w#w#.#w#.#w#....', '......#.#...#...#.....'],
];
const CAT_SITTING = ['..#......#..', '.#o#....#o#.', '.#oo####oo#.', '.#oooooooo#.', '.#o##oo##o#.', '.#oooppooo#.', '.#owwwwwwo#.', '..#oowwoo#..', '.#oowwwwoo#.', '.#oowwwwoo#.', '.#oowwwwoo#.', '.#owwo#oww#.', '..########..'];
const RODENT = ['.....##........', '....#pp##......', '..##epp#e###...', '.#e#eeeeeeee#..', 'peeeeeeeeeee###', '.############.#'];
const PAW = ['.#.#.', '#.#.#', '.###.', '.###.'];
const BOMB = ['.......##.y', '......#..#r', '....##....y', '..######...', '.##w#####..', '.#w######..', '.########..', '.########..', '..######...', '...####....'];
const ERASER = ['....#######', '...#ppppp##', '..#ppppp#w#', '.#ppppp#ww#', '#######ww#.', '#wwwww#w#..', '#wwwww##...', '#######....'];
const WAND = ['y.y......', '.y.......', 'y.y##....', '...#w#...', '....#b#..', '.....#b#.', '......#b#', '.......##'];

const RAINBOW = ['#ff0000', '#ff9900', '#ffff00', '#33cc33', '#0099ff', '#9933ff'];
const FLAMES = ['#ffffff', '#ffff99', '#ffff00', '#ffcc00', '#ff6600', '#ff0000', '#660000'];

export const CURSORS = ['cat', 'sparkles', 'fire', 'rainbow', 'bomb', 'eraser', 'letters', 'chain'] as const;
export type Cursor = (typeof CURSORS)[number];

interface Spark {
    x: number;
    y: number;
    vx: number;
    vy: number;
    age: number;
    life: number;
    color: string;
}

/** What a cursor is allowed to do to the desktop. */
export interface Scar {
    ctx: Ctx;
    mark: (x: number, y: number, w: number, h: number) => void;
}

/** A round hole with square pixels. */
function disc(ctx: Ctx, x: number, y: number, r: number, color: string, pixel = 2) {
    ctx.fillStyle = color;
    for (let row = -r; row < r; row += pixel) {
        const half = Math.round(Math.sqrt(r * r - (row + pixel / 2) ** 2) / pixel) * pixel;
        ctx.fillRect(Math.round(x / pixel) * pixel - half, Math.round(y / pixel) * pixel + row, half * 2, pixel);
    }
}

/** The mouse pointer. Once the crash begins it takes on the cursor themes people used to download, and each one wrecks what it touches. */
export function makeMouse(theme: Theme, random: Random, {ctx, mark}: Scar, date: string) {
    const arrow = pixelIcon('icon-pointer', 18, []);
    const art = {
        cat: CAT_LEGS.map(legs => bitmap([...CAT, ...legs], 3)),
        sitting: bitmap(CAT_SITTING, 3),
        rodent: bitmap(RODENT),
        paw: bitmap(PAW),
        bomb: bitmap(BOMB, 3),
        eraser: bitmap(ERASER, 3),
        wand: bitmap(WAND, 3),
        star: pixelIcon('icon-star', 30, ['#ffff00']),
    };
    const order = random.selection.shuffle([...CURSORS]);
    const beads = random.selection.sample(['icon-smiley', 'icon-alien', 'icon-yinyang', 'icon-peace', 'icon-disc', 'icon-flower'], 2).map(name => pixelIcon(name, 24, random.selection.sample(theme.accents, 3)));
    const word = random.pick(['Y2K Y2K Y2K', `IT IS ${date}`, 'TURN IT OFF', 'OH NO OH NO', 'WELCOME TO 1900']);

    let at: {x: number; y: number} | undefined;
    let kind: Cursor | undefined;
    let turn = 0;
    let time = 0;
    /** Distance covered since the wake last left a mark. */
    let walked = 0;
    let moving = 0;
    const cat = {x: -60, y: H - 60, flip: false, isRunning: false, walked: 0};
    let sparks: Spark[] = [];
    const burns: [number, number][] = [];
    const blasts: {x: number; y: number; age: number}[] = [];
    const tail: {x: number; y: number}[] = Array.from({length: 18}, () => ({x: W / 2, y: H / 2}));

    const spark = (x: number, y: number, vx: number, vy: number, life: number, color: string) => {
        if (sparks.length < 260) sparks.push({x, y, vx, vy, age: 0, life, color});
    };

    function explode(x: number, y: number) {
        blasts.push({x, y, age: 0});
        // Pieces of the desktop land around the crater.
        for (let i = 0; i < 16; i++) {
            const angle = random.uniform(Math.PI * 2);
            const size = random.integer(1, 4) * 8;
            const reach = random.uniform(30, 90);
            const from = [Math.max(0, Math.min(W - size, x + random.uniform(-30, 30))), Math.max(0, Math.min(H - size, y + random.uniform(-30, 30)))];
            ctx.drawImage(ctx.canvas, from[0], from[1], size, size, Math.round(x + Math.cos(angle) * reach), Math.round(y + Math.sin(angle) * reach), size, size);
        }
        for (const [r, color] of [[34, '#ff6600'], [30, '#663300'], [26, '#000000']] as [number, string][]) disc(ctx, x, y, r, color, 4);
        mark(x - 45, y - 45, 90, 90);
        for (let i = 0; i < 22; i++) spark(x, y, random.uniform(-6, 6), random.uniform(-7, 3), random.integer(14, 30), random.pick(FLAMES.slice(1, 6)));
    }

    /** Runs every few pixels along the path, so fast movement leaves an unbroken wake. */
    function wake(x: number, y: number, distance: number, dy: number) {
        walked += distance;
        if (kind === 'fire') {
            burns.push([x, y]);
            if (burns.length > 9) burns.shift();
            disc(ctx, x, y, 14, '#ff6600');
            for (const [bx, by] of burns) disc(ctx, bx, by, 11, '#000000');
            if (random.chance(0.4)) spark(x + random.uniform(-10, 10), y, random.uniform(-0.6, 0.6), random.uniform(-3.5, -1.5), random.integer(16, 36), 'fire');
            mark(x - 14, y - 14, 28, 28);
        } else if (kind === 'rainbow') {
            const wobble = Math.floor(time / 8) % 2 ? 2 : -2;
            RAINBOW.forEach((color, i) => {
                ctx.fillStyle = color;
                ctx.fillRect(Math.round(x / 4) * 4 - 4, Math.round(y - 15 + i * 5 + (Math.abs(dy) > 2 ? 0 : wobble)), 8, 5);
            });
            mark(x - 6, y - 15, 12, 30);
        } else if (kind === 'eraser') {
            // Rubs the desktop away to the raw memory underneath.
            for (let j = -2; j <= 2; j++) {
                for (let i = -2; i <= 2; i++) {
                    if (Math.abs(i) + Math.abs(j) > 3) continue;
                    const [cx, cy] = [Math.floor(x / 8 + i) * 8, Math.floor(y / 10 + j) * 10];
                    ctx.fillStyle = '#000000';
                    ctx.fillRect(cx, cy, 8, 10);
                    text(ctx, garbage(random, 1), cx + 1, cy + 1, random.pick(['#33ff33', '#33cc33', '#006600']));
                }
            }
            mark(x - 18, y - 24, 36, 48);
        } else if (kind === 'sparkles') {
            for (let i = 0; i < 2; i++) spark(x + random.uniform(-8, 8), y + random.uniform(-6, 6), random.uniform(-1, 1), random.uniform(0.2, 1.8), random.integer(24, 60), random.pick(['#ffffff', '#ffff33', '#ff66cc', '#66ffff', ...theme.accents]));
            // The glitter flips the colours of whatever it lands on.
            if (random.chance(0.5)) {
                ctx.globalCompositeOperation = 'difference';
                ctx.fillStyle = random.pick(['#ffffff', '#ff00ff', '#00ffff', '#ffff00']);
                const size = random.pick([4, 8, 8, 16]);
                ctx.fillRect(Math.round((x + random.uniform(-26, 26)) / 8) * 8, Math.round((y + random.uniform(-20, 30)) / 8) * 8, size, size);
                ctx.globalCompositeOperation = 'source-over';
                mark(x - 10, y - 10, 20, 20);
            }
        } else if (kind === 'bomb' && walked > 95) {
            walked = 0;
            explode(x, y);
        } else if (kind === 'chain' && walked > 26) {
            // The beads stick to the screen as they pass.
            walked = 0;
            const {x: bx, y: by} = tail[8];
            ctx.drawImage(beads[random.integer(0, 1)], Math.round(bx) - 12, Math.round(by) - 12);
            mark(bx - 12, by - 12, 24, 24);
        } else if (kind === 'letters' && walked > 30) {
            walked = 0;
            const [w, h] = [random.integer(2, 7) * 8, random.integer(1, 3) * 8];
            const [sx, sy] = [Math.max(0, Math.min(W - w, x - w / 2)), Math.max(0, Math.min(H - h, y - h / 2))];
            ctx.fillStyle = theme.title[0];
            const value = random.pick(word.split(' '));
            ctx.fillRect(Math.round(sx), Math.round(sy), textWidth(value, true) + 6, 11);
            text(ctx, value, Math.round(sx) + 3, Math.round(sy) + 2, '#ffff00', {bold: true});
            mark(sx, sy, w, 11);
        }
    }

    function chase() {
        if (!at) return;
        const [dx, dy] = [at.x - 14 - cat.x, at.y + 10 - cat.y];
        const distance = Math.hypot(dx, dy);
        cat.isRunning = distance > (cat.isRunning ? 16 : 44);
        if (!cat.isRunning) return;
        const speed = Math.min(distance, 3.5 + distance * 0.035);
        cat.x += (dx / distance) * speed;
        cat.y += (dy / distance) * speed;
        if (Math.abs(dx) > 4) cat.flip = dx < 0;
        cat.walked += speed;
        if (cat.walked < 15) return;
        cat.walked = 0;
        ctx.drawImage(art.paw, Math.round(cat.x + random.uniform(-8, 4)), Math.round(cat.y + 8));
        if (random.chance(0.4)) {
            // Claws pull strips of the desktop out of place.
            for (let i = 0; i < 4; i++) {
                const [sx, sy] = [Math.max(0, Math.min(W - 40, Math.round(cat.x - 20 + i * 4))), Math.max(0, Math.min(H - 6, Math.round(cat.y - 20 + i * 9)))];
                ctx.drawImage(ctx.canvas, sx, sy, 40, 4, sx + 10, sy + 5, 40, 4);
                ctx.fillStyle = '#000000';
                for (let j = 0; j < 14; j++) ctx.fillRect(sx + j * 3, sy + j, 3, 2);
            }
        }
        mark(cat.x - 20, cat.y - 15, 40, 36);
    }

    return {
        get kind() {
            return kind;
        },
        /** Called once per step with the pointer's position on the screen, or nothing when it's away. */
        advance(next: {x: number; y: number} | undefined, isGlitching: boolean) {
            time++;
            if (isGlitching && !kind) kind = order[0];
            // A new theme takes over after enough use, so one visit can meet several.
            if (kind && next && at && ++turn > 540) {
                turn = 0;
                kind = order[(order.indexOf(kind) + 1) % order.length];
                burns.length = 0;
            }
            moving = Math.max(0, moving - 1);
            if (next && at && kind) {
                const [dx, dy] = [next.x - at.x, next.y - at.y];
                const distance = Math.hypot(dx, dy);
                const count = Math.min(60, Math.ceil(distance / 5));
                if (distance > 0.5) moving = 12;
                for (let i = 1; i <= count; i++) wake(at.x + (dx * i) / count, at.y + (dy * i) / count, distance / count, dy);
            }
            if (next && !at) for (const link of tail) Object.assign(link, next);
            at = next && {...next};

            if (at) {
                Object.assign(tail[0], at);
                for (let i = 1; i < tail.length; i++) {
                    tail[i].x += (tail[i - 1].x - tail[i].x) * 0.42;
                    tail[i].y += (tail[i - 1].y + (kind === 'chain' ? 3 : 0) - tail[i].y) * 0.42;
                }
            }
            if (kind === 'cat') chase();
            if (kind === 'fire' && at && time % 2 === 0) spark(at.x + random.uniform(-7, 9), at.y + 4, random.uniform(-0.5, 0.5), random.uniform(-3, -1), random.integer(12, 26), 'fire');
            sparks = sparks.filter(item => ++item.age < item.life);
            for (const item of sparks) {
                item.x += item.vx;
                item.y += item.vy;
                if (item.color !== 'fire') item.vy += 0.06;
            }
            for (let i = blasts.length - 1; i >= 0; i--) if (++blasts[i].age > 22) blasts.splice(i, 1);
        },
        /** Clicking makes the current cursor do its worst. */
        click(x: number, y: number) {
            if (kind === 'bomb' || kind === 'fire') explode(x, y);
            if (kind === 'sparkles') for (let i = 0; i < 50; i++) spark(x, y, random.uniform(-5, 5), random.uniform(-6, 3), random.integer(30, 70), random.pick(['#ffffff', '#ffff33', '#ff66cc', '#66ffff']));
            if (kind === 'cat') {
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(Math.round(cat.x) - 16, Math.round(cat.y) - 38, 36, 13);
                text(ctx, 'MEOW', Math.round(cat.x) - 13, Math.round(cat.y) - 35, '#000000', {bold: true});
            }
        },
        draw(target: Ctx) {
            for (const {x, y, age} of blasts) {
                const r = 14 + age * 3;
                if (age < 16) for (const [scale, color] of [[1, '#ff3300'], [0.78, '#ffcc00'], [0.5, '#ffffff']] as [number, string][]) if (age < 7 || scale === 1) disc(target, x, y, Math.round((r * scale) / 4) * 4, color, 4);
                if (age >= 7) disc(target, x, y, Math.round((r * 0.8) / 4) * 4, '#000000', 4);
                if (age < 20) text(target, 'BOOM', Math.round(x) + 1, Math.round(y) - 4, age < 7 ? '#ff0000' : '#ffff00', {align: 'center', bold: true});
            }
            for (const {x, y, age, life, color} of sparks) {
                if (color === 'fire') {
                    const n = age / life;
                    const size = Math.max(2, Math.round((1 - n) * 5) * 2);
                    target.fillStyle = FLAMES[Math.min(6, Math.floor(n * 7))];
                    target.fillRect(Math.round(x / 2) * 2 - size / 2, Math.round(y / 2) * 2 - size / 2, size, size);
                    continue;
                }
                // A four-pointed twinkle that opens and closes.
                const arm = [1, 3, 5, 3][Math.floor(age / 5) % 4];
                target.fillStyle = color;
                target.fillRect(Math.round(x) - arm, Math.round(y), arm * 2 + 1, 1);
                target.fillRect(Math.round(x), Math.round(y) - arm, 1, arm * 2 + 1);
                target.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
            }
            if (kind === 'cat') {
                const sprite = cat.isRunning ? art.cat[Math.floor(time / 6) % 2] : art.sitting;
                target.save();
                target.translate(Math.round(cat.x), Math.round(cat.y));
                if (cat.flip) target.scale(-1, 1);
                target.drawImage(sprite, -Math.round(sprite.width / 2), -Math.round(sprite.height / 2));
                target.restore();
                if (!cat.isRunning && moving === 0) for (let i = 0; i < 1 + (Math.floor(time / 30) % 3); i++) text(target, 'z', Math.round(cat.x) + 20 + i * 7, Math.round(cat.y) - 20 - i * 7, '#ffffff', {bold: true});
            }
            if (!at) return;
            const [x, y] = [Math.round(at.x), Math.round(at.y)];
            if (kind === 'letters') {
                [...word].forEach((letter, i) => {
                    const link = tail[Math.min(tail.length - 1, i + 1)];
                    const lift = Math.sin(time * 0.12 + i * 0.6) * 5;
                    target.save();
                    target.translate(Math.round(link.x) + 12 + i * 13, Math.round(link.y + lift) - 4);
                    target.scale(2, 2);
                    text(target, letter, 1, 1, '#000000', {bold: true});
                    text(target, letter, 0, 0, RAINBOW[(i + Math.floor(time / 6)) % 6], {bold: true});
                    target.restore();
                });
            }
            // Beads trail behind the arrow.
            if (kind === 'chain') for (let i = 16; i > 1; i -= 2) target.drawImage(beads[(i / 2) % 2], Math.round(tail[i].x) - 12, Math.round(tail[i].y) - 12);

            if (kind === 'cat') target.drawImage(art.rodent, x, y - 8);
            else if (kind === 'bomb') target.drawImage(art.bomb, x - 14, y - 16);
            else if (kind === 'eraser') target.drawImage(art.eraser, x - 6, y - 16);
            else if (kind === 'sparkles') target.drawImage(art.wand, x - 4, y - 4);
            else if (kind === 'rainbow') target.drawImage(art.star, x - 15, y - 15);
            else target.drawImage(arrow, x - 2, y);
        },
    };
}
