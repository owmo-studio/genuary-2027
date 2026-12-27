import {depth, dotsPerLens, pixels, printPitch, viewAt, type Setup} from './optics';
import type {Job, Reply} from './interlace';
import css from './panel.css?inline';
import {RESOLUTIONS, SHEETS, SIZES, type Sheet} from './sheets';
import {describe, readViews, type View} from './views';

export type Look = 'finished' | 'close' | 'print';

const files = import.meta.glob<string>('./samples/*.jpg', {query: '?url', import: 'default', eager: true});
const SAMPLES = [{id: 'depth', name: '3D'}, {id: 'motion', name: 'Motion'}, {id: 'flip', name: 'Flip'}].map(sample => ({
    ...sample,
    urls: Object.entries(files).filter(([path]) => path.includes(`/${sample.id}_`)).sort(([a], [b]) => a.localeCompare(b)).map(([path, url]) => ({name: path.split('/').pop()!, url})),
}));
const ZIP = Object.values(import.meta.glob<string>('./samples.zip', {query: '?url', import: 'default', eager: true}))[0];

interface Saved {
    sheet: string;
    custom: Pick<Sheet, 'lpi' | 'angle' | 'thickness'>;
    /** Pitches found by testing, by sheet. */
    tested: Record<string, number>;
    unit: 'in' | 'mm';
    setup: Pick<Setup, 'distance' | 'width' | 'height' | 'dpi' | 'lenses' | 'fit' | 'mirror' | 'marks'>;
}

const STORE = 'genuary-2027-lenticular';
const [mine] = SHEETS;
const defaults: Saved = {
    sheet: mine.id,
    custom: {lpi: 60, angle: 54, thickness: 0.022},
    tested: {},
    unit: 'in',
    setup: {distance: mine.distance, width: 6, height: 4, dpi: 720, lenses: 'vertical', fit: 'fill', mirror: false, marks: false},
};

function restore(): Saved {
    try {
        const saved = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Partial<Saved>;
        const merged = {...defaults, ...saved, custom: {...defaults.custom, ...saved.custom}, setup: {...defaults.setup, ...saved.setup}};
        return merged.sheet === 'custom' || SHEETS.some(({id}) => id === merged.sheet) ? merged : defaults;
    } catch {
        return defaults;
    }
}

const options = (items: {value: string | number; name: string}[]) => items.map(({value, name}) => `<option value="${value}">${name}</option>`).join('');
const choice = (name: string, items: [string, string][], label: string) =>
    `<div class="choice" role="radiogroup" aria-label="${label}">${items.map(([value, text]) => `<label><input type="radio" name="${name}" value="${value}"><span>${text}</span></label>`).join('')}</div>`;
const groups = [...new Set(SHEETS.map(({group}) => group))];

