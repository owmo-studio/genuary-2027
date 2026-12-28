import {blenderScript, rig} from './cameras';
import css from './writeup.css?inline';

const field = (id: string, label: string, control: string) => `<label for="cam-${id}">${label}</label>${control}`;
const number = (id: string, value: string, min: number, step = 'any') => `<input id="cam-${id}" type="number" inputmode="decimal" value="${value}" min="${min}" step="${step}">`;

/** The camera calculator in step 4. */
class CameraCalculator extends HTMLElement {
    connectedCallback() {
        this.innerHTML = `<style>${css}</style>
<form>
    <div>${field('unit', 'Unit', '<select id="cam-unit"><option>in</option><option>cm</option></select>')}</div>
    <div>${field('width', 'Print width', number('width', '6', 0))}</div>
    <div>${field('distance', 'Viewing distance', number('distance', '14', 0))}</div>
    <div>${field('views', 'Views', number('views', '12', 2, '1'))}</div>
    <div>${field('spread', 'Depth', '<select id="cam-spread"><option value="6">Normal (a sixth)</option><option value="5">Strong (a fifth)</option></select>')}</div>
    <div>${field('frame', 'Frame width in your scene', number('frame', '', 0))}</div>
</form>
<div class="result" aria-live="polite"></div>
<button class="button" type="button">Copy as a Blender script</button>`;
        const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => this.querySelector<T>(`#cam-${id}`)!;
        const result = this.querySelector<HTMLElement>('.result')!;
        const button = this.querySelector('button')!;
        const short = (value: number) => String(+value.toFixed(3)).replace('-', '−');

        const read = () => {
            const [width, distance, views] = ['width', 'distance', 'views'].map(id => Number($(id).value));
            // Left empty, the scene is built at the size of the print, with one unit as one inch or centimetre.
            const frame = $('frame').value === '' ? width : Number($('frame').value);
            if (!(width > 0 && distance > 0 && frame > 0 && Number.isInteger(views) && views >= 2 && views <= 200)) return;
            return {frame, distance: (distance * frame) / width, spread: 1 / Number($<HTMLSelectElement>('spread').value), views};
        };
        const update = () => {
            const setup = read();
            $('frame').placeholder = $('width').value;
            button.disabled = !setup;
            if (!setup) {
                result.innerHTML = '<p>Enter sizes above 0, and 2 to 200 views.</p>';
                return;
            }
            const {focal, side, gap, travel, cameras} = rig(setup);
            const unit = $('frame').value === '' ? $<HTMLSelectElement>('unit').value : 'units';
            const size = (value: number) => `${short(value)} ${unit === 'units' && short(value) === '1' ? 'unit' : unit}`;
            result.innerHTML = `
<dl>
    <div><dt>Outer cameras</dt><dd>${size(side)} left and right of centre</dd></div>
    <div><dt>First to last</dt><dd>${size(travel)}</dd></div>
    <div><dt>Between cameras (interaxial)</dt><dd>${size(gap)}</dd></div>
    <div><dt>Distance from the focal plane</dt><dd>${size(setup.distance)}</dd></div>
    <div><dt>Focal length</dt><dd>${short(focal)} mm, on a 36 mm sensor</dd></div>
    <div><dt>Shift X</dt><dd>${short(cameras[0].shift)} for the first, ${short(cameras.at(-1)!.shift)} for the last</dd></div>
</dl>
<details${isOpen ? ' open' : ''}><summary>Every camera</summary>
<table><thead><tr><th>View</th><th>Position (X)</th><th>Shift X</th></tr></thead><tbody>${cameras.map(({x, shift}, i) => `<tr><td>${i + 1}</td><td>${short(x)}</td><td>${short(shift)}</td></tr>`).join('')}</tbody></table></details>`;
        };
        let isOpen = false;
        result.addEventListener('toggle', event => (isOpen = (event.target as HTMLDetailsElement).open), true);
        this.querySelector('form')!.addEventListener('submit', event => event.preventDefault());
        this.addEventListener('input', update);
        let timer = 0;
        button.addEventListener('click', async () => {
            const setup = read();
            if (!setup) return;
            const isCopied = await copy(blenderScript(setup));
            button.textContent = isCopied ? 'Copied' : 'Couldn’t copy';
            clearTimeout(timer);
            timer = window.setTimeout(() => (button.textContent = 'Copy as a Blender script'), 2000);
        });
        update();
    }
}

/** The clipboard needs https or localhost. Elsewhere, such as a preview on the home network, the old way still works. */
async function copy(text: string) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        const area = document.createElement('textarea');
        area.value = text;
        area.style.cssText = 'position:fixed;opacity:0';
        document.body.append(area);
        area.select();
        const isCopied = document.execCommand('copy');
        area.remove();
        return isCopied;
    }
}

customElements.define('camera-calculator', CameraCalculator);
