import type {Random} from '@owmo/engine';
import type {Kind} from './things';

// First somebody has dinner. Then everybody leaves. Only what they left is ever drawn.

type Colour = [number, number, number];
export interface Thing {
    kind: Kind;
    x: number;
    y: number;
    /** Radians, anticlockwise. */
    turn: number;
    /** Half the width and height, in metres. */
    size: [number, number];
    /** How high up it sits. The tabletop is 0. */
    base: number;
    a: number[];
    c: Colour[];
    seed: number;
}
export interface Flame {
    x: number;
    y: number;
    z: number;
    /** When it burns out, as a fraction of the night. */
    out: number;
}
interface Guest {
    who: 'guest' | 'child' | 'absent' | 'early';
    left: boolean;
    messy: number;
    drink: 'wine' | 'water' | 'juice';
    /** How much is left in the glass. */
    level: number;
    finished: boolean;
    lipstick: boolean;
    glasses: boolean;
    coat: boolean;
    /** Who they stayed talking to: -1 for the seat before, 1 for the one after. */
    leans: number;
}
export interface Evening {
    things: Thing[];
    flames: Flame[];
    round: boolean;
    /** Half the table's length and depth. */
    table: [number, number];
    guests: Guest[];
    menu: string;
    /** Where the morning ends up: the place nobody used, or else the two who stayed. */
    morning: {x: number; y: number};
}

const hex = (value: string): Colour => [1, 3, 5].map(i => (parseInt(value.slice(i, i + 2), 16) / 255) ** 2.2) as Colour;
const colours = (...values: string[]) => values.map(hex);

const CLOTHS: {pattern: number; c: Colour[]; napkin: Colour[]; plate: Colour[]}[] = [
    {pattern: 1, c: colours('#e6dfcf', '#31517a'), napkin: colours('#dfd6c2', '#b8452e'), plate: colours('#dcd8cc', '#2f4f7d')},
    {pattern: 2, c: colours('#e8dcc0', '#c98a2b'), napkin: colours('#7f9aa6', '#e8dcc0'), plate: colours('#dcd8cc', '#35523f')},
    {pattern: 2, c: colours('#ece2d4', '#b03a2c'), napkin: colours('#e9e0cc', '#2f4a52'), plate: colours('#dcd8cc', '#2d5277')},
    {pattern: 3, c: colours('#dcd8c4', '#5f7f63'), napkin: colours('#d98b5f', '#f0e3cd'), plate: colours('#dcd8cc', '#b5592f')},
    {pattern: 4, c: colours('#34485f', '#d9d2bd'), napkin: colours('#d8a13c', '#f0e6cf'), plate: colours('#e8e4d8', '#a5452f')},
    {pattern: 4, c: colours('#97543f', '#ead9bf'), napkin: colours('#e7dbc3', '#33526b'), plate: colours('#dcd8cc', '#244a5a')},
    {pattern: 5, c: colours('#e9dfcd', '#e9dfcd'), napkin: colours('#a9b89a', '#eee6d2'), plate: colours('#dfe3dd', '#4f7369')},
    {pattern: 0, c: colours('#5b3218', '#a56a38'), napkin: colours('#e2d9c5', '#3b5f7a'), plate: colours('#e7e3d8', '#37577c')},
    {pattern: 0, c: colours('#8a5a30', '#d2a066'), napkin: colours('#5f7d86', '#ebe1cc'), plate: colours('#dcd8cc', '#a34b2d')},
];

const FLOORS = [
    {tiles: 0, c: colours('#4a2c18', '#8a5a34')},
    {tiles: 0, c: colours('#5d4a3a', '#957a5e')},
    {tiles: 1, c: colours('#40302a', '#b9a78c')},
    {tiles: 1, c: colours('#2f4640', '#a9aa94')},
];

const WINE = hex('#4a0a18');
const JUICE = hex('#d8741a');
const STEEL = hex('#8f8d89');
const BRASS = hex('#b08a45');
const MENUS = ['fish', 'mussels', 'pasta', 'chicken'] as const;
const SAUCE = {fish: hex('#a89a4e'), mussels: hex('#c49a4e'), pasta: hex('#a8301a'), chicken: hex('#7a4420')};

