import type {Random} from '@owmo/engine';
import {eachPixel, text, textWidth} from './font';

export type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const INK = '#000000';

export function makeCanvas(width: number, height: number) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(width));
    canvas.height = Math.max(1, Math.ceil(height));
    // Drawing on the CPU keeps the many self-copies and texture uploads cheap.
    const ctx = canvas.getContext('2d', {willReadFrequently: true})!;
    ctx.imageSmoothingEnabled = false;
    return {canvas, ctx};
}

function path(ctx: Ctx, points: number[], close = true) {
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    if (close) ctx.closePath();
}
const circle = (ctx: Ctx, x: number, y: number, r: number) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
};
const paint = (ctx: Ctx, fill: string, line = 0) => {
    ctx.fillStyle = fill;
    ctx.fill();
    if (line) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = line;
        ctx.stroke();
    }
};
const box = (ctx: Ctx, fill: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
};

/** Fills the current path with stripes, dots or the little zigzag flecks of 90s laminate. */
function patternFill(ctx: Ctx, style: number, ink: string, r: number) {
    if (style === 0) return;
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = ctx.fillStyle = ink;
    ctx.lineWidth = Math.max(1.4, r * 0.07);
    const gap = Math.max(4, r * 0.2);
    if (style === 1) {
        ctx.beginPath();
        for (let i = -2 * r; i < 2 * r; i += gap) {
            ctx.moveTo(i, -r * 1.5);
            ctx.lineTo(i + r * 3, r * 1.5);
        }
        ctx.stroke();
    } else {
        for (let y = -r, row = 0; y < r; y += gap * 1.3, row++) {
            for (let x = -r + (row % 2) * gap; x < r; x += gap * 2) {
                if (style === 2) {
                    circle(ctx, x, y, gap * 0.32);
                    ctx.fill();
                } else {
                    const flip = (row * 7 + Math.round(x)) % 2 ? 1 : -1;
                    path(ctx, [x, y, x + gap * 0.5, y + gap * 0.4 * flip, x + gap * 0.9, y, x + gap * 1.4, y + gap * 0.4 * flip], false);
                    ctx.stroke();
                }
            }
        }
    }
    ctx.restore();
}

/** Each symbol draws around the origin within roughly `r` pixels. `c` holds its colours, and `v` picks a variation. */
type Symbol = (ctx: Ctx, r: number, c: string[], v: number) => void;

const twice = (ctx: Ctx, r: number, c: string[], draw: () => void) => {
    ctx.save();
    ctx.translate(r * 0.14, r * 0.14);
    ctx.fillStyle = ctx.strokeStyle = c[1];
    draw();
    ctx.restore();
    ctx.fillStyle = ctx.strokeStyle = c[0];
    draw();
};

