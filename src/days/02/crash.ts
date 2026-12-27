import type {Random} from '@owmo/engine';
import {BURSTS, DATE_BUGS, WORDS, garbage} from './copy';
import {H, W, type makeDesktop} from './desktop';
import {text} from './font';
import {burst, icons, makeCanvas, memphis, stamps, wordArt, type Ctx} from './shapes';
import type {Theme} from './themes';
import {makeDialog, makeHeadline} from './windows';

/** Steps of calm before midnight, at 60 steps per second. */
export const CALM = 110;
const CELL = 20;
const COLUMNS = W / CELL;
const ROWS = H / CELL;

const FAILURES = ['trails', 'swarm', 'confetti', 'melt', 'blocks', 'pipes', 'binary', 'smear', 'garbage', 'bars', 'words'] as const;
export type Failure = (typeof FAILURES)[number];

/** How often each failure strikes per step when it's at full strength. */
const RATES: Record<Failure, number> = {trails: 0.07, swarm: 0.05, confetti: 0.35, melt: 1.6, blocks: 0.5, pipes: 0.035, binary: 0.07, smear: 0.16, garbage: 0.06, bars: 0.2, words: 0.06};

interface Runner {
    sprite: HTMLCanvasElement;
    at: (t: number) => [number, number];
    t: number;
    life: number;
}
interface Pipe {
    x: number;
    y: number;
    dir: number;
    left: number;
    color: string;
}
interface Column {
    x: number;
    y: number;
    speed: number;
    ink: string;
    scale: number;
}
interface Escapee {
    draw: (ctx: Ctx) => void;
    from: [number, number];
    to: [number, number];
    t: number;
    flight: number;
    size: number;
    angle: number;
    spin: number;
    /** Flies past the viewer instead of settling around the monitor. */
    passing: boolean;
}

/** The area around the glass, in screen pixels from its centre. */
export interface Room {
    x: number;
    y: number;
    w: number;
    h: number;
}

