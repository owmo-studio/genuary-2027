import type {Random} from '@owmo/engine';
import {DATE_BUGS, HEADLINES, garbage} from './copy';
import {H, TASKBAR, W, makeIcon, type makeDesktop} from './desktop';
import {text} from './font';
import {makeCanvas, pixelIcon, stamps, type Ctx} from './shapes';
import type {Theme} from './themes';
import {BAR, makeBlueScreen, makeDialog, makeMenu, makePopup} from './windows';

/** Steps before midnight, at 60 steps per second. */
export const CALM = 150;
/** Steps from midnight to full chaos. */
const RAMP = 500;
/** The first error waits, so the wrong date has a moment to itself. */
const FIRST_ERROR = 130;
const CELL = 20;
const COLUMNS = W / CELL;
const ROWS = H / CELL;

/**
 * `rate` is how often a failure strikes per step at full strength.
 * `from` is how far into the ramp it starts: small faults come first, and the loud ones wait.
 */
const FAILURES = {
    slips: {rate: 0.16, from: 0.12},
    typos: {rate: 0.09, from: 0.13},
    icons: {rate: 0.05, from: 0.2},
    popups: {rate: 0.08, from: 0.3},
    menus: {rate: 0.03, from: 0.35},
    swarm: {rate: 0.05, from: 0.42},
    blocks: {rate: 0.4, from: 0.45},
    enlarged: {rate: 0.05, from: 0.5},
    garbage: {rate: 0.05, from: 0.5},
    binary: {rate: 0.07, from: 0.5},
    melt: {rate: 1.3, from: 0.55},
    smear: {rate: 0.1, from: 0.6},
    pipes: {rate: 0.03, from: 0.6},
    fatal: {rate: 0.012, from: 0.7},
    trails: {rate: 0.012, from: 0.7},
};
type Failure = keyof typeof FAILURES;
const NAMES = Object.keys(FAILURES) as Failure[];
/** These always happen. The rest are shuffled, and some sit out. */
const ALWAYS: Partial<Record<Failure, number>> = {slips: 1, typos: 1, popups: 0.8, swarm: 0.6, menus: 0.5, fatal: 0.6, trails: 0.5};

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
/** A section of the screen the graphics card is getting wrong. The shader draws these. */
export interface Fault {
    x: number;
    y: number;
    w: number;
    h: number;
    kind: number;
    seed: number;
    life: number;
}
export const FAULT_KINDS = 8;
export const MAX_FAULTS = 10;

