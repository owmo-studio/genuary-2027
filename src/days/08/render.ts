import type {Random} from '@owmo/engine';
import {inks, type Machine, type Stroke} from './machine';
import {nib as D, rail as R, extent as A, paperEdge as P} from './score';
import type {View} from './view';
import {dialAngle, maxSpeed, postX, postY} from './drive';
import type {Hands} from './controls';

const {PI, abs, hypot, round} = Math;
const TAU = PI * 2;
const paints = inks.map(ink => ink.colour);
const black = '#1c1c1a',
    hi = '#f8f7ed',
    orange = '#ff511c',
    steel = ['#3d3d3a', '#989996', '#eeefe9', '#fffffb', '#c5c4bc', '#797a78', '#333531'];

type Paint = string | CanvasGradient | null;
export type DrawingLayer = 'case' | 'turntable' | 'paper' | 'mechanism';

/** Artwork for the RM–04. Keep the stamped chassis, turntable and paper in
 * separate coordinates so they can move independently without resizing any marks. */
export function makeRenderer(canvas: HTMLCanvasElement, random: Random, view: View) {
    const {tall, w: W, h: H, gear, cap} = view;
    const screen = canvas.getContext('2d')!;
    let g = screen;
    const density = Math.max(1, Math.min(2.5, Math.ceil(view.scale * 4) / 4));
    let scale = density;
    const texture = random.fork('finish');
    function layer(w: number, h: number, draw: () => void) {
        const c = document.createElement('canvas');
        c.width = round(w * density);
        c.height = round(h * density);
        const previous = g;
        g = c.getContext('2d')!;
        g.setTransform(density, 0, 0, density, c.width / 2, c.height / 2);
        draw();
        g = previous;
        return c;
    }
    function stamp(c: HTMLCanvasElement) {
        const w = c.width / density,
            h = c.height / density;
        g.drawImage(c, -w / 2, -h / 2, w, h);
    }
    function gradient(x: number, y: number, u: number, v: number, colors: string[]) {
        const a = g.createLinearGradient(x, y, u, v);
        colors.forEach((s, i) => a.addColorStop(i / (colors.length - 1), s));
        return a;
    }
    function vertical(y: number, h: number, ...colors: string[]) {
        return gradient(0, y, 0, y + h, colors);
    }
    function horizontal(x: number, w: number, ...colors: string[]) {
        return gradient(x, 0, x + w, 0, colors);
    }
    function radial(x: number, y: number, r: number, ...colors: string[]) {
        const a = g.createRadialGradient(x, y, 0, x, y, r);
        colors.forEach((s, i) => a.addColorStop(i / (colors.length - 1), s));
        return a;
    }
    function spun(r: number, light = true) {
        if (!g.createConicGradient) return horizontal(-r, r * 2, ...steel);
        const k = g.createConicGradient(0.21, 0, 0);
        const t = light
            ? ['#b0b0a9', '#deded7', '#f0f0eb', '#b2b2ab', '#8d8e88', '#c6c7c1', '#f8f8f3', '#c9c9c4', '#b0b0a9']
            : ['#494942', '#292a27', '#44443e', '#62625c', '#383936', '#262724', '#3d3d38', '#605f59', '#494942'];
        t.forEach((s, i) => k.addColorStop(i / (t.length - 1), s));
        return k;
    }
    function shadow(blur = 0, y = 0, x = 0, color = '#090b0bd1') {
        g.shadowBlur = blur * scale;
        g.shadowOffsetY = y * scale;
        g.shadowOffsetX = x * scale;
        g.shadowColor = blur || x || y ? color : 'transparent';
    }
    function paint(f: Paint, s?: Paint, w = 1) {
        if (f) {
            g.fillStyle = f;
            g.fill();
        }
        if (s) {
            g.lineWidth = w;
            g.strokeStyle = s;
            g.stroke();
        }
    }
    function box(x: number, y: number, w: number, h: number, r: number, f: Paint, s?: Paint, t?: number) {
        g.beginPath();
        g.roundRect(x, y, w, h, r);
        paint(f, s, t);
    }
    function dot(x: number, y: number, r: number, f: Paint, s?: Paint, t?: number) {
        g.beginPath();
        g.arc(x, y, r, 0, TAU);
        paint(f, s, t);
    }
    function seg(x: number, y: number, x2: number, y2: number, s: Paint, t = 1) {
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x2, y2);
        paint(null, s, t);
    }
    function shape(a: number[], f: Paint, s?: Paint, w?: number) {
        g.beginPath();
        for (let i = 0; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]);
        g.closePath();
        paint(f, s, w);
    }
    function label(s: string, x: number, y: number, n: number, color = black, weight = 500, align: CanvasTextAlign = 'center', family = 'Menlo, monospace') {
        g.font = weight + ' ' + n + 'px ' + family;
        g.textAlign = align;
        g.textBaseline = 'middle';
        g.fillStyle = color;
        g.fillText(s, x, y);
    }
    function at(x: number, y: number, a: number, fn: () => void) {
        g.save();
        g.translate(x, y);
        g.rotate(a);
        fn();
        g.restore();
    }
    function screw(x: number, y: number, r = 6, ang = 0.7) {
        dot(x, y + 0.9, r + 1, '#f5f2df73');
        dot(x, y, r + 1, '#272826');
        dot(x, y, r - 0.6, gradient(x - r, y - r, x + r, y + r, ['#ffffff', '#adada5', '#6c6d68', '#d6d5cb']));
        at(x, y, ang, () => {
            seg(-r + 0.7, 1, r - 0.7, 1, '#deddd3', 1.4);
            seg(-r + 0.7, 0, r - 0.7, 0, '#262824', 1.6);
        });
    }
    function grain(x: number, y: number, w: number, h: number, opacity: number) {
        const c = document.createElement('canvas');
        c.width = c.height = 192;
        const ctx = c.getContext('2d')!,
            q = ctx.createImageData(192, 192);
        for (let i = 0; i < q.data.length; i += 4) {
            q.data[i] = q.data[i + 1] = q.data[i + 2] = texture.uniform() > 0.5 ? 255 : 0;
            q.data[i + 3] = texture.uniform() * opacity;
        }
        ctx.putImageData(q, 0, 0);
        g.fillStyle = g.createPattern(c, 'repeat')!;
        g.fillRect(x, y, w, h);
    }
    function rails(sign: number) {
        at(sign * R, 0, 0, () => {
            box(-34, -413, 68, 826, 13, '#ebeae4', '#96968e', 1.4);
            box(-32, -412, 64, 824, 12, horizontal(-32, 64, '#151614', '#71716b', '#62625d', '#1b1d1a'));
            const bx = sign * 14;
            box(bx - 11, -397, 22, 794, 4, '#121311');
            box(bx - 8, -395, 16, 790, 1, '#323231');
            box(-bx - 10, -382, 20, 764, 1, horizontal(-bx - 10, 20, ...steel), '#1d1e1c');
            for (const m of [-1, 1]) {
                at(0, m * 384, 0, () => {
                    shadow(6, 4, 1, '#11110d88');
                    box(-37, -29, 74, 58, 7, '#191a18');
                    shadow();
                    box(-37, -32, 74, 58, 7, vertical(-32, 58, '#51524f', '#383a37', '#272825'), '#1e1e1a');
                    seg(-31, -30, 31, -30, '#82847c', 1.5);
                    screw(-bx, -3, 7, m * 0.62);
                    dot(bx, -3, 14, '#191918', '#77766f');
                    dot(bx, -3, 11, '#484942', '#090a0a');
                    dot(bx, -3, 6, '#141412');
                    seg(bx - 1, -14, bx - 1, -10, hi, 2);
                });
            }
        });
        at(sign * 540, -D, 0, () => {
            for (let i = -68; i <= 77; i++) {
                const y = i * 5,
                    l = i % 10 === 0 ? 17 : i % 5 === 0 ? 12 : 6;
                seg(-sign * 9, y, sign * (l - 9), y, '#434440', i % 10 === 0 ? 1.7 : 0.9);
                if (i % 10 === 0) label(abs(i).toString(), sign * 25, y, 12, '#393b36', 600);
            }
        });
    }

    function housing() {
        // A rolled metal lip below the painted face.
        shadow(27, 16, 3, '#000000b0');
        box(-W / 2, -H / 2 + 8, W, H, 22, '#151714');
        shadow();
        box(-W / 2, -H / 2 + 4, W, H, 20, vertical(-H / 2, H, '#f1f1e8', '#999b93', '#71736b'));
        box(-W / 2, -H / 2, W, H, 19, gradient(-570, -H / 2, 420, H / 2, ['#f1f0e7', '#deded4', '#c6c8bd']), '#edeee3', 2);
        g.save();
        g.clip();
        grain(-W / 2, -H / 2, W, H, 16);
        g.restore();
        box(-592, -H / 2 + 8, 1184, H - 16, 12, null, '#40413d64', 1.4);
        box(-591, -H / 2 + 9, 1182, H - 18, 11, null, '#ffffffa0', 1.3);
        for (const d of [-1, 1]) {
            rails(d);
            screw(565 * d, -H / 2 + 38, 8, d * 0.27);
            screw(565 * d, H / 2 - 38, 8, -d * 1.14);
        }
        if (tall)
            for (const side of [-1, 1]) {
                seg(-555, 452 * side, 555, 452 * side, '#888a80', 1.6);
                seg(-555, 452 * side + 2, 555, 452 * side + 2, hi, 1.6);
            }
        at(tall ? -480 : -407, tall ? -556 : -391, 0, () => {
            if (tall) g.scale(1.9, 1.9);
            for (let i = 0; i < 4; i++) shape([i * 11, 12, i * 11 + 9, 12, i * 11 + 23, -14, i * 11 + 14, -14], i === 3 ? '#e94c1f' : black);
            label('RM–04', 68, 1, 29, black, 700, 'left', 'Helvetica Neue, Arial, sans-serif');
            seg(0, 24, 151, 24, black, 1.6);
            label('RULING MACHINE', 0, 42, 15, black, 600, 'left');
        });

        at(...view.counter, 0, () => {
            if (tall) g.scale(1.8, 1.8);
            box(-64, -25, 128, 53, 8, '#ffffffba');
            box(-64, -27, 128, 52, 7, vertical(-27, 52, '#11120f', '#55554e', '#1c1d19'), '#292924');
            box(-47, -20, 94, 38, 3, '#10110f');
            screw(-55, 0, 4);
            screw(55, 0, 4, 0.24);
            label('LINE', 0, 43, 14, black, 600);
        });

        // An open machine bed, milled along the tangent of the platter.
        at(...view.belt, view.mounting, () => {
            g.scale(gear, gear);
            box(-133, -29, 266, 62, 30, '#fffef2');
            box(-133, -31, 266, 62, 30, vertical(-31, 62, '#6f716b', '#e4e3dc'), '#7e7f77');
            box(-130, -28, 260, 56, 28, vertical(-28, 56, '#121412', '#555752', '#363833'), '#282926', 2);
            for (const sign of [-1, 1]) {
                const u = sign < 0 ? postX(0) : postY(0);
                box(u - 45, -8, 90, 17, 8, '#84847c');
                box(u - 45, -9, 90, 16, 8, '#121310', '#0d0e0c');
                seg(u - 35, -3, u + 35, -3, '#52524e');
                for (let i = -5; i <= 5; i++) seg(u + i * 7, -11, u + i * 7, i ? -15 : -18, i ? '#c2c3bb' : orange, i ? 1 : 3);
                seg(u, -34, u, -27, orange, 3);
                label(sign < 0 ? 'X' : 'Y', 115 * sign, 0, 13, '#c1c1b6', 600);
            }
        });

        at(...view.dial, 0, () => {
            g.scale(gear, gear);
            dot(0, 1, 35, '#faf9f1');
            dot(0, 0, 35, '#393a37');
            for (let i = 0; i <= 24; i++) {
                at(0, 0, dialAngle(i * maxSpeed / 24), () => {
                    seg(0, -36, 0, i % 4 ? -40 : -44, i === 8 ? '#e8440e' : '#30322f', i % 4 ? 1.4 : 2.8);
                });
            }
            label('0', -34, 36, 12, black, 600);
            label(String(maxSpeed), 34, 36, 12, black, 600);
        });

        at(tall ? 308 : 368, tall ? 542 : 361, 0, () => {
            const w = tall ? 446 : 138,
                h = tall ? 129 : 137;
            box(-w / 2, -h / 2 + 2, w, h, 12, '#f3f1e8');
            box(-w / 2, -h / 2, w, h, 12, vertical(-h / 2, h, '#8c8d87', '#e6e5de'), '#777970');
            box(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6, 10, vertical(-h / 2, h, '#adada5', '#d1d2c9'));
            grain(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12, 10);
        });
        view.sockets.forEach(([x, y], i) =>
            at(x, y, 0, () => {
                g.scale(cap, cap);
                dot(0, 0, 29, '#e4e2db');
                dot(0, -1, 29, '#252622');
                dot(0, -1, 25, '#111210');
                dot(0, -1, 19, '#20201d');
                label(String(i + 1), 0, 0, 15, '#bcbcaf', 600);
            }),
        );
        dot(0, 2, 430, '#fcfcf6');
        dot(0, 0, 430, vertical(-430, 860, '#666761', '#aaaba3'));
        dot(0, 0, 426, '#171816');
        dot(0, 0, 423, spun(423));
        dot(0, 0, 419, '#151614');
        dot(0, 0, 415, spun(415, false));
        shape([-10, -442, 10, -442, 0, -428], '#e54a18');
        shape([-8, 440, 8, 440, 0, 429], '#343532');
    }
    function platter() {
        dot(0, 0, 413, '#171916', '#686963', 1.8);
        dot(0, 0, 407, '#333430', '#0f0f0e', 2);
        for (let i = 0; i < 720; i++)
            at(0, 0, (i * TAU) / 720, () => {
                const length = i % 30 === 0 ? 13 : i % 10 === 0 ? 9 : i % 2 === 0 ? 5 : 3;
                seg(0, -411, 0, -411 + length, i % 30 === 0 ? hi : '#c3c2b8', i % 30 === 0 ? 2.1 : 1);
                if (i % 30 === 0) label(String(i / 2), 0, -390, 13, i === 0 ? '#ff6b33' : hi, 600);
            });
        dot(0, 0, 379, '#232522', '#131411', 1.5);
        for (let i = 0; i < 19; i++) dot(0, 0, 377 - i * 3, null, i % 2 === 0 ? '#87897b4a' : '#141613', 0.9);
        dot(0, 0, 321, radial(-135, -182, 530, '#454640', '#33342f', '#242623'));
        g.save();
        g.beginPath();
        g.arc(0, 0, 378, 0, TAU);
        g.clip();
        grain(-380, -380, 760, 760, 15);
        g.restore();
        for (let s = 0; s < 4; s++)
            at(0, 0, (s * PI) / 2, () => {
                screw(0, -351, 5.6, s * 0.43);
                seg(0, -332, 0, -305, '#898a7e', 1);
                for (let i = -3; i <= 3; i++) seg(i * 6, -304, i * 6, -299, '#9a9b91', 1);
                shape([-6, -293, 6, -293, 0, -285], s === 0 ? orange : '#dad9cd');
            });
    }
    function paper() {
        shadow(10, 5, 2, '#090905d9');
        box(-P, -P, 2 * P, 2 * P, 1, gradient(-P, -P, P, P, ['#fffef5', '#faf8ec', '#f5f2e6']));
        shadow();
        grain(-P, -P, 2 * P, 2 * P, 13);
        for (let i = 0; i < 4; i++)
            at(0, 0, (i * PI) / 2, () => {
                seg(-A - 23, -A, -A - 7, -A, '#64645c', 1);
                seg(-A, -A - 23, -A, -A - 7, '#64645c', 1);
                seg(-5, -258, 5, -258, '#717269', 0.9);
                seg(0, -263, 0, -253, '#717269', 0.9);
                dot(0, -258, 3, null, '#717269', 0.7);
            });
    }

    function clips() {
        for (let i = 0; i < 4; i++)
            at(0, 0, ((i + 0.5) * PI) / 2, () => {
                shadow(5, 3, 0, '#11110e88');
                box(-27, -384, 54, 31, 3, vertical(-384, 31, '#232420', '#575751', '#181917'));
                shadow();
                box(-28, -378, 56, 21, 2, vertical(-378, 21, '#a3a499', '#fdfef3', '#b7b8b1', '#6b6d66'), '#3a3b38');
                seg(-26, -359, 26, -359, hi, 1);
                screw(0, -368, 5, i);
            });
    }
    // Only the position of the belt and the angle of the knurling change.
    // Stamp the same fine teeth rather than stroking each one every frame.
    const teeth = layer(18, 716, () => {
        for (let i = -354; i <= 354; i += 6) {
            seg(-8, i, 8, i, '#10110f', 2.4);
            seg(-8, i + 1.5, 8, i + 1.5, '#686961', 1);
        }
    });
    const rim = layer(80, 80, () => {
        for (let i = 0; i < 60; i++)
            at(0, 0, (i * TAU) / 60, () => {
                seg(0, -34, 0, -38, '#080a09', 2);
                seg(1.6, -34, 1.6, -37, '#676861', 1);
            });
    });
    function belt(sign: number, y: number) {
        const x = sign * (R + 14);
        at(x, ((((y + D) % 6) + 6) % 6) - 3, 0, () => stamp(teeth));
        for (const j of [-387, 381])
            at(x, j, (sign * (y + D)) / 11, () => {
                dot(0, 0, 11, '#474842', '#171816');
                dot(0, 0, 6, '#151614');
                seg(0, -11, 0, -6, hi, 2);
            });
    }
    function wheel(x: number, y: number, engaged: boolean) {
        at(x, y, 0, () => {
            shadow(12, 7, 3, '#060606a6');
            box(-40, -49, 80, 100, 8, '#242421');
            shadow();
            box(-40, -53, 80, 99, 7, vertical(-53, 99, '#61635d', '#3a3b38', '#262823'), '#21221e');
            seg(-33, -51, 33, -51, '#888a83', 1.4);
            for (const a of [-1, 1]) for (const b of [-1, 1]) screw(a * 30, b * 41 - 3, 4, 0.51 * a + b * 0.2);
            shape([Math.sign(x) * 39, -8, Math.sign(x) * 59, 0, Math.sign(x) * 39, 8], '#ff541f', '#2b2b24');
            shadow(5, 4, 1);
            dot(0, 0, 43, '#131412');
            shadow();
            dot(0, 0, 41, spun(40), '#0c0d0b', 1.6);
            dot(0, 0, 38, '#131412');
            dot(0, 0, 36, vertical(-36, 72, '#464843', '#21211e'));
            const turn = (y + D) * 0.032 * Math.sign(x);
            at(0, 0, turn, () => stamp(rim));
            dot(0, 0, 32, gradient(-10, -32, 18, 30, ['#474844', '#232421', '#1b1c19']), '#141513', 1.2);
            dot(0, 0, 28, null, '#77776f', 0.75);
            at(0, 0, turn, () => {
                seg(0, -31, 0, -16, orange, 4);
                dot(0, 21, 5, '#11120f', '#56564e', 1.5);
            });
            dot(0, 0, 15, '#151614');
            dot(0, 0, 13, spun(13));
            screw(0, 0, 8, turn);
            if (engaged) dot(0, 0, 40, '#08070230');
        });
    }
    // The scale is engraved on the bridge. Its graduations stay the same
    // distance apart when the feeds slip and expose a longer span.
    const ruler = layer(1240, 48, () => {
        const dist = 1240;
        box(-dist / 2, -22, dist, 7, 1, vertical(-22, 7, ...steel), '#313331');
        box(-dist / 2, -14, dist, 8, 0, '#151614');
        seg(-dist / 2, -10, dist / 2, -10, '#8c8d84', 1.7);
        for (let k = -dist / 2; k < dist / 2; k += 5) seg(k, -13, k, -8, '#595954', 1.3);
        box(-dist / 2, -6, dist, 24, 1, vertical(-6, 24, '#f4f4ed', '#d3d3cc', '#c4c5bc', '#e0e0d7'), '#343530');
        for (let t = -120; t <= 120; t++) {
            const x = 5 * t;
            seg(x, 17, x, t % 10 === 0 ? 5 : t % 5 === 0 ? 9 : 12, '#22241f', t % 10 === 0 ? 1.5 : 1);
            if (t % 10 === 0) label(String(abs(t)), x, 1.2, 10.4, '#272823', 600);
        }
        seg(-dist / 2, 19, dist / 2, 19, '#f1f2ef', 1.6);
        seg(-dist / 2, 21, dist / 2, 21, '#45463f', 2);
    });
    function bridge(m: Machine) {
        const dist = hypot(2 * R, m.right - m.left);
        at(0, (m.left + m.right) / 2, m.tilt, () => {
            shadow(11, 12, 3, '#090b0b55');
            box(-dist / 2, -22, dist, 44, 3, '#191a17');
            shadow();
            g.clip();
            stamp(ruler);
            for (const sign of [-1, 1]) {
                const stop = sign < 0 ? m.drive.leftStop : m.drive.rightStop;
                const compression = Math.max(0, sign * (m.drive.position - stop));
                at(stop, -9, 0, () => {
                    g.scale(sign, 1);
                    // The rubber face moves with the head. The clamp stays
                    // screwed to the scale and the spring shortens between them.
                    box(37 + compression, -10, 7, 20, 2, '#292a26', '#11120f');
                    box(42 + compression, -9, 3, 18, 1, '#d9672d');
                    box(45 + compression, -4, 38 - compression, 8, 1, vertical(-4, 8, ...steel));
                    coil(46 + compression, 79, 6, 7);
                    shadow(4, 3, 1, '#18191799');
                    box(79, -14, 19, 35, 3, '#1c1c19');
                    shadow();
                    box(79, -15, 19, 33, 3, horizontal(79, 19, '#83612d', '#e7c48a', '#b18a53'), '#4b3d22');
                    screw(88, -4, 6, sign * .52);
                    shape([83, 9, 94, 9, 88, 16], '#602e14');
                });
            }
        });
    }
    function coil(start: number, end: number, radius: number, turns: number) {
        const pitch = (end - start) / turns;
        const wire = Math.min(3.5, pitch * .84);
        for (let i = 0; i < turns; i++) {
            const x = start + pitch * i;
            seg(x + pitch, -radius, x, radius, '#151612', wire + 1.6);
            seg(x + pitch, -radius, x, radius, vertical(-radius, radius * 2, ...steel), wire);
        }
    }
    function carriage(m: Machine) {
        at(m.x, m.y, m.tilt, () => {
            shadow(9, 7, 3, '#11111070');
            box(-37, -35, 74, 68, 6, '#1e1f1d');
            shadow();
            box(-37, -39, 74, 67, 5, vertical(-39, 67, '#565852', '#30322f', '#1a1c19'), '#11110f');
            seg(-31, -37, 31, -37, '#808079', 1.5);
            for (const s of [-1, 1]) {
                screw(28 * s, -30, 4, 0.56 * s);
                screw(28 * s, 18, 4, -0.34 * s);
                box(22 * s - 3, -21, 6, 28, 2, '#161816', '#575954');
            }
            const {lift, barrel} = m;
            at(0, lift, 0, () => {
                shadow(5, 5, 3, '#10100e77');
                shape([-9, 26, 9, 26, 3, 43, -3, 43], horizontal(-9, 18, ...steel), '#22231e');
                box(-2, 42, 4, 7, 1, paints[m.ink], '#121311', 0.8);
                box(-14, -48 + barrel, 28, 78 - barrel, 3, horizontal(-14, 28, '#2b2c28', '#dadad5', '#9a9c95', '#292a28'));
                shadow();
                at(0, barrel, 0, () => {
                    box(-16, -45, 32, 57, 4, paints[m.ink], '#11120f', 1.2);
                    box(-16, -45, 32, 57, 4, horizontal(-16, 32, '#0000005e', '#ffffff4a', '#ffffff00', '#06060752'));
                    box(-16, -49, 32, 8, 3, vertical(-49, 8, '#66695e', '#292922', '#171713'));
                    seg(-14, -16, 14, -16, '#ffedd1', 2);
                });
                box(-14, 20, 28, 8, 1, horizontal(-14, 28, ...steel), '#2e2f2b');
                for (let k = -11; k <= 11; k += 3) seg(k, 21, k, 27, '#0b0b0a95', 1);
            });
            box(-20, -9, 40, 20, 3, horizontal(-20, 40, ...steel), '#161713');
            box(-11, -6, 22, 14, 4, '#2a2c26', '#6a6b61');
            screw(0, 1, 5.5, -0.56);
            at(-24, 0, PI / 2, () => coil(-24 + barrel * .55, 12, 4.5, 8));
            box(-30, -26 + barrel * .55, 12, 5, 1, '#d2a260', '#322f22');
        });
    }

    function pulley(x: number, turn: number) {
        at(x, 0, 0, () => {
            dot(0, 0, 21, '#181811');
            dot(0, 0, 19.5, spun(20), '#5c5140');
            dot(0, 0, 17, vertical(-16, 32, '#fff0b5', '#c99646', '#865426'), '#563919', 1.4);
            dot(0, 0, 14, null, '#865623');
            at(0, 0, turn, () => {
                for (let i = 0; i < 4; i++) at(0, 0, i * PI / 2, () => {
                    dot(0, -10, 2.3, '#4d371c', '#f3d295', .8);
                });
                seg(0, -15, 0, -20, '#b9340c', 3);
            });
            screw(0, 0, 6.4, x * .02);
        });
    }

    const knob = layer(82, 82, () => {
        dot(0, 0, 32, '#161715');
        dot(0, 0, 30, '#333631');
        for (let i = 0; i < 36; i++) at(0, 0, i * TAU / 36, () => {
            seg(0, -31, 0, -26, '#0c0d0c', 2.6);
            seg(1.8, -30, 1.8, -26, '#666760', 1.3);
        });
        dot(0, 0, 26, '#252624', '#080909', 1.4);
        dot(0, 0, 23, null, '#575952');
        seg(0, -30, 0, -12, orange, 5);
        dot(0, 0, 9, spun(9), '#111210', 1.4);
    });

    function transmission({drive}: Machine) {
        at(...view.belt, view.mounting, () => {
            g.scale(gear, gear);
            const x = postX(drive.xTrim), y = postY(drive.yTrim);
            const bow = drive.slack * (13 + 2 * Math.sin(drive.rotation * 4));
            // The tight side pulls straight, the return side hangs loose.
            g.beginPath();
            g.arc(x, 0, 22, PI / 2, 3 * PI / 2);
            g.lineTo(y, -22);
            g.arc(y, 0, 22, -PI / 2, PI / 2);
            g.quadraticCurveTo((x + y) / 2, 22 + bow * 2, x, 22);
            g.closePath();
            shadow(4, 2, 1);
            paint(null, '#111210', 7);
            shadow();
            paint(null, '#363731', 4);
            const pitch = TAU * 22 / 21;
            g.setLineDash([1.6, pitch - 1.6]);
            g.lineDashOffset = -drive.rotation * 22;
            paint(null, '#77786f', 3.5);
            g.setLineDash([]);
            pulley(x, drive.rotation);
            pulley(y, drive.rotation);
        });
        at(...view.dial, 0, () => {
            g.scale(gear, gear);
            shadow(6, 4, 2, '#090b08ae');
            dot(0, 0, 31, black);
            shadow();
            at(0, 0, dialAngle(drive.speed), () => stamp(knob));
            dot(0, 0, 30, vertical(-30, 60, '#ffffff32', '#ffffff00', '#00000047'));
            dot(0, 40, 6, '#252621', '#989992');
            if (drive.speed) shadow(7, 0, 0, orange);
            dot(0, 40, 4.2, drive.speed ? radial(-1, 39, 6, '#fff2b3', '#ff7825', '#b52b06') : '#572715');
            shadow();
        });
    }

    function instruments(m: Machine, hands: Hands) {
        at(...view.counter, 0, () => {
            if (tall) g.scale(1.8, 1.8);
            const n = String(m.index + 1).padStart(3, '0');
            for (let k = 0; k < 3; k++) {
                const x = (k - 1) * 30;
                box(x - 14, -17, 28, 32, 2, vertical(-17, 32, '#232420', '#424340', '#20211e'));
                label(n[k], x, 1, 25, k === 2 ? '#ff7647' : hi, 500);
            }
        });

        transmission(m);

        const pot = hands.pot;
        for (let i = 0; i < 4; i++) {
            if (pot?.socket === i) continue;
            at(...view.sockets[i], 0, () => inkCap(m.rack[i], m.ink === m.rack[i]));
        }
    }
    function inkCap(i: number, inUse: boolean) {
        g.scale(cap, cap);
        dot(0, 0, 27, inUse ? hi : '#30312c');
        dot(0, 0, 24, vertical(-24, 48, '#777973', '#242521'));
        for (let j = 0; j < 32; j++) at(0, 0, (j * TAU) / 32, () => seg(0, -24, 0, -20, black, 2));
        dot(0, 0, 20, paints[i], '#181915', 1.5);
        dot(0, 0, 19, gradient(-6, -20, 6, 20, ['#ffffff44', '#ffffff00', '#00000028']));
        dot(0, 0, 15.5, null, '#ffffff33', 1);
        if (inUse) shape([-6, -30, 6, -30, 0, -22], hi);
    }

    function keyboardFocus(m: Machine, {focus}: Hands) {
        const s = '#188cff',
            weight = 4;
        if (focus === 'left' || focus === 'right') dot(focus === 'left' ? -R : R, focus === 'left' ? m.left : m.right, 45, null, s, weight);
        if (focus === 'pen') at(m.x, m.y, m.tilt, () => box(-40, -53, 80, 104, 8, null, s, weight));
        if (focus === 'bridge') seg(-R, m.left + 21, R, m.right + 21, s, weight);
        if (focus === 'platter') dot(0, 0, 414, null, s, weight);
        if (focus === 'speed') dot(...view.dial, 36 * gear, null, s, weight);
        if (focus === 'xTrim' || focus === 'yTrim') at(...view.belt, view.mounting, () => {
            const u = focus === 'xTrim' ? postX(m.drive.xTrim) : postY(m.drive.yTrim);
            dot(u * gear, 0, 26 * gear, null, s, weight);
        });
        if (focus === 'leftStop' || focus === 'rightStop') at(0, (m.left + m.right) / 2, m.tilt, () => {
            const x = m.drive[focus] + (focus === 'leftStop' ? -68 : 68);
            box(x - 31, -26, 62, 48, 4, null, s, weight);
        });
        if (typeof focus === 'number') dot(...view.sockets[focus], 29 * cap, null, s, weight);
    }

    function line({ink, points, pressure}: Stroke) {
        g.beginPath();
        for (const [x, y] of points) g.lineTo(x, y);
        g.lineJoin = 'round';
        g.globalCompositeOperation = 'multiply';
        g.globalAlpha = Math.min(1, .18 + pressure * .75);
        paint(null, paints[ink], inks[ink].width * (.18 + .82 * pressure));
    }

    function mask() {
        g.beginPath();
        g.rect(-P, -P, P * 2, P * 2);
        g.clip();
    }

    const base = layer(W + 100, H + 100, housing);
    const plate = layer(832, 832, platter);
    const blank = layer(590, 590, paper);
    const sheet = layer(590, 590, () => stamp(blank));
    const stock = sheet.getContext('2d')!;
    let printed = 0;

    // The live stroke can change shape. Bake everything else into the stock
    // once, keeping the vector strokes in the machine for a resize.
    function print(m: Machine) {
        const completed = m.fresh ? 0 : Math.max(0, m.strokes.length - 1);
        if (printed > completed) {
            stock.save();
            stock.resetTransform();
            stock.globalCompositeOperation = 'copy';
            stock.drawImage(blank, 0, 0);
            stock.restore();
            printed = 0;
        }
        if (printed < completed) {
            g = stock;
            g.save();
            mask();
            while (printed < completed) line(m.strokes[printed++]);
            g.restore();
            g = screen;
        }
    }

    function paperAndInk(m: Machine) {
        print(m);
        const travel = view.cx / scale + Math.SQRT2 * (P + 21);
        at(m.page * travel, 0, m.angle, () => {
            stamp(sheet);
            const stroke = m.strokes.at(-1);
            if (stroke && !m.fresh) {
                g.save();
                mask();
                line(stroke);
                g.restore();
            }
            if (m.phase !== 'load') clips();
        });
    }

    function mechanism(m: Machine, hands: Hands) {
        instruments(m, hands);
        belt(-1, m.left);
        belt(1, m.right);
        bridge(m);
        wheel(-R, m.left, m.held.has('left'));
        wheel(R, m.right, m.held.has('right'));
        carriage(m);
        keyboardFocus(m, hands);
        const pot = hands.pot;
        if (pot)
            at(pot.x, pot.y - 6, 0, () => {
                shadow(13, 10, 3);
                dot(0, 0, 26 * cap, black);
                shadow();
                inkCap(m.rack[pot.socket], m.ink === m.rack[pot.socket]);
            });
    }

    // The article can take one layer from the same frame without running
    // another animation or touching the machine in the artwork.
    return (m: Machine, hands: Hands, only?: DrawingLayer) => {
        scale = view.scale;
        g.resetTransform();
        g.clearRect(0, 0, canvas.width, canvas.height);
        g.setTransform(scale, 0, 0, scale, view.cx, view.cy);
        if (!only || only === 'case') stamp(base);
        if (!only || only === 'turntable') at(0, 0, m.angle, () => stamp(plate));
        if (!only || only === 'paper') paperAndInk(m);
        if (!only || only === 'mechanism') mechanism(m, hands);
    };
}
