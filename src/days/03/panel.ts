import {BLEED, MARGIN, depth, dotsPerLens, page, pixels, printPitch, viewAt, type Setup} from './optics';
import type {Job, Reply} from './interlace';
import css from './panel.css?inline';
import {PAPERS, RESOLUTIONS, SHEETS, SIZES, type Sheet} from './sheets';
import {describe, readViews, type View} from './views';

export type Look = 'finished' | 'close' | 'print';

const files = import.meta.glob<string>('./samples/*.jpg', {query: '?url', import: 'default', eager: true});
const filesOf = (set: string) => Object.entries(files).filter(([path]) => path.includes(`/${set}_`)).sort(([a], [b]) => a.localeCompare(b)).map(([path, url]) => ({name: path.split('/').pop()!, url}));
/** 3D needs a second set for lenses running side to side, with the camera moving up and down. Motion and flips work either way. */
const SAMPLES = [{id: 'depth', name: '3D', across: 'tilt'}, {id: 'motion', name: 'Motion'}, {id: 'flip', name: 'Flip'}].map(({id, name, across}) => ({
    id,
    name,
    urls: filesOf(id),
    across: filesOf(across ?? id),
}));
const ZIP = Object.values(import.meta.glob<string>('./samples.zip', {query: '?url', import: 'default', eager: true}))[0];

interface Saved {
    sheet: string;
    custom: Pick<Sheet, 'lpi' | 'angle' | 'thickness'>;
    /** Pitches found by testing, by sheet. */
    tested: Record<string, number>;
    unit: 'in' | 'mm';
    /** One of the papers, or empty to export just the picture. */
    paper: string;
    setup: Pick<Setup, 'distance' | 'width' | 'height' | 'dpi' | 'lenses' | 'mirror' | 'marks'>;
}