export function haveDinner(random: Random): Evening {
    const things: Thing[] = [];
    const flames: Flame[] = [];
    const luck = random.fork('luck');
    const room = random.fork('room');
    const {pattern, c: cloth, napkin, plate} = room.pick(CLOTHS);
    const floor = room.pick(FLOORS);
    const menu = room.pick(MENUS);
    const sauce = SAUCE[menu];

    const add = (kind: Kind, x: number, y: number, size: number | [number, number], options: Partial<Thing> = {}) => {
        const thing: Thing = {kind, x, y, turn: 0, size: typeof size === 'number' ? [size, size] : size, base: 0.001, a: [], c: [], seed: luck.uniform(50), ...options};
        things.push(thing);
        return thing;
    };

    // Who was invited, and how it went.
    const people = random.fork('people');
    const round = room.chance(0.28);
    const count = round ? people.integer(3, 5) : people.selection.weightedPick([
        {value: 1, weight: 0.6}, {value: 2, weight: 2.4}, {value: 4, weight: 4}, {value: 5, weight: 3}, {value: 6, weight: 4}, {value: 7, weight: 2},
    ]);
    const guests: Guest[] = Array.from({length: count}, () => ({
        who: 'guest',
        left: people.chance(0.14),
        messy: people.distribution.power(0.05, 1, 1.4),
        drink: people.chance(0.72) ? 'wine' : 'water',
        level: people.chance(0.55) ? 0 : people.uniform(0.15, 0.8),
        finished: people.chance(0.8),
        lipstick: people.chance(0.25),
        glasses: false,
        coat: false,
        leans: 0,
    }));
    const order = people.selection.shuffle(guests.map((_, i) => i));
    if (count > 2 && people.chance(0.5)) Object.assign(guests[order[0]], {who: 'absent', lipstick: false, level: 0});
    if (count === 2 && people.chance(0.3)) {
        Object.assign(guests[1], {who: 'absent', lipstick: false, level: 0});
        Object.assign(guests[0], {drink: 'wine', level: 0, finished: false});
    }
    if (count > 3 && people.chance(0.55)) Object.assign(guests[order[1]], {who: 'child', drink: 'juice', level: people.uniform(0.2, 0.7), messy: 1, lipstick: false, finished: false});
    if (count > 2 && people.chance(0.4)) Object.assign(guests[order[2]], {who: 'early', level: people.uniform(0.6, 0.85), finished: false});
    const adults = order.filter(i => guests[i].who === 'guest');
    if (adults.length && people.chance(0.45)) guests[adults[0]].glasses = true;
    if (adults.length && people.chance(0.45)) guests[people.pick(adults)].coat = true;

    // The table, and where everybody sat. Each seat knows which way is towards the middle.
    const table: [number, number] = round ? [0.52 + count * 0.035, 0.52 + count * 0.035] : [count <= 2 ? 0.62 : count <= 4 ? 0.8 : count === 5 ? 0.92 : 1.05, 0.5];
    const seats: {x: number; y: number; turn: number}[] = [];
    if (round) {
        for (let i = 0; i < count; i++) {
            const t = ((i + 0.25) / count) * Math.PI * 2;
            seats.push({x: Math.cos(t) * table[0], y: Math.sin(t) * table[0], turn: t + Math.PI / 2});
        }
    } else {
        const ends = count === 5 || count === 7 ? 1 : 0;
        const top = Math.ceil((count - ends) / 2);
        const bottom = count - ends - top;
        const row = (n: number, side: number) => {
            for (let i = 0; i < n; i++) seats.push({x: side * ((i + 0.5) / n - 0.5) * 2 * (table[0] - (ends ? 0.12 : 0.02)) - ends * 0.1, y: -side * table[1], turn: side > 0 ? 0 : Math.PI});
        };
        row(bottom, 1);
        if (ends) seats.push({x: table[0], y: 0, turn: Math.PI / 2});
        row(top, -1);
    }

    // Two people stayed long after the plates stopped mattering. Their chairs still face each other.
    const talkers = seats.flatMap((seat, i) => {
        const j = (i + 1) % count;
        const near = Math.hypot(seat.x - seats[j].x, seat.y - seats[j].y) < 1.05;
        return near && guests[i].who === 'guest' && guests[j].who === 'guest' ? [[i, j]] : [];
    });
    const pair = talkers.length && people.chance(0.75) ? people.pick(talkers) : undefined;
    if (pair) {
        guests[pair[0]].leans = 1;
        guests[pair[1]].leans = -1;
        for (const i of pair) Object.assign(guests[i], {level: people.uniform(0.05, 0.3), drink: 'wine'});
    }

    add('floor', 0, 0, 4, {base: -0.74, a: [floor.tiles], c: floor.c});

    // Chairs go under the table, so they're drawn before it.
    const oak = room.pick([colours('#3b2415', '#6d4526', '#8c9a80'), colours('#7a532e', '#b98a55', '#c8b48c'), colours('#23201d', '#3f3934', '#8c5443'), colours('#5f7468', '#8ca294', '#d9ceb4')]);
    const rush = room.chance(0.5) ? 1 : 0;
    const place = (seat: {x: number; y: number; turn: number}, x: number, y: number) => {
        const [c, s] = [Math.cos(seat.turn), Math.sin(seat.turn)];
        return {x: seat.x + x * c - y * s, y: seat.y + x * s + y * c};
    };
    seats.forEach((seat, i) => {
        const guest = guests[i];
        const back = guest.who === 'absent' ? 0.05 : guest.who === 'early' ? luck.uniform(-0.3, -0.22) : luck.uniform(-0.15, -0.03);
        // Chairs of two talkers turn towards each other.
        const swing = guest.who === 'absent' ? 0 : guest.leans ? -guest.leans * luck.uniform(0.35, 0.55) : luck.distribution.normal(0, 0.16) + (guest.who === 'early' ? luck.pick([-0.5, 0.5]) : 0);
        const at = place(seat, guest.who === 'absent' ? 0 : luck.jitter(guest.leans * 0.05, 0.03), back);
        const turn = seat.turn + swing;
        add('chair', at.x, at.y, [0.24, 0.28], {turn, base: 0, a: [rush], c: oak});
        if (guest.coat) add('coat', at.x + Math.sin(turn) * 0.2, at.y - Math.cos(turn) * 0.2, [0.28, 0.24], {turn: turn + Math.PI, base: 0.12, c: [luck.pick(colours('#7b3b34', '#33506b', '#c39a4a', '#4d5a44'))]});
    });

    // Somebody else lives here.
    if (room.chance(0.3)) {
        const warm = guests.findIndex(guest => guest.who === 'early');
        const spot = things.filter(thing => thing.kind === 'chair')[warm];
        const coat = room.pick([colours('#a8703a', '#6b3d1c', '#e6d3b4'), colours('#77716a', '#3b3734', '#d8d2c6'), colours('#2a2725', '#171514', '#2f2b29')]);
        const at = spot ? {x: spot.x, y: spot.y, base: -0.28} : {x: room.pick([-1, 1]) * (table[0] + 0.17), y: room.pick([-1, 1]) * (table[1] + 0.12), base: -0.74};
        add('cat', at.x, at.y, 0.15, {base: at.base, turn: room.uniform(6.28), c: coat});
    }

    add('table', 0, 0, [table[0] + 0.06, table[1] + 0.06], {base: 0, a: [round ? 1 : 0, table[0], table[1], pattern], c: cloth});

    // Everything on the table claims a circle, and later things have to fit around it.
    const taken: {x: number; y: number; r: number}[] = [];
    const inside = (x: number, y: number, r: number) => (round ? Math.hypot(x, y) < table[0] - r : Math.abs(x) < table[0] - r && Math.abs(y) < table[1] - r);
    const isFree = (x: number, y: number, r: number) => inside(x, y, r) && taken.every(other => Math.hypot(x - other.x, y - other.y) > r + other.r);
    const claim = (x: number, y: number, r: number) => taken.push({x, y, r});
    /** The nearest free spot to where somebody would have put it down. */
    const find = (x: number, y: number, r: number, reach = 0.5, long = {half: 0, turn: 0}) => {
        // Long things, such as a bread board, claim a row of circles.
        const [lx, ly] = [Math.cos(long.turn) * long.half, Math.sin(long.turn) * long.half];
        const row = long.half ? [-1, 0, 1] : [0];
        for (let i = 0; i < 160; i++) {
            const [t, d] = [luck.uniform(Math.PI * 2), (i / 160) ** 0.8 * reach];
            const at = {x: x + Math.cos(t) * d, y: y + Math.sin(t) * d};
            if (row.every(i => isFree(at.x + i * lx, at.y + i * ly, r))) {
                for (const i of row) claim(at.x + i * lx, at.y + i * ly, r);
                return at;
            }
        }
        return undefined;
    };

    const crumbs = (x: number, y: number, spread: number, n: number, colour: Colour) => {
        for (let i = 0; i < n; i++) {
            const at = {x: luck.distribution.normal(x, spread), y: luck.distribution.normal(y, spread)};
            if (inside(at.x, at.y, 0.02)) add('crumb', at.x, at.y, luck.distribution.power(0.0009, 0.0034, 2.2), {c: [colour], turn: luck.uniform(6)});
        }
    };
    const CRUST = hex('#b87a3c');

    // Plates first, so nothing else lands on them.
    const settings = seats.map((seat, i) => {
        const guest = guests[i];
        const isAbsent = guest.who === 'absent';
        const plateAt = place(seat, isAbsent ? 0 : luck.jitter(guest.leans * 0.02, 0.02), isAbsent ? 0.17 : luck.uniform(0.165, 0.2));
        claim(plateAt.x, plateAt.y, 0.137);
        // Nobody has moved anything at an unused place, so keep the whole setting clear.
        if (isAbsent) {
            for (const [x, y] of [[-0.19, 0.1], [-0.19, 0.17], [-0.19, 0.24], [0.165, 0.1], [0.165, 0.17], [0.165, 0.24]]) {
                const at = place(seat, x, y);
                claim(at.x, at.y, x < 0 ? 0.06 : 0.02);
            }
        }
        return plateAt;
    });

    const napkinColour = (i: number) => (i % 2 && pattern === 0 ? [napkin[1], napkin[0], sauce] : [napkin[0], napkin[1], sauce]);
    const plateStyle = room.integer(0, 3);

    seats.forEach((seat, i) => {
        const guest = guests[i];
        const {x, y} = settings[i];
        const isChild = guest.who === 'child';
        const isAbsent = guest.who === 'absent';
        const hand = guest.left ? -1 : 1;
        const r = isChild ? 0.105 : 0.135;
        const on = (dx: number, dy: number) => {
            const [c, s] = [Math.cos(seat.turn), Math.sin(seat.turn)];
            return {x: x + dx * c - dy * s, y: y + dx * s + dy * c};
        };
        const eaten = isAbsent ? 0 : guest.who === 'early' ? 0.62 : isChild ? 0.55 : luck.uniform(0.32, 0.5);
        const china = isChild ? [luck.pick(colours('#e2a53a', '#7fb0b8', '#d9806a')), hex('#f0ead8')] : plate;
        add('plate', x, y, r, {turn: luck.uniform(6), a: [eaten, isChild ? 1 : plateStyle], c: [...china, sauce]});

        // What was on it.
        if (!isAbsent) {
            const left = guest.finished ? 1 : 2;
            if (menu === 'fish' && !isChild) {
                const at = on(luck.jitter(0, 0.012), 0.022);
                add('fishbone', at.x, at.y, [0.088, 0.04], {turn: seat.turn + luck.jitter(guest.left ? Math.PI : 0, 0.3), base: 0.007, c: colours('#e8dcc4', '#7d8385')});
            }
            if (menu === 'mussels' && !isChild) {
                for (let n = luck.integer(7, 13); n > 0; n--) {
                    const [t, d] = [luck.uniform(6.28), Math.sqrt(luck.uniform()) * 0.072];
                    add('mussel', x + Math.cos(t) * d, y + Math.sin(t) * d, [0.0135, 0.027], {turn: luck.uniform(6.28), base: 0.007 + luck.uniform(0.012), a: [luck.chance(0.6) ? 1 : 0], c: colours('#1d2533')});
                }
            }
            if (menu === 'chicken') {
                for (let n = luck.integer(1, 3); n > 0; n--) {
                    const at = on(luck.jitter(0, 0.045), luck.uniform(-0.01, 0.055));
                    add('bone', at.x, at.y, [0.047, 0.018], {turn: luck.uniform(6.28), base: 0.007, a: [], c: colours('#dccdb0', '#7e4a26')});
                }
            }
            if (menu !== 'pasta' && luck.chance(0.6)) {
                const at = on(luck.jitter(0.05, 0.02), 0.06);
                add('lemon', at.x, at.y, 0.024, {turn: luck.uniform(6.28), base: 0.008, a: [1], c: colours('#dcae22', '#e6cf6a')});
            }
            if (isChild) {
                // The peas have been moved to where they can't do any harm.
                const t0 = luck.uniform(6.28);
                for (let n = luck.integer(14, 24); n > 0; n--) {
                    const [t, d] = [luck.distribution.normal(t0, 0.35), luck.uniform(0.068, 0.092)];
                    add('pea', x + Math.cos(t) * d, y + Math.sin(t) * d, 0.0046, {base: 0.014, c: colours('#5f8a2c')});
                }
                for (let n = 3; n > 0; n--) {
                    const at = on(luck.jitter(0, 0.2), luck.uniform(-0.15, -0.11));
                    add('pea', at.x, at.y, 0.0046, {c: colours('#5f8a2c')});
                }
            } else if (left === 2) {
                crumbs(x, y, 0.03, 6, sauce);
            }
        }

        // Cutlery says how it ended: beside the plate, together, or just put down.
        const metal = {c: [STEEL, hex('#3a2418')]};
        const second: Kind = menu === 'pasta' ? 'spoon' : 'knife';
        if (isAbsent) {
            const [fork, knife] = [on(-0.165, 0), on(0.165, 0)];
            add('fork', fork.x, fork.y, [0.02, 0.105], {...metal, turn: seat.turn});
            add(second, knife.x, knife.y, [0.02, 0.112], {...metal, turn: seat.turn});
            const folded = on(-0.165 - 0.05, 0);
            if (inside(folded.x, folded.y, 0.03)) add('napkin', folded.x, folded.y, [0.035, 0.085], {turn: seat.turn, a: [1, 0], c: napkinColour(i)});
        } else if (guest.finished) {
            // Laid together, handles towards the hand that used them.
            const lean = hand * luck.uniform(0.35, 0.8);
            for (const [kind, offset] of [['fork', -0.011], [second, 0.011]] as const) {
                const at = on(Math.sin(lean) * 0.062 + offset * Math.cos(lean), -Math.cos(lean) * 0.062 + offset * Math.sin(lean));
                add(kind, at.x, at.y, [0.02, 0.112], {...metal, turn: seat.turn + lean + luck.jitter(0, 0.07), base: 0.016});
            }
        } else {
            const cross = luck.uniform(0.55, 0.95);
            const [fork, knife] = [on(-0.075, -0.045), on(0.08, -0.03)];
            add('fork', fork.x, fork.y, [0.02, 0.105], {...metal, turn: seat.turn - cross, base: 0.017});
            if (!isChild) add(second, knife.x, knife.y, [0.02, 0.112], {...metal, turn: seat.turn + cross * 0.9, base: 0.017});
        }

        // The glass goes above the hand that drinks. Two people talking bring theirs together.
        const reach = isAbsent ? 0.02 : 0.2;
        const goal = on(guest.leans ? guest.leans * 0.2 : hand * 0.13, guest.leans ? 0.12 : 0.17);
        const radius = guest.drink === 'wine' ? 0.036 : 0.032;
        const glassAt = find(goal.x, goal.y, radius + 0.004, Math.max(reach, 0.16));
        if (glassAt) {
            const drink = guest.drink === 'wine' ? WINE : guest.drink === 'juice' ? JUICE : hex('#a9b9b6');
            if (guest.drink === 'wine' && !isAbsent) {
                for (let n = luck.integer(0, 3); n > 0; n--) {
                    const [mx, my] = [luck.jitter(glassAt.x, 0.05), luck.jitter(glassAt.y, 0.05)];
                    if (inside(mx, my, 0.05)) add('ring', mx, my, 0.033, {a: [luck.uniform(0.35, 0.75)], c: [WINE, WINE, WINE]});
                }
            }
            add('glass', glassAt.x, glassAt.y, radius, {
                turn: seat.turn + luck.jitter(0, 0.4),
                a: [guest.level, guest.drink === 'wine' ? 0 : 1, guest.lipstick ? 1 : 0, !isAbsent && guest.drink === 'wine' ? 1 : 0, guest.drink === 'wine' ? 0.17 : 0.095],
                c: [drink, drink, drink],
            });
        }

        // Napkins.
        if (!isAbsent) {
            const goal = guest.who === 'early' ? on(0, 0.01) : on(-hand * 0.19, luck.uniform(-0.06, 0.08));
            const at = guest.who === 'early' ? goal : find(goal.x, goal.y, 0.05, 0.16);
            if (at) add('napkin', at.x, at.y, luck.uniform(0.062, 0.08), {turn: luck.uniform(6), base: guest.who === 'early' ? 0.016 : 0.001, a: [0, guest.messy > 0.45 ? 0.8 : 0], c: napkinColour(i)});
            crumbs(...(Object.values(on(0, -0.1)) as [number, number]), 0.06, Math.round(guest.messy * 26), CRUST);
        }

        if (isChild) {
            // Everyone the child was told was coming is in the drawing, whether they came or not.
            const goal = on(-hand * 0.24, 0.1);
            const at = find(goal.x, goal.y, 0.085, 0.42);
            if (at) {
                add('paper', at.x, at.y, [0.105, 0.075], {turn: seat.turn + luck.jitter(0, 0.35), a: [count, i, luck.pick([-1, 1])], c: []});
                for (const colour of luck.selection.sample(colours('#c23b2a', '#2f63a0', '#e0a21e', '#3f7f3a', '#7a4a93', '#e07a2a'), luck.integer(3, 5))) {
                    const spot = find(at.x, at.y, 0.012, 0.24);
                    if (spot) add('crayon', spot.x, spot.y, [luck.uniform(0.018, 0.036), 0.006], {turn: luck.uniform(6.28), c: [colour]});
                }
            }
        }
        if (guest.glasses) {
            const goal = on(-hand * 0.16, 0.16);
            const at = find(goal.x, goal.y, 0.05, 0.3);
            if (at) add('spectacles', at.x, at.y, [0.066, 0.034], {turn: seat.turn + luck.jitter(Math.PI, 0.7), c: [luck.pick(colours('#1b1512', '#5a2f18', '#8b7a55'))]});
        }
    });

    // The middle of the table.
    const along = (t: number) => ({x: round ? 0 : t * (table[0] - 0.25), y: 0});
    const isBirthday = luck.chance(0.22);
    if (isBirthday) {
        const at = find(along(0).x, 0, 0.13, 0.35);
        if (at) {
            const icing = luck.pick([colours('#efe3d3', '#d98a8a', '#b9793f'), colours('#5a3220', '#e9d9bd', '#7d4a2b'), colours('#e8d7a9', '#efe8da', '#c98d47')]);
            const turn = luck.uniform(6.28);
            const gone = luck.uniform(0.35, 0.7);
            add('plate', at.x, at.y, 0.14, {a: [0, 0], c: plate});
            add('cake', at.x, at.y, 0.112, {turn, base: 0.012, a: [gone], c: icing});
            for (let n = 0; n < 5; n++) {
                const t = turn + (gone + ((1 - gone) * (n + 0.5)) / 5) * Math.PI * 2;
                add('crumb', at.x + Math.cos(t) * 0.066, at.y + Math.sin(t) * 0.066, 0.004, {base: 0.095, c: [luck.pick(colours('#d9574a', '#4f86a8', '#e4b03c'))]});
            }
            crumbs(at.x, at.y, 0.08, 24, icing[2]);
        }
    } else {
        const turn = round ? luck.uniform(3) : luck.jitter(0, 0.25);
        const at = find(along(luck.uniform(-0.3, 0.3)).x, 0, 0.108, 0.5, {half: 0.055, turn});
        if (at) {
            add('dish', at.x, at.y, [0.165, 0.112], {turn, a: [luck.uniform(0.45, 0.62)], c: [plate[0], plate[1], sauce]});
            add('spoon', at.x + 0.05 * Math.cos(turn), at.y + 0.05, [0.026, 0.12], {turn: turn - luck.uniform(0.6, 2), base: 0.03, a: [0.05], c: [STEEL]});
        }
    }

    const candles = luck.integer(2, 3);
    for (let i = 0; i < candles; i++) {
        const goal = along(candles === 1 ? 0.1 : (i / (candles - 1) - 0.5) * 1.25);
        const at = find(round ? (i - (candles - 1) / 2) * 0.3 : goal.x, luck.jitter(0, 0.05), 0.045, 0.45);
        if (!at) continue;
        const height = luck.uniform(0.05, 0.16);
        add('candle', at.x, at.y, 0.043, {a: [height], c: [luck.pick(colours('#efe3c8', '#e8d9b4', '#c9d0c4')), luck.chance(0.6) ? BRASS : hex('#77746f')]});
        flames.push({x: at.x, y: at.y, z: height + 0.022, out: 0});
    }
    // They burn out one at a time. The last is the one nearest whoever stayed up talking.
    const talk = pair ? settings[pair[0]] : {x: luck.uniform(-1, 1), y: 0};
    const away = (flame: Flame) => Math.hypot(flame.x - talk.x, flame.y - talk.y);
    flames.sort((a, b) => away(b) - away(a)).forEach((flame, i) => (flame.out = 0.27 + i * 0.075));

    for (let n = Math.min(3, 1 + Math.floor(guests.filter(guest => guest.drink === 'wine').length / 3)); n > 0; n--) {
        const at = find(along(luck.uniform(-0.8, 0.8)).x, 0, 0.04, 0.5);
        if (at) add('bottle', at.x, at.y, 0.039, {c: [luck.pick(colours('#1d2f1a', '#26361c', '#3a2a14'))]});
    }

    if (luck.chance(0.6)) {
        const at = find(along(luck.uniform(-0.7, 0.7)).x, 0, 0.1, 0.5);
        if (at) {
            const petals = luck.pick([colours('#e9e2d2', '#d9c78c', '#c99a2a'), colours('#d4614a', '#7e1f22', '#2a1712'), colours('#e3a7a0', '#b5525c', '#d9b04a'), colours('#7f8fc4', '#3d4a86', '#d8c25a')]);
            const n = luck.integer(4, 7);
            add('glass', at.x, at.y, 0.04, {a: [0.5, 1, 0, 0, 0.14], c: [petals[0], petals[0], hex('#7f9488')]});
            for (let i = 0; i < 11; i++) {
                const t = luck.uniform(6.28);
                add('leaf', at.x + Math.cos(t) * 0.07, at.y + Math.sin(t) * 0.07, [0.017, 0.042], {turn: t - Math.PI / 2, base: 0.17, a: [-1], c: [luck.pick(colours('#4c6338', '#5f7547', '#3b5236'))]});
            }
            for (let i = 0; i < n; i++) {
                const [t, d] = [(i / n) * 6.28 + luck.jitter(0, 0.3), i === 0 ? 0.012 : luck.uniform(0.04, 0.07)];
                add('flower', at.x + Math.cos(t) * d, at.y + Math.sin(t) * d, luck.uniform(0.028, 0.044), {base: 0.2 + luck.uniform(0.04), a: [luck.integer(5, 9)], c: petals});
            }
            for (let i = luck.integer(3, 9); i > 0; i--) {
                const [t, d] = [luck.uniform(6.28), luck.uniform(0.08, 0.2)];
                const [px, py] = [at.x + Math.cos(t) * d, at.y + Math.sin(t) * d];
                if (isFree(px, py, 0.01)) add('leaf', px, py, [0.008, 0.013], {turn: luck.uniform(6.28), a: [0.4], c: [petals[0]]});
            }
        }
    }

    // Turned whichever way there's room for it.
    const breadGoal = along(luck.uniform(-0.9, 0.9)).x;
    let breadAt: {x: number; y: number} | undefined;
    let turn = 0;
    for (let i = 0; i < 8 && !breadAt; i++) {
        turn = luck.uniform(-0.6, 0.6) * (1 + i * 0.4) + (luck.chance() ? Math.PI : 0);
        breadAt = find(breadGoal, 0, 0.074, 0.75, {half: 0.095, turn});
    }
    if (breadAt) {
        add('board', breadAt.x, breadAt.y, [0.17, 0.075], {turn, c: colours('#7d5229', '#c79a62')});
        add('loaf', breadAt.x - Math.cos(turn) * 0.05, breadAt.y - Math.sin(turn) * 0.05, [0.1, 0.05], {turn, base: 0.018, a: [luck.uniform(-0.01, 0.07)], c: colours('#8a4c1e', '#c98a48', '#efdfbd')});
        crumbs(breadAt.x + Math.cos(turn) * 0.05, breadAt.y + Math.sin(turn) * 0.05, 0.05, 46, CRUST);
    }

    // The small things people do with their hands while they talk.
    const middle = pair ? {x: (settings[pair[0]].x + settings[pair[1]].x) / 2, y: (settings[pair[0]].y + settings[pair[1]].y) / 2} : along(luck.uniform(-0.5, 0.5));
    const habits = luck.selection.sample(['peel', 'cherries', 'cards', 'matches', 'corks', 'coffee', 'key', 'slice'] as const, pair ? 5 : 3);
    for (const habit of habits) {
        const near = habit === 'key' ? settings[luck.integer(0, count - 1)] : middle;
        if (habit === 'peel') {
            const at = find(near.x, near.y, 0.055, 0.45);
            if (at) add('peel', at.x, at.y, 0.066, {turn: luck.uniform(6), a: [luck.uniform(11, 15)], c: colours('#dd7a1c')});
        } else if (habit === 'cherries') {
            const at = find(near.x, near.y, 0.05, 0.45);
            for (let n = at ? luck.integer(5, 12) : 0; n > 0; n--) add('pit', luck.distribution.normal(at!.x, 0.022), luck.distribution.normal(at!.y, 0.022), 0.045, {turn: luck.uniform(6.28), a: [luck.chance(0.6) ? 1 : 0], c: colours('#a87850', '#5d6b2c')});
        } else if (habit === 'cards') {
            const at = find(near.x, near.y, 0.075, 0.5);
            const back = luck.pick(colours('#8f2f2a', '#2c4a72'));
            for (let n = 0; at && n < 5; n++) add('card', luck.jitter(at.x, 0.035), luck.jitter(at.y, 0.035), [0.0325, 0.0455], {turn: luck.uniform(6.28), a: [luck.chance(0.35) ? 1 : 0, luck.integer(1, 7), luck.chance() ? 1 : 0, n], c: [back]});
        } else if (habit === 'matches') {
            const at = find(near.x, near.y, 0.035, 0.45);
            if (at) {
                add('matches', at.x, at.y, [0.028, 0.02], {turn: luck.uniform(6.28), c: colours('#b8402c', '#e6d6b0')});
                for (let n = luck.integer(1, 4); n > 0; n--) {
                    const spot = find(at.x, at.y, 0.012, 0.15);
                    if (spot) add('match', spot.x, spot.y, [0.024, 0.003], {turn: luck.uniform(6.28)});
                }
            }
        } else if (habit === 'corks') {
            for (let n = luck.integer(1, 2); n > 0; n--) {
                const at = find(near.x, near.y, 0.022, 0.5);
                if (at) add('cork', at.x, at.y, [0.024, 0.013], {turn: luck.uniform(6.28), c: [hex('#c39a68'), hex('#c39a68'), WINE]});
            }
        } else if (habit === 'coffee') {
            for (let n = luck.integer(1, 2); n > 0; n--) {
                const at = find(near.x, near.y, 0.068, 0.45);
                if (at) add('cup', at.x, at.y, 0.068, {turn: luck.uniform(6.28), c: [plate[0], plate[1], hex('#2c170c')]});
            }
        } else if (habit === 'key') {
            const at = find(near.x, near.y, 0.045, 0.45);
            if (at) add('key', at.x, at.y, [0.052, 0.045], {turn: luck.uniform(6.28), c: [BRASS]});
        } else {
            const at = find(near.x, near.y, 0.045, 0.45);
            if (at) add('slice', at.x, at.y, [0.052, 0.046], {turn: luck.uniform(6.28), a: [luck.jitter(0, 0.03)], c: [hex('#8a4c1e'), hex('#8a4c1e'), hex('#e8d6b0')]});
        }
    }

    // One accident, dealt with or not. Stains lie under everything, so they go in straight after the cloth.
    if (pattern > 0 && luck.chance(0.65)) {
        const spiller = guests.findIndex(guest => guest.who === 'child') >= 0 && luck.chance(0.5) ? guests.findIndex(guest => guest.who === 'child') : luck.integer(0, count - 1);
        const {x, y} = settings[spiller];
        const reach = 0.62;
        const isJuice = guests[spiller].drink === 'juice';
        const stain = add('spill', x * reach + luck.jitter(0, 0.06), y * reach + luck.jitter(0, 0.03), [luck.uniform(0.1, 0.17), luck.uniform(0.08, 0.13)], {
            turn: luck.uniform(6.28), base: 0, a: [isJuice ? 0.5 : 0.72, !isJuice && luck.chance(0.6) ? 1 : 0], c: [hex('#ffffff'), hex('#ffffff'), isJuice ? hex('#d99a4a') : hex('#6d1a2a')],
        });
        things.splice(things.indexOf(stain), 1);
        things.splice(things.findIndex(thing => thing.kind === 'table') + 1, 0, stain);
    }

    const absent = guests.findIndex(guest => guest.who === 'absent');
    const morning = absent >= 0 ? settings[absent] : pair ? {x: (settings[pair[0]].x + settings[pair[1]].x) / 2, y: settings[pair[0]].y} : settings[0];
    return {things, flames, round, table, guests, menu, morning};
}