export const memphis: Record<string, Symbol> = {
    squiggle(ctx, r, c, v) {
        ctx.lineCap = ctx.lineJoin = 'round';
        ctx.lineWidth = r * 0.24;
        twice(ctx, r, c, () => {
            ctx.beginPath();
            for (let t = -1; t <= 1.001; t += 0.05) ctx.lineTo(t * r, Math.sin(t * (7 + (v % 3) * 2)) * r * 0.3);
            ctx.stroke();
        });
    },
    zigzag(ctx, r, c) {
        ctx.lineCap = ctx.lineJoin = 'miter' as CanvasLineJoin & CanvasLineCap;
        ctx.lineJoin = 'miter';
        ctx.lineWidth = r * 0.2;
        twice(ctx, r, c, () => {
            path(ctx, [-1, 0.2, -0.6, -0.25, -0.2, 0.2, 0.2, -0.25, 0.6, 0.2, 1, -0.25].map(n => n * r), false);
            ctx.stroke();
        });
    },
    triangle(ctx, r, c, v) {
        const points = [0, -r, r * 0.95, r * 0.75, -r * 0.95, r * 0.75];
        twice(ctx, r, c, () => {
            path(ctx, points);
            ctx.fill();
        });
        patternFill(ctx, v % 4, c[2], r);
    },
    disc(ctx, r, c, v) {
        twice(ctx, r, c, () => {
            circle(ctx, 0, 0, r * 0.85);
            ctx.fill();
        });
        patternFill(ctx, 1 + (v % 3), c[2], r);
    },
    bolt(ctx, r, c) {
        twice(ctx, r, c, () => {
            path(ctx, [0.15, -1, -0.6, 0.1, -0.1, 0.1, -0.35, 1, 0.6, -0.2, 0.1, -0.2, 0.55, -1].map(n => n * r));
            ctx.fill();
        });
    },
    cube(ctx, r, c, v) {
        const w = r * 0.85;
        const h = r * 0.48;
        path(ctx, [0, -r, w, -r + h, 0, -r + 2 * h, -w, -r + h]);
        paint(ctx, c[0], 1.5);
        path(ctx, [-w, -r + h, 0, -r + 2 * h, 0, r, -w, r - h]);
        paint(ctx, c[1], 1.5);
        if (v % 2) patternFill(ctx, 3, INK, r);
        path(ctx, [w, -r + h, 0, -r + 2 * h, 0, r, w, r - h]);
        paint(ctx, c[2], 1.5);
    },
    bar(ctx, r, c, v) {
        twice(ctx, r, c, () => {
            ctx.beginPath();
            ctx.rect(-r, -r * 0.28, r * 2, r * 0.56);
            ctx.fill();
        });
        patternFill(ctx, 1 + (v % 3), c[2], r);
    },
    arch(ctx, r, c) {
        ctx.lineCap = 'butt';
        ctx.lineWidth = r * 0.45;
        twice(ctx, r, c, () => {
            ctx.beginPath();
            ctx.arc(0, r * 0.35, r * 0.65, Math.PI, TAU);
            ctx.stroke();
        });
    },
    cone(ctx, r, c) {
        path(ctx, [0, -r, r * 0.7, r * 0.55, -r * 0.7, r * 0.55]);
        paint(ctx, c[0], 1.5);
        ctx.beginPath();
        ctx.ellipse(0, r * 0.55, r * 0.7, r * 0.28, 0, 0, TAU);
        paint(ctx, c[1], 1.5);
    },
};

const line = (r: number) => Math.max(1.2, r * 0.07);