export function makeCrash(theme: Theme, desktop: ReturnType<typeof makeDesktop>, random: Random) {
    const plan = random.fork('plan');
    const sim = random.fork('sim');
    const art = random.fork('art');
    const gpu = random.fork('gpu');

    const date = plan.pick(DATE_BUGS);
    // Two failures take over, some support them and the rest never happen, so each crash has its own character.
    const optional = plan.selection.shuffle(NAMES.filter(name => !(name in ALWAYS)));
    const strength = {...ALWAYS, ...Object.fromEntries(optional.map((name, i) => [name, i < 2 ? 1 : i < 5 ? 0.3 : 0]))} as Record<Failure, number>;
    /** The share of the desktop the crash is allowed to cover before the system repaints some of it. */
    const limit = plan.uniform(0.58, 0.66);
    /** Each machine's graphics card has a few favourite ways to fail. */
    const habits = gpu.selection.sample(Array.from({length: FAULT_KINDS}, (_, i) => i), 4);

    const wreck = makeCanvas(W, H);
    const {ctx} = wreck;
    const damage = new Uint8Array(COLUMNS * ROWS);
    let step = 0;
    /** While this runs down, the graphics card fails in quick succession. */
    let storm = 0;

    const dialogs = Array.from({length: 12}, () => makeDialog(theme, art, date));
    const first = makeDialog(theme, art, date, ['Date/Time', `The date is now ${date}.`]);
    const popups = Array.from({length: 7}, () => makePopup(theme, art));
    const menus = Array.from({length: 3}, () => makeMenu(theme, art));
    const fatal = makeBlueScreen(date);
    const labels = ['SMILE.EXE', 'NEW~1', 'COPY OF Y2K', '19100.TXT', 'HELP.ME', 'README!!', 'BEANS.DOC', 'Copy (99)', 'UNTITLED', '????.???'];
    const symbols = art.selection.sample(Object.keys(stamps), 9).map(name => {
        const colors = art.selection.sample(theme.accents, 3);
        const variant = art.integer(0, 9);
        return {icon: makeIcon(theme, name, art.pick(labels), colors, variant), bitmap: pixelIcon(name, 32, colors, variant)};
    });

    const runners: Runner[] = [];
    const pipes: Pipe[] = [];
    const rain: Column[] = [];
    const faults: Fault[] = [];

    const progress = () => Math.min(1, Math.max(0, (step - CALM) / RAMP));

    const mark = (x: number, y: number, w: number, h: number, value = 1) => {
        const x1 = Math.min(COLUMNS, Math.ceil((x + w) / CELL - 0.4));
        const y1 = Math.min(ROWS, Math.ceil((y + h) / CELL - 0.4));
        for (let j = Math.max(0, Math.floor(y / CELL + 0.4)); j < y1; j++) for (let i = Math.max(0, Math.floor(x / CELL + 0.4)); i < x1; i++) damage[j * COLUMNS + i] = value;
    };
    const stamp = (sprite: HTMLCanvasElement, x: number, y: number) => {
        ctx.drawImage(sprite, Math.round(x), Math.round(y));
        mark(x, y, sprite.width, sprite.height);
    };
    const anywhere = (sprite: HTMLCanvasElement): [number, number] => [sim.uniform(-20, W - sprite.width + 20), sim.uniform(-6, H - sprite.height)];

    function swarm(x: number, y: number, sprite = sim.pick(dialogs)) {
        const [dx, dy] = [sim.pick([-1, 1]) * sim.integer(12, 20), sim.integer(14, 20)];
        const count = sim.integer(2, 6);
        runners.push({sprite, at: t => [x + Math.floor(t / 4) * dx, y + Math.floor(t / 4) * dy], t: 0, life: count * 4});
    }

    const strike: Record<Failure, () => void> = {
        /** A few pixels copied to the wrong address. */
        slips() {
            const [w, h] = [sim.integer(1, 6) * 8, sim.integer(1, 10)];
            const [x, y] = [sim.integer(0, W - w), sim.integer(0, H - h)];
            ctx.drawImage(wreck.canvas, x, y, w, h, x + sim.integer(-3, 3) * 8, y + sim.integer(-1, 1) * 4, w, h);
        },
        /** Text on the interface goes bad: a title bar, an icon label or the clock. */
        typos() {
            const target = sim.pick([...desktop.windows, null, null]);
            const length = sim.integer(3, 5 + Math.round(progress() * 16));
            const [x, y] = target ? [target.x + 5 + sim.integer(0, 5) * 8, target.y + 4] : sim.chance(0.4) ? [W - 140 + sim.integer(0, 6) * 8, H - TASKBAR + 8] : [10 + sim.integer(0, 2) * 8, 46 + sim.integer(0, 5) * 66];
            ctx.fillStyle = target || y < H - TASKBAR ? theme.title[0] : theme.face;
            const value = garbage(sim, length);
            ctx.fillRect(x, y, length * 6, 11);
            text(ctx, value, x + 1, y + 2, target || y < H - TASKBAR ? '#ffffff' : '#000000', {max: length * 6 + 12});
        },
        /** Icons copy themselves along the desktop grid. */
        icons() {
            const {icon} = sim.pick(symbols);
            const [column, row] = [sim.integer(1, 9), sim.integer(0, 6)];
            const [dx, dy] = sim.pick([[1, 0], [0, 1], [1, 0], [1, 1]]);
            for (let i = 0; i < sim.integer(1, 2 + Math.round(progress() * 6)); i++) stamp(icon, 4 + (column + dx * i) * 66, 10 + (row + dy * i) * 66);
        },
        popups() {
            const sprite = sim.pick(popups);
            stamp(sprite, ...anywhere(sprite));
        },
        menus() {
            const sprite = sim.pick(menus);
            if (sim.chance(0.4)) stamp(sprite, 2, H - TASKBAR - sprite.height + 2);
            else stamp(sprite, ...anywhere(sprite));
        },
        swarm() {
            swarm(sim.uniform(-10, W - 150), sim.uniform(0, H - 160));
        },
        /** An icon read back at the wrong size, sometimes in slices. */
        enlarged() {
            const {bitmap} = sim.pick(symbols);
            const scale = sim.pick([2, 3, 4, 6]);
            const size = 32 * scale;
            const [x, y] = [sim.integer(-2, 36) * 16, sim.integer(-1, 24) * 16];
            const sliced = sim.chance(0.6);
            for (let j = 0; j < 8; j++) {
                const slip = sliced ? sim.integer(-2, 2) * 8 : 0;
                ctx.drawImage(bitmap, 0, j * 4, 32, 4, x + slip, y + j * 4 * scale, size, 4 * scale);
            }
            mark(x, y, size, size);
        },
        melt() {
            const w = sim.integer(2, 14);
            const x = sim.integer(0, W - w);
            const y = sim.integer(0, H - 80);
            const h = sim.integer(40, H - y);
            const drop = sim.integer(2, 14);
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
            if (pipes.length < 3) pipes.push({x: sim.integer(1, 31) * 20, y: sim.integer(1, 22) * 20, dir: sim.integer(0, 3), left: sim.integer(30, 90), color: sim.pick(theme.accents)});
        },
        binary() {
            if (rain.length < 22) rain.push({x: sim.integer(0, 79) * 8, y: sim.integer(-10, 20) * 9, speed: sim.integer(1, 3), ink: sim.pick(['#33ff33', '#ffffff', theme.accents[1]]), scale: sim.pick([1, 1, 1, 2])});
        },
        smear() {
            const [x, y, h] = [sim.integer(0, W - 40), sim.integer(0, H), sim.integer(2, 18)];
            const w = sim.integer(60, 360);
            ctx.drawImage(wreck.canvas, x, y, 1, h, x, y, w, h);
            mark(x, y, w, h);
        },
        garbage() {
            const [columns, rows] = [sim.integer(6, 34), sim.integer(2, 9)];
            const [x, y] = [sim.integer(-4, 70) * 8, sim.integer(0, 46) * 10];
            const headline = sim.pick(HEADLINES);
            for (let j = 0; j < rows; j++) {
                ctx.fillStyle = sim.pick(['#000000', '#000000', '#0000cc', theme.accents[1]]);
                ctx.fillRect(x, y + j * 10, columns * 8, 10);
                text(ctx, sim.chance(0.25) ? headline : garbage(sim, columns), x + 2, y + 1 + j * 10, sim.pick(['#ffffff', '#33ff33', '#ffff00']), {max: columns * 8});
            }
            mark(x, y, columns * 8, rows * 10);
        },
        /** Part of the blue screen arrives, but never all of it. */
        fatal() {
            const top = sim.integer(0, 5) * 8;
            const height = Math.min(fatal.height - top, sim.integer(5, 14) * 8);
            const [x, y] = [sim.integer(0, 14) * 16, sim.integer(0, 44) * 8];
            ctx.drawImage(fatal, 0, top, fatal.width, height, x, y, fatal.width, height);
            mark(x, y, fatal.width, height);
        },
        trails() {
            if (runners.filter(runner => runner.life > 24).length) return;
            const sprite = sim.pick(dialogs);
            const [x, y, speed, wave] = [sim.uniform(40, W - 240), sim.uniform(20, H - 160), sim.pick([-1, 1]) * sim.uniform(4, 7), sim.uniform(0.06, 0.1)];
            runners.push({sprite, at: t => [x + speed * t, y + Math.sin(t * wave) * 60], t: 0, life: sim.integer(25, 48)});
        },
    };

    function advanceRunners() {
        for (let i = runners.length - 1; i >= 0; i--) {
            const runner = runners[i];
            stamp(runner.sprite, ...runner.at(runner.t++));
            if (runner.t > runner.life) runners.splice(i, 1);
        }
    }

    function advancePipes() {
        if (step % 3) return;
        for (let i = pipes.length - 1; i >= 0; i--) {
            const pipe = pipes[i];
            const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][pipe.dir];
            const [x, y] = [pipe.x + dx * 20, pipe.y + dy * 20];
            // Bands from dark to light make a round tube without any soft edges.
            for (const [tone, from, size] of [['#000000', -6, 12], [pipe.color, -5, 10], ['#ffffff', -3, 2], ['#000000', 3, 1]] as [string, number, number][]) {
                ctx.fillStyle = tone;
                if (dx) ctx.fillRect(Math.min(x, pipe.x), y + from, 20, size);
                else ctx.fillRect(x + from, Math.min(y, pipe.y), size, 20);
            }
            mark(Math.min(x, pipe.x) - 7, Math.min(y, pipe.y) - 7, 20 + 14 * Math.abs(dx), 20 + 14 * Math.abs(dy));
            Object.assign(pipe, {x, y});
            const isBlocked = x < 0 || x > W || y < 0 || y > H;
            if (isBlocked || sim.chance(0.3)) {
                pipe.dir = isBlocked ? (pipe.dir + 2) % 4 : (pipe.dir + sim.pick([1, 3])) % 4;
                for (const [tone, r] of [['#000000', 9], [pipe.color, 8]] as [string, number][]) {
                    ctx.fillStyle = tone;
                    for (let row = -r; row < r; row++) {
                        const half = Math.round(Math.sqrt(r * r - (row + 0.5) ** 2));
                        ctx.fillRect(x - half, y + row, half * 2, 1);
                    }
                }
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(x - 4, y - 5, 3, 3);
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

    /** The graphics card fails in bursts, with quiet gaps between them. Sections grow as it gets worse. */
    function advanceFaults() {
        for (let i = faults.length - 1; i >= 0; i--) if (--faults[i].life < 0) faults.splice(i, 1);
        const level = progress();
        if (level < 0.12) return;
        storm--;
        if (storm < -50 && gpu.chance(0.004 + level * 0.016)) storm = gpu.integer(12, Math.round(30 + level * 80));
        const chance = storm > 0 ? 0.05 + level * 0.16 : 0.003 + level * 0.012;
        if (faults.length >= MAX_FAULTS || !gpu.chance(chance)) return;
        const reach = 0.12 + level * 0.88;
        const w = Math.ceil((gpu.distribution.power(16, 400, 1.6) * reach) / 16) * 16;
        const h = Math.ceil((gpu.distribution.power(8, 220, 1.8) * reach) / 8) * 8;
        faults.push({
            x: Math.floor(gpu.uniform(-w * 0.2, W - w * 0.8) / 16) * 16,
            y: Math.floor(gpu.uniform(-h * 0.2, H - h * 0.8) / 8) * 8,
            w,
            h,
            kind: gpu.pick(habits),
            seed: gpu.uniform(100),
            life: gpu.integer(8, Math.round(22 + level * 50)),
        });
    }

    /** Repaints part of the intact desktop whenever the crash covers too much of it. */
    function repaint() {
        const covered = damage.reduce((sum, cell) => sum + cell, 0) / damage.length;
        if (covered < limit) return;
        const target = sim.chance(0.6)
            ? sim.pick(desktop.landmarks)
            : {x: sim.integer(0, 24) * CELL, y: sim.integer(0, 18) * CELL, w: sim.integer(5, 12) * CELL, h: sim.integer(4, 9) * CELL};
        ctx.drawImage(desktop.canvas, target.x, target.y, target.w, target.h, target.x, target.y, target.w, target.h);
        mark(target.x, target.y, target.w, target.h, 0);
    }

    const pad = (n: number) => String(n).padStart(2, '0');

    return {
        faults,
        get step() {
            return step;
        },
        /** How far the crash has got, from 0 to 1. */
        get level() {
            return progress();
        },
        advance() {
            step++;
            const since = step - CALM;
            if (since < 0) {
                desktop.setClock(`11:59:${pad(59 + Math.floor(since / 60))} PM 12/31/99`);
                ctx.drawImage(desktop.canvas, 0, 0);
                return;
            }
            if (since === 0) {
                desktop.setClock(`12:00 AM ${date}`);
                ctx.drawImage(desktop.canvas, 0, 0);
            }
            if (since === FIRST_ERROR) stamp(first, (W - first.width) * plan.uniform(0.35, 0.65), (H - first.height) * plan.uniform(0.35, 0.6));

            const level = progress();
            // The last stretch of the ramp is the worst of it. Afterwards it settles into a churn that never stops.
            const force = since > RAMP + 100 ? 0.4 : level > 0.75 ? 2.2 : 1;
            for (const name of NAMES) {
                const {rate, from} = FAILURES[name];
                if (level < from) continue;
                const eased = from ? ((level - from) / (1 - from)) ** 1.3 * 0.92 + 0.08 : level;
                let chance = rate * strength[name] * eased * force;
                while (chance > 0 && sim.chance(Math.min(1, chance))) {
                    strike[name]();
                    chance--;
                }
            }
            advancePipes();
            advanceRain();
            advanceRunners();
            advanceFaults();
            repaint();
        },
        /** Starts more trouble at a point on the screen. */
        poke(x: number, y: number) {
            if (step < CALM) return;
            if (sim.chance(0.5)) swarm(x - 70, y - 40);
            else {
                const sprite = sim.pick([...popups, ...menus]);
                stamp(sprite, x - sprite.width / 2, y - 20);
            }
            storm = Math.max(storm, 20);
        },
        /** Drags a window across the screen, leaving its trail behind. */
        drag(x: number, y: number) {
            if (step >= CALM) stamp(dialogs[0], x - dialogs[0].width / 2, y - BAR / 2);
        },
        draw(target: Ctx) {
            target.drawImage(wreck.canvas, 0, 0);
        },
    };
}
