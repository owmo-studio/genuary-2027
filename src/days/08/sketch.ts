import {defineSketch} from '../../lib/sketch';
import {connect} from './controls';
import {Machine} from './machine';
import {makeRenderer} from './render';
import {layout, type View} from './view';

export default defineSketch({
    config: {
        seed: 'RM-04',
        devicePixelRatio: Math.min(devicePixelRatio || 1, 2),
        css: `
            body { background: radial-gradient(ellipse at 44% 25%, #3c473f, #202922 70%, #151b18); }
            canvas { background: transparent; user-select: none; -webkit-touch-callout: none; }
            astro-dev-toolbar { display: none !important; }
        `,
    },
    setup({engine, canvas, random}) {
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', 'RM–04. A ruling machine draws four sets of parallel lines on a rotating sheet of paper.');
        const machine = new Machine();
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) machine.drive.speed = 0;
        let view: View;
        let draw: ReturnType<typeof makeRenderer>;
        let visible = true;
        let dirty = true;
        const controls = connect(engine.inputsHandler, canvas, machine, () => view, () => { dirty = true; });
        const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
        observer.observe(canvas);

        engine.entityManager.register({
            resize(resolution) {
                view = layout(resolution);
                draw = makeRenderer(canvas, random, view);
                dirty = true;
            },
            fixedUpdate({deltaTime}) {
                if (!machine.drive.speed || !visible) return;
                if (machine.phase !== 'exhibit') dirty = true;
                machine.advance(deltaTime / 1000);
            },
            execute() {
                if (!dirty) return;
                draw(machine, controls.hands);
                dirty = false;
            },
            destroy() {
                observer.disconnect();
                controls.destroy();
            },
        });
    },
});
