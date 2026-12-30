import type {Random} from '@owmo/engine';
import type {Edition} from './lineage';

// Hue intervals in OKLCH: a neighbour of the dominant, a counterpoint
// for one smaller layer, and the tint of the palest ink.
const harmonies = {
    analogous: [-28, 47, 19],
    complementary: [6, 180, 180],
    split: [0, 150, 210],
    triad: [-12, 120, 240],
    tetrad: [42, 180, 222],
    tonal: [-9, 14, 0],
};

// Shadow, paper, spacing of the values, peak chroma and gradient depth.
const treatments = [
    {shadow: .16, paper: .82, curve: 1.20, chroma: .140, wash: .078},
    {shadow: .29, paper: .94, curve:  .83, chroma: .085, wash: .063},
    {shadow: .18, paper: .94, curve: 1.00, chroma: .168, wash: .055},
    {shadow: .21, paper: .79, curve: 1.08, chroma: .106, wash: .103},
];

/** OKLCH to display RGB. Ease chroma back into gamut without changing the hue. */
function rgb(l: number, chroma: number, hue: number) {
    const angle = hue * Math.PI / 180;
    const encode = (v: number) => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055;
    for (let i = 0; i < 48; i++) {
        const a = chroma * Math.cos(angle), b = chroma * Math.sin(angle);
        const x = (l + .39633778 * a + .21580376 * b) ** 3;
        const y = (l - .10556135 * a - .06385417 * b) ** 3;
        const z = (l - .08948418 * a - 1.29148555 * b) ** 3;
        const r = 4.07674166 * x - 3.30771159 * y + .23096993 * z;
        const g = -1.268438 * x + 2.6097574 * y - .3413194 * z;
        const blue = -.00419609 * x - .70341861 * y + 1.7076147 * z;
        if (Math.min(r, g, blue) >= 0 && Math.max(r, g, blue) <= 1) return [encode(r), encode(g), encode(blue)];
        chroma *= .9;
    }
    return [encode(l ** 3), encode(l ** 3), encode(l ** 3)];
}

type Sheet = {punched: boolean; delay: number};

function fade(value: number, start: number, end: number) {
    const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
    return t * t * (3 - 2 * t);
}

// Move around the wheel, not through the grey between two opposing colours.
function shift(from: number, to: number) {
    const delta = to - from;
    return delta - 360 * Math.round(delta / 360);
}

export function makePalette(random: Random, sheets: readonly Sheet[]) {
    const count = sheets.length;
    const key = random.uniform(360);
    const [near, contrast, tint] = random.pick(Object.values(harmonies));
    const {shadow, paper, curve, chroma, wash} = random.pick(treatments);
    const hand = random.pick([-1, 1]);
    // A sheet with holes can fill most of the frame. Save the accent for
    // smaller marks rather than letting it take over the entire print.
    const candidates = [count - 1, count - 2, count].filter(i => !sheets[i - 1].punched);
    const accent = candidates[0] ?? count - 1;
    // The copier exaggerates one hue, cross-feeds another into the highlights
    // and leaks a third into patches of excess ink. Each plate mixes them differently.
    const press = random.fork('separations');
    const cast = hand * press.uniform(45, 156);
    const dyes = [cast, cast + hand * press.uniform(42, 103), cast - hand * press.uniform(92, 176)];
    const paperTone = press.chance(.58) ? press.uniform(.21, .37) : press.uniform(.67, .84);
    const channels = press.selection.bag([0, 0, 1, 2]);
    const inks = Array.from({length: count + 1}, (_, i) => {
        const depth = i / count;
        const tone = shadow + (paper - shadow) * depth ** curve;
        const angle = i === accent ? contrast : i === count ? tint : i % 2 ? near : 0;
        let strength = .26 + .53 * Math.sin(depth * Math.PI);
        if (i === count && paper < .9) strength = .86;
        if (i === accent) strength = 1.16;
        const r = press.fork('layer ' + i);
        const channel = i ? channels.draw() : 0;
        const offset = r.pick([1, 2]);
        return {
            angle: angle * hand, tone, strength,
            shadowInk: dyes[channel] + r.uniform(-18, 18),
            highlightInk: dyes[(channel + offset) % 3] + r.uniform(-18, 18),
            leakInk: dyes[(channel + 3 - offset) % 3],
            gain: r.uniform(.16, .31),
            lift: r.uniform(-.065, .065),
        };
    });
    return ({layers: edition}: Edition) => {
        const root = key + (edition[0].value.hue - .5) * 128;
        const exposure = edition.reduce((sum, layer) => sum + layer.value.wear, 0) / count;
        return inks.map(({angle, strength, tone, shadowInk, highlightInk, leakInk, gain, lift}, i) => {
            const v = edition[Math.max(0, i - 1)].value;
            const h = root + angle + (v.hue - .5) * 27;
            const l = tone + (v.light - .5) * .064;
            const fault = i ? fade(v.wear, .21 + .65*sheets[i-1].delay, .94) : fade(exposure, .48, .94);
            const deep = Math.max(.10, l - wash);
            const pale = Math.min(.98, l + wash);
            const c = chroma * strength;
            const boost = i ? gain : .145;
            return {
                dark: rgb(deep + fault * ((i ? .39 + lift : paperTone - .055) - deep),
                    c + fault * (boost - c), h - 7 + fault * shift(angle - 7, shadowInk)),
                light: rgb(pale + fault * ((i ? .79 + lift : paperTone + .065) - pale),
                    c*.85 + fault * (boost - c*.85), h + 7 + fault * shift(angle + 7, i ? highlightInk : cast + 27)),
                leak: rgb(.66 - lift, .27, root + leakInk + (v.hue - .5) * 70),
            };
        });
    };
}
