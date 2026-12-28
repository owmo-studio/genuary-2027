import css from './panel.css?inline';

/** Pictures bigger than this many dots per inch only help in print. */
const RESOLUTIONS = [{dpi: 150, name: 'Small, 150 dpi'}, {dpi: 300, name: 'Medium, 300 dpi'}, {dpi: 720, name: 'Large, 720 dpi'}];

const HTML = `
<div class="panel">
    <div class="status">
        <p id="message" role="status"></p>
        <label id="size-field"><span>Size</span><select id="size">${RESOLUTIONS.map(({dpi, name}) => `<option value="${dpi}">${name}</option>`).join('')}</select></label>
    </div>
    <div class="steps">
        <label class="step" id="expose"><span>Expose</span><input id="file" type="file" accept="image/*" aria-label="Expose: choose a photo"></label>
        <button class="step" id="light" type="button"><span>Light</span><i></i></button>
        <button class="step" id="develop" type="button"><span>Develop</span></button>
    </div>
</div>
<div class="drop" id="drop" hidden>Drop a photo to expose it</div>`;

export interface PanelState {
    message: string;
    isProblem?: boolean;
    /** What to do next, which gets the bright button. */
    next?: 'expose' | 'light' | 'develop';
    canLight: boolean;
    canDevelop: boolean;
    /** From 0 to 1 while the plate is being lit. */
    lighting?: number;
}

/** The three steps, in the order a plate goes through them. */
export function makePanel(on: {expose(file: File): void; light(): void; stop(): void; develop(): void; resize(): void}) {
    const host = document.createElement('div');
    // The engine gives every element a black background and full height.
    host.style.cssText = 'position:fixed;inset:0;height:auto;background:none;overflow:visible;pointer-events:none';
    const root = host.attachShadow({mode: 'open'});
    root.innerHTML = `<style>${css}</style>${HTML}`;
    document.body.append(host);
    const $ = <T extends HTMLElement = HTMLElement>(id: string) => root.getElementById(id) as T;
    const gone = new AbortController();
    const {signal} = gone;
    let isLighting = false;

    const file = $<HTMLInputElement>('file');
    file.addEventListener('change', () => {
        if (file.files?.[0]) on.expose(file.files[0]);
        // Choosing the same photo again should still count.
        file.value = '';
    });
    $('light').addEventListener('click', () => (isLighting ? on.stop() : on.light()));
    $('develop').addEventListener('click', on.develop);
    $('size').addEventListener('change', on.resize);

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
        if (dropped) on.expose(dropped);
    }, {signal});

    return {
        dpi: () => Number($<HTMLSelectElement>('size').value),
        /** How much of the window's height the controls take, in CSS pixels. */
        height: () => root.querySelector('.panel')!.getBoundingClientRect().height + 16,
        show({message, isProblem = false, next, canLight, canDevelop, lighting}: PanelState) {
            isLighting = lighting !== undefined;
            // Screen readers read every change, so only touch the text when it differs.
            if ($('message').textContent !== message) $('message').textContent = message;
            $('message').className = isProblem ? 'problem' : '';
            $('light').querySelector('span')!.textContent = isLighting ? 'Stop' : 'Light';
            $('light').querySelector('i')!.style.width = `${(lighting ?? 0) * 100}%`;
            $<HTMLButtonElement>('light').disabled = !canLight && !isLighting;
            $<HTMLButtonElement>('develop').disabled = !canDevelop;
            $<HTMLSelectElement>('size').disabled = isLighting;
            for (const step of ['expose', 'light', 'develop']) $(step).classList.toggle('next', step === next);
        },
        destroy() {
            gone.abort();
            host.remove();
        },
    };
}
