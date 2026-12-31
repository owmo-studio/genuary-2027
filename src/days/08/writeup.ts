import {Random} from '@owmo/engine';
import {Machine} from './machine';
import {makeRenderer, type DrawingLayer} from './render';
import {clamp, mix, rail, rotate} from './score';
import {layout} from './view';
import '../../lib/full-window';
import './writeup.css';

const figure = document.querySelector<HTMLElement>('.rm-stack')!;

// Take a single frame apart. Work on a separate machine so that the article
// always shows the same example, regardless of what is on the live sheet.
function illustrations() {
    const machine = new Machine();
    const canvas = document.createElement('canvas');
    const width = canvas.width = 1252;
    const height = canvas.height = 960;
    const view = layout({width, height, aspectRatio: width / height, devicePixelRatio: 1}, false);
    const draw = makeRenderer(canvas, new Random({seed: 'RM-04'}), view);

    function capture(layer: DrawingLayer, w: number, h: number) {
        draw(machine, {}, layer);
        const image = document.createElement('canvas');
        image.width = w;
        image.height = h;
        image.getContext('2d')!.drawImage(canvas, w / 2 - view.cx, h / 2 - view.cy);
        return image;
    }

    const layers = [
        capture('case', width, height),
        capture('turntable', 836, 836),
        capture('paper', 590, 590),
        capture('mechanism', 1120, 900),
    ];
    const ends = [machine.left, machine.right];

    // Finish the proof, then put its actual strokes back on the sheet one
    // ink at a time. The drawing is upright at the end of the fourth pass.
    while (machine.phase !== 'exhibit') machine.advance(1);
    const strokes = machine.strokes.splice(0);
    document.querySelectorAll<HTMLCanvasElement>('.rm-print canvas').forEach((paper, i) => {
        machine.strokes.push(...strokes.filter(stroke => stroke.ink === i));
        draw(machine, {}, 'paper');
        paper.width = paper.height = 578;
        paper.getContext('2d')!.drawImage(canvas, 289 - view.cx, 289 - view.cy);
    });
    return {layers, ends};
}

function stack({layers, ends}: ReturnType<typeof illustrations>) {
    const canvas = figure.querySelector('canvas')!;
    const g = canvas.getContext('2d')!;
    const slider = figure.querySelector('input')!;
    const key = figure.querySelector('ol')!;
    const labels = [...key.querySelectorAll('li')];
    const width = 640, height = 556;
    const levels = [464, 327, 211, 90];

    function show() {
        const gap = slider.valueAsNumber / 100;
        // First tilt the assembled plotter, then lift the pieces off its base.
        const tilt = Math.min(gap * 2, 1);
        const flat = 1 - (1 - tilt) ** 2;
        const size = mix(.506, .284, flat);
        const centre = mix(width / 2, 211, clamp((gap - .15) / .3, 0, 1));
        const angle = -.29 * flat;
        const squash = mix(1, .48, flat);
        const y = levels.map(level => mix(height / 2, level, gap));
        const opacity = clamp((gap - .45) / .13, 0, 1);
        const bearings = ends.map((v, i) => {
            const [x, z] = rotate(i ? rail : -rail, v, angle);
            return {x: centre + size * x, dy: size * squash * z};
        });
        key.style.opacity = String(opacity);
        slider.setAttribute('aria-valuetext', gap === 1 ? 'Exploded' : gap === 0 ? 'Assembled' : slider.value + '% apart');

        g.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
        g.clearRect(0, 0, width, height);
        g.imageSmoothingQuality = 'high';

        // Project the layers with one common set of axes. Registration lines
        // connect each end of the bridge to its seat on the case.
        for (const [i, image] of layers.entries()) {
            g.save();
            g.translate(centre, y[i]);
            g.scale(size, size * squash);
            g.rotate(angle);
            g.drawImage(image, -image.width / 2, -image.height / 2);
            g.restore();
            if (i === 0) {
                g.save();
                g.setLineDash([4, 5]);
                g.strokeStyle = '#848882';
                g.globalAlpha = gap;
                for (const {x, dy} of bearings) {
                    g.beginPath();
                    g.moveTo(x, y[0] + dy);
                    g.lineTo(x, y[3] + dy);
                    g.stroke();
                }
                g.restore();
            }
        }

        // HTML labels remain crisp and readable even on a phone.
        g.save();
        g.globalAlpha = opacity;
        g.strokeStyle = '#8e928d';
        g.fillStyle = '#df5a20';
        const anchors = [363, 324, 283, bearings[1].x];
        for (const [i, label] of labels.entries()) {
            const h = y[i] + (i === 3 ? bearings[1].dy : 0);
            label.style.top = (h / height * 100) + '%';
            g.beginPath();
            g.moveTo(anchors[i], h);
            g.lineTo(430, h);
            g.stroke();
            g.beginPath();
            g.arc(anchors[i], h, 3.5, 0, 2 * Math.PI);
            g.fill();
        }
        g.restore();
    }

    slider.addEventListener('input', show);
    for (const button of figure.querySelectorAll('button')) {
        button.addEventListener('click', () => {
            slider.value = button.value;
            show();
        });
    }
    new ResizeObserver(() => {
        canvas.width = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 3));
        canvas.height = Math.round(canvas.width * height / width);
        show();
    }).observe(canvas);
}

// Don't allocate a second set of drawing surfaces while the reader is
// still at the top of the page or watching the full-window artwork.
const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    stack(illustrations());
}, {rootMargin: '240px'});
document.querySelectorAll('.rm-diagram').forEach(element => observer.observe(element));
