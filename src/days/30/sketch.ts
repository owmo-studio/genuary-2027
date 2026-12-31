import {defineSketch} from '../../lib/sketch';
import {makeLineage} from './lineage';
import {makeControls} from './controls';
import {makePoster} from './poster';

export default defineSketch({
    config: {
        devicePixelRatio: Math.min(devicePixelRatio || 1, 2),
        // The host page has its own dev toolbar. The iframe's would cover Make a copy.
        css: `
            * { background-color: transparent }
            body { background: #111214 }
            astro-dev-toolbar { display: none !important }
        `,
    },
    setup({engine, canvas, random}) {
        const gl = canvas.getContext('webgl2', {antialias: false, depth: false, powerPreference: 'low-power'});
        if (!gl) throw Error('This sketch needs WebGL 2.');
        let poster = makePoster(gl, random);
        const series = makeLineage(random.fork('series'), poster.count);
        let current = 0;
        let comparing = false;
        let dirty = true;
        const panel = makeControls(go, poster.method);

        function go(index: number, mode?: 'compare' | 'scrub') {
            current = Math.max(0, index);
            comparing = mode === 'compare' && current !== 0;
            series.at(current);
            panel.show(current, series.latest, comparing);
            dirty = true;
            if (!mode) {
                const host = frameElement ?? window;
                host.dispatchEvent(new CustomEvent('editionchange', {detail: current}));
            }
        }
        // Restoring a link rebuilds every intermediate edition. Bound that
        // one allocation from untrusted input, not the interactive series.
        const requested = Number(new URLSearchParams(location.search).get('copy'));
        go(Number.isSafeInteger(requested) && requested > 0 && requested <= 10_000 ? requested : 0);
        canvas.style.background = 'radial-gradient(ellipse at 50% 40%, #292a2b, #111214 80%)';
        canvas.style.touchAction = 'pan-y';
        canvas.setAttribute('aria-label', 'Replica. Hold to compare with the original, swipe to change editions.');

        const keys = new AbortController();
        const {signal} = keys;
        addEventListener('keydown', e => {
            if (e.altKey || e.metaKey || e.ctrlKey || e.composedPath()[0] instanceof HTMLInputElement) return;
            const step = e.shiftKey ? 10 : 1;
            if (e.key === 'ArrowLeft') go(current - step);
            else if (e.key === 'ArrowRight') go(current + step);
            else if (e.key === 'Home') go(0);
            else if (e.key === 'End') go(series.latest);
            else return;
            e.preventDefault();
        }, {signal});

        // A press shows the original in exactly the same place, without moving the history cursor.
        let start: number | undefined;
        const cancel = () => {
            start = undefined;
            if (comparing) go(current);
        };
        canvas.addEventListener('pointerdown', e => {
            if (e.button !== 0 || !e.isPrimary) return;
            canvas.setPointerCapture(e.pointerId);
            start = e.clientX;
            if (current) go(current, 'compare');
        }, {signal});
        canvas.addEventListener('pointerup', e => {
            if (start === undefined || !e.isPrimary) return;
            const dx = e.clientX - start;
            start = undefined;
            go(Math.abs(dx) > 42 ? current - Math.sign(dx) : current);
        }, {signal});
        canvas.addEventListener('lostpointercapture', cancel, {signal});
        addEventListener('blur', cancel, {signal});

        canvas.addEventListener('webglcontextlost', e => e.preventDefault(), {signal});
        canvas.addEventListener('webglcontextrestored', () => {
            poster = makePoster(gl, random);
            dirty = true;
        }, {signal});

        engine.entityManager.register({
            resize() { dirty = true; },
            execute({resolution: {width, height, devicePixelRatio: dpr}}) {
                if (!dirty) return;
                dirty = false;
                const edition = series.at(comparing ? 0 : current);
                const gap = Math.min(26, height / dpr * .04) * dpr;
                const full = self === window.top || frameElement?.matches('.artwork-full .stage');
                const top = full && innerWidth < 700 && innerHeight > 400 ? 64 * dpr : gap;
                const free = height - panel.height() * dpr - top - gap;
                const side = Math.floor(Math.min(width - 2 * gap, free));
                if (side <= 0) return;
                const x = Math.round((width - side) / 2);
                const y = Math.round(top + (free - side) / 2);
                panel.fit(side / dpr, (free - side) / (2 * dpr));
                poster.draw(edition, x, height - y - side, side);
            },
            destroy() {
                poster.destroy();
                keys.abort();
                panel.destroy();
            },
        });
    },
});