const HTML = `
<div class="panel">
    <div class="scroll">
        <section>
            <h2>Images</h2>
            <label class="file main">Choose images<input id="files" type="file" accept="image/*" multiple></label>
            <p class="note">Pick them all at once, or drop them here. They go in filename order, from the leftmost view to the rightmost.</p>
            <ul class="thumbs" id="thumbs"></ul>
            <p id="summary"></p>
            <p id="problem" class="problem" role="status"></p>
            <div class="row tools" id="tools">
                <button type="button" data-do="back">Move left</button><button type="button" data-do="next">Move right</button><button type="button" data-do="remove">Remove</button>
            </div>
            <div class="row tools" id="all"><button type="button" data-do="reverse">Reverse the order</button></div>
        </section>
        <section>
            <h2>Samples</h2>
            <div class="samples">${SAMPLES.map(({id, name, urls}) => `<button type="button" data-sample="${id}" aria-pressed="false"><img src="${urls[Math.floor(urls.length / 2)]?.url ?? ''}" alt=""><span>${name}</span></button>`).join('')}</div>
            ${ZIP ? `<a class="link" href="${ZIP}" download="lenticular-samples.zip">Download the samples</a>` : ''}
        </section>
        <section>
            <h2>Lens sheet</h2>
            <label>Sheet<select id="sheet">${groups.map(group => `<optgroup label="${group}">${options(SHEETS.filter(sheet => sheet.group === group).map(({id, name}) => ({value: id, name})))}</optgroup>`).join('')}<option value="custom">Another sheet</option></select></label>
            <div class="row" id="custom" style="margin-top:12px">
                <label>Lenses / inch<input id="lpi" type="number" min="5" max="250" step="any" inputmode="decimal"></label>
                <label>Angle, degrees<input id="angle" type="number" min="10" max="90" step="any" inputmode="decimal"></label>
            </div>
            <canvas class="section" id="section" role="img" aria-label="Three lenses seen from the end, with a line from each eye to the strip it sees"></canvas>
            <p class="note" id="seen"></p>
            <p class="note" id="sheet-note"></p>
        </section>
        <section>
            <h2>Print</h2>
            <label>Size<select id="size">${options(SIZES.map(({id, name}) => ({value: id, name})))}<option value="custom">Another size</option></select></label>
            <div class="row" id="custom-size" style="margin-top:12px">
                <label>Width<input id="width" type="number" min="0" step="any" inputmode="decimal"></label>
                <label>Height<input id="height" type="number" min="0" step="any" inputmode="decimal"></label>
                <label>Unit<select id="unit"><option value="in">in</option><option value="mm">mm</option></select></label>
            </div>
            <div class="field">Shape${choice('shape', [['landscape', 'Landscape'], ['portrait', 'Portrait']], 'Shape')}</div>
            <div class="field">Lenses run${choice('lenses', [['vertical', 'Up and down'], ['horizontal', 'Side to side']], 'Lenses run')}</div>
            <p class="note" id="lens-note"></p>
            <div class="field">Pictures${choice('fit', [['fill', 'Fill the print'], ['fit', 'Fit inside']], 'Pictures')}</div>
            <label>Printer resolution<select id="dpi">${options(RESOLUTIONS.map(dpi => ({value: dpi, name: `${dpi} dpi`})))}</select></label>
            <label>Viewing distance <output id="distance-out"></output><input id="distance" type="range" min="0" max="100" step="1"></label>
            <label id="shift-field">Depth <output id="shift-out"></output><input id="shift" type="range" min="-8" max="8" step="0.25"></label>
            <p id="shift-note">Moves a 3D scene in front of the print or behind it. What sits still looks sharpest.</p>
            <label class="check"><input id="marks" type="checkbox"><span>Add bleed and cut marks</span></label>
            <label class="check"><input id="mirror" type="checkbox"><span>Mirror it, to print straight on the back of the sheet</span></label>
        </section>
        <section>
            <h2>Pitch test</h2>
            <p>Sheets are never exactly what the label says. Print this once for each sheet and printer, lay the sheet on it and look from your usual distance. Enter the number of the band that turns black or white all at once.</p>
            <div class="row" style="margin-top:12px;align-items:end">
                <label>Best band<input id="tested" type="number" min="5" max="250" step="any" inputmode="decimal"></label>
                <button type="button" id="test">Save the test</button>
            </div>
        </section>
    </div>
    <div class="export">
        <p id="fits" role="status"></p>
        <button class="main" type="button" id="export"><span></span><i></i></button>
    </div>
</div>
<div class="looks">${choice('look', [['finished', 'Finished'], ['close', 'Close-up'], ['print', 'Print only']], 'Preview')}</div>
<div class="drop" id="drop" hidden>Drop the images</div>`;

/** The distance slider is even in proportion, so it's as easy to set 12 inches as 12 feet. */
const toSlider = (inches: number) => (Math.log(inches / 8) / Math.log(30)) * 100;
const fromSlider = (value: number) => Math.round(8 * 30 ** (value / 100));