export const icons: Record<string, Symbol> = {
    smiley(ctx, r) {
        circle(ctx, 0, 0, r * 0.92);
        paint(ctx, '#ffff00', line(r));
        for (const x of [-0.3, 0.3]) {
            ctx.beginPath();
            ctx.ellipse(x * r, -r * 0.25, r * 0.1, r * 0.2, 0, 0, TAU);
            paint(ctx, INK);
        }
        ctx.beginPath();
        ctx.arc(0, r * 0.05, r * 0.55, 0.15, Math.PI - 0.15);
        ctx.lineWidth = line(r) * 1.4;
        ctx.strokeStyle = INK;
        ctx.stroke();
    },
    /** The same smile, after the bug moves in. */
    evil(ctx, r) {
        for (const side of [-1, 1]) {
            path(ctx, [side * 0.35, -0.7, side * 0.95, -1, side * 0.8, -0.3].map(n => n * r));
            paint(ctx, '#ff0000', line(r));
        }
        circle(ctx, 0, r * 0.06, r * 0.86);
        paint(ctx, '#ffff00', line(r));
        for (const side of [-1, 1]) {
            path(ctx, [side * 0.12, -0.2, side * 0.58, -0.45, side * 0.5, 0.02].map(n => n * r));
            paint(ctx, '#ff0000', line(r));
        }
        path(ctx, [-0.62, 0.2, 0.62, 0.2, 0.4, 0.62, 0, 0.76, -0.4, 0.62].map(n => n * r));
        paint(ctx, INK);
        for (const x of [-0.45, -0.15, 0.15, 0.45]) {
            path(ctx, [x - 0.13, 0.22, x + 0.13, 0.22, x, 0.48].map(n => n * r));
            paint(ctx, '#ffffff');
        }
    },
    yinyang(ctx, r) {
        const R = r * 0.92;
        circle(ctx, 0, 0, R);
        paint(ctx, '#ffffff', line(r));
        ctx.beginPath();
        ctx.arc(0, 0, R, -Math.PI / 2, Math.PI / 2);
        ctx.arc(0, R / 2, R / 2, Math.PI / 2, -Math.PI / 2);
        ctx.arc(0, -R / 2, R / 2, Math.PI / 2, -Math.PI / 2, true);
        paint(ctx, INK);
        circle(ctx, 0, -R / 2, R * 0.15);
        paint(ctx, INK);
        circle(ctx, 0, R / 2, R * 0.15);
        paint(ctx, '#ffffff');
    },
    alien(ctx, r) {
        ctx.beginPath();
        ctx.moveTo(0, r);
        ctx.bezierCurveTo(-r * 0.5, r * 0.7, -r * 1.1, -r * 0.1, -r * 0.7, -r * 0.65);
        ctx.bezierCurveTo(-r * 0.4, -r * 1.1, r * 0.4, -r * 1.1, r * 0.7, -r * 0.65);
        ctx.bezierCurveTo(r * 1.1, -r * 0.1, r * 0.5, r * 0.7, 0, r);
        paint(ctx, '#66ff33', line(r));
        for (const s of [-1, 1]) {
            ctx.beginPath();
            ctx.ellipse(s * r * 0.36, -r * 0.05, r * 0.17, r * 0.34, s * 0.6, 0, TAU);
            paint(ctx, INK);
        }
    },
    floppy(ctx, r, c) {
        const w = r * 0.85;
        path(ctx, [-w, -w, w * 0.75, -w, w, -w * 0.75, w, w, -w, w]);
        paint(ctx, c[0] === '#ffffff' ? '#3366cc' : c[0], line(r));
        box(ctx, '#cccccc', -w * 0.5, -w, w, w * 0.6);
        box(ctx, INK, w * 0.12, -w * 0.9, w * 0.22, w * 0.42);
        box(ctx, '#ffffff', -w * 0.68, w * 0.02, w * 1.36, w * 0.9);
        for (const y of [0.25, 0.48, 0.7]) box(ctx, '#999999', -w * 0.5, w * y, w, Math.max(1, r * 0.05));
    },
    disc(ctx, r) {
        const hues = ['#ff99cc', '#ffff99', '#99ffcc', '#99ccff', '#cc99ff', '#ffffff', '#cccccc', '#ffffff'];
        hues.forEach((hue, i) => {
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.arc(0, 0, r * 0.92, (i / 8) * TAU, ((i + 1.05) / 8) * TAU);
            ctx.fillStyle = hue;
            ctx.fill();
        });
        circle(ctx, 0, 0, r * 0.92);
        ctx.lineWidth = line(r);
        ctx.strokeStyle = INK;
        ctx.stroke();
        circle(ctx, 0, 0, r * 0.28);
        paint(ctx, '#cccccc', line(r) * 0.6);
        circle(ctx, 0, 0, r * 0.12);
        paint(ctx, INK);
    },
    star(ctx, r, c) {
        const points = Array.from({length: 10}, (_, i) => {
            const a = (i / 10) * TAU - Math.PI / 2;
            const d = i % 2 ? r * 0.42 : r;
            return [Math.cos(a) * d, Math.sin(a) * d];
        }).flat();
        path(ctx, points);
        paint(ctx, c[0], line(r));
    },
    heart(ctx, r) {
        ctx.beginPath();
        ctx.moveTo(0, r * 0.9);
        ctx.bezierCurveTo(-r * 1.6, -r * 0.2, -r * 0.7, -r * 1.3, 0, -r * 0.45);
        ctx.bezierCurveTo(r * 0.7, -r * 1.3, r * 1.6, -r * 0.2, 0, r * 0.9);
        paint(ctx, '#ff3366', line(r));
        box(ctx, '#ffffff', -r * 0.55, -r * 0.5, r * 0.2, r * 0.2);
    },
    globe(ctx, r) {
        circle(ctx, 0, 0, r * 0.9);
        paint(ctx, '#0099ff', line(r));
        ctx.save();
        ctx.clip();
        path(ctx, [-0.8, -0.6, -0.1, -0.8, 0.1, -0.3, -0.3, 0, -0.1, 0.5, -0.4, 0.9, -0.7, 0.1].map(n => n * r));
        paint(ctx, '#33cc33');
        path(ctx, [0.3, -0.5, 1, -0.6, 1, 0.4, 0.6, 0.6, 0.3, 0.1].map(n => n * r));
        paint(ctx, '#33cc33');
        ctx.restore();
        ctx.lineWidth = Math.max(1, r * 0.04);
        for (const k of [0.35, 0.9]) {
            ctx.beginPath();
            ctx.ellipse(0, 0, r * k, r * 0.9, 0, 0, TAU);
            ctx.moveTo(-r * 0.9, 0);
            ctx.lineTo(r * 0.9, 0);
            ctx.stroke();
        }
    },
    cassette(ctx, r, c) {
        ctx.beginPath();
        ctx.rect(-r, -r * 0.65, r * 2, r * 1.3);
        paint(ctx, c[0], line(r));
        box(ctx, '#ffffff', -r * 0.8, -r * 0.48, r * 1.6, r * 0.75);
        box(ctx, c[1], -r * 0.8, -r * 0.28, r * 1.6, r * 0.12);
        box(ctx, c[2], -r * 0.8, -r * 0.16, r * 1.6, r * 0.12);
        box(ctx, INK, -r * 0.5, -r * 0.02, r, r * 0.26);
        for (const x of [-0.33, 0.33]) {
            circle(ctx, x * r, r * 0.11, r * 0.1);
            paint(ctx, '#ffffff');
        }
        path(ctx, [-r * 0.6, r * 0.65, -r * 0.5, r * 0.4, r * 0.5, r * 0.4, r * 0.6, r * 0.65]);
        paint(ctx, '#333333');
    },
    gamepad(ctx, r, c) {
        ctx.beginPath();
        ctx.rect(-r, -r * 0.5, r * 2, r);
        paint(ctx, '#cccccc', line(r));
        box(ctx, c[1], -r, -r * 0.5, r * 2, r * 0.18);
        box(ctx, INK, -r * 0.78, -r * 0.02, r * 0.54, r * 0.18);
        box(ctx, INK, -r * 0.6, -r * 0.2, r * 0.18, r * 0.54);
        for (const x of [0.35, 0.7]) {
            circle(ctx, x * r, r * 0.08, r * 0.14);
            paint(ctx, '#ff0033', 1);
        }
    },
    peace(ctx, r, c) {
        circle(ctx, 0, 0, r * 0.85);
        paint(ctx, c[0]);
        ctx.lineWidth = r * 0.17;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.beginPath();
        for (const [x, y] of [[0, 0.85], [-0.6, 0.6], [0.6, 0.6], [0, -0.85]]) {
            ctx.moveTo(0, 0);
            ctx.lineTo(x * r, y * r);
        }
        ctx.stroke();
    },
    flower(ctx, r, c) {
        for (let i = 0; i < 6; i++) {
            circle(ctx, Math.cos((i / 6) * TAU) * r * 0.55, Math.sin((i / 6) * TAU) * r * 0.55, r * 0.36);
            paint(ctx, c[0], line(r));
        }
        circle(ctx, 0, 0, r * 0.38);
        paint(ctx, '#ffff33', line(r));
    },
    pointer(ctx, r) {
        path(ctx, [-0.5, -1, -0.5, 0.65, -0.1, 0.3, 0.2, 0.95, 0.45, 0.82, 0.15, 0.2, 0.68, 0.2].map(n => n * r));
        paint(ctx, '#ffffff', line(r) * 1.2);
    },
    hourglass(ctx, r) {
        path(ctx, [-0.55, -0.85, 0.55, -0.85, 0.08, 0, 0.55, 0.85, -0.55, 0.85, -0.08, 0].map(n => n * r));
        paint(ctx, '#ffffff', line(r));
        path(ctx, [-0.25, -0.4, 0.25, -0.4, 0, 0].map(n => n * r));
        paint(ctx, INK);
        path(ctx, [0, 0.35, 0.42, 0.82, -0.42, 0.82].map(n => n * r));
        paint(ctx, INK);
        for (const y of [-1, 0.82]) box(ctx, '#0000cc', -r * 0.7, y * r, r * 1.4, r * 0.2);
    },
    folder(ctx, r) {
        path(ctx, [-0.95, -0.6, -0.3, -0.6, -0.15, -0.4, 0.9, -0.4, 0.9, 0.7, -0.95, 0.7].map(n => n * r));
        paint(ctx, '#ffcc00', line(r));
        path(ctx, [-0.95, 0.7, -0.7, -0.15, 1, -0.15, 0.9, 0.7].map(n => n * r));
        paint(ctx, '#ffff66', line(r));
    },
    /** The checkered ball from countless home computer demos. */
    ball(ctx, r) {
        circle(ctx, 0, 0, r * 0.9);
        paint(ctx, '#ffffff', line(r));
        ctx.save();
        ctx.clip();
        const steps = 8;
        for (let i = 0; i < steps; i++) {
            for (let j = 0; j < steps; j++) {
                if ((i + j) % 2) continue;
                const at = (u: number, w: number) => {
                    const lat = (w / steps - 0.5) * Math.PI;
                    return [Math.sin((u / steps - 0.5) * Math.PI) * Math.cos(lat) * r * 0.9, Math.sin(lat) * r * 0.9];
                };
                path(ctx, [...at(i, j), ...at(i + 1, j), ...at(i + 1, j + 1), ...at(i, j + 1)]);
                paint(ctx, '#ff0000');
            }
        }
        ctx.restore();
    },
    phone(ctx, r) {
        box(ctx, INK, -r * 0.42, -r, r * 0.18, r * 0.5);
        ctx.beginPath();
        ctx.rect(-r * 0.48, -r * 0.6, r * 0.96, r * 1.6);
        paint(ctx, '#333366', line(r));
        box(ctx, '#99cc66', -r * 0.34, -r * 0.45, r * 0.68, r * 0.42);
        for (let i = 0; i < 12; i++) box(ctx, '#ffffff', r * (-0.32 + (i % 3) * 0.24), r * (0.12 + Math.floor(i / 3) * 0.2), r * 0.16, r * 0.11);
    },
    computer(ctx, r) {
        ctx.beginPath();
        ctx.rect(-r * 0.8, -r * 0.9, r * 1.6, r * 1.2);
        paint(ctx, '#cccc99', line(r));
        box(ctx, '#0099cc', -r * 0.58, -r * 0.7, r * 1.16, r * 0.8);
        ctx.beginPath();
        ctx.rect(-r, r * 0.38, r * 2, r * 0.5);
        paint(ctx, '#cccc99', line(r));
        box(ctx, INK, r * 0.2, r * 0.55, r * 0.6, r * 0.1);
    },
    bin(ctx, r) {
        path(ctx, [-0.65, -0.55, 0.65, -0.55, 0.5, 0.95, -0.5, 0.95].map(n => n * r));
        paint(ctx, '#999999', line(r));
        for (const x of [-0.25, 0, 0.25]) box(ctx, INK, x * r, -r * 0.3, Math.max(1, r * 0.06), r);
        box(ctx, INK, -r * 0.78, -r * 0.8, r * 1.56, r * 0.22);
    },
};