export function makeCrash(theme: Theme, desktop: ReturnType<typeof makeDesktop>, random: Random) {
    const plan = random.fork('plan');
    const sim = random.fork('sim');
    const art = random.fork('art');

    const date = plan.pick(DATE_BUGS);
    // Two failures take over, some support them and the rest never happen, so each crash has its own character.
    const order = plan.selection.shuffle([...FAILURES]);
    const strength = Object.fromEntries(order.map((name, i) => [name, i < 2 ? 1 : i < 7 ? 0.25 : 0])) as Record<Failure, number>;
    /** The share of the desktop the crash is allowed to cover before the system repaints some of it. */
    const limit = plan.uniform(0.6, 0.68);

    const wreck = makeCanvas(W, H);
    const {ctx} = wreck;
    const damage = new Uint8Array(COLUMNS * ROWS);
    let step = 0;
    let room: Room = {x: -500, y: -300, w: 1000, h: 600};

    const dialogs = Array.from({length: 9}, () => makeDialog(theme, art, date));
    const first = makeDialog(theme, art, date, ['Date/Time', `The date is now ${date}.`]);
    const headlines = Array.from({length: 4}, () => makeHeadline(art));
    const words = art.selection.sample(WORDS, 6).map(word => wordArt(art, word, art.pick([4, 5, 6, 8]), theme.accents));
    const bursts = art.selection.sample(BURSTS, 4).map(label => burst(art, label, art.uniform(28, 46), theme.accents));
    const colors = () => sim.selection.sample(theme.accents, 3);

    const origin: [number, number] = [W * plan.uniform(0.38, 0.62), H * plan.uniform(0.38, 0.58)];
    const runners: Runner[] = [];
    const pipes: Pipe[] = [];
    const rain: Column[] = [];
    const escapees: Escapee[] = [];

    const mark = (x: number, y: number, w: number, h: number, value = 1) => {
        const x1 = Math.min(COLUMNS, Math.ceil((x + w) / CELL - 0.4));
        const y1 = Math.min(ROWS, Math.ceil((y + h) / CELL - 0.4));
        for (let j = Math.max(0, Math.floor(y / CELL + 0.4)); j < y1; j++) for (let i = Math.max(0, Math.floor(x / CELL + 0.4)); i < x1; i++) damage[j * COLUMNS + i] = value;
    };
    const stamp = (sprite: HTMLCanvasElement, x: number, y: number) => {
        ctx.drawImage(sprite, Math.round(x), Math.round(y));
        mark(x, y, sprite.width, sprite.height);
    };

    function addRunner(x = sim.uniform(W), y = sim.uniform(H)) {
        const sprite = sim.pick(dialogs);
        const [rx, ry, phase, turn] = [sim.uniform(90, 260), sim.uniform(60, 170), sim.uniform(6), sim.pick([-1, 1])];
        const [vx, vy, wave] = [sim.pick([-1, 1]) * sim.uniform(3, 6), sim.uniform(-1.5, 1.5), sim.uniform(0.04, 0.09)];
        const fold = (n: number, size: number) => size - Math.abs((((n % (2 * size)) + 2 * size) % (2 * size)) - size);
        const paths: Runner['at'][] = [
            t => [x + Math.sin(t * 0.045 * turn + phase) * rx - Math.sin(phase) * rx, y + Math.sin(t * 0.07 + phase) * ry - Math.sin(phase) * ry],
            t => [x + vx * t, y + Math.sin(t * wave) * 90 + vy * t],
            t => [x + Math.cos(t * 0.09 * turn + phase) * t * 1.7, y + Math.sin(t * 0.09 * turn + phase) * t * 1.2],
            t => [fold(x + vx * t, W), fold(y + Math.abs(vx) * 0.8 * t, H)],
        ];
        runners.push({sprite, at: sim.pick(paths), t: 0, life: sim.integer(50, 130)});
    }

    function swarm(x = sim.uniform(-40, W - 120), y = sim.uniform(-20, H - 100)) {
        const sprite = sim.pick(dialogs);
        const [dx, dy] = [sim.pick([-1, 1]) * sim.integer(8, 18), sim.integer(8, 18)];
        const count = sim.integer(3, 9);
        runners.push({sprite, at: t => [x + sprite.width / 2 + Math.floor(t / 2) * dx, y + sprite.height / 2 + Math.floor(t / 2) * dy], t: 0, life: count * 2});
    }

    function drawShape(target: Ctx, name: string, x: number, y: number, r: number, angle: number, palette: string[], variant: number) {
        target.save();
        target.translate(x, y);
        target.rotate(angle);
        stamps[name](target, r, palette, variant);
        target.restore();
    }

    const strike: Record<Failure, () => void> = {
        trails: () => {
            if (runners.length < 7) addRunner();
        },
        swarm: () => swarm(),
        confetti() {
            const [x, y, r] = [sim.uniform(W), sim.uniform(H), sim.distribution.power(8, 52, 2)];
            drawShape(ctx, sim.pick(Object.keys(stamps)), x, y, r, sim.uniform(-0.6, 0.6), colors(), sim.integer(0, 9));
            mark(x - r, y - r, r * 2, r * 2);
        },
        melt() {
            const w = sim.integer(2, 14);
            const x = sim.integer(0, W - w);
            const y = sim.integer(0, H - 80);
            const h = sim.integer(40, H - y);
            const drop = sim.integer(2, 16);
            ctx.drawImage(wreck.canvas, x, y, w, h - drop, x, y + drop, w, h - drop);
            if (w > 9) mark(x, y, w, h);
        },
        blocks() {
            const [w, h] = [sim.integer(1, 7) * 16, sim.integer(1, 4) * 8];
            const [x, y] = [sim.integer(0, W - w), sim.integer(0, H - h)];
            const [dx, dy] = [sim.integer(-4, 4) * 16, sim.integer(-4, 4) * 8];
            for (let i = 1; i <= sim.integer(1, 5); i++) {
                ctx.drawImage(wreck.canvas, x, y, w, h, x + dx * i, y + dy * i, w, h);
                mark(x + dx * i, y + dy * i, w, h);
            }
        },
        pipes() {
            if (pipes.length < 5) pipes.push({x: sim.integer(1, 31) * 20, y: sim.integer(1, 22) * 20, dir: sim.integer(0, 3), left: sim.integer(50, 160), color: sim.pick(theme.accents)});
        },
        binary() {
            if (rain.length < 26) rain.push({x: sim.integer(0, 79) * 8, y: sim.integer(-10, 20) * 9, speed: sim.integer(1, 3), ink: sim.pick(['#33ff33', '#ffffff', theme.accents[1]]), scale: sim.pick([1, 1, 1, 2])});
        },
        smear() {
            const [x, y, h] = [sim.integer(0, W - 40), sim.integer(0, H), sim.integer(2, 26)];
            const w = sim.integer(60, 420);
            ctx.drawImage(wreck.canvas, x, y, 1, h, x, y, sim.pick([-1, 1]) === 1 ? w : 40, h);
            mark(x, y, w, h);
        },
        garbage() {
            const [columns, rows] = [sim.integer(6, 30), sim.integer(2, 9)];
            const [x, y] = [sim.integer(-4, 70) * 8, sim.integer(0, 48) * 10];
            const blue = sim.chance(0.5);
            for (let j = 0; j < rows; j++) {
                ctx.fillStyle = blue ? '#0000cc' : sim.pick(['#000000', '#000000', ...theme.accents]);
                ctx.fillRect(x, y + j * 10, columns * 8, 10);
                text(ctx, garbage(sim, columns), x + 2, y + 1 + j * 10, blue ? '#ffffff' : sim.pick(['#ffffff', '#33ff33', '#ffff00']));
            }
            mark(x, y, columns * 8, rows * 10);
        },
        bars() {
            const [x, y, w, h] = [sim.uniform(-60, W), sim.uniform(H), sim.uniform(50, 260), sim.integer(4, 20)];
            const gradient = ctx.createLinearGradient(x, 0, x + w, 0);
            const [a, b] = colors();
            gradient.addColorStop(0, a);
            gradient.addColorStop(1, b);
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + w, y);
            ctx.lineTo(x + w + h, y + h);
            ctx.lineTo(x + h, y + h);
            ctx.fill();
            mark(x, y, w, h);
        },
        words() {
            const sprite = sim.pick([...words, ...bursts, ...headlines]);
            stamp(sprite, sim.uniform(-40, W - sprite.width + 40), sim.uniform(-10, H - sprite.height));
        },
    };

    /** Finds an open spot around the edge of the glass, away from what has already landed there. */
    function landing(): [number, number] {
        let best: [number, number] = [0, 0];
        let most = -Infinity;
        for (let i = 0; i < 24; i++) {
            const spot: [number, number] = [room.x + sim.uniform(room.w), room.y + sim.uniform(room.h)];
            // The middle of the glass stays open, so the desktop shows through.
            const edge = Math.max(Math.abs(spot[0]) / (W / 2), Math.abs(spot[1]) / (H / 2));
            const gap = Math.min(...escapees.filter(e => !e.passing).map(e => Math.hypot(e.to[0] - spot[0], e.to[1] - spot[1])), 400);
            const score = gap - (edge < 0.8 ? 500 : 0) - Math.max(0, edge - 1.3) * 90;
            if (score > most) [best, most] = [spot, score];
        }
        return best;
    }

    function escape(from: [number, number], passing: boolean) {
        const kind = sim.uniform();
        const palette = colors();
        const variant = sim.integer(0, 9);
        const angle = sim.uniform(-0.5, 0.5);
        let draw: Escapee['draw'];
        let to = landing();
        let size = sim.distribution.power(20, 58, 1.5);
        let spin = sim.uniform(-0.25, 0.25);
        if (kind < 0.76) {
            const shape = kind < 0.4 ? sim.pick(Object.values(memphis)) : sim.pick(Object.values(icons));
            const r = size;
            // Symbols set their line widths from their radius, so they draw at full size and scale from there.
            draw = target => {
                target.scale(1 / r, 1 / r);
                shape(target, r, palette, variant);
            };
        } else {
            const sprite = kind < 0.84 ? sim.pick(words) : kind < 0.91 ? sim.pick(bursts) : kind < 0.95 ? sim.pick(headlines) : sim.pick(dialogs);
            size = 1;
            spin *= 0.3;
            draw = target => target.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
            // Lettering stays mostly in view, so it can be read.
            const [mx, my] = [Math.min(room.w, sprite.width * 0.9) / 2, sprite.height / 2];
            to = [Math.min(room.x + room.w - mx, Math.max(room.x + mx, to[0])), Math.min(room.y + room.h - my, Math.max(room.y + my, to[1]))];
        }
        if (passing) {
            const a = sim.uniform(Math.PI * 2);
            to = [Math.cos(a) * room.w * 0.9, Math.sin(a) * room.h * 0.9];
        }
        escapees.push({draw, from, to, t: 0, flight: passing ? sim.integer(35, 60) : sim.integer(28, 62), size, angle, spin, passing});
    }

    const capacity = () => Math.min(30, Math.max(14, Math.round((room.w * room.h) / 26000)));

    function erupt(x: number, y: number, count: number) {
        for (let i = 0; i < count; i++) escape([x, y], sim.chance(0.55));
    }

    /** Where an escapee is now: its position from the centre of the glass, and its scale. */
    function locate(item: Escapee) {
        const n = Math.min(1, item.t / item.flight);
        const eased = item.passing ? n ** 1.7 : 1 - (1 - n) ** 3;
        const start = [item.from[0] - W / 2, item.from[1] - H / 2];
        // Settled pieces bob in coarse steps, like an old animated GIF.
        const bob = n < 1 ? 0 : Math.sin(Math.floor(item.t / 6) * 0.35 + item.angle * 9) * 3;
        return {
            x: start[0] + (item.to[0] - start[0]) * eased,
            y: start[1] + (item.to[1] - start[1]) * eased + bob,
            scale: item.passing ? 0.1 + eased * 3 : 0.12 + eased * 0.88,
            angle: item.angle + (n < 1 ? (1 - n) * item.spin * 16 : Math.sin(Math.floor(item.t / 6) * 0.2) * item.spin * 0.4),
        };
    }

    const drawEscapee = (target: Ctx, item: Escapee, dx: number, dy: number) => {
        const {x, y, scale, angle} = locate(item);
        target.save();
        target.translate(Math.round(x + dx), Math.round(y + dy));
        target.rotate(angle);
        target.scale(scale * item.size, scale * item.size);
        item.draw(target);
        target.restore();
    };
    /** Small pieces are still behind the glass. Larger ones are in the room. */
    const isOut = (item: Escapee) => {
        const {x, y, scale} = locate(item);
        return scale > 0.55 || Math.abs(x) > W / 2 - 24 || Math.abs(y) > H / 2 - 24;
    };

    function advanceRunners() {
        for (let i = runners.length - 1; i >= 0; i--) {
            const runner = runners[i];
            const [x, y] = runner.at(runner.t++);
            stamp(runner.sprite, x - runner.sprite.width / 2, y - runner.sprite.height / 2);
            if (runner.t > runner.life) runners.splice(i, 1);
        }
    }

    function advancePipes() {
        if (step % 2) return;
        for (let i = pipes.length - 1; i >= 0; i--) {
            const pipe = pipes[i];
            const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][pipe.dir];
            const [x, y] = [pipe.x + dx * 20, pipe.y + dy * 20];
            // Nested strokes from dark to light make a round tube.
            const tones: [string, number, number][] = [['#000000', 14, 0], [pipe.color, 12, 0], ['rgba(0,0,0,.35)', 4, 4], ['rgba(255,255,255,.8)', 2, -3]];
            for (const [tone, width, shift] of tones) {
                ctx.strokeStyle = tone;
                ctx.lineWidth = width;
                ctx.beginPath();
                ctx.moveTo(pipe.x + (dy ? shift : 0), pipe.y + (dx ? shift : 0));
                ctx.lineTo(x + (dy ? shift : 0), y + (dx ? shift : 0));
                ctx.stroke();
            }
            mark(Math.min(x, pipe.x) - 7, Math.min(y, pipe.y) - 7, 20 + 14 * Math.abs(dx), 20 + 14 * Math.abs(dy));
            Object.assign(pipe, {x, y});
            const blocked = x < 0 || x > W || y < 0 || y > H;
            if (blocked || sim.chance(0.3)) {
                pipe.dir = blocked ? (pipe.dir + 2) % 4 : (pipe.dir + sim.pick([1, 3])) % 4;
                for (const [tone, r, shift] of [['#000000', 11, 0], [pipe.color, 10, 0], ['rgba(255,255,255,.8)', 3, -4]] as [string, number, number][]) {
                    ctx.fillStyle = tone;
                    ctx.beginPath();
                    ctx.arc(x + shift, y + shift, r, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            if (--pipe.left < 0) pipes.splice(i, 1);
        }
    }

    function advanceRain() {
        for (let i = rain.length - 1; i >= 0; i--) {
            const drop = rain[i];
            if (step % (4 - drop.speed)) continue;
            const size = 9 * drop.scale;
            ctx.fillStyle = '#000000';
            ctx.fillRect(drop.x, drop.y, 8 * drop.scale, size);
            ctx.save();
            ctx.translate(drop.x + drop.scale, drop.y + drop.scale);
            ctx.scale(drop.scale, drop.scale);
            text(ctx, sim.pick(['0', '1', '0', '1', '9']), 0, 0, drop.ink);
            ctx.restore();
            mark(drop.x, drop.y, 8 * drop.scale, size);
            drop.y += size;
            if (drop.y > H) rain.splice(i, 1);
        }
    }

    /** Repaints part of the intact desktop whenever the crash covers too much of it. */
    function repaint() {
        const covered = damage.reduce((sum, cell) => sum + cell, 0) / damage.length;
        if (covered < limit) return;
        const target = sim.chance(0.75)
            ? sim.pick(desktop.landmarks)
            : {x: sim.integer(0, 24) * CELL, y: sim.integer(0, 18) * CELL, w: sim.integer(4, 10) * CELL, h: sim.integer(3, 7) * CELL};
        ctx.drawImage(desktop.canvas, target.x, target.y, target.w, target.h, target.x, target.y, target.w, target.h);
        mark(target.x, target.y, target.w, target.h, 0);
    }

    const pad = (n: number) => String(n).padStart(2, '0');

    return {
        date,
        origin,
        strength,
        canvas: wreck.canvas,
        get step() {
            return step;
        },
        /** How far the crash has got, from 0 to 1. */
        get level() {
            return Math.min(1, Math.max(0, (step - CALM) / 80));
        },
        setRoom(next: Room) {
            room = next;
            for (const item of escapees) {
                const outside = item.to[0] < room.x || item.to[1] < room.y || item.to[0] > room.x + room.w || item.to[1] > room.y + room.h;
                if (outside && !item.passing) item.to = landing();
            }
        },
        advance() {
            step++;
            const since = step - CALM;
            if (since < 0) {
                desktop.setClock(`11:59:${pad(59 + Math.floor(since / 60))} PM 12/31/99`);
                ctx.drawImage(desktop.canvas, 0, 0);
            }
            if (since === 0) {
                desktop.setClock(`12:00 AM ${date}`);
                ctx.drawImage(desktop.canvas, 0, 0);
                stamp(first, origin[0] - first.width / 2, origin[1] - first.height / 2);
            }
            if (since > 16) {
                // A hard burst for the first two seconds, then a slow churn that never quite stops.
                const force = since < 130 ? 2.6 : 0.42;
                for (const name of FAILURES) {
                    let chance = RATES[name] * strength[name] * force;
                    while (chance > 0 && sim.chance(Math.min(1, chance))) {
                        strike[name]();
                        chance--;
                    }
                }
                if (since === 17) {
                    erupt(...origin, 12);
                    if (strength.trails) for (let i = 0; i < 2 + strength.trails * 3; i++) addRunner(...origin);
                }
                if (since < 100 && since % 3 === 0) erupt(...origin, 1);
                const settled = escapees.filter(item => !item.passing).length;
                if (settled < capacity() && since % 5 === 0) escape(origin, false);
                if (sim.chance(0.012)) escape([sim.uniform(W), sim.uniform(H)], true);
                advancePipes();
                advanceRain();
                repaint();
            }
            advanceRunners();
            for (let i = escapees.length - 1; i >= 0; i--) {
                const item = escapees[i];
                item.t++;
                // Pieces leave copies of themselves behind while they're still inside the screen.
                if (since > 0 && item.t % 3 === 0 && item.t < item.flight && !isOut(item)) drawEscapee(ctx, item, W / 2, H / 2);
                if (item.passing && item.t >= item.flight) escapees.splice(i, 1);
            }
        },
        /** Starts more trouble at a point on the screen. */
        poke(x: number, y: number) {
            if (step < CALM) step = CALM - 1;
            swarm(x - 70, y - 40);
            if (step >= CALM) erupt(x, y, 6);
            const settled = escapees.filter(item => !item.passing);
            if (settled.length > capacity() + 10) escapees.splice(escapees.indexOf(settled[0]), 1);
        },
        /** Drags a window across the screen, leaving its trail behind. */
        drag(x: number, y: number) {
            if (step >= CALM) stamp(dialogs[0], x - dialogs[0].width / 2, y - 10);
        },
        drawInside(target: Ctx) {
            target.drawImage(wreck.canvas, 0, 0);
            for (const item of escapees) if (!isOut(item)) drawEscapee(target, item, W / 2, H / 2);
        },
        drawOutside(target: Ctx) {
            // Larger pieces are closer, so passing ones go on top.
            for (const passing of [false, true]) for (const item of escapees) if (item.passing === passing && isOut(item)) drawEscapee(target, item, -room.x, -room.y);
        },
    };
}