export function makePanel(onPictures: (views: View[], setup: Setup) => void) {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;inset:0;height:100%;background:none;overflow:clip;pointer-events:none';
    // The engine and the page both style every element. In here, they can't.
    const root = host.attachShadow({mode: 'open'});
    root.innerHTML = `<style>${css}</style>${HTML}`;
    document.body.append(host);
    const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => root.getElementById(id) as T;
    const radios = (name: string) => [...root.querySelectorAll<HTMLInputElement>(`[name=${name}]`)];

    const saved = restore();
    let views: View[] = [];
    let shift = 0;
    let look: Look = 'finished';
    let selected = -1;
    let isBusy = false;
    let problem = '';
    let loading = 0;
    let isCustomSize = !sizeId();

    function sheet(): Sheet {
        const preset = SHEETS.find(({id}) => id === saved.sheet);
        return preset ?? {...saved.custom, id: 'custom', group: '', name: 'Another sheet', distance: 14, goodFor: ''};
    }
    function sizeId() {
        const [short, long] = [saved.setup.width, saved.setup.height].sort((a, b) => a - b);
        return SIZES.find(({size}) => Math.abs(size[0] - short) < 0.005 && Math.abs(size[1] - long) < 0.005)?.id;
    }
    function setup(): Setup {
        const {lpi, angle, thickness, id, tested} = sheet();
        return {...saved.setup, lpi, angle, thickness, tested: saved.tested[id] ?? tested ?? 0, shift: saved.setup.lenses === 'vertical' ? shift : 0};
    }

    const length = (inches: number) => (saved.unit === 'mm' ? `${Math.round(inches * 25.4)} mm` : `${+inches.toFixed(2)} in`);
    const far = (inches: number) => {
        if (saved.unit === 'mm') return inches < 39 ? `${Math.round(inches * 2.54)} cm` : `${(inches * 0.0254).toFixed(1)} m`;
        return inches < 36 ? `${inches} in` : `${+(inches / 12).toFixed(1)} ft`;
    };
    const put = (id: string, value: string | number) => {
        // Leave a field alone while it's being typed in.
        if (root.activeElement !== $(id)) $(id).value = String(value);
    };

    /** Brings every control in line with the settings. */
    function update() {
        const now = setup();
        const current = sheet();
        const strips = printPitch(now);
        $('sheet').value = saved.sheet;
        $('custom').hidden = saved.sheet !== 'custom';
        put('lpi', saved.custom.lpi);
        put('angle', saved.custom.angle);
        $('sheet-note').textContent = current.group ? `${current.lpi} lenses per inch, ${current.angle}° viewing angle, ${(current.thickness * 25.4).toFixed(2)} mm thick. Made for ${current.goodFor}.` : '';
        $('size').value = isCustomSize ? 'custom' : (sizeId() ?? 'custom');
        $('custom-size').hidden = !isCustomSize;
        const unit = saved.unit === 'mm' ? 25.4 : 1;
        put('width', +(now.width * unit).toFixed(2));
        put('height', +(now.height * unit).toFixed(2));
        $('unit').value = saved.unit;
        for (const radio of radios('shape')) radio.checked = radio.value === (now.width >= now.height ? 'landscape' : 'portrait');
        for (const radio of radios('lenses')) radio.checked = radio.value === now.lenses;
        for (const radio of radios('fit')) radio.checked = radio.value === now.fit;
        for (const radio of radios('look')) radio.checked = radio.value === look;
        $('lens-note').textContent = now.lenses === 'vertical' ? 'It changes as you turn it left and right. 3D needs this direction.' : 'It changes as you tip it up and down. Good for flips, but it can’t give depth.';
        $('dpi').value = String(now.dpi);
        put('distance', toSlider(now.distance));
        $('distance-out').textContent = far(now.distance);
        put('shift', shift * 100);
        $('shift-out').textContent = `${shift > 0 ? '+' : ''}${(shift * 100).toFixed(2).replace(/\.?0+$/, '')}%`;
        $('shift-field').hidden = $('shift-note').hidden = now.lenses !== 'vertical' || views.length < 3;
        $('marks').checked = now.marks;
        $('mirror').checked = now.mirror;
        put('tested', strips.toFixed(2));

        const {summary, problem: order} = describe(views);
        $('summary').textContent = loading ? 'Opening the images…' : summary;
        $('problem').textContent = problem || order || '';
        $('tools').hidden = selected < 0;
        $('all').hidden = views.length < 2;
        root.querySelector<HTMLButtonElement>('[data-do=back]')!.disabled = selected <= 0;
        root.querySelector<HTMLButtonElement>('[data-do=next]')!.disabled = selected >= views.length - 1;

        const dots = dotsPerLens(now);
        const {width, height} = pixels(now);
        const isTight = views.length > dots;
        $('fits').classList.toggle('problem', isTight);
        $('fits').innerHTML = isTight
            ? `Only ${dots.toFixed(1)} printed dots fit under each lens, so ${views.length} views will blend. Use up to ${Math.max(2, Math.floor(dots))}, or a finer printer setting.`
            : `<strong>${length(width / now.dpi)} × ${length(height / now.dpi)}</strong>, ${width} × ${height} pixels. ${dots.toFixed(1)} dots under each lens.`;
        if (!isBusy) {
            $<HTMLButtonElement>('export').disabled = views.length < 2;
            $('export').querySelector('span')!.textContent = 'Export for printing';
        }
        try {
            localStorage.setItem(STORE, JSON.stringify(saved));
        } catch {
            // Private windows can refuse storage. The tool works without it.
        }
    }

    function drawThumbs() {
        $('thumbs').replaceChildren(...views.map(({name, thumb}, i) => {
            const item = document.createElement('li');
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.n = String(i + 1);
            button.style.backgroundImage = `url(${thumb})`;
            button.title = name;
            button.setAttribute('aria-label', `View ${i + 1}, ${name}`);
            button.setAttribute('aria-pressed', String(i === selected));
            button.classList.toggle('on', i === selected);
            item.append(button);
            return item;
        }));
    }
    function setViews(next: View[], pick = -1) {
        for (const view of views) if (!next.includes(view)) view.image.close();
        views = next;
        selected = pick;
        drawThumbs();
        update();
        onPictures(views, setup());
    }
    function move(from: number, to: number) {
        if (to < 0 || to >= views.length || from === to) return;
        const next = [...views];
        next.splice(to, 0, ...next.splice(from, 1));
        setViews(next, to);
    }

    // Only the latest request counts, so a slow set can't replace a newer one.
    async function open(list: Promise<{name: string; blob: Blob}[]>, sample = '') {
        const ticket = ++loading;
        problem = '';
        update();
        let result: Awaited<ReturnType<typeof readViews>> | undefined;
        try {
            result = await readViews(await list);
        } catch {
            problem = 'The images didn’t load. Check your connection and try again.';
        }
        if (ticket !== loading) {
            for (const view of result?.views ?? []) view.image.close();
            return;
        }
        loading = 0;
        if (result?.failed.length) problem = `This browser can’t open ${result.failed.slice(0, 2).join(' or ')}${result.failed.length > 2 ? ` and ${result.failed.length - 2} more` : ''}. Try JPEG or PNG.`;
        if (!result?.views.length) return update();
        for (const button of root.querySelectorAll<HTMLElement>('[data-sample]')) button.setAttribute('aria-pressed', String(button.dataset.sample === sample));
        shift = 0;
        setViews(result.views);
    }
    const openFiles = (list: Iterable<File>) => {
        const pictures = [...list].filter(({type, name}) => type.startsWith('image/') || /\.(jpe?g|png|webp|avif|gif|heic|tiff?)$/i.test(name));
        if (pictures.length) void open(Promise.resolve(pictures.map(file => ({name: file.name, blob: file}))));
    };
    const openSample = (id: string) => open(Promise.all(SAMPLES.find(sample => sample.id === id)!.urls.map(async ({name, url}) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`${name} didn't load`);
        return {name, blob: await response.blob()};
    })), id);

    $('files').addEventListener('change', event => {
        const input = event.target as HTMLInputElement;
        openFiles(input.files ?? []);
        // Lets the same files be chosen again.
        input.value = '';
    });
    root.addEventListener('click', event => {
        const button = (event.target as HTMLElement).closest('button');
        if (button?.dataset.sample) void openSample(button.dataset.sample);
        const action = button?.dataset.do;
        if (action === 'back') move(selected, selected - 1);
        if (action === 'next') move(selected, selected + 1);
        if (action === 'remove') setViews(views.filter((_, i) => i !== selected));
        if (action === 'reverse') setViews([...views].reverse());
    });

    // Drag a picture to a new place, or press it to select it.
    const thumbs = $<HTMLElement>('thumbs');
    let held = -1;
    let hasMoved = false;
    const indexOf = (element: Element | null | undefined) => Number(element?.closest<HTMLElement>('[data-n]')?.dataset.n ?? 0) - 1;
    thumbs.addEventListener('pointerdown', event => {
        held = indexOf(event.target as Element);
        hasMoved = false;
        if (held >= 0) thumbs.setPointerCapture(event.pointerId);
    });
    thumbs.addEventListener('pointermove', ({clientX, clientY}) => {
        if (held < 0) return;
        const over = indexOf(root.elementFromPoint(clientX, clientY));
        if (over < 0 || over === held) return;
        // Move the pictures now, and tell the preview once the drag ends.
        views.splice(over, 0, ...views.splice(held, 1));
        held = selected = over;
        hasMoved = true;
        drawThumbs();
        thumbs.children[over].firstElementChild!.classList.add('held');
    });
    thumbs.addEventListener('pointerup', () => {
        if (held < 0) return;
        if (hasMoved) setViews([...views], held);
        else {
            selected = selected === held ? -1 : held;
            drawThumbs();
            update();
        }
        held = -1;
    });
    thumbs.addEventListener('pointercancel', () => {
        if (hasMoved) setViews([...views]);
        held = -1;
    });
    thumbs.addEventListener('keydown', event => {
        const at = indexOf(event.target as Element);
        const step = {ArrowLeft: -1, ArrowRight: 1}[event.key];
        if (event.key === 'Enter' || event.key === ' ') selected = selected === at ? -1 : at;
        else if (step && selected === at) move(at, at + step);
        else if ((event.key === 'Delete' || event.key === 'Backspace') && selected === at) setViews(views.filter((_, i) => i !== at));
        else return;
        event.preventDefault();
        drawThumbs();
        update();
        (thumbs.children[Math.min(views.length - 1, step && selected >= 0 ? selected : at)]?.firstElementChild as HTMLElement | undefined)?.focus();
    });

    // Drop files anywhere.
    let depthOfDrag = 0;
    const isFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files');
    addEventListener('dragenter', event => {
        if (isFiles(event) && ++depthOfDrag) $('drop').hidden = false;
    });
    addEventListener('dragleave', event => {
        if (isFiles(event) && --depthOfDrag <= 0) $('drop').hidden = true;
    });
    addEventListener('dragover', event => event.preventDefault());
    addEventListener('drop', event => {
        event.preventDefault();
        depthOfDrag = 0;
        $('drop').hidden = true;
        openFiles(event.dataTransfer?.files ?? []);
    });

    const number = (id: string, low: number, high: number) => {
        const value = Number($(id).value);
        return value >= low && value <= high ? value : undefined;
    };
    /** A change of shape or fit means the preview's pictures have to be placed again. */
    const change = (reload = false) => {
        update();
        if (reload) onPictures(views, setup());
    };
    const resize = (width: number, height: number) => {
        Object.assign(saved.setup, {width, height});
        change(true);
    };
    root.addEventListener('input', event => {
        const {id, name, value, checked} = event.target as HTMLInputElement;
        const {width, height} = saved.setup;
        const isLandscape = width >= height;
        if (id === 'sheet') {
            saved.sheet = value;
            const {distance, size} = sheet();
            saved.setup.distance = distance;
            if (size) {
                isCustomSize = false;
                saved.setup.lenses = 'vertical';
                return resize(...size);
            }
        } else if (id === 'lpi') saved.custom.lpi = number(id, 5, 250) ?? saved.custom.lpi;
        else if (id === 'angle') saved.custom.angle = number(id, 10, 90) ?? saved.custom.angle;
        else if (id === 'size') {
            isCustomSize = value === 'custom';
            const size = SIZES.find(item => item.id === value)?.size;
            if (size) return resize(...(isLandscape ? [size[1], size[0]] : size) as [number, number]);
        } else if (id === 'unit') saved.unit = value as Saved['unit'];
        else if (id === 'width' || id === 'height') {
            const inches = Number(value) / (saved.unit === 'mm' ? 25.4 : 1);
            if (inches >= 1 && inches <= 48) return resize(id === 'width' ? inches : width, id === 'height' ? inches : height);
        } else if (name === 'shape') {
            if ((value === 'landscape') !== isLandscape) return resize(height, width);
        } else if (name === 'lenses') saved.setup.lenses = value as Setup['lenses'];
        else if (name === 'fit') {
            saved.setup.fit = value as Setup['fit'];
            return change(true);
        } else if (name === 'look') look = value as Look;
        else if (id === 'dpi') saved.setup.dpi = Number(value);
        else if (id === 'distance') saved.setup.distance = fromSlider(Number(value));
        else if (id === 'shift') shift = Number(value) / 100;
        else if (id === 'marks' || id === 'mirror') saved.setup[id] = checked;
        else if (id === 'tested') {
            const {lpi} = sheet();
            if (!value) delete saved.tested[saved.sheet];
            else {
                const pitch = number(id, lpi * 0.9, lpi * 1.1);
                if (pitch) saved.tested[saved.sheet] = pitch;
            }
        }
        change();
    });
    // Double-click a slider, or its label, to put it back.
    root.addEventListener('dblclick', event => {
        const slider = (event.target as Element).closest('label')?.querySelector<HTMLInputElement>('[type=range]');
        if (!slider) return;
        if (slider.id === 'distance') saved.setup.distance = sheet().distance;
        else shift = 0;
        slider.blur();
        change();
    });
    // Show what was kept once a typed value is finished.
    root.addEventListener('focusout', () => setTimeout(update));

    const worker = new Worker(new URL('./worker.ts', import.meta.url), {type: 'module'});
    function run(job: Job, name: string) {
        if (isBusy) return;
        isBusy = true;
        const button = $<HTMLButtonElement>('export');
        const bar = button.querySelector('i')!;
        button.disabled = $<HTMLButtonElement>('test').disabled = true;
        button.querySelector('span')!.textContent = 'Making the file…';
        const finish = (message = '') => {
            isBusy = false;
            bar.style.width = '0';
            $<HTMLButtonElement>('test').disabled = false;
            problem = message;
            update();
        };
        worker.onerror = () => finish('The export stopped. Try a smaller print or a lower resolution.');
        worker.onmessage = ({data}: MessageEvent<Reply>) => {
            if ('done' in data) bar.style.width = `${data.done * 100}%`;
            else if ('error' in data) finish(`The export stopped: ${data.error}`);
            else {
                const link = document.createElement('a');
                link.href = URL.createObjectURL(data.file);
                link.download = name;
                link.click();
                setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
                finish();
            }
        };
        worker.postMessage(job);
    }
    const label = ({width, height, dpi}: Setup) => (saved.unit === 'mm' ? `${Math.round(width * 25.4)}x${Math.round(height * 25.4)}mm` : `${+width.toFixed(2)}x${+height.toFixed(2)}in`) + `_${dpi}dpi`;
    $('export').addEventListener('click', () => {
        const now = setup();
        run({kind: 'print', setup: now, views: views.map(({blob}) => blob)}, `lenticular_${label(now)}_${now.lpi}lpi_${views.length}views.png`);
    });
    $('test').addEventListener('click', () => {
        const now = setup();
        run({kind: 'test', setup: now}, `pitch-test_${label(now)}_${now.lpi}lpi.png`);
    });

    /** The sheet from the end: a line from each eye, through a lens, to the strip it lands on. */
    const section = $<HTMLElement>('section') as unknown as HTMLCanvasElement;
    const ctx = section.getContext('2d')!;
    let drawn = '';
    function drawSection(eye: {across: number; away: number; apart: number}) {
        const now = setup();
        const count = Math.max(1, views.length);
        const [cw, ch] = [section.clientWidth, section.clientHeight];
        if (!cw) return;
        const slants = [-1, 1].map(side => (eye.across + (side * eye.apart) / 2) / eye.away);
        const key = `${cw} ${ch} ${count} ${now.lpi} ${now.angle} ${now.thickness} ${slants.map(slant => slant.toFixed(3))}`;
        if (key === drawn) return;
        drawn = key;
        const ratio = Math.min(3, devicePixelRatio || 1);
        [section.width, section.height] = [cw * ratio, ch * ratio];
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        const lens = cw / 3.4;
        const thick = Math.min(ch * 0.52, now.thickness * now.lpi * lens);
        const [base, bar] = [ch - 30, 18];
        const top = base - thick;
        const dome = Math.min(lens * 0.16, thick * 0.4);
        const middles = [-1, 0, 1].map(i => cw / 2 + i * lens);
        ctx.fillStyle = '#dfe9e4';
        ctx.beginPath();
        ctx.moveTo(middles[0] - lens / 2, base);
        for (const x of middles) {
            ctx.lineTo(x - lens / 2, top + dome);
            ctx.quadraticCurveTo(x, top - dome, x + lens / 2, top + dome);
        }
        ctx.lineTo(middles[2] + lens / 2, base);
        ctx.fill();

        const seen = slants.map(slant => viewAt(now, count, slant * now.distance));
        const wide = lens / count;
        const colours = ['#e07904', '#2f7fb5'];
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `500 ${Math.min(12, wide * 0.95)}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
        for (const x of middles) {
            for (let i = 0; i < count; i++) {
                const view = count - 1 - i;
                const left = x - lens / 2 + i * wide;
                const eyes = seen.map(value => value === view);
                ctx.fillStyle = i % 2 ? '#c9cecb' : '#d9dddb';
                ctx.fillRect(left, base, wide, bar);
                eyes.forEach((isSeen, side) => {
                    if (!isSeen) return;
                    ctx.fillStyle = colours[side];
                    const isShared = eyes[0] && eyes[1];
                    ctx.fillRect(left, base + (isShared && side ? bar / 2 : 0), wide, isShared ? bar / 2 : bar);
                });
                if (wide > 7) {
                    ctx.fillStyle = eyes[0] || eyes[1] ? '#fff' : '#535353';
                    ctx.fillText(String(view + 1), left + wide / 2, base + bar / 2 + 0.5);
                }
            }
        }
        const reach = depth(now) * now.lpi * lens;
        ctx.lineWidth = 2;
        ctx.lineJoin = 'round';
        slants.forEach((slant, side) => {
            ctx.strokeStyle = colours[side];
            ctx.beginPath();
            ctx.moveTo(cw / 2 - reach * slant, base);
            ctx.lineTo(cw / 2, top);
            ctx.lineTo(cw / 2 + top * slant, 0);
            ctx.stroke();
        });
        const [left, right] = seen.map(view => view + 1);
        $('seen').textContent = count < 2 ? '' : left === right ? `Right now, both eyes see view ${left}.` : `Right now, your left eye sees view ${left} and your right eye sees view ${right}.`;
    }

    update();
    void openSample('depth');
    return {setup, look: () => look, drawSection, destroy: () => (worker.terminate(), host.remove())};
}