/** The colours a 90s icon editor offered, plus a few brighter ones. */
const ICON_COLORS = ['#000000', '#ffffff', '#cccccc', '#999999', '#666666', '#333366', '#ff0000', '#990000', '#ffff00', '#ffcc00', '#cc9900', '#00ff00', '#33cc33', '#006600', '#00ffff', '#0099cc', '#0000ff', '#000099', '#3366cc', '#ff33cc', '#990099', '#ff6633', '#cccc99', '#66ff33', '#ffff99'];
const channels = (color: string) => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));

/** Snaps every pixel to a short list of colours and removes the soft edges, so a drawn shape becomes a bitmap. */
export function snap({canvas}: {canvas: HTMLCanvasElement}, colors: string[]) {
    const ctx = canvas.getContext('2d')!;
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const {data} = image;
    const list = colors.map(channels);
    const known = new Map<number, number[]>();
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) {
            data[i + 3] = 0;
            continue;
        }
        const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
        let nearest = known.get(key);
        if (!nearest) {
            const distance = (c: number[]) => (c[0] - data[i]) ** 2 + (c[1] - data[i + 1]) ** 2 + (c[2] - data[i + 2]) ** 2;
            nearest = list.reduce((best, c) => (distance(c) < distance(best) ? c : best));
            known.set(key, nearest);
        }
        data.set(nearest, i);
        data[i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
}

