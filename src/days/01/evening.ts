import type {Random} from '@owmo/engine';
import type {Kind} from './things';

// First somebody has dinner. Then everybody leaves. Only what they left is ever drawn.

/** What kind of evening it was. It decides almost everything else. */
export type Occasion = 'supper' | 'birthday' | 'argument' | 'cards' | 'date' | 'alone' | 'moving' | 'newborn';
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
    occasion: Occasion;
    /** From 0 in midwinter, when the tree outside is bare and the sun is low, to 1 in summer. */
    season: number;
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

/** What's under the cloth. */
const BARE = colours('#5b3218', '#a56a38');

const FLOORS = [
    {tiles: 0, c: colours('#4a2c18', '#8a5a34')},
    {tiles: 0, c: colours('#5d4a3a', '#957a5e')},
    {tiles: 1, c: colours('#40302a', '#b9a78c')},
    {tiles: 1, c: colours('#2f4640', '#a9aa94')},
];

const WINE = hex('#4a0a18');
const JUICE = hex('#d8741a');
const STEEL = hex('#8f8d89');
const COFFEE = hex('#2c170c');
const BRASS = hex('#b08a45');
const CARDBOARD = colours('#a57c50', '#c9ae84');
const MENUS = ['fish', 'mussels', 'pasta', 'chicken'] as const;
const SAUCE = {fish: hex('#a89a4e'), mussels: hex('#c49a4e'), pasta: hex('#a8301a'), chicken: hex('#7a4420')};

/** Two woods and a seat. */
const WOODS = [colours('#3b2415', '#6d4526', '#8c9a80'), colours('#7a532e', '#b98a55', '#c8b48c'), colours('#23201d', '#3f3934', '#8c5443'), colours('#5f7468', '#8ca294', '#d9ceb4')];

/** What stays the same from one evening to the next, for as long as they live here. */
export interface Home {
    cloth: (typeof CLOTHS)[number];
    floor: (typeof FLOORS)[number];
    chairs: Colour[];
    /** What they found to replace the one that broke. */
    spare: Colour[];
    isRound: boolean;
    hasRush: boolean;
    fur: Colour[];
    plateStyle: number;
    /** The one the child won't eat without. */
    smallPlate: Colour;
}
export function makeHome(random: Random, isWooden = false): Home {
    const wood = random.pick(WOODS);
    return {
        cloth: random.pick(CLOTHS),
        floor: isWooden ? FLOORS[random.integer(0, 1)] : random.pick(FLOORS),
        chairs: wood,
        spare: random.pick(WOODS.filter(other => other !== wood)),
        isRound: random.chance(0.35),
        hasRush: random.chance(0.5),
        fur: random.pick([colours('#a8703a', '#6b3d1c', '#e6d3b4'), colours('#77716a', '#3b3734', '#d8d2c6'), colours('#403b38', '#24211f', '#4d4743')]),
        plateStyle: random.integer(0, 3),
        smallPlate: random.pick(colours('#e2a53a', '#7fb0b8', '#d9806a')),
    };
}

/** What was decided before anybody sat down. */
export interface Plan {
    occasion: Occasion;
    count: number;
    home: Home;
    cat: boolean;
    child: boolean;
    absent: boolean;
    /** Late enough in life that everyone needs their glasses. */
    old: boolean;
    /** One chair has been replaced, after an evening that ended badly. */
    broken: boolean;
    /** An earlier evening this one repeats: the same meal, in the same seats. */
    echoes?: number;
}

