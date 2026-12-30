import {Random} from '@owmo/engine';
import {cellSize, reach} from './indexing';
import {frame} from './linen';
import {kilns, makeMosaic, type Tile} from './mosaic';
import {probe, type Box} from './probe';
import {sections, type Point, type Quad} from './sections';
import './writeup.css';

const paper = '#ede7da';
const ink = '#102211';
const orange = '#e65b00';
const zoom = 8;

// All figures use the artwork's coordinates, with y pointing up.
function sheet(canvas: HTMLCanvasElement, span: number, [x, y]: Point = [0, 0]) {
    const ctx = canvas.getContext('2d')!;
    const scale = canvas.width / span;
    ctx.resetTransform();
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, -scale, canvas.width / 2 - scale * x, canvas.height / 2 + scale * y);
    ctx.lineJoin = 'round';
    return ctx;
}

function polygon(corners: Quad) {
    const path = new Path2D();
    for (const [x, y] of corners) path.lineTo(x, y);
    path.closePath();
    return path;
}

function piece({corners, colour}: Tile) {
    return {path: polygon(corners), fill: 'rgb(' + colour.map(c => Math.round(c * 255)).join(',') + ')'};
}

function glazes(figure: HTMLElement) {
    const select = figure.querySelector('select')!;
    const samples = figure.querySelectorAll<HTMLElement>('.samples span');
    const print = figure.querySelector<HTMLCanvasElement>('.firing canvas')!;
    const tones = ['#9db5ac', '#546e65', '#d49e71', '#d0c4a7', '#6a868b'];
    for (const label of figure.querySelectorAll('.plans label')) {
        const random = new Random({seed: label.querySelector('input')!.value});
        const ctx = sheet(label.querySelector('canvas')!, frame);
        sections(random.fork('sections')).forEach((q, i) => {
            ctx.fillStyle = tones[i % tones.length];
            ctx.fill(polygon(q));
        });
        ctx.lineWidth = .07;
        ctx.strokeStyle = '#fffcf0af';
        for (const tile of makeMosaic(random)) ctx.stroke(polygon(tile.corners));
    }
    function draw() {
        const plan = figure.querySelector<HTMLInputElement>('input:checked')!;
        const kiln = kilns[select.selectedIndex];
        const ctx = sheet(print, frame);
        for (const {path, fill} of makeMosaic(new Random({seed: plan.value}), kiln).map(piece)) {
            ctx.fillStyle = fill;
            ctx.fill(path);
        }
        print.setAttribute('aria-label', plan.parentElement!.textContent!.trim() + ' in ' + select.selectedOptions[0].text);
        samples.forEach((row, i) => {
            row.replaceChildren(...kiln[i].split(' ').map(hex => {
                const swatch = document.createElement('i');
                swatch.style.backgroundColor = '#' + hex;
                swatch.title = '#' + hex;
                return swatch;
            }));
        });
    }
    figure.addEventListener('change', draw);
    draw();
}