/** Turns a symbol into a small bitmap icon. */
export function pixelIcon(name: string, size: number, colors: string[], variant = 0) {
    const icon = makeCanvas(size, size);
    icon.ctx.translate(size / 2, size / 2);
    stamps[name](icon.ctx, size / 2 - 1, colors, variant);
    return snap(icon, [...ICON_COLORS, ...colors]);
}

export const stamps: Record<string, Symbol> = {...memphis, ...Object.fromEntries(Object.entries(icons).map(([name, draw]) => [`icon-${name}`, draw]))};

/** Extruded bitmap lettering with a gradient face, on a wave or a slope. */
export function wordArt(random: Random, word: string, scale: number, colors: string[]) {
    const wave = random.pick([0, 0, 1, 2]) * scale;
    const slope = random.pick([0, 0.12, -0.12]);
    const depth = Math.round(scale * random.uniform(1, 2));
    const width = textWidth(word) * scale;
    const lift = (x: number) => Math.round(Math.sin((x / textWidth(word)) * TAU) * wave + (x * scale - width / 2) * slope);
    const margin = Math.ceil(wave + (Math.abs(slope) * width) / 2) + 2;
    const size = [width + depth + 4, 8 * scale + margin * 2 + depth] as const;

    const mask = makeCanvas(...size);
    eachPixel(word, (x, y) => mask.ctx.fillRect(2 + x * scale, margin + y * scale + lift(x), scale, scale));
    const tint = (fill: string | CanvasGradient) => {
        const copy = makeCanvas(...size);
        copy.ctx.drawImage(mask.canvas, 0, 0);
        copy.ctx.globalCompositeOperation = 'source-in';
        copy.ctx.fillStyle = fill;
        copy.ctx.fillRect(0, 0, ...size);
        return copy.canvas;
    };
    const gradient = mask.ctx.createLinearGradient(0, margin, 0, margin + 7 * scale);
    random.selection.sample(colors, 3).forEach((color, i) => gradient.addColorStop(i / 2, color));

    const out = makeCanvas(...size);
    const edge = tint(INK);
    const side = tint(random.pick(['#660099', '#cc0066', '#000099', '#006666']));
    for (let i = depth + 1; i > 0; i--) out.ctx.drawImage(i > depth || i === 1 ? edge : side, i, i);
    for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) out.ctx.drawImage(edge, x, y);
    out.ctx.drawImage(tint(gradient), 0, 0);
    return out.canvas;
}

/** A spiky price-tag star. */
export function burst(random: Random, label: string, r: number, colors: string[]) {
    const {canvas, ctx} = makeCanvas(r * 2 + 6, r * 2 + 6);
    const spikes = random.integer(11, 17);
    const draw = (scale: number, color: string) => {
        path(ctx, Array.from({length: spikes * 2}, (_, i) => {
            const a = (i / spikes) * Math.PI;
            const d = r * scale * (i % 2 ? 0.76 : 1);
            return [r + 3 + Math.cos(a) * d, r + 3 + Math.sin(a) * d];
        }).flat());
        paint(ctx, color);
    };
    const [outer, inner] = random.selection.sample(colors.filter(c => c !== '#ffffff' && c !== '#000000'), 2);
    draw(1, INK);
    draw(0.95, outer);
    draw(0.78, inner);
    const scale = Math.max(1, Math.floor((r * 1.25) / textWidth(label)));
    ctx.save();
    ctx.translate(r + 3, r + 3 - 3.5 * scale);
    ctx.scale(scale, scale);
    text(ctx, label, 1, 1, INK, {align: 'center', bold: true});
    text(ctx, label, 0, 0, '#ffffff', {align: 'center', bold: true});
    ctx.restore();
    return canvas;
}
