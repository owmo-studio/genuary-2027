import type {Random} from '@owmo/engine';
import {DATE_BUGS, EVIL_LABELS, HEADLINES, garbage} from './copy';
import {H, TASKBAR, W, makeIcon, type Rect} from './desktop';
import {text} from './font';
import {makeCanvas, pixelIcon, stamps, type Ctx} from './shapes';
import {SAVERS, makeSaver, type Saver} from './savers';
import type {makeShell} from './shell';
import type {Theme} from './themes';
import {makeBlueScreen, makeDialog, makeEvilDialog, makeHelper, makeMenu, makePopup} from './windows';

/** Steps before midnight, at 60 steps per second. */
export const CALM = 150;
/** After midnight only the date is wrong for a moment. Then the glitches start. */
const ONSET = 60;
/** Steps from the first glitch to full chaos. */
const RAMP = 330;
/** The first error waits, so the wrong date has a moment to itself. */
const FIRST_ERROR = 115;
/** Steps from midnight until the crash stops adding to itself. */
const SETTLED = ONSET + RAMP + 100;
const CELL = 20;
const COLUMNS = W / CELL;
const ROWS = H / CELL;

/**
 * `rate` is how often a failure strikes per step at full strength.
 * `from` is how far into the ramp it starts: small faults come first, and the loud ones wait.
 */