function search(figure: HTMLElement) {
    const tiles = makeMosaic(new Random({seed: 'seed:149'}));
    const pieces = tiles.map(piece);
    const background = new Path2D();
    for (const {path} of pieces) background.addPath(path);
    const inspect = probe(tiles);
    const [whole, detail] = figure.querySelectorAll('canvas');
    const [all, tree, grid] = figure.querySelectorAll('.methods span');
    const caption = figure.querySelector('figcaption span')!;
    const list = figure.querySelector<HTMLElement>('figcaption code')!;
    const point: Point = [-3.375, -2.125];
    const count = (n: number) => n.toLocaleString('en-CA') + (n === 1 ? ' tile' : ' tiles');
    all.textContent = count(tiles.length);

    function draw() {
        const method = figure.querySelector<HTMLInputElement>('input:checked')!.value;
        const {cell, index, bucket, boxes, leaves, ids} = inspect(point);
        const checked = method === 'all' ? null : new Set(method === 'grid' ? bucket : ids);
        const [x, y] = point;

        for (const canvas of [whole, detail]) {
            const close = canvas === detail;
            const span = close ? frame / zoom : frame;
            const ctx = sheet(canvas, span, close ? point : [0, 0]);
            // Keep widths and the marker the same size in both views.
            const unit = span / 300;
            const box = ([l, b, r, t]: Box, padding = 0) =>
                ctx.strokeRect(l - padding, b - padding, r - l + 2 * padding, t - b + 2 * padding);

            function paint({path, fill}: typeof pieces[number]) {
                ctx.fillStyle = fill;
                ctx.fill(path);
            }
            if (checked) {
                ctx.fillStyle = '#ccc8bd';
                ctx.fill(background);
                for (const id of checked) paint(pieces[id]);
            } else pieces.forEach(paint);
            ctx.lineWidth = unit;
            if (method === 'tree') {
                ctx.strokeStyle = '#142f2880';
                for (const bounds of boxes) box(bounds);
                ctx.strokeStyle = orange;
                ctx.lineWidth = unit * 2;
                for (const bounds of leaves) box(bounds);
            } else if (method === 'grid' && close) {
                const [a, b] = cell;
                ctx.strokeStyle = '#10221136';
                ctx.beginPath();
                for (let i = -Math.ceil(span / cellSize); i <= Math.ceil(span / cellSize); i++) {
                    ctx.moveTo(a + i * cellSize, y - span);
                    ctx.lineTo(a + i * cellSize, y + span);
                    ctx.moveTo(x - span, b + i * cellSize);
                    ctx.lineTo(x + span, b + i * cellSize);
                }
                ctx.stroke();
                // White underneath keeps the outline legible on dark glaze.
                ctx.lineWidth = unit * 3;
                ctx.strokeStyle = '#fff';
                box(cell, reach);
                box(cell);
                ctx.lineWidth = unit * 1.8;
                ctx.strokeStyle = ink;
                ctx.setLineDash([4 * unit, 3 * unit]);
                box(cell, reach);
                ctx.setLineDash([]);
                ctx.strokeStyle = orange;
                ctx.lineWidth = unit * 2;
                box(cell);
            }

            if (!close) {
                const d = frame / zoom / 2;
                ctx.strokeStyle = '#fff';
                ctx.lineWidth = unit * 3.5;
                box([x - d, y - d, x + d, y + d]);
                ctx.strokeStyle = ink;
                ctx.lineWidth = unit * 1.6;
                box([x - d, y - d, x + d, y + d]);
            }
            ctx.beginPath();
            ctx.arc(x, y, 4 * unit, 0, 2 * Math.PI);
            ctx.fillStyle = ink;
            ctx.fill();
            ctx.lineWidth = 2 * unit;
            ctx.strokeStyle = 'white';
            ctx.stroke();
        }
        tree.textContent = boxes.length + (boxes.length === 1 ? ' box' : ' boxes') + ' · ' + count(ids.length);
        grid.textContent = '1 cell · ' + count(bucket.length);
        list.hidden = method !== 'grid';
        if (!list.hidden && list.dataset.index !== String(index)) {
            list.dataset.index = String(index);
            list.replaceChildren('buckets[' + index + '] = [');
            bucket.forEach((id, i) => {
                if (i) list.append(', ');
                const entry = document.createElement('span');
                entry.style.setProperty('--glaze', pieces[id].fill);
                entry.textContent = String(id);
                list.append(entry);
            });
            list.append(']');
        }
        let hint = 'Every tile gets checked, even if the point is out on the bare canvas.';
        if (method === 'grid') {
            hint = bucket.length
                ? 'The orange cell has ' + count(bucket.length) + ' on its list. The dashed line includes neighbours within reach.'
                : 'The orange cell’s list is empty. No tiles reach the dashed line.';
        } else if (method === 'tree') {
            hint = ids.length
                ? 'Each outline is a box I checked. I opened the ones in orange to test ' + count(ids.length) + '.'
                : 'I could rule out the whole mosaic without testing a single tile.';
        }
        if (caption.textContent !== hint) caption.textContent = hint;
    }

    const limit = (frame - cellSize) / 2;
    const clamp = (x: number) => Math.max(-limit, Math.min(limit, x));
    function move(e: PointerEvent) {
        const area = whole.getBoundingClientRect();
        point[0] = clamp(frame * ((e.clientX - area.left) / area.width - .5));
        point[1] = clamp(frame * (.5 - (e.clientY - area.top) / area.height));
        draw();
    }
    whole.addEventListener('pointerdown', e => {
        if (!e.isPrimary || e.button !== 0) return;
        whole.setPointerCapture(e.pointerId);
        move(e);
    });
    whole.addEventListener('pointermove', e => {
        if (whole.hasPointerCapture(e.pointerId)) move(e);
    });
    whole.addEventListener('keydown', e => {
        const step = cellSize * (e.shiftKey ? 8 : 1);
        if (e.key === 'ArrowLeft') point[0] = clamp(point[0] - step);
        else if (e.key === 'ArrowRight') point[0] = clamp(point[0] + step);
        else if (e.key === 'ArrowDown') point[1] = clamp(point[1] - step);
        else if (e.key === 'ArrowUp') point[1] = clamp(point[1] + step);
        else return;
        e.preventDefault();
        draw();
    });
    figure.addEventListener('change', draw);
    draw();
}

glazes(document.querySelector<HTMLElement>('.mosaic.glazes')!);
search(document.querySelector<HTMLElement>('.mosaic.search')!);
