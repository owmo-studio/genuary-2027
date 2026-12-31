import {Random} from '@owmo/engine';
import {makeLineage, type Edition} from './lineage';
import {makePoster} from './poster';
import {processes, type Process} from './reproduction';
import '../../lib/full-window';
import './writeup.css';

const seed = 'print-3';

// The two figures use the same named layer. Only the way they spend its numbers differs.
function forks(figure: HTMLElement) {
    const layer = () => new Random({seed}).fork('series').fork('copy 8').fork('layer 2');
    let draws = 1;
    function diagram(forked: boolean) {
        const r = layer();
        const size = forked ? r.fork('size') : r;
        const turn = forked ? r.fork('rotation') : r;
        const ink = forked ? r.fork('hue') : r;
        let scale = 0;
        for (let i = 0; i < draws; i++) scale = size.integer(44, 100);
        const angle = turn.integer(0, 359);
        const hue = ink.integer(0, 359);
        const id = forked ? 'fork' : 'single';
        return `<div>
            <strong>${forked ? 'With fork()' : 'One sequence'}</strong>
            <svg class="branches" viewBox="0 0 300 26" preserveAspectRatio="none" aria-hidden="true">
                <path d="${forked ? 'M150 0V26 M50 26V12H250V26' : 'M150 0V12H50V26'}"/>
            </svg>
            <div class="traits ${id}">
                <div>Size<b>${scale}%</b></div>
                <div>Turn<b>${angle}°</b></div>
                <div>Hue<b>${hue}°</b></div>
            </div>
            <svg class="mark" viewBox="-100 -75 200 150" aria-hidden="true">
                <defs>
                    <linearGradient id="ink-${id}" x2=".25" y2="1">
                        <stop stop-color="hsl(${hue} 82% 82%)"/>
                        <stop offset=".55" stop-color="hsl(${hue} 62% 56%)"/>
                        <stop offset="1" stop-color="hsl(${hue} 68% 30%)"/>
                    </linearGradient>
                </defs>
                <g transform="rotate(${angle}) scale(${scale/100})">
                    <path fill="url(#ink-${id})" d="M-38 36V-8a38 38 0 0 1 76 0V36H20V48H-20V36Z"/>
                    <path fill="none" stroke="#fff5d7" stroke-width="1.5" d="M-31 28V-8a31 31 0 0 1 62 0V28M-25 28V-8a25 25 0 0 1 50 0V28"/>
                    <path fill="#12261f" d="M-18 36V-8a18 18 0 0 1 36 0V36Z"/>
                    <circle cy="-7" r="11" fill="#fff5d7"/>
                </g>
            </svg>
        </div>`;
    }
    const pair = figure.querySelector('.pair')!;
    const [pick, reset] = figure.querySelectorAll('button');
    function draw() {
        pair.innerHTML = diagram(false) + diagram(true);
        reset.disabled = draws === 1;
    }
    pick.addEventListener('click', () => { draws++; draw(); });
    reset.addEventListener('click', () => { draws = 1; draw(); });
    pair.setAttribute('aria-live', 'polite');
    draw();
}

// Isolate one displacement: no weights, missed steps, bounds or slowing down.
// Keep the vertical scale fixed as the reader moves the slider.
function walk(figure: HTMLElement) {
    const slider = figure.querySelector('input')!;
    const plot = figure.querySelector('svg')!;
    let example = 7;
    function generate() {
        const r = new Random({seed: 'walk-' + example++});
        let bias = .55;
        const plain = [0], drift = [0];
        for (let i = 0; i < 100; i++) {
            bias = Math.max(-1, Math.min(1, r.jitter(bias, .28)));
            const step = r.jitter(0, .32);
            plain.push(plain[i] + step);
            drift.push(drift[i] + step + bias);
        }
        const low = Math.min(...plain, ...drift);
        const high = Math.max(...plain, ...drift);
        const y = (n: number) => 166 - (n - low) / (high - low) * 150;
        function line(path: number[], ink: string) {
            const points = path.map((v, i) => `${5 + 4.9*i},${y(v)}`).join(' ');
            return `<polyline points="${points}" stroke="${ink}"/><circle cx="495" cy="${y(path[100])}" r="4" fill="${ink}"/>`;
        }
        function update() {
            const amount = slider.valueAsNumber / 100;
            const biased = plain.map((v, i) => v + (drift[i] - v) * amount);
            slider.setAttribute('aria-valuetext', slider.value + '%');
            plot.setAttribute('aria-label', `After 100 copies, the sheet moved ${plain[100].toFixed(1)} units without bias and ${biased[100].toFixed(1)} with bias.`);
            plot.innerHTML = `<path stroke="#e2e2e2" d="M5 0V182M250 0V182M495 0V182"/>
                <path stroke="#999" stroke-dasharray="3 4" d="M5 ${y(0)}H495"/>` +
                line(plain, 'var(--spruce)') + line(biased, 'var(--orange)');
        }
        slider.oninput = update;
        update();
    }
    figure.querySelector('button')!.addEventListener('click', generate);
    generate();
}