const STORE = 'genuary-2027-lenticular';
const [mine] = SHEETS;
const defaults: Saved = {
    sheet: mine.id,
    custom: {lpi: 60, angle: 54, thickness: 0.022},
    tested: {},
    unit: 'in',
    paper: '',
    setup: {distance: mine.distance, width: 6, height: 4, dpi: 720, lenses: 'vertical', mirror: false, marks: false},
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

/** A ? that opens an explanation. The explanations sit outside the panel's scrolling part, so nothing cuts them off. */
const ask = (id: string, about: string) => `<button type="button" class="ask" data-ask="${id}" aria-label="About ${about}" aria-expanded="false" aria-controls="tip-${id}">?</button>`;
const tip = (id: string, html: string) => `<div class="tip" id="tip-${id}" role="note" hidden>${html}</div>`;

const HTML = `
<div class="panel">
    <div class="scroll">
        <section>
            <div class="head"><h2>Images</h2>${ask('images', 'choosing images')}</div>
            <label class="file main">Choose images<input id="files" type="file" accept="image/*" multiple></label>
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
            <label>Size<select id="size">${options(SIZES.map(({id, name}) => ({value: id, name})))}<option value="custom">Another size</option></select></label>
            <div class="row" id="custom-size" style="margin-top:12px">
                <label>Width<input id="width" type="number" min="0" step="any" inputmode="decimal"></label>
                <label>Height<input id="height" type="number" min="0" step="any" inputmode="decimal"></label>
                <label>Unit<select id="unit"><option value="in">in</option><option value="mm">mm</option></select></label>
            </div>
            <div class="field">Shape${choice('shape', [['landscape', 'Landscape'], ['portrait', 'Portrait']], 'Shape')}</div>
            <div class="field"><label for="sheet">Sheet</label>${ask('sheet', 'this sheet')}<select id="sheet">${groups.map(group => `<optgroup label="${group}">${options(SHEETS.filter(sheet => sheet.group === group).map(({id, name}) => ({value: id, name})))}</optgroup>`).join('')}<option value="custom">Another sheet</option></select></div>
            <div class="row" id="custom" style="margin-top:12px">
                <label>Lenses / inch<input id="lpi" type="number" min="5" max="250" step="any" inputmode="decimal"></label>
                <label>Angle, degrees<input id="angle" type="number" min="10" max="90" step="any" inputmode="decimal"></label>
            </div>
            <div class="field">Lenses run${ask('lenses', 'the direction of the lenses')}${choice('lenses', [['vertical', 'Up and down'], ['horizontal', 'Side to side']], 'Lenses run')}</div>
            <canvas class="section" id="section" role="img" aria-label="Three lenses seen from the end, with a line from each eye to the strip it sees"></canvas>
            <p class="note eyes"><span>Left eye: view <b id="left-eye"></b></span><span>Right eye: view <b id="right-eye"></b></span></p>
            <div class="field"><label for="tested">Strips per inch</label>${ask('spacing', 'strips per inch and the test page')}</div>
            <div class="row test">
                <input id="tested" type="number" min="5" max="250" step="0.01" inputmode="decimal" aria-describedby="tested-note">
                <button type="button" id="test">Save test page</button>
            </div>
            <p class="note" id="tested-note" role="status"></p>
        </section>
        <section>
            <h2>Viewing</h2>
            <div class="field first"><label for="distance">Viewing distance</label>${ask('distance', 'viewing distance')} <output id="distance-out"></output><input id="distance" type="range" min="0" max="100" step="1"></div>
            <div class="field" id="shift-field"><label for="shift">Focal plane</label>${ask('shift', 'the focal plane')} <output id="shift-out"></output><input id="shift" type="range" min="-8" max="8" step="0.25"></div>
        </section>
        <section>
            <h2>Print</h2>
            <label>Printer resolution<select id="dpi">${options(RESOLUTIONS.map(dpi => ({value: dpi, name: `${dpi} dpi`})))}</select></label>
            <div class="field"><label for="paper">Paper</label>${ask('paper', 'the paper size')}<select id="paper"><option value="">None, just the picture</option>${options(PAPERS.map(({id, name}) => ({value: id, name})))}</select></div>
            <div class="checks"><label class="check"><input id="marks" type="checkbox"><span>Add bleed and cut marks</span></label>${ask('marks', 'bleed and cut marks')}</div>
            <label class="check"><input id="mirror" type="checkbox"><span>Mirror it, to print straight on the back of the sheet</span></label>
        </section>
    </div>
    <div class="export">
        <p id="fits" role="status"></p>
        <button class="main" type="button" id="export"><span></span><i></i></button>
    </div>
</div>
<div class="looks">${choice('look', [['finished', 'Finished'], ['close', 'Close-up'], ['print', 'Print only']], 'Preview')}</div>
<p class="caption" id="caption" role="status" hidden></p>
${tip('images', '<p id="images-note"></p>')}
${tip('sheet', '<p id="sheet-note"></p>')}
${tip('spacing', `<p id="spacing-note"></p>
<ol>
    <li>Save the test page and print it at actual size.</li>
    <li><span id="test-look"></span><div class="bands"><span><i></i>Match: all black or all white</span><span><i></i>No match: some of each</span></div></li>
    <li>Type the number printed beside the band that matches.</li>
</ol>`)}
${tip('lenses', '<p id="lens-note"></p>')}
${tip('distance', `
            <svg class="aid" aria-hidden="true">
                <line id="sight-a" x1="0" y1="8" y2="28"/><line id="sight-b" x1="0" y1="48" y2="28"/>
                <rect class="print" x="-2" y="6" width="4" height="44"/><text x="8" y="58">Print</text>
                <svg id="viewer" y="28"><path d="M-11 0Q0 -11 11 0Q0 11 -11 0Z" fill="#fff" stroke="#262626" stroke-width="1.5"/><circle r="3.5" fill="#262626"/></svg>
            </svg>
            <p id="distance-note"></p>
`)}
${tip('shift', `
                <svg class="aid" aria-hidden="true">
                    <svg x="50%" y="28"><rect class="scene" x="-42" y="-17" width="84" height="34" rx="4"/><text x="-36" y="4">Scene</text></svg>
                    <svg id="plane"><rect class="print" x="-2" y="6" width="4" height="44"/><text x="6" y="58">Focal plane</text></svg>
                    <svg x="100%" y="28"><path d="M-11 0Q0 -11 11 0Q0 11 -11 0Z" fill="#fff" stroke="#262626" stroke-width="1.5"/><circle r="3.5" fill="#262626"/></svg>
                </svg>
                <p>For 3D pictures only. This picks which part of the scene sits right on the print, where it’s sharpest. Anything nearer floats in front, and anything further sits behind. Slide it until the part that matters most stops looking doubled in the preview.</p>
`)}
${tip('paper', '<p>Optional. Pick the paper in your printer and the image becomes a full page of that size, with your picture in the middle at its true size.</p><p>Print it at 100%, with scaling off. If your picture reaches the edge of the paper, check the borderless setting too. Borderless printing often enlarges the image, which puts the strips out of line with the lenses.</p>')}
${tip('marks', '<p id="marks-note"></p>')}
<div class="drop" id="drop" hidden>Drop the images</div>`;

/** The distance slider only stops on round distances, close together up close and further apart from there. In inches. */
const steps = (from: number, to: number, step: number) => Array.from({length: Math.round((to - from) / step) + 1}, (_, i) => from + i * step);
const STOPS = {
    in: [...steps(8, 24, 1), ...steps(26, 34, 2), ...steps(3, 10, 0.5).map(feet => feet * 12), ...steps(11, 20, 1).map(feet => feet * 12)],
    mm: [...steps(20, 60, 2), ...steps(65, 95, 5), ...steps(100, 300, 10), ...steps(325, 600, 25)].map(cm => cm / 2.54),
};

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
    /** Takes the page's own listeners away with the panel. */
    const gone = new AbortController();
    const {signal} = gone;
    let views: View[] = [];
    let shift = 0;
    let look: Look = 'finished';
    /** The sample that's open, if any. */
    let sampleId = '';
    /** The slider being moved, and when the preview can go back to normal. */
    let slider: '' | 'distance' | 'shift' = '';
    let until = 0;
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
    /** Sliding the views only makes sense for 3D. It would shake a motion or a flip. */
    const canShift = () => saved.setup.lenses === 'vertical' && views.length > 2 && sampleId !== 'motion';
    function setup(): Setup {
        const {lpi, angle, thickness, id, tested} = sheet();
        const paper = PAPERS.find(({id}) => id === saved.paper)?.size;
        return {...saved.setup, paper, lpi, angle, thickness, tested: saved.tested[id] ?? tested ?? 0, shift: canShift() ? shift : 0};
    }

    /** Sizes people have to type into a print dialog, so they're never rounded further than a printer can place a dot. */
    const measure = (inches: number) => (saved.unit === 'mm' ? +(inches * 25.4).toFixed(1) : +inches.toFixed(3));
    const by = (width: number, height: number, cross = ' × ', gap = ' ') => `${measure(width)}${cross}${measure(height)}${gap}${saved.unit}`;
    const pageOf = (now: Setup) => {
        const {width, height} = pixels(now);
        return page(width, height, now);
    };
    const fileSize = (now: Setup) => {
        const {width, height} = pageOf(now);
        return [width / now.dpi, height / now.dpi] as const;
    };
    const paperName = () => PAPERS.find(({id}) => id === saved.paper)?.name.split(',')[0];
    const far = (inches: number) => {
        if (saved.unit === 'mm') return inches < 39 ? `${Math.round(inches * 2.54)} cm` : `${+(inches * 0.0254).toFixed(2)} m`;
        return inches < 36 ? `${inches} in` : `${+(inches / 12).toFixed(1)} ft`;
    };
    /** The stop nearest a distance. A sheet's own distance may sit between two metric ones, and stays exact until the slider moves. */
    const stop = (inches: number) => {
        const gaps = STOPS[saved.unit].map(at => Math.abs(at - inches));
        return gaps.indexOf(Math.min(...gaps));
    };
    const near = (inches: number) => far(STOPS[saved.unit][stop(inches)]);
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
        $('sheet-note').textContent = current.group ? `${current.lpi} lenses per inch, ${current.angle}° viewing angle, ${(current.thickness * 25.4).toFixed(2)} mm thick. Made for ${current.goodFor}. Turn the real print past that angle and the picture jumps back to the first view.` : 'Enter the lenses per inch and viewing angle from the sheet’s label or its seller.';
        $('size').value = isCustomSize ? 'custom' : (sizeId() ?? 'custom');
        $('custom-size').hidden = !isCustomSize;
        const unit = saved.unit === 'mm' ? 25.4 : 1;
        put('width', +(now.width * unit).toFixed(2));
        put('height', +(now.height * unit).toFixed(2));
        $('unit').value = saved.unit;
        for (const radio of radios('shape')) radio.checked = radio.value === (now.width >= now.height ? 'landscape' : 'portrait');
        for (const radio of radios('lenses')) radio.checked = radio.value === now.lenses;
        for (const radio of radios('look')) radio.checked = radio.value === look;
        $('images-note').textContent = `Pick them all at once, or drop them on the page. They go in filename order, from the ${now.lenses === 'vertical' ? 'leftmost view to the rightmost' : 'highest view to the lowest'}, and are cropped to fill the print.`;
        $('lens-note').textContent = now.lenses === 'vertical' ? 'It changes as you turn it left and right. 3D needs this direction.' : 'It changes as you tip it up and down. Good for flips. You can look over and under things, but both eyes see the same view, so it isn’t 3D when held still.';
        $('dpi').value = String(now.dpi);
        $('paper').value = saved.paper;
        const last = STOPS[saved.unit].length - 1;
        $('distance').max = String(last);
        put('distance', stop(now.distance));
        const eye = `${(stop(now.distance) / last) * 100}%`;
        $('viewer').setAttribute('x', eye);
        for (const id of ['sight-a', 'sight-b']) $(id).setAttribute('x2', eye);
        $('distance-note').textContent = now.tested
            ? 'This sheet already has a measured pitch, so the distance only changes the preview and the pitch test, not your print.'
            : `Set this to how far away the print will be seen from, so its middle and edges line up. Try ${near(14)} for the hand, ${near(24)} for a desk and ${near(72)} for a wall.`;
        $('distance-out').textContent = far(now.distance);
        // Bringing the focal plane closer means pushing the scene back through the print.
        put('shift', -shift * 100);
        $('shift-out').textContent = shift ? `${+Math.abs(shift * 100).toFixed(2)}% ${shift < 0 ? 'closer' : 'further back'}` : 'As made';
        $('plane').setAttribute('x', `${50 - shift * 160}%`);
        $('shift-field').hidden = !canShift();
        $('caption').textContent = slider === 'shift'
            ? 'The first and last views, overlaid. What looks single is on the focal plane, right on the print. What looks double floats in front or sits behind.'
            : `Seen from ${far(now.distance)}. The preview always looks from the distance you set, so the picture stays the same.`;
        $('marks').checked = now.marks;
        const whole = by(...fileSize({...now, marks: true, paper: undefined}));
        $('marks-note').textContent = `The marks sit outside the size you chose, so nothing is lost from it. Both sizes are printed in the margin. Each side gains ${measure(BLEED)} ${saved.unit} of extra picture and ${measure(MARGIN)} ${saved.unit} of white for the marks. Use paper bigger than ${whole}, with scaling off. If your sheet is already cut to size, leave this off or trim the print before you stick it down.`;
        $('mirror').checked = now.mirror;
        const own = saved.tested[saved.sheet];
        $('spacing-note').textContent = `One set of strips goes under each lens. ${
            own || now.tested ? `This sheet is sold as ${now.lpi} lenses per inch, and ${own ? 'your test' : 'the seller'} found the number that matches it.` : `With ${now.lpi} lenses per inch, the strips sit slightly wider than the lenses to line up from ${far(now.distance)} away, so slightly fewer fit.`
        } Real sheets and printers vary, so test yours:`;
        $('test-look').textContent = `Lay the sheet on it, ridges up and running up and down. Close one eye, look from ${far(now.distance)} away and tilt it slowly. One band should turn black, then white, all at once.`;
        put('tested', strips.toFixed(2));
        const typed = Number($('tested').value);
        const isWrong = root.activeElement === $('tested') && !!typed && (typed < now.lpi * 0.9 || typed > now.lpi * 1.1);
        $('tested-note').classList.toggle('problem', isWrong);
        $('tested-note').textContent = isWrong
            ? `That’s too far from ${now.lpi} to fit this sheet.`
            : own
              ? 'From your test. Clear it to go back.'
              : `${now.tested ? 'Measured by the seller' : 'An estimate'}. Change it to the matching number on your test page.`;

        const {summary, problem: order} = describe(views);
        $('summary').textContent = loading ? 'Opening the images…' : summary;
        $('problem').textContent = problem || order || '';
        $('tools').hidden = selected < 0;
        $('all').hidden = views.length < 2;
        root.querySelector<HTMLButtonElement>('[data-do=back]')!.disabled = selected <= 0;
        root.querySelector<HTMLButtonElement>('[data-do=next]')!.disabled = selected >= views.length - 1;

        const dots = dotsPerLens(now);
        const {width, height, fits: fitsPaper} = pageOf(now);
        const isTight = views.length > dots;
        const isPlaced = now.paper && fitsPaper && by(...fileSize(now)) !== by(now.width, now.height);
        const alone = fileSize({...now, paper: undefined});
        const picture = `<strong>${by(now.width, now.height)}</strong>`;
        const size = `Exactly <strong>${by(...(fitsPaper ? fileSize(now) : alone))}</strong>${now.marks ? `, cuts to ${picture}` : isPlaced ? `, picture ${picture}` : ''}`;
        const detail = !fitsPaper
            ? `<span class="problem">${by(...alone)}${now.marks ? ' with its cut marks' : ''} is too big for ${paperName()} paper. Pick a bigger paper${now.marks ? ' or turn the marks off' : ''}.</span>`
            : isTight
            ? `<span class="problem">Only ${dots.toFixed(1)} printed dots fit under each lens, so ${views.length} views will blend. Use up to ${Math.max(2, Math.floor(dots))}, or a finer printer setting.</span>`
            : `${width} × ${height} pixels, ${dots.toFixed(1)} dots per lens${now.mirror ? ', mirrored' : ''}`;
        $('fits').innerHTML = `${size}<br>${detail}`;
        if (!isBusy) {
            $<HTMLButtonElement>('export').disabled = views.length < 2 || !fitsPaper;
            $<HTMLButtonElement>('test').disabled = !pageOf({...now, marks: false}).fits;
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
        sampleId = sample;
        setViews(result.views);
    }
    const openFiles = (list: Iterable<File>) => {
        const pictures = [...list].filter(({type, name}) => type.startsWith('image/') || /\.(jpe?g|png|webp|avif|gif|heic|tiff?)$/i.test(name));
        if (pictures.length) void open(Promise.resolve(pictures.map(file => ({name: file.name, blob: file}))));
    };
    const openSample = (id: string) => open(Promise.all(SAMPLES.find(sample => sample.id === id)![saved.setup.lenses === 'vertical' ? 'urls' : 'across'].map(async ({name, url}) => {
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

    /** One explanation shows at a time. Hovering shows it for as long as the pointer stays, and pressing keeps it open. */
    let asked: HTMLElement | undefined;
    let isPinned = false;
    let closing = 0;
    function closeTip() {
        clearTimeout(closing);
        if (!asked) return;
        asked.setAttribute('aria-expanded', 'false');
        $(`tip-${asked.dataset.ask}`).hidden = true;
        asked = undefined;
        isPinned = false;
    }
    function openTip(button: HTMLElement) {
        clearTimeout(closing);
        if (asked === button) return;
        closeTip();
        asked = button;
        button.setAttribute('aria-expanded', 'true');
        const card = $<HTMLElement>(`tip-${button.dataset.ask}`);
        card.hidden = false;
        const {left, top, bottom} = button.getBoundingClientRect();
        const {width, height} = card.getBoundingClientRect();
        const below = bottom + 8;
        card.style.left = `${Math.max(12, Math.min(innerWidth - width - 12, left - 24))}px`;
        card.style.top = `${Math.max(12, below + height > innerHeight - 12 ? Math.min(top - height - 8, innerHeight - height - 12) : below)}px`;
    }
    const askOf = (event: Event) => (event.target as Element).closest<HTMLElement>('.ask');
    root.addEventListener('pointerover', event => {
        if ((event as PointerEvent).pointerType !== 'mouse') return;
        const button = askOf(event);
        if (button && !isPinned) openTip(button);
        else if (button === asked || (event.target as Element).closest('.tip')) clearTimeout(closing);
    });
    root.addEventListener('pointerout', event => {
        if ((event as PointerEvent).pointerType !== 'mouse' || isPinned || !asked) return;
        clearTimeout(closing);
        closing = window.setTimeout(closeTip, 150);
    });
    root.addEventListener('click', event => {
        const button = askOf(event);
        if (!button) return;
        if (isPinned && button === asked) return closeTip();
        openTip(button);
        isPinned = true;
    });
    // Anything else pressed, scrolled or typed puts it away.
    const dismiss = (event: Event) => {
        const path = event.composedPath() as Element[];
        if (asked && !path.some(item => item === asked || item.classList?.contains('tip'))) closeTip();
    };
    // Escape also leaves the full window view, so the first press only closes the explanation.
    const escape = (event: KeyboardEvent) => {
        if (event.key !== 'Escape' || !asked) return;
        event.stopImmediatePropagation();
        closeTip();
    };
    addEventListener('pointerdown', dismiss, {capture: true, signal});
    addEventListener('keydown', escape, {capture: true, signal});
    addEventListener('resize', closeTip, {signal});
    root.querySelector('.scroll')!.addEventListener('scroll', closeTip);

    // Drop files anywhere.
    let depthOfDrag = 0;
    const isFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files');
    addEventListener('dragenter', event => {
        if (isFiles(event) && ++depthOfDrag) $('drop').hidden = false;
    }, {signal});
    addEventListener('dragleave', event => {
        if (isFiles(event) && --depthOfDrag <= 0) $('drop').hidden = true;
    }, {signal});
    addEventListener('dragover', event => event.preventDefault(), {signal});
    addEventListener('drop', event => {
        event.preventDefault();
        depthOfDrag = 0;
        $('drop').hidden = true;
        openFiles(event.dataTransfer?.files ?? []);
    }, {signal});

    const number = (id: string, low: number, high: number) => {
        const value = Number($(id).value);
        return value >= low && value <= high ? value : undefined;
    };
    /** A change of size means the preview's pictures have to be placed again. */
    const change = (reload = false) => {
        update();
        if (reload) onPictures(views, setup());
    };
    const resize = (width: number, height: number) => {
        Object.assign(saved.setup, {width, height});
        change(true);
    };
    /** Moving a slider steadies the preview to show what the slider does, and says so. */
    const hold = (id: typeof slider, seconds = 3) => {
        slider = id;
        until = performance.now() + seconds * 1000;
    };
    root.addEventListener('input', event => {
        const {id, name, value, checked} = event.target as HTMLInputElement;
        if (id === 'distance' || id === 'shift') hold(id);
        const {width, height} = saved.setup;
        const isLandscape = width >= height;
        if (id === 'sheet') {
            saved.sheet = value;
            saved.setup.distance = sheet().distance;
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
        } else if (name === 'lenses') {
            saved.setup.lenses = value as Setup['lenses'];
            if (sampleId === 'depth') void openSample(sampleId);
        } else if (name === 'look') look = value as Look;
        else if (id === 'dpi') saved.setup.dpi = Number(value);
        else if (id === 'paper') saved.paper = value;
        else if (id === 'distance') saved.setup.distance = STOPS[saved.unit][Number(value)];
        else if (id === 'shift') shift = -Number(value) / 100;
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
        if ((event.target as Element).closest('button')) return;
        const range = (event.target as Element).closest('.field')?.querySelector<HTMLInputElement>('[type=range]');
        if (!range) return;
        if (range.id === 'distance') saved.setup.distance = sheet().distance;
        else shift = 0;
        range.blur();
        hold(range.id as typeof slider);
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
    /** The file's name starts with the size to print it at. */
    const label = (now: Setup) => `${by(...fileSize(now), 'x', '')}${now.marks ? `_cuts-to-${by(now.width, now.height, 'x', '')}` : now.paper ? `_picture-${by(now.width, now.height, 'x', '')}` : ''}_${now.dpi}dpi`;
    /** What the file says about itself, where there's white space to say it. */
    const sizes = (now: Setup) => `Print this image at exactly ${by(...fileSize(now))}. ${now.marks ? 'Cuts to' : 'The picture is'} ${by(now.width, now.height)}.`;
    $('export').addEventListener('click', () => {
        const now = setup();
        run({kind: 'print', setup: now, sizes: sizes(now), views: views.map(({blob}) => blob)}, `lenticular_${label(now)}_${now.lpi}lpi_${views.length}views.png`);
    });
    $('test').addEventListener('click', () => {
        const own = setup();
        // The test's lenses always run up and down, so a sheet used sideways is turned.
        const turned = own.lenses === 'horizontal' ? {width: own.height, height: own.width, lenses: 'vertical' as const} : {};
        const now: Setup = {...own, ...turned, marks: false};
        run({kind: 'test', setup: now, sizes: sizes(now)}, `pitch-test_${label(now)}_${now.lpi}lpi.png`);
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
        ['left-eye', 'right-eye'].forEach((id, side) => ($(id).textContent = count < 2 ? '–' : String(seen[side] + 1)));
    }

    /** The slider the preview should explain, until a few seconds after it stops moving or the print is picked up. */
    function explaining(isHeld: boolean) {
        if (slider && (isHeld || performance.now() > until)) slider = '';
        if ($('caption').hidden !== !slider) {
            $('caption').hidden = !slider;
            root.querySelector<HTMLElement>('.looks')!.hidden = !!slider;
        }
        return slider;
    }

    update();
    void openSample('depth');
    return {setup, explaining, look: () => look, drawSection, destroy: () => (gone.abort(), worker.terminate(), host.remove())};
}
