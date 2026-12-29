import css from './panel.css?inline';

const RESOLUTIONS = [150, 300, 600, 720];

const HTML = `
<div class="panel">
    <p id="message" role="status"></p>
    <div class="steps">
        <label class="step" id="upload"><span>Upload</span><input id="file" type="file" accept="image/*" aria-label="Upload a photo"></label>
        <select id="dpi" aria-label="Resolution">${RESOLUTIONS.map(dpi => `<option value="${dpi}"${dpi === 300 ? ' selected' : ''}>${dpi} dpi</option>`).join('')}</select>
        <button class="step" id="compare" type="button" aria-label="Show the original photo" aria-pressed="false"><span>Before</span><span>After</span></button>
        <button class="step icon" id="export" type="button" aria-label="Save the picture" title="Save the picture"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v8M4.5 6.5L8 10l3.5-3.5M2.5 13.5h11" /></svg></button>
    </div>
</div>
<div class="drop" id="drop" hidden>Drop a photo</div>`;

export interface PanelState {
    message: string;
    isProblem?: boolean;
    /** What to do next, which gets the bright button. */
    next?: 'upload' | 'export';
    /** The plate is finished, so it can be compared with the original. */
    canCompare: boolean;
    /** The original photo is showing. */
    isBefore: boolean;
    canExport: boolean;
}

/** The controls, in the order they're used. */
export function makePanel(on: {upload(file: File): void; compare(): void; export(): void; dpi(): void}) {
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
    $('compare').addEventListener('click', on.compare);
    $('export').addEventListener('click', on.export);
    $('dpi').addEventListener('change', on.dpi);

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
        /** How much of the window's height the controls take, in CSS pixels. */
        height: () => root.querySelector('.panel')!.getBoundingClientRect().height + 16,
        show({message, isProblem = false, next, canCompare, isBefore, canExport}: PanelState) {
            // Screen readers read every change, so only touch the text when it differs.
            if ($('message').textContent !== message) $('message').textContent = message;
            $('message').className = isProblem ? 'problem' : '';
            $<HTMLButtonElement>('compare').disabled = !canCompare;
            $('compare').setAttribute('aria-pressed', String(isBefore));
            $<HTMLButtonElement>('export').disabled = !canExport;
            for (const step of ['upload', 'export']) $(step).classList.toggle('next', step === next);
        },
        destroy() {
            gone.abort();
            host.remove();
        },
    };
}
