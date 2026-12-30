import css from './controls.css?inline';

const icon = (path: string) => `<svg viewBox="0 0 18 18" aria-hidden="true"><path d="${path}"/></svg>`;

export function makeControls(go: (index: number, mode?: 'scrub') => void, method: string) {
    const host = document.createElement('div');
    // Override the engine's universal page reset on the host, outside the shadow root.
    host.style.cssText = 'height:auto;background:none;overflow:visible;margin-inline:auto';
    const root = host.attachShadow({mode: 'open'});
    root.innerHTML = `<style>${css}</style>
    <nav aria-label="Editions">
        <div class="history">
            <button class="arrow" id="prev" aria-label="Previous edition">${icon('M11 3 5 9l6 6')}</button>
            <label><output for="scrub">Original</output>
                <input type="range" id="scrub" aria-label="Edition history" min="0" max="1" value="0" disabled>
            </label>
            <button class="arrow" id="next" aria-label="Next edition">${icon('M7 3l6 6-6 6')}</button>
        </div>
        <button id="make">${icon('M6 6h10v10H6z M12 3V2H2v10h1')}<span>Make a copy</span></button>
        <button id="skip"><span>Skip 10</span>${icon('M3 4l5 5-5 5M10 4l5 5-5 5')}</button>
    </nav>`;
    document.body.append(host);
    const prev = root.querySelector<HTMLButtonElement>('#prev')!;
    const next = root.querySelector<HTMLButtonElement>('#next')!;
    const scrub = root.querySelector('input')!;
    const counter = root.querySelector('output')!;
    counter.title = scrub.title = `Copy process: ${method}`;
    scrub.setAttribute('aria-description', counter.title);
    const make = root.querySelector<HTMLButtonElement>('#make')!;
    const skip = root.querySelector<HTMLButtonElement>('#skip')!;
    skip.title = 'Skip 10';
    let current = 0, latest = 0;
    prev.addEventListener('click', () => go(current - 1));
    next.addEventListener('click', () => go(current + 1));
    // Draw every edition while dragging, but only change the URL on release.
    scrub.addEventListener('input', () => go(scrub.valueAsNumber, 'scrub'));
    scrub.addEventListener('change', () => go(scrub.valueAsNumber));
    make.addEventListener('click', () => go(current < latest ? latest : latest + 1));
    skip.addEventListener('click', () => go(current + 10));

    return {
        // offsetTop excludes the translation that keeps the bar next to the print.
        height: () => innerHeight - host.offsetTop,
        fit(side: number, lift: number) {
            host.style.width = side + 'px';
            host.style.transform = `translateY(-${lift}px)`;
        },
        show(index: number, last: number, comparing: boolean) {
            current = index;
            latest = last;
            prev.disabled = index === 0;
            next.disabled = index === last;
            const text = index === 0 || comparing ? 'Original' : `Copy ${index} / ${last}`;
            counter.textContent = text;
            scrub.disabled = last === 0;
            scrub.max = String(last || 1);
            scrub.value = String(comparing ? 0 : index);
            scrub.setAttribute('aria-valuetext', text);
            make.title = index === last ? 'Make a copy' : 'Latest copy';
            make.querySelector('span')!.textContent = make.title;
        },
        destroy: () => host.remove(),
    };
}