export function haveDinner(random: Random, {occasion, count, home, ...plan}: Plan, room = random.fork('room')): Evening {
    const things: Thing[] = [];
    const flames: Flame[] = [];
    const luck = random.fork('luck');
    const people = random.fork('people');
    const isMeal = occasion !== 'cards' && occasion !== 'moving' && occasion !== 'newborn';
    const {floor, plateStyle} = home;
    // Nobody unpacks a tablecloth on the first night.
    const {pattern, c: cloth, napkin, plate} = occasion === 'moving' ? {...home.cloth, pattern: 0, c: BARE} : home.cloth;
    const menu = room.pick(MENUS);
    const sauce = SAUCE[menu];

    const add = (kind: Kind, x: number, y: number, size: number | [number, number], options: Partial<Thing> = {}) => {
        const thing: Thing = {kind, x, y, turn: 0, size: typeof size === 'number' ? [size, size] : size, base: 0.001, a: [], c: [], seed: luck.uniform(50), ...options};
        things.push(thing);
        return thing;
    };

    // Who was invited, and how it went.
    const isGroup = occasion !== 'date' && occasion !== 'moving' && occasion !== 'alone';
    const round = home.isRound;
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
    // With two of them, it's always the same chair that ends up empty.
    if (count === 2) order.sort();
    if (plan.absent) {
        Object.assign(guests[order[0]], {who: 'absent', lipstick: false, level: 0});
        // Waiting for somebody is thirsty work.
        if (count === 2) Object.assign(guests[order[1]], {drink: 'wine', level: 0, finished: false});
    }
    if (plan.child) Object.assign(guests[order[1]], {who: 'child', drink: 'juice', level: people.uniform(0.2, 0.7), messy: 1, lipstick: false, finished: false});
    if (occasion === 'argument') {
        // Dinner stopped where it was.
        for (const guest of guests) Object.assign(guest, {finished: false, level: guest.who === 'child' ? guest.level : people.uniform(0.3, 0.85)});
        Object.assign(guests[order[0]], {who: 'early', drink: 'wine'});
    } else if (isMeal && count > 2 && people.chance(0.4)) Object.assign(guests[order[2]], {who: 'early', level: people.uniform(0.6, 0.85), finished: false});
    // Somebody was needed in the other room.
    if (occasion === 'newborn') guests[0].who = 'early';
    const stormed = occasion === 'argument' ? order[0] : -1;
    const adults = order.filter(i => guests[i].who === 'guest');
    if (plan.old) for (const i of adults.slice(0, 2)) guests[i].glasses = true;
    else if (adults.length && people.chance(0.25)) guests[adults[0]].glasses = true;
    if (adults.length && people.chance(0.45)) guests[people.pick(adults)].coat = true;

    // The table, and where everybody sat. Each seat knows which way is towards the middle.
    const table: [number, number] = round ? [0.5 + count * 0.04, 0.5 + count * 0.04] : [count === 1 ? 0.52 : count === 2 ? 0.62 : count <= 4 ? 0.8 : count === 5 ? 0.92 : 1.05, 0.5];
    const side = room.pick([-1, 1]);
    const seats: {x: number; y: number; turn: number}[] = [];
    if (occasion === 'date') {
        // On two sides of a corner, not across from each other.
        if (round) for (const t of side > 0 ? [-1.45, -0.1] : [-3.04, -1.69]) seats.push({x: Math.cos(t) * table[0], y: Math.sin(t) * table[0], turn: t + Math.PI / 2});
        else if (side > 0) seats.push({x: 0.12, y: -table[1], turn: 0}, {x: table[0], y: 0.06, turn: Math.PI / 2});
        else seats.push({x: -table[0], y: 0.06, turn: -Math.PI / 2}, {x: -0.12, y: -table[1], turn: 0});
    } else if (round) {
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
    const pair = occasion === 'date' ? [0, 1] : occasion !== 'supper' && occasion !== 'birthday' ? undefined : talkers.length && people.chance(0.75) ? people.pick(talkers) : undefined;
    if (pair) {
        guests[pair[0]].leans = 1;
        guests[pair[1]].leans = -1;
        for (const i of pair) Object.assign(guests[i], {level: people.uniform(0.05, 0.3), drink: 'wine'});
    }

    add('floor', 0, 0, 4, {base: -0.74, a: [floor.tiles], c: floor.c});

    // Chairs go under the table, so they're drawn before it.
    const oak = home.chairs;
    const rush = home.hasRush ? 1 : 0;
    const place = (seat: {x: number; y: number; turn: number}, x: number, y: number) => {
        const [c, s] = [Math.cos(seat.turn), Math.sin(seat.turn)];
        return {x: seat.x + x * c - y * s, y: seat.y + x * s + y * c};
    };
    let warm: {x: number; y: number} | undefined;
    seats.forEach((seat, i) => {
        const guest = guests[i];
        const back = guest.who === 'absent' ? 0.05 : guest.who === 'early' ? luck.uniform(-0.3, -0.22) : luck.uniform(-0.15, -0.03);
        // Chairs of two talkers turn towards each other.
        const swing = guest.who === 'absent' ? 0 : guest.leans ? -guest.leans * luck.uniform(0.35, 0.55) : luck.distribution.normal(0, 0.16) + (guest.who === 'early' ? luck.pick([-0.5, 0.5]) : 0);
        const at = place(seat, guest.who === 'absent' ? 0 : luck.jitter(guest.leans * 0.05, 0.03), back);
        const turn = seat.turn + swing;
        if (occasion === 'moving') {
            // The chairs are still somewhere in the van.
            const height = luck.uniform(0.36, 0.42);
            add('carton', at.x, at.y - Math.sign(seat.y) * -0.12, [luck.uniform(0.19, 0.23), 0.17], {turn: seat.turn + luck.jitter(0, 0.3), base: -0.74, a: [height, 0], c: CARDBOARD});
            return;
        }
        if (i === stormed) {
            const down = place(seat, luck.jitter(0, 0.1), -0.13);
            add('fallen', down.x, down.y, [0.23, 0.45], {turn: seat.turn + luck.pick([-1, 1]) * luck.uniform(1.15, 1.45), base: -0.74, c: oak});
            return;
        }
        const isSpare = plan.broken && count > 1 && i === 0;
        add('chair', at.x, at.y, [0.24, 0.28], {turn, base: 0, a: [isSpare ? 1 - rush : rush], c: isSpare ? home.spare : oak});
        if (guest.who === 'early') warm = at;
        if (guest.coat) add('coat', at.x + Math.sin(turn) * 0.2, at.y - Math.cos(turn) * 0.2, [0.28, 0.24], {turn: turn + Math.PI, base: 0.12, c: [luck.pick(colours('#7b3b34', '#33506b', '#c39a4a', '#4d5a44'))]});
    });

    // Somebody else lives here.
    /** The corner of the room it likes, unless somebody has left a chair there. */
    const quiet = (x: number, y: number) => {
        const chairs = things.filter(({kind}) => kind === 'chair' || kind === 'fallen');
        const spots = [[x, y], [-x, y], [x, -y], [-x, -y]].map(([x, y]) => ({x: x * (table[0] + 0.19), y: y * (table[1] + 0.14)}));
        const room = (spot: {x: number; y: number}) => Math.min(...chairs.map(chair => Math.hypot(spot.x - chair.x, spot.y - chair.y) - (chair.kind === 'fallen' ? 0.12 : 0)));
        return spots.find(spot => room(spot) > 0.42) ?? spots.sort((a, b) => room(b) - room(a))[0];
    };
    const corner = room.pick([-1, 1]);
    if (occasion === 'moving') {
        for (const [side, x, y] of [[corner, 0.24, 0.2], [-corner, 0.27, -0.3], [-corner, 0.3, 0.33]]) {
            add('carton', side * (table[0] + x), corner * (table[1] + y - 0.25), [luck.uniform(0.17, 0.25), luck.uniform(0.15, 0.2)], {turn: luck.jitter(0, 0.35), base: -0.74, a: [luck.uniform(0.25, 0.5), 0], c: CARDBOARD});
        }
    }
    if (plan.cat) {
        // In the warmest seat, or a box if there is one.
        const at = occasion === 'moving' ? {x: corner * -(table[0] + 0.3), y: corner * 0.05} : (warm ?? quiet(corner, room.pick([-1, 1])));
        if (occasion === 'moving') add('carton', at.x, at.y, [0.24, 0.23], {turn: luck.jitter(0, 0.3), base: -0.74, a: [0.2, 1], c: CARDBOARD});
        add('cat', at.x, at.y, 0.15, {base: warm ? -0.28 : occasion === 'moving' ? -0.71 : -0.74, turn: room.uniform(6.28), c: home.fur});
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
        const gaps = Math.max(2, Math.ceil((long.half * 2) / r));
        const row = long.half ? Array.from({length: gaps + 1}, (_, i) => (i / gaps) * 2 - 1) : [0];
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

    /** How high the table is here, with whatever is already standing on it. Nothing if a crumb wouldn't stay there. */
    const surface = (x: number, y: number) => {
        let height: number | undefined = 0;
        for (const thing of things) {
            const [dx, dy] = [x - thing.x, y - thing.y];
            const [c, s] = [Math.cos(thing.turn), Math.sin(thing.turn)];
            const [u, v] = [(dx * c + dy * s) / (thing.size[0] - 0.003), (dy * c - dx * s) / (thing.size[1] - 0.003)];
            const from = Math.hypot(u, v);
            const rim = (start: number) => Math.min(1, Math.max(0, (from - start) / (0.96 - start))) ** 2;
            if (thing.kind === 'plate' && from < 1) height = thing.base + 0.005 + 0.017 * rim(0.6);
            else if (thing.kind === 'dish' && from < 1) height = thing.base + 0.007 + 0.03 * rim(0.68);
            else if (thing.kind === 'board' && Math.abs(u) < 1 && Math.abs(v) < 1) height = 0.018;
            else if (thing.kind === 'paper' && Math.abs(u) < 1 && Math.abs(v) < 1) height = 0.002;
            else if (thing.kind === 'loaf' && u < thing.a[0] / thing.size[0] && Math.abs(u) < 1 && Math.abs(v) < 1) height = undefined;
            else if (thing.kind === 'cake' && from < 1 && (((Math.atan2(dy, dx) - thing.turn) / (Math.PI * 2)) % 1 + 1) % 1 > thing.a[0]) height = undefined;
            else if (['napkin', 'glass', 'cup', 'candle', 'bottle', 'bowl', 'cork', 'shards'].includes(thing.kind) && from < 1) height = undefined;
        }
        return height;
    };
    const crumbs = (x: number, y: number, spread: number, n: number, colour: Colour) => {
        for (let i = 0; i < n; i++) {
            const at = {x: luck.distribution.normal(x, spread), y: luck.distribution.normal(y, spread)};
            const size = luck.distribution.power(0.0009, 0.0034, 2.2);
            const base = surface(at.x, at.y);
            if (inside(at.x, at.y, 0.02) && base !== undefined) add('crumb', at.x, at.y, size, {base, c: [colour], turn: luck.uniform(6)});
        }
    };
    const CRUST = hex('#b87a3c');
    /** Cards land one on top of another. */
    const deal = (x: number, y: number, n: number, spread: number, back: Colour, isUp: () => boolean, turn?: number) => {
        for (let i = 0; i < n; i++) {
            const fan = turn === undefined ? luck.uniform(6.28) : turn + (i - (n - 1) / 2) * -0.2;
            const slide = turn === undefined ? 0 : (i - (n - 1) / 2) * 0.017;
            add('card', luck.jitter(x + slide * Math.cos(turn ?? 0), spread), luck.jitter(y + slide * Math.sin(turn ?? 0), spread), [0.0325, 0.0455], {turn: fan, a: [isUp() ? 0 : 1, luck.integer(1, 7), luck.chance() ? 1 : 0, i], c: [back]});
        }
    };
    const cardBack = luck.pick(colours('#8f2f2a', '#2c4a72'));
    const winner = luck.integer(0, count - 1);

    // Plates first, so nothing else lands on them.
    const settings = seats.map((seat, i) => {
        const guest = guests[i];
        const isAbsent = guest.who === 'absent';
        const plateAt = place(seat, isAbsent ? 0 : luck.jitter(guest.leans * 0.02, 0.02), isAbsent ? 0.17 : luck.uniform(0.165, 0.2));
        claim(plateAt.x, plateAt.y, isMeal ? 0.137 : occasion === 'cards' ? 0.085 : 0.03);
        // Nobody has moved anything at an unused place, so keep the whole setting clear.
        if (isAbsent) {
            for (const [x, y] of [[-0.19, 0.1], [-0.19, 0.17], [-0.19, 0.24], [0.165, 0.1], [0.165, 0.17], [0.165, 0.24]]) {
                const at = place(seat, x, y);
                claim(at.x, at.y, x < 0 ? 0.06 : 0.02);
            }
        }
        return plateAt;
    });

    // A pizza box takes up most of the table, so everything else goes around it.
    const boxTurn = luck.uniform(-0.5, 0.5) + luck.pick([0, Math.PI]);
    if (occasion === 'moving') {
        for (let u = -3; u <= 3; u++) for (const v of [-1, 0, 1]) claim(u * 0.105 * Math.cos(boxTurn) - v * 0.125 * Math.sin(boxTurn), u * 0.105 * Math.sin(boxTurn) + v * 0.125 * Math.cos(boxTurn), 0.068);
    }

    const stains: Thing[] = [];
    const napkinColour = (i: number) => (i % 2 && pattern === 0 ? [napkin[1], napkin[0], sauce] : [napkin[0], napkin[1], sauce]);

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
        if (occasion === 'cards') {
            // Whoever won showed everyone. The rest put theirs down.
            deal(x, y, 5, i === winner ? 0.002 : 0.012, cardBack, () => i === winner, i === winner || luck.chance() ? seat.turn : undefined);
            const purse = find(...(Object.values(on(-hand * 0.15, 0.02)) as [number, number]), 0.035, 0.2);
            for (let n = purse ? (i === winner ? luck.integer(16, 24) : luck.integer(0, 4)) : 0; n > 0; n--) {
                const spread = i === winner ? 0.02 : 0.012;
                const [t, d] = [luck.uniform(6.28), Math.min(2, Math.abs(luck.distribution.normal(0, 1.2))) * spread];
                add('coin', purse!.x + Math.cos(t) * d, purse!.y + Math.sin(t) * d, luck.pick([0.0095, 0.011, 0.0125]), {base: 0.001 + (i === winner ? luck.uniform(0.008) : 0), turn: luck.uniform(6.28), c: [luck.pick(colours('#a8794a', '#9c9a94', '#b59a55'))]});
            }
        }
        if (isMeal) layPlace();
        function layPlace() {
            const eaten = isAbsent ? 0 : occasion === 'argument' ? luck.uniform(0.6, 0.78) : guest.who === 'early' ? 0.62 : isChild ? 0.55 : luck.uniform(0.32, 0.5);
            const china = isChild ? [home.smallPlate, hex('#f0ead8')] : plate;
            add('plate', x, y, r, {turn: luck.uniform(6), a: [eaten, isChild ? 1 : plateStyle], c: [...china, sauce]});

            // What was on it.
            if (!isAbsent) {
                const left = guest.finished ? 1 : 2;
                if (menu === 'fish' && !isChild) {
                    const at = on(luck.jitter(0, 0.012), 0.022);
                    add('fishbone', at.x, at.y, [0.088, 0.04], {turn: seat.turn + luck.jitter(guest.left ? Math.PI : 0, 0.3), base: 0.007, c: colours('#c9b693', '#6f7678')});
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
                        const base = surface(at.x, at.y);
                        if (inside(at.x, at.y, 0.01) && base !== undefined) add('pea', at.x, at.y, 0.0046, {base, c: colours('#5f8a2c')});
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
        }

        // The glass goes above the hand that drinks. Two people talking bring theirs together.
        const reach = isAbsent ? 0.02 : 0.2;
        const goal = occasion === 'moving' ? on(hand * 0.17, 0) : on(guest.leans ? guest.leans * 0.2 : hand * 0.13, guest.leans ? 0.12 : 0.17);
        const radius = occasion === 'newborn' ? 0.066 : guest.drink === 'wine' ? 0.036 : 0.032;
        const glassAt = find(goal.x, goal.y, i === stormed ? 0.09 : radius + 0.004, Math.max(reach, i === stormed ? 0.4 : occasion === 'moving' ? 0.3 : 0.16));
        if (glassAt && occasion === 'newborn') {
            add('cup', glassAt.x, glassAt.y, 0.068, {turn: luck.uniform(6.28), c: [plate[0], plate[1], COFFEE]});
        } else if (glassAt && occasion === 'moving') {
            add('papercup', glassAt.x, glassAt.y, 0.038, {a: [luck.uniform(0.05, 0.5)], c: [hex('#dcd6c8'), hex('#dcd6c8'), WINE]});
        } else if (glassAt && i === stormed) {
            // It didn't fall by itself.
            const {x: bx, y: by} = glassAt;
            stains.push(add('spill', bx, by, [0.17, 0.13], {turn: luck.uniform(6.28), base: 0, a: [0.75, 0], c: [WINE, WINE, hex('#6d1a2a')]}));
            add('shards', bx, by, 0.115, {turn: luck.uniform(6.28)});
            claim(bx, by, 0.095);
        } else if (glassAt) {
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
        if (!isAbsent && isMeal) {
            const goal = guest.who === 'early' ? on(0, 0.01) : on(-hand * 0.19, luck.uniform(-0.06, 0.08));
            const size = luck.uniform(0.062, 0.08);
            const at = guest.who === 'early' ? goal : find(goal.x, goal.y, size * 0.88, 0.24);
            if (at) add('napkin', at.x, at.y, size, {turn: luck.uniform(6), base: guest.who === 'early' ? 0.016 : 0.001, a: [0, guest.messy > 0.45 ? 0.8 : 0], c: napkinColour(i)});
            crumbs(...(Object.values(on(0, -0.1)) as [number, number]), 0.06, Math.round(guest.messy * 26), CRUST);
        }

        if (isChild) {
            // Everyone the child was told was coming is in the drawing, whether they came or not.
            const goal = on(-hand * 0.24, 0.1);
            const turn = seat.turn + luck.jitter(0, 0.35);
            const at = find(goal.x, goal.y, 0.082, 0.5, {half: 0.034, turn}) ?? find(goal.x, goal.y, 0.075, 0.9, {half: 0.03, turn});
            if (at) {
                add('paper', at.x, at.y, [0.105, 0.075], {turn, a: [count, i, luck.pick([-1, 1])], c: []});
                for (const colour of luck.selection.sample(colours('#c23b2a', '#2f63a0', '#e0a21e', '#3f7f3a', '#7a4a93', '#e07a2a'), luck.integer(3, 5))) {
                    const [length, turn] = [luck.uniform(0.018, 0.036), luck.uniform(6.28)];
                    const spot = find(at.x, at.y, 0.0085, 0.26, {half: length - 0.006, turn});
                    if (spot) add('crayon', spot.x, spot.y, [length, 0.006], {turn, c: [colour]});
                }
            }
        }
        if (guest.glasses) {
            const goal = on(-hand * 0.16, 0.16);
            const turn = seat.turn + luck.jitter(Math.PI, 0.7);
            const at = find(goal.x, goal.y, 0.036, 0.36, {half: 0.033, turn});
            if (at) add('spectacles', at.x, at.y, [0.066, 0.034], {turn, c: [luck.pick(colours('#1b1512', '#5a2f18', '#8b7a55'))]});
        }
    });

    // The middle of the table.
    const along = (t: number) => ({x: round ? 0 : t * (table[0] - 0.25), y: 0});
    if (occasion === 'moving') {
        add('pizza', 0, 0, [0.37, 0.185], {turn: boxTurn, a: [luck.pick([0.125, 0.25, 0.375])], c: [hex('#c0a27a')]});
        for (let n = luck.integer(3, 5); n > 0; n--) {
            const [x, y] = [luck.uniform(0.07, 0.3), luck.jitter(0, 0.11)];
            add('crust', x * Math.cos(boxTurn) - y * Math.sin(boxTurn), x * Math.sin(boxTurn) + y * Math.cos(boxTurn), [0.062, 0.03], {turn: luck.uniform(6.28), base: 0.004, a: [luck.uniform(0.25, 0.39)], c: [hex('#a8682e')]});
        }
    } else if (occasion === 'newborn') {
        // Nobody cooked. Everything within reach is for one hand.
        const wool = luck.pick([colours('#c9b27a', '#e9e0cc'), colours('#8fa7a0', '#e9e0cc'), colours('#b98274', '#e9e0cc')]);
        const near = settings[1];
        const put = (kind: Kind, r: number, size: number | [number, number], options: Partial<Thing>) => {
            const at = find(near.x * 0.4 + luck.jitter(0, 0.16), near.y * 0.4, r, 0.5);
            if (at) add(kind, at.x, at.y, size, {turn: luck.uniform(6.28), ...options});
            return at;
        };
        put('feeder', 0.078, [0.03, 0.08], {c: [wool[0]]});
        put('napkin', 0.086, 0.095, {a: [0, 0], c: colours('#e6e1d4', '#a9bfc4')});
        put('dummy', 0.035, 0.03, {c: wool});
        const socks = put('sock', 0.05, 0.04, {c: wool});
        if (socks) add('sock', socks.x + 0.035, socks.y + luck.jitter(0, 0.015), 0.04, {turn: luck.uniform(6.28), base: 0.004, c: wool});
        put('slice', 0.055, [0.052, 0.046], {a: [luck.jitter(0, 0.03)], c: [hex('#8a4c1e'), hex('#8a4c1e'), hex('#e8d6b0')]});
        for (let n = luck.integer(2, 3); n > 0; n--) put('cup', 0.07, 0.068, {c: [plate[0], plate[1], COFFEE]});
    } else if (occasion === 'cards') {
        // Dinner was cleared to one end to make room.
        const at = find(along(luck.pick([-1, 1])).x, round ? 0.2 : 0, 0.137, 0.6);
        for (let n = 0; at && n < count; n++) add('plate', luck.jitter(at.x, 0.008), luck.jitter(at.y, 0.008), 0.135, {turn: luck.uniform(6), base: 0.001 + n * 0.012, a: [n === count - 1 ? 0.45 : 0, plateStyle], c: [...plate, sauce]});
        for (let n = 0; at && n < count; n++) add('fork', luck.jitter(at.x, 0.02), luck.jitter(at.y, 0.02), [0.02, 0.105], {turn: 0.8 + luck.jitter(0, 0.35), base: 0.012 * count + 0.008 + n * 0.002, c: [STEEL]});
        const pack = find(0, 0, 0.06, 0.4);
        if (pack) deal(pack.x, pack.y, 14, 0.004, cardBack, () => false, 0.3);
        const nuts = find(0.1, 0, 0.075, 0.5);
        if (nuts) {
            add('bowl', nuts.x, nuts.y, 0.075, {a: [0], c: [plate[0], plate[1], sauce]});
            for (let n = 34; n > 0; n--) {
                const [t, d] = [luck.uniform(6.28), Math.sqrt(luck.uniform()) * 0.042];
                add('pit', nuts.x + Math.cos(t) * d, nuts.y + Math.sin(t) * d, 0.045, {base: 0.012 + luck.uniform(0.01), turn: luck.uniform(6.28), a: [0], c: [hex('#a9783f'), hex('#a9783f')]});
            }
        }
    } else if (occasion === 'alone') {
        const near = settings[0];
        const turn = seats[0].turn + luck.jitter(0, 0.3);
        const at = find(near.x - 0.27, near.y * 0.6, 0.098, 0.45, {half: 0.045, turn});
        if (at) add('book', at.x, at.y, [0.115, 0.08], {turn, c: [luck.pick(colours('#6d2f28', '#2f4a4f', '#4a3a5a'))]});
    } else if (occasion === 'date') {
        // One pudding, two spoons.
        const goal = {x: side * 0.12, y: 0.02};
        const at = find(goal.x, goal.y, 0.13, 0.4);
        if (at) {
            const turn = luck.uniform(6.28);
            add('plate', at.x, at.y, 0.1, {a: [0.3, plateStyle], c: [...plate, hex('#4a2414')]});
            add('cake', at.x, at.y, 0.07, {turn, base: 0.01, a: [luck.uniform(0.78, 0.88)], c: colours('#5a3220', '#e9d9bd', '#7d4a2b')});
            for (const seat of seats) {
                const away = Math.atan2(seat.y - at.y, seat.x - at.x) + luck.jitter(0, 0.25);
                add('spoon', at.x + Math.cos(away) * 0.104, at.y + Math.sin(away) * 0.104, [0.02, 0.1], {turn: away + Math.PI / 2, base: 0.012, c: [STEEL]});
            }
        }
    } else if (occasion === 'birthday') {
        const at = find(along(0).x, 0, 0.143, 0.4) ?? find(along(0).x, 0, 0.13, 0.5);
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
            add('dish', at.x, at.y, [0.165, 0.112], {turn, a: [occasion === 'argument' ? 0.95 : luck.uniform(0.45, 0.62)], c: [plate[0], plate[1], sauce]});
            add('spoon', at.x + 0.05 * Math.cos(turn), at.y + 0.05, [0.026, 0.12], {turn: turn - luck.uniform(0.6, 2), base: 0.03, a: [0.05], c: [STEEL]});
        }
    }

    const candles = occasion === 'alone' || occasion === 'newborn' || occasion === 'moving' ? 1 : occasion === 'date' ? 2 : luck.integer(2, 3);
    // Long evenings leave stubs. Short ones leave most of a candle.
    const wax = occasion === 'argument' ? [0.14, 0.2] : pair || occasion === 'cards' ? [0.03, 0.08] : [0.05, 0.16];
    for (let i = 0; i < candles; i++) {
        const goal = along(candles === 1 ? 0.1 : (i / (candles - 1) - 0.5) * 1.25);
        const at = find(round ? (i - (candles - 1) / 2) * 0.3 : goal.x, luck.jitter(0, 0.05), 0.045, 0.45);
        if (!at) continue;
        const height = luck.uniform(wax[0], wax[1]);
        add('candle', at.x, at.y, 0.043, {a: [height], c: [luck.pick(colours('#efe3c8', '#e8d9b4', '#c9d0c4')), luck.chance(0.6) ? BRASS : hex('#77746f')]});
        flames.push({x: at.x, y: at.y, z: height + 0.022, out: 0});
    }
    // They burn out one at a time. The last is the one nearest whoever stayed up talking.
    const talk = pair ? settings[pair[0]] : {x: luck.uniform(-1, 1), y: 0};
    const away = (flame: Flame) => Math.hypot(flame.x - talk.x, flame.y - talk.y);
    flames.sort((a, b) => away(b) - away(a)).forEach((flame, i) => (flame.out = 0.27 + i * 0.075));

    for (let n = occasion === 'newborn' ? 0 : occasion === 'argument' ? 1 : Math.min(3, 1 + Math.floor(guests.filter(guest => guest.drink === 'wine').length / 3)); n > 0; n--) {
        const at = find(along(luck.uniform(-0.8, 0.8)).x, 0, 0.04, 0.5);
        if (at) add('bottle', at.x, at.y, 0.039, {c: [luck.pick(colours('#1d2f1a', '#26361c', '#3a2a14'))]});
    }

    if (occasion === 'date' || luck.chance(isMeal && occasion !== 'alone' ? 0.6 : 0)) {
        const at = find(along(luck.uniform(-0.7, 0.7)).x, 0, 0.1, 0.5);
        if (at) {
            // Years later, somebody remembers which flowers they were.
            const petals = (occasion === 'date' ? room.fork('flowers') : luck).pick([colours('#e9e2d2', '#d9c78c', '#c99a2a'), colours('#d4614a', '#7e1f22', '#2a1712'), colours('#e3a7a0', '#b5525c', '#d9b04a'), colours('#7f8fc4', '#3d4a86', '#d8c25a')]);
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

    // Turned whichever way there's room for it. A dinner that stopped early leaves most of the loaf.
    const breadGoal = along(luck.uniform(-0.9, 0.9)).x;
    let breadAt: {x: number; y: number} | undefined;
    let turn = 0;
    for (let i = 0; i < 8 && !breadAt && isGroup && isMeal; i++) {
        turn = luck.uniform(-0.6, 0.6) * (1 + i * 0.4) + (luck.chance() ? Math.PI : 0);
        breadAt = find(breadGoal, 0, 0.08, 0.75, {half: 0.092, turn});
    }
    if (breadAt) {
        add('board', breadAt.x, breadAt.y, [0.17, 0.075], {turn, c: colours('#7d5229', '#c79a62')});
        add('loaf', breadAt.x - Math.cos(turn) * 0.05, breadAt.y - Math.sin(turn) * 0.05, [0.1, 0.05], {turn, base: 0.018, a: [occasion === 'argument' ? 0.075 : luck.uniform(-0.01, 0.05)], c: colours('#8a4c1e', '#c98a48', '#efdfbd')});
        crumbs(breadAt.x + Math.cos(turn) * 0.05, breadAt.y + Math.sin(turn) * 0.05, 0.05, 46, CRUST);
    }

    // The small things people do with their hands while they talk.
    const middle = pair ? {x: (settings[pair[0]].x + settings[pair[1]].x) / 2, y: (settings[pair[0]].y + settings[pair[1]].y) / 2} : along(luck.uniform(-0.5, 0.5));
    type Habit = 'peel' | 'cherries' | 'cards' | 'matches' | 'corks' | 'coffee' | 'key' | 'slice';
    const usual: Habit[] = ['peel', 'cherries', 'cards', 'matches', 'corks', 'coffee', 'key', 'slice'];
    const HABITS: Partial<Record<Occasion, Habit[]>> = {argument: [], newborn: ['key'], alone: ['coffee', 'matches', 'peel'], moving: ['key', 'matches', 'corks'], cards: ['corks', 'matches', 'peel'], date: ['cherries', 'corks', 'matches', 'coffee']};
    const habits = HABITS[occasion] ?? luck.selection.sample(usual, pair ? 5 : 3);
    for (const habit of habits) {
        const near = habit === 'key' ? settings[luck.integer(0, count - 1)] : middle;
        if (habit === 'peel') {
            const at = find(near.x, near.y, 0.062, 0.45);
            if (at) add('peel', at.x, at.y, 0.066, {turn: luck.uniform(6), a: [luck.uniform(11, 15)], c: colours('#dd7a1c')});
        } else if (habit === 'cherries') {
            const at = find(near.x, near.y, 0.05, 0.45);
            for (let n = at ? luck.integer(5, 12) : 0; n > 0; n--) add('pit', luck.distribution.normal(at!.x, 0.022), luck.distribution.normal(at!.y, 0.022), 0.045, {turn: luck.uniform(6.28), a: [luck.chance(0.6) ? 1 : 0], c: colours('#a87850', '#5d6b2c')});
        } else if (habit === 'cards') {
            const at = find(near.x, near.y, 0.075, 0.5);
            if (at) deal(at.x, at.y, 5, 0.035, cardBack, () => luck.chance(0.65));
        } else if (habit === 'matches') {
            const at = find(near.x, near.y, 0.035, 0.45);
            if (at) {
                add('matches', at.x, at.y, [0.028, 0.02], {turn: luck.uniform(6.28), c: colours('#b8402c', '#e6d6b0')});
                for (let n = luck.integer(1, 4); n > 0; n--) {
                    const turn = luck.uniform(6.28);
                    const spot = find(at.x, at.y, 0.006, 0.15, {half: 0.021, turn});
                    if (spot) add('match', spot.x, spot.y, [0.024, 0.003], {turn});
                }
            }
        } else if (habit === 'corks') {
            for (let n = luck.integer(1, 2); n > 0; n--) {
                const at = find(near.x, near.y, 0.027, 0.5);
                if (at) add('cork', at.x, at.y, [0.024, 0.013], {turn: luck.uniform(6.28), c: [hex('#c39a68'), hex('#c39a68'), WINE]});
            }
        } else if (habit === 'coffee') {
            for (let n = occasion === 'alone' ? 1 : luck.integer(1, 2); n > 0; n--) {
                const at = find(near.x, near.y, 0.068, 0.45);
                if (at) add('cup', at.x, at.y, 0.068, {turn: luck.uniform(6.28), c: [plate[0], plate[1], COFFEE]});
            }
        } else if (habit === 'key') {
            const at = find(near.x, near.y, 0.053, 0.45);
            if (at) add('key', at.x, at.y, [0.052, 0.045], {turn: luck.uniform(6.28), c: [BRASS]});
        } else {
            const at = find(near.x, near.y, 0.052, 0.45);
            if (at) add('slice', at.x, at.y, [0.052, 0.046], {turn: luck.uniform(6.28), a: [luck.jitter(0, 0.03)], c: [hex('#8a4c1e'), hex('#8a4c1e'), hex('#e8d6b0')]});
        }
    }

    // One accident, dealt with or not. Stains lie under everything, so they go in straight after the cloth.
    if (pattern > 0 && (occasion === 'supper' || occasion === 'birthday') && luck.chance(0.65)) {
        const spiller = guests.findIndex(guest => guest.who === 'child') >= 0 && luck.chance(0.5) ? guests.findIndex(guest => guest.who === 'child') : luck.integer(0, count - 1);
        const {x, y} = settings[spiller];
        const reach = 0.62;
        const isJuice = guests[spiller].drink === 'juice';
        const stain = add('spill', x * reach + luck.jitter(0, 0.06), y * reach + luck.jitter(0, 0.03), [luck.uniform(0.1, 0.17), luck.uniform(0.08, 0.13)], {
            turn: luck.uniform(6.28), base: 0, a: [isJuice ? 0.5 : 0.72, !isJuice && luck.chance(0.6) ? 1 : 0], c: [hex('#ffffff'), hex('#ffffff'), isJuice ? hex('#d99a4a') : hex('#6d1a2a')],
        });
        stains.push(stain);
    }
    // Wet cloth is never paler than dry cloth.
    for (const mark of things.filter(({kind}) => kind === 'spill' || kind === 'ring')) mark.c[2] = mark.c[2].map((value, i) => Math.min(value, cloth[0][i] * 0.5)) as Colour;
    for (const stain of stains) {
        things.splice(things.indexOf(stain), 1);
        things.splice(things.findIndex(thing => thing.kind === 'table') + 1, 0, stain);
    }

    const absent = guests.findIndex(guest => guest.who === 'absent');
    const morning = absent >= 0 ? settings[absent] : pair ? {x: (settings[pair[0]].x + settings[pair[1]].x) / 2, y: (settings[pair[0]].y + settings[pair[1]].y) / 2} : stormed >= 0 ? settings[stormed] : occasion === 'cards' ? settings[winner] : occasion === 'moving' || occasion === 'newborn' ? {x: 0, y: 0} : settings[0];
    return {things, flames, round, table, guests, menu, occasion, season: random.fork('season').uniform(), morning};
}