const FAILURES = {
    slips: {rate: 0.3, from: 0},
    typos: {rate: 0.11, from: 0},
    icons: {rate: 0.05, from: 0.14},
    popups: {rate: 0.08, from: 0.24},
    menus: {rate: 0.03, from: 0.35},
    swarm: {rate: 0.05, from: 0.42},
    blocks: {rate: 0.4, from: 0.3},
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
/** A patch of the wrecked desktop that repeats a small animation. */
interface Loop {
    kind: 'across' | 'down' | 'flicker' | 'colors' | 'binary' | 'face';
    x: number;
    y: number;
    w: number;
    h: number;
    /** Steps per frame, and the number of frames before it repeats. */
    pace: number;
    frames: number;
    start: number;
}
export const FAULT_KINDS = 8;
export const MAX_FAULTS = 10;

export function makeCrash(theme: Theme, desktop: ReturnType<typeof makeShell>, random: Random) {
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
    // Every so often, the bug introduces itself.
    const evil = [...Array.from({length: 4}, () => makeEvilDialog(theme, art, date)), makeHelper(art)];
    const face = pixelIcon('icon-evil', 32, theme.accents);
    const first = makeDialog(theme, art, date, ['Date/Time', `The date is now ${date}.`]);
    const popups = Array.from({length: 7}, () => makePopup(theme, art));
    /** The sprites with a title bar, and whether each is a dialog whose buttons close it. */
    const windows = new Map([...[...dialogs, ...evil.slice(0, 4), first].map(sprite => [sprite, true] as const), ...popups.map(sprite => [sprite, false] as const)]);
    const menus = Array.from({length: 3}, () => makeMenu(theme, art));
    const fatal = makeBlueScreen(date);
    const labels = ['SMILE.EXE', 'NEW~1', 'COPY OF Y2K', '19100.TXT', 'HELP.ME', 'README!!', 'BEANS.DOC', 'Copy (99)', 'UNTITLED', '????.???'];
    const symbols = art.selection.sample(Object.keys(stamps), 9).map(name => {
        const colors = art.selection.sample(theme.accents, 3);
        const variant = art.integer(0, 9);
        return {icon: makeIcon(theme, name, art.pick(labels), colors, variant), bitmap: pixelIcon(name, 32, colors, variant)};
    });
    symbols.push({icon: makeIcon(theme, 'icon-evil', 'HI! :)'), bitmap: face});

    // Screen savers open one at a time during the ramp and keep running. One of them is usually your new friend.
    const show = random.fork('savers');
    const others = show.selection.sample(SAVERS.filter(kind => kind !== 'friend'), 2);
    const savers: {saver: Saver; x: number; y: number; from: number; isOpen: boolean; isClosed: boolean}[] = [];
    for (const [i, kind] of show.selection.shuffle(show.chance(0.75) ? [...others, 'friend' as const] : others).entries()) {
        const saver = makeSaver(kind, theme, show.fork(kind));
        let best = {x: 0, y: 0};
        let room = -Infinity;
        for (let j = 0; j < 30; j++) {
            const spot = {x: show.integer(70, W - saver.w - 4), y: show.integer(4, H - TASKBAR - saver.h - 4)};
            const gap = Math.min(...savers.map(other => Math.max(Math.abs(other.x - spot.x) - 180, Math.abs(other.y - spot.y) - 140)), 0);
            if (gap > room) [best, room] = [spot, gap];
        }
        savers.push({saver, ...best, from: 0.34 + i * 0.22, isOpen: false, isClosed: false});
    }
    /** Where the mouse is, for anything that likes to watch it. */
    let look: {x: number; y: number} | undefined;

    const runners: Runner[] = [];
    const pipes: Pipe[] = [];
    const rain: Column[] = [];
    const faults: Fault[] = [];
    let loops: Loop[] = [];

    const progress = () => Math.min(1, Math.max(0, (step - CALM - ONSET) / RAMP));

    /** 8 px cells where a visitor has torn through the running screen savers. */
    const torn = new Uint8Array((W / 8) * (H / 8));
    const tear = (x: number, y: number, w: number, h: number, value = 1) => {
        for (let j = Math.max(0, Math.floor(y / 8)); j < Math.min(H / 8, (y + h) / 8); j++) torn.fill(value, j * (W / 8) + Math.max(0, Math.min(W / 8, Math.floor(x / 8))), j * (W / 8) + Math.max(0, Math.min(W / 8, Math.ceil((x + w) / 8))));
    };
    const layer = makeCanvas(W, H);

    const mark = (x: number, y: number, w: number, h: number, value = 1) => {
        // Once the crash has settled, anything new came from the visitor, so it lands on top of the savers.
        if (step >= CALM + SETTLED || !value) tear(x, y, w, h, value);
        const x1 = Math.min(COLUMNS, Math.ceil((x + w) / CELL - 0.4));
        const y1 = Math.min(ROWS, Math.ceil((y + h) / CELL - 0.4));
        for (let j = Math.max(0, Math.floor(y / CELL + 0.4)); j < y1; j++) for (let i = Math.max(0, Math.floor(x / CELL + 0.4)); i < x1; i++) damage[j * COLUMNS + i] = value;
    };
    const stamp = (sprite: HTMLCanvasElement, x: number, y: number) => {
        ctx.drawImage(sprite, Math.round(x), Math.round(y));
        mark(x, y, sprite.width, sprite.height);
        // Anything that looks like a window can be used like one.
        if (windows.has(sprite)) desktop.adopt({x: Math.round(x), y: Math.round(y), w: sprite.width, h: sprite.height}, {isDialog: windows.get(sprite)});
    };
    const anywhere = (sprite: HTMLCanvasElement): [number, number] => [sim.uniform(-20, W - sprite.width + 20), sim.uniform(-6, H - sprite.height)];

    /** Where an icon's label is now, since people can move them. */
    const label = (indent: number, i: number) => {
        const icon = desktop.icons[i % Math.max(1, desktop.icons.length)] ?? {x: 4, y: 10};
        return [icon.x + 6 + indent, icon.y + 36];
    };

    function swarm(x: number, y: number, sprite = sim.pick(dialogs)) {
        const [dx, dy] = [sim.pick([-1, 1]) * sim.integer(12, 20), sim.integer(14, 20)];
        const count = sim.integer(2, 6);
        runners.push({sprite, at: t => [x + Math.floor(t / 4) * dx, y + Math.floor(t / 4) * dy], t: 0, life: count * 4});
    }

    const strike: Record<Failure, () => void> = {
        /** A strip of pixels copied to the wrong address. */
        slips() {
            const [w, h] = [sim.integer(3, 16) * 8, sim.integer(3, 26)];
            const [x, y] = [sim.integer(0, W - w), sim.integer(0, H - h)];
            ctx.drawImage(wreck.canvas, x, y, w, h, x + sim.pick([-1, 1]) * sim.integer(1, 5) * 8, y + sim.integer(-2, 2) * 4, w, h);
        },
        /** Text on the interface goes bad: a title bar, an icon label or the clock. */
        typos() {
            const target = sim.pick([...desktop.windows, null, null]);
            const length = sim.integer(3, 5 + Math.round(progress() * 16));
            const [x, y] = target ? [target.x + 5 + sim.integer(0, 5) * 8, target.y + 4] : sim.chance(0.4) ? [W - 140 + sim.integer(0, 6) * 8, H - TASKBAR + 8] : label(sim.integer(0, 2) * 8, sim.integer(0, 5));
            ctx.fillStyle = target || y < H - TASKBAR ? theme.title[0] : theme.face;
            const value = sim.chance(0.2) ? sim.pick(EVIL_LABELS) : garbage(sim, length);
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
            const sprite = sim.chance(0.22) ? sim.pick(evil) : sim.pick(popups);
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
        if (step < CALM + ONSET) return;
        storm--;
        if (storm < -50 && gpu.chance(0.02)) storm = gpu.integer(12, Math.round(30 + level * 80));
        const chance = storm > 0 ? 0.1 + level * 0.12 : 0.006 + level * 0.01;
        if (faults.length >= MAX_FAULTS || !gpu.chance(chance)) return;
        const reach = 0.38 + level * 0.62;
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
        desktop.forget(target);
    }

    /** Picks the patches that keep moving once the crash has settled. */
    function settle() {
        const pick = random.fork('loops');
        pipes.length = rain.length = 0;
        const kinds: Loop['kind'][] = ['across', 'across', 'down', 'down', 'flicker', 'flicker', 'colors', 'colors', 'colors', ...Array<Loop['kind']>(strength.binary ? 9 : 4).fill('binary'), 'face'];
        loops = kinds.map(kind => {
            const isBinary = kind === 'binary';
            // A large face surfaces in the wreckage for a moment, then sinks back.
            if (kind === 'face') return {kind, x: pick.integer(8, 40) * 8, y: pick.integer(2, 20) * 8, w: 256, h: 256, pace: 9, frames: 64, start: step + 200};
            const w = isBinary ? 8 : pick.integer(kind === 'across' ? 10 : 3, kind === 'across' ? 24 : 12) * 16;
            const h = isBinary ? pick.integer(8, 34) * 9 : pick.integer(2, kind === 'across' ? 5 : 14) * 8;
            return {
                kind,
                x: pick.integer(0, (W - w) / 8) * 8,
                y: pick.integer(0, Math.floor((H - TASKBAR - h) / 8)) * 8,
                w,
                h,
                pace: kind === 'flicker' ? pick.integer(26, 60) : pick.integer(3, 9),
                frames: isBinary ? 24 : kind === 'colors' ? 6 : kind === 'flicker' ? 5 : (kind === 'across' ? w : h) / 8,
                start: step + pick.integer(0, 80),
            };
        });
    }

    /** Draws the loops over the desktop without changing it, so they repeat exactly and never pile up. */
    function drawLoops(target: Ctx) {
        for (const {kind, x, y, w, h, pace, frames, start} of loops) {
            if (step < start) continue;
            const frame = Math.floor((step - start) / pace) % frames;
            if (kind === 'across') {
                const cut = frame * 8;
                if (cut < w) target.drawImage(wreck.canvas, x + cut, y, w - cut, h, x, y, w - cut, h);
                if (cut) target.drawImage(wreck.canvas, x, y, cut, h, x + w - cut, y, cut, h);
            } else if (kind === 'down') {
                const cut = frame * 8;
                if (cut < h) target.drawImage(wreck.canvas, x, y, w, h - cut, x, y + cut, w, h - cut);
                if (cut) target.drawImage(wreck.canvas, x, y + h - cut, w, cut, x, y, w, cut);
            } else if (kind === 'flicker') {
                // The system manages to draw the real desktop here, then loses it again.
                if (frame === 1 || frame === 3) target.drawImage(desktop.canvas, x, y, w, h, x, y, w, h);
            } else if (kind === 'face') {
                if (frame > 5) continue;
                target.globalCompositeOperation = 'difference';
                for (let j = 0; j < 16; j++) target.drawImage(face, 0, j * 2, 32, 2, x + ((j * 7 + frame * 5) % 5 - 2) * 8, y + j * 16, w, 16);
                target.globalCompositeOperation = 'source-over';
            } else if (kind === 'colors') {
                target.globalCompositeOperation = 'difference';
                target.fillStyle = ['#000000', '#330066', '#660099', '#990066', '#663300', '#003366'][frame];
                target.fillRect(x, y, w, h);
                target.globalCompositeOperation = 'source-over';
            } else {
                const rows = h / 9;
                target.fillStyle = '#000000';
                target.fillRect(x, y, w, h);
                for (let j = 0; j < rows; j++) {
                    const n = (j - frame + frames) % frames;
                    text(target, '011019'[(n * 7 + x) % 6], x + 1, y + 1 + j * 9, n === 0 ? '#ffffff' : n % 5 === 2 ? theme.accents[1] : '#33ff33');
                }
            }
        }
    }

    // Moving things around the wreck. Early on, the system repaints what was behind them. Later it mostly forgets,
    // so windows leave trails of themselves, the way they did whenever a program stopped responding.
    const TILE = {w: 32, h: 8};
    const isForgotten = (i: number, j: number) => step > CALM + ONSET && ((i * 73 + j * 151 + ((i * j) % 7) * 31) % 100) / 100 < 0.12 + progress() * 0.8;
    let held: {drag: object; sprite: HTMLCanvasElement} | undefined;

    function hide({x, y, w, h}: Rect, except?: Rect) {
        for (let j = Math.floor(y / TILE.h); j * TILE.h < y + h; j++) {
            for (let i = Math.floor(x / TILE.w); i * TILE.w < x + w; i++) {
                const [left, top] = [Math.max(x, i * TILE.w, 0), Math.max(y, j * TILE.h, 0)];
                const [right, bottom] = [Math.min(x + w, (i + 1) * TILE.w, W), Math.min(y + h, (j + 1) * TILE.h, H)];
                if (right <= left || bottom <= top || isForgotten(i, j)) continue;
                if (except && left >= except.x && top >= except.y && right <= except.x + except.w && bottom <= except.y + except.h) continue;
                ctx.drawImage(desktop.canvas, left, top, right - left, bottom - top, left, top, right - left, bottom - top);
                tear(left, top, right - left, bottom - top, 0);
            }
        }
    }
    function reveal({x, y, w, h}: Rect) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
        ctx.drawImage(desktop.canvas, 0, 0);
        ctx.restore();
        tear(x, y, w, h);
    }
    /** Drags a window with whatever has happened to its pixels, or an icon as it was. */
    function carry(drag: object, from: Rect, to: Rect, sprite?: HTMLCanvasElement, isIcon = false) {
        let moving = sprite;
        if (!isIcon) {
            if (held?.drag !== drag) {
                const copy = makeCanvas(from.w, from.h);
                if (sprite) copy.ctx.drawImage(sprite, 0, 0);
                const h = Math.min(from.h, H - TASKBAR - from.y);
                copy.ctx.drawImage(wreck.canvas, from.x, from.y, from.w, h, 0, 0, from.w, h);
                held = {drag, sprite: copy.canvas};
            }
            moving = held.sprite;
        }
        hide({...from, w: from.w + 4, h: from.h + 4}, isIcon ? undefined : to);
        const h = Math.min(to.h, H - TASKBAR - to.y);
        if (h > 0) ctx.drawImage(moving!, 0, 0, to.w, h, to.x, to.y, to.w, h);
        tear(to.x, to.y, to.w, h);
        if (progress() > 0.5) mark(to.x, to.y, to.w, h);
    }

    /** A few things break at once. */
    function rattle() {
        const active = NAMES.filter(name => strength[name] && FAILURES[name].from < Math.max(0.3, progress()));
        for (let i = 0; i < 3; i++) strike[sim.pick(active)]();
        storm = Math.max(storm, 20);
    }
    /** Starts more trouble at a point on the screen. */
    function poke(x: number, y: number) {
        if (step < CALM + ONSET) return;
        if (sim.chance(0.5)) swarm(x - 70, y - 40);
        else {
            const sprite = sim.pick([...popups, ...evil, ...menus]);
            stamp(sprite, x - sprite.width / 2, y - 20);
        }
        rattle();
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
                desktop.handOver({
                    show: reveal,
                    hide,
                    carry,
                    // Closing a window works. It just doesn't help.
                    trouble: (x, y, isClosing) => (isClosing ? poke(x, y) : step > CALM + ONSET && rattle()),
                });
                desktop.setClock(`12:00 AM ${date}`);
                ctx.drawImage(desktop.canvas, 0, 0);
            }
            if (since === FIRST_ERROR) stamp(first, (W - first.width) * plan.uniform(0.35, 0.65), (H - first.height) * plan.uniform(0.35, 0.6));

            const level = progress();
            if (since === SETTLED) settle();
            // The last stretch of the ramp is the worst of it. After that, nothing new appears unless someone touches it.
            const force = since >= SETTLED ? 0 : level > 0.75 ? 2.2 : 1;
            for (const name of NAMES) {
                const {rate, from} = FAILURES[name];
                if (!force || since < ONSET || level < from) continue;
                const eased = from ? ((level - from) / (1 - from)) ** 1.3 * 0.92 + 0.08 : 0.4 + level * 0.6;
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
            for (const item of savers) {
                if (item.isOpen || level < item.from) continue;
                item.isOpen = true;
                desktop.adopt(
                    {x: item.x, y: item.y, w: item.saver.w, h: item.saver.h},
                    {
                        onMove(x, y) {
                            Object.assign(item, {x, y});
                            tear(x, y, item.saver.w, item.saver.h, 0);
                        },
                        onClose: () => (item.isClosed = true),
                    },
                );
            }
            repaint();
        },
        poke,
        lookAt(point: {x: number; y: number} | undefined) {
            look = point;
        },
        /** Lets the mouse damage the desktop too. */
        scar: {
            ctx,
            mark(x: number, y: number, w: number, h: number) {
                mark(x, y, w, h);
                tear(x, y, w, h);
            },
        },
        date,
        get isSettled() {
            return step > CALM + SETTLED + 120;
        },
        get isGlitching() {
            return step > CALM + ONSET;
        },
        draw(target: Ctx) {
            target.drawImage(wreck.canvas, 0, 0);
            layer.ctx.clearRect(0, 0, W, H);
            for (const {saver, x, y, isOpen, isClosed} of savers) if (isOpen && !isClosed) saver.draw(layer.ctx, x, y, step, look && {x: look.x - x - 4, y: look.y - y - 20});
            torn.forEach((isTorn, i) => isTorn && layer.ctx.clearRect((i % (W / 8)) * 8, Math.floor(i / (W / 8)) * 8, 8, 8));
            target.drawImage(layer.canvas, 0, 0);
            drawLoops(target);
        },
    };
}
