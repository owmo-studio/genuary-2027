import type {Random} from '@owmo/engine';

const CROSSOVER = 100;
const DRIFT = .36;

// One set per layer. Amplitudes are fractions of each trait's range, not pixels.
// Registration, geometry and ink can drift back. Wear can only accumulate.
const traits = {
    x:        ['register', .070],
    y:        ['register', .070],
    turn:     ['register', .064],
    stagger:  ['register', .065],
    pitch:    ['register', .047],
    size:     ['shape', .105],
    aspect:   ['shape', .100],
    round:    ['shape', .119],
    rotation: ['shape', .086],
    weight:   ['shape', .113],
    hue:      ['ink', .090],
    light:    ['ink', .095],
    sheen:    ['ink', .085],
    wear:     ['wear', .018],
} as const;

type Trait = keyof typeof traits;
export type Values = Record<Trait, number>;
const names = Object.keys(traits) as Trait[];

function values(get: (name: Trait) => number): Values {
    const result = {} as Values;
    for (const name of names) result[name] = get(name);
    return result;
}

interface State {
    readonly value: Readonly<Values>;
    readonly bias: Readonly<Values>;
}
interface Impression {
    readonly generation: number;
    readonly easing: number;
    readonly influence: number;
    readonly strength: number;
    readonly loss: number;
    readonly x: number;
    readonly y: number;
    readonly curve: Uint8Array;
}

export interface Edition {
    readonly layers: readonly State[];
    readonly print: Impression;
}

function cleanPrint(r: Random): Impression {
    return {
        generation: 0, easing: r.uniform(2.7, 3.4),
        influence: 0, strength: 0, loss: 0, x: 0, y: 0,
        // A perfect reproduction maps each of 256 input levels onto itself.
        curve: Uint8Array.from({length: 256 * 3}, (_, i) => Math.floor(i / 3)),
    };
}

// Compose the machine's new transfer curve with the previous one. Once two
// tones collapse onto one level, no subsequent copy can tell them apart.
// Keep the table, not a bitmap, so skipping and scrubbing stay inexpensive.
function reprint(previous: Impression, r: Random): Impression {
    const generation = previous.generation + 1;
    // The crossover is about what drives the next change, not filter opacity.
    // The copier starts making its presence felt well before it overwhelms the print.
    const odds = (generation / CROSSOVER) ** previous.easing;
    const influence = odds / (1 + odds);
    const strength = influence ** 1.8;
    if (!r.chance(.12 + .32 * strength)) return {...previous, generation, influence, strength};

    const curve = previous.curve.slice();
    const channel = r.integer(0, 2);
    const gain = r.uniform(-.19, .19) * strength;
    const levels = Math.round(255 - r.uniform(120, 249) * strength);
    for (let i = channel; i < curve.length; i += 3) {
        const v = curve[i] / 255;
        const exposed = v + gain * v * (1 - v);
        curve[i] = Math.round(255 * Math.round(exposed * levels) / levels);
    }
    return {
        ...previous, generation, influence, strength, curve,
        loss: previous.loss + (1 - previous.loss) * r.uniform(.025, .105) * strength,
        x: r.jitter(previous.x, .31 * strength),
        y: r.jitter(previous.y, .31 * strength),
    };
}

/** Each original has its own weight for every trait on every layer. */
export function foundation(random: Random, count: number) {
    const order = random.fork('temperament').selection.shuffle(['register', 'shape', 'ink']);
    const weight: Values[] = [];
    const original: State[] = [];
    for (let i = 0; i < count; i++) {
        const r = random.fork('layer ' + i);
        const sensitivity = r.fork('sensitivity').uniform(.6, 1.1);
        weight.push(values(name => {
            if (name === 'wear') return r.fork('weight wear').uniform(.67, 1.16);
            const affinity = [1.20, .82, .45][order.indexOf(traits[name][0])];
            return sensitivity * affinity * r.fork('weight ' + name).uniform(.24, 1.08);
        }));
        original.push({
            value: values(name => name === 'wear' ? 0 : r.fork(name).uniform(.08, .92)),
            bias: values(name => {
                const b = r.fork('bias ' + name);
                return b.pick([-1, 1]) * b.uniform(.45, 1);
            }),
        });
    }
    return {weight, original: {layers: original, print: cleanPrint(random.fork('press'))}};
}

export function copy(parent: Edition, weight: readonly Values[], random: Random): Edition {
    // Lock in the composition as the machine takes over. Physical wear and
    // copier errors must keep advancing, even when the artwork barely moves.
    const print = reprint(parent.print, random.fork('press'));
    const motion = 1 - print.influence;
    const wearRate = .18 + 1.58 * print.strength;
    const layers = parent.layers.map((layer, i) => {
        const value = {...layer.value};
        const bias = {...layer.bias};
        const r = random.fork('layer ' + i);
        for (const name of names) {
            const stream = r.fork(name);
            // The slow bias evolves even when a trait sits out this copy.
            bias[name] = Math.max(-1, Math.min(1, stream.jitter(bias[name], .28)));
            const w = weight[i][name];
            if (!stream.chance(.18 + .54 * w)) continue;
            if (name === 'wear') {
                // Damage accumulates. Bias changes the speed, never the sign.
                // Even the fastest layer takes many generations to wear through.
                const speed = stream.jitter(1 + .24 * bias.wear, .11);
                value.wear += (1 - value.wear) * wearRate * traits.wear[1] * w * speed;
                continue;
            }
            const next = value[name] + DRIFT * motion * traits[name][1] * w * stream.jitter(bias[name], .32);
            // Reflect at the limit instead of piling copies up against it.
            if (next < 0 || next > 1) bias[name] *= -1;
            value[name] = next < 0 ? -next : next > 1 ? 2 - next : next;
        }
        return {value, bias};
    });
    return {layers, print};
}

/** Going back never truncates the series. Going forward visits or extends it. */
export function makeLineage(random: Random, count: number) {
    const {weight, original} = foundation(random.fork('foundation'), count);
    const editions: Edition[] = [original];
    return {
        get latest() { return editions.length - 1; },
        at(index: number) {
            if (!Number.isSafeInteger(index) || index < 0) throw new RangeError('Invalid edition index');
            while (editions.length <= index) {
                const next = random.fork('copy ' + editions.length);
                editions.push(copy(editions[editions.length - 1], weight, next));
            }
            return editions[index];
        },
    };
}