const notes: Record<Process, string> = {
    'JPEG': 'Look along a sharp edge. Fine detail goes missing and little blocks of 8 × 8 pixels start to show.',
    'Four-colour halftone': 'Each ink has its own grid of dots, turned at a different angle. Look where the grids overlap.',
    'Risograph': 'The inks go down one at a time. Where they miss one another you can see the separate colours.',
    'VHS dub': 'The colour lags behind the light and dark parts of the picture and bleeds across the edges.',
    'Indexed GIF': 'There are very few colours to choose from. A repeating pattern of pixels fills in the shades in between.',
    'Line engraving': 'Two sets of curved lines cross. The darker the ink, the thicker the lines.',
    'Solarised print': 'Parts of the print turn negative. Each colour starts to reverse at a different point.',
    'Flatbed scanner': 'The paper moves as it’s being scanned. Some strips get read several times and others get missed.',
};

// One pixel per input level, with the actual output of the inherited lookup table.
function shades(rows: NodeListOf<HTMLCanvasElement>, curve: Uint8Array) {
    rows.forEach((canvas, channel) => {
        const levels = curve.filter((_, i) => i % 3 === channel);
        const ctx = canvas.getContext('2d')!;
        const ramp = ctx.createImageData(256, 1);
        levels.forEach((shade, i) => {
            ramp.data[4*i + channel] = shade;
            ramp.data[4*i + 3] = 255;
        });
        ctx.putImageData(ramp, 0, 0);
        canvas.nextElementSibling!.textContent = String(new Set(levels).size);
    });
}

const copies = [0, 10, 50, 100, 200, 500];
function proofs(grid: HTMLElement, machine: HTMLElement) {
    // One offscreen WebGL context for both figures, separate from the visitor's series.
    const page = document.createElement('canvas');
    page.width = page.height = 800;
    const gl = page.getContext('webgl2', {antialias: false, depth: false});
    if (!gl) {
        grid.hidden = machine.hidden = true;
        return;
    }
    const random = new Random({seed});
    let poster = makePoster(gl, random);
    const inherited = poster.method;
    const series = makeLineage(random.fork('series'), poster.count);
    const clean = series.at(0).print;
    function choose(process: Process) {
        if (poster.method === process) return;
        poster.destroy();
        poster = makePoster(gl!, random, process);
    }
    function draw(canvas: HTMLCanvasElement, edition: Edition, detail = false) {
        const side = detail ? page.width : canvas.width;
        poster.draw(edition, 0, 0, side);
        const inset = (side - canvas.width) / 2;
        canvas.getContext('2d')!.drawImage(page, inset, page.height - side + inset, canvas.width, canvas.width,
            0, 0, canvas.width, canvas.width);
    }

    const shots = grid.querySelectorAll('canvas');
    function showSeries() {
        choose(inherited);
        const stage = grid.querySelector<HTMLInputElement>(':checked')!;
        shots.forEach((canvas, i) => {
            const edition = series.at(copies[i]);
            const layers = stage.value === 'clean'
                ? edition.layers.map(layer => ({...layer, value: {...layer.value, wear: 0}}))
                : edition.layers;
            draw(canvas, {layers, print: stage.value === 'print' ? edition.print : clean});
            canvas.setAttribute('aria-label', canvas.parentNode!.textContent + ', ' + stage.parentNode!.textContent);
        });
    }
    grid.addEventListener('change', showSeries);

    const amount = machine.querySelector('input')!;
    const select = machine.querySelector('select')!;
    const [before, after] = machine.querySelectorAll<HTMLCanvasElement>('.pair canvas');
    const rows = machine.querySelectorAll<HTMLCanvasElement>('.tones canvas');
    const counter = machine.querySelector('output')!;
    const caption = machine.querySelector('figcaption')!;
    for (const name of processes) select.add(new Option(name, name));
    select.value = inherited;
    function showDetail() {
        const process = processes[select.selectedIndex];
        choose(process);
        const edition = series.at(amount.valueAsNumber);
        counter.value = amount.value;
        shades(rows, edition.print.curve);
        draw(before, {...edition, print: clean}, true);
        draw(after, edition, true);
        caption.textContent = notes[process];
    }
    let frame = 0;
    amount.addEventListener('input', () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(showDetail);
    });
    select.addEventListener('change', showDetail);
    page.addEventListener('webglcontextlost', e => e.preventDefault());
    page.addEventListener('webglcontextrestored', () => {
        poster = makePoster(gl, random);
        showSeries();
        showDetail();
    });
    showSeries();
    showDetail();
}

forks(document.querySelector('.replica.forks')!);
walk(document.querySelector('.replica.walk')!);
const grid = document.querySelector<HTMLElement>('.replica.proofs')!;
const machine = document.querySelector<HTMLElement>('.replica.machine')!;
// Reserve the six squares before scrolling, but defer the 500 copies.
grid.querySelector('.prints')!.innerHTML = copies.map(n =>
    `<div><canvas width="400" height="400" role="img"></canvas>${n ? 'Copy ' + n : 'Original'}</div>`).join('');
const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    proofs(grid, machine);
}, {rootMargin: '250px'});
observer.observe(grid);
observer.observe(machine);
