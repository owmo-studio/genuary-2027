import css from './panel.css?inline';
import {AGES, type Age} from './photo';

const RESOLUTIONS = [150, 300, 600, 720];

const HTML = `
<div class="panel">
    <p id="message" role="status"></p>
    <div class="steps">
        <label class="step" id="upload"><span>Upload</span><input id="file" type="file" accept="image/*" aria-label="Upload a photo"></label>
        <select id="dpi" aria-label="Resolution">${RESOLUTIONS.map(dpi => `<option value="${dpi}"${dpi === 300 ? ' selected' : ''}>${dpi} dpi</option>`).join('')}</select>
        <select id="age" aria-label="Look">${Object.entries(AGES).map(([age, {name}]) => `<option value="${age}"${age === 'stronger' ? ' selected' : ''}>${name}</option>`).join('')}</select>
        <button class="step" id="render" type="button"><span>Render</span><i></i></button>
        <button class="step" id="export" type="button"><span>Export</span></button>
    </div>
</div>
<div class="drop" id="drop" hidden>Drop a photo</div>`;

export interface PanelState {
    message: string;
    isProblem?: boolean;
    /** What to do next, which gets the bright button. */
    next?: 'upload' | 'render' | 'export';
    canRender: boolean;
    canExport: boolean;
    /** From 0 to 1 while it renders. */
    progress?: number;
}

/** The controls, in the order they're used. */
export function makePanel(on: {upload(file: File): void; render(): void; export(): void; change(): void}) {
    const host = document.createElement('div');
    // The engine gives every element a black background and full height.
    host.style.cssText = 'position:fixed;inset:0;height:auto;background:none;overflow:visible;pointer-events:none';
    const root = host.attachShadow({mode: 'open'});
    root.innerHTML = `<style>${css}</style>${HTML}`;
    document.body.append(host);
    const $ = <T extends HTMLElement = HTMLElement>(id: string) => root.getElementById(id) as T;
    const gone = new AbortController();
    const {signal} = gone;

    const file = $<HTMLInputElement>('file');
    file.addEventListener('change', () => {
        if (file.files?.[0]) on.upload(file.files[0]);
        // Choosing the same photo again should still count.
        file.value = '';
    });
    $('render').addEventListener('click', on.render);
    $('export').addEventListener('click', on.export);
    for (const choice of ['dpi', 'age']) $(choice).addEventListener('change', on.change);

    let depth = 0;
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files');
    addEventListener('dragenter', event => {
        if (hasFiles(event) && ++depth) $('drop').hidden = false;
    }, {signal});
    addEventListener('dragleave', event => {
        if (hasFiles(event) && --depth <= 0) $('drop').hidden = true;
    }, {signal});
    addEventListener('dragover', event => event.preventDefault(), {signal});
    addEventListener('drop', event => {
        event.preventDefault();
        depth = 0;
        $('drop').hidden = true;
        const dropped = event.dataTransfer?.files[0];
        if (dropped) on.upload(dropped);
    }, {signal});

    return {
        dpi: () => Number($<HTMLSelectElement>('dpi').value),
        age: () => $<HTMLSelectElement>('age').value as Age,
        /** How much of the window's height the controls take, in CSS pixels. */
        height: () => root.querySelector('.panel')!.getBoundingClientRect().height + 16,
        show({message, isProblem = false, next, canRender, canExport, progress}: PanelState) {
            // Screen readers read every change, so only touch the text when it differs.
            if ($('message').textContent !== message) $('message').textContent = message;
            $('message').className = isProblem ? 'problem' : '';
            $('render').querySelector('i')!.style.width = `${(progress ?? 0) * 100}%`;
            $<HTMLButtonElement>('render').disabled = !canRender;
            $<HTMLButtonElement>('export').disabled = !canExport;
            for (const choice of ['dpi', 'age']) $<HTMLSelectElement>(choice).disabled = progress !== undefined;
            for (const step of ['upload', 'render', 'export']) $(step).classList.toggle('next', step === next);
        },
        destroy() {
            gone.abort();
            host.remove();
        },
    };
}
