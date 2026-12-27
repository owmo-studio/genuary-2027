import {defineSketch} from '../../lib/sketch';
import {makePanel} from './panel';
import {makePreview} from './preview';

const PANEL = 348;
/** The distance between a person's eyes, in inches. */
const EYES = 2.5;
const RADIANS = Math.PI / 180;

export default defineSketch({
    // The preview is one shader over the whole canvas, so very dense displays don't need every pixel.
    config: {devicePixelRatio: Math.min(devicePixelRatio || 1, 2)},
    setup({engine, canvas}) {
        const preview = makePreview(canvas);
        let version = 0;
        const panel = makePanel((views, setup) => {
            preview.load(views.map(({image}) => image), setup);
            version++;
        });

        const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const inputs = engine.inputsHandler;
        /** Where the print has been turned by hand, and where it is once the sway is added. */
        const turn = {yaw: 0, pitch: 0};
        const view = {yaw: 0, pitch: 0};
        /** Seconds since the print was last held, and how much of the idle sway has come back. */
        let idle = 9;
        let sway = still ? 0 : 1;
        let time = 0;
        let zoom = 0;
        let cover = 1;
        /** How far the print has settled square-on, and how much of the first and last views' overlay shows, while a slider moves. */
        let steady = 0;
        let overlay = 0;
        let drawn = '';
        canvas.style.cursor = 'grab';

        engine.entityManager.register({
            update({deltaTime, resolution: {devicePixelRatio: dpr}}) {
                const seconds = Math.min(0.05, deltaTime / 1000);
                const ease = 1 - Math.exp(-seconds * 6);
                const pointer = inputs.pointer;
                const setup = panel.setup();
                const isHeld = !!pointer?.isDown;
                canvas.style.cursor = isHeld ? 'grabbing' : 'grab';
                const across = Math.sin(time * 0.9) * setup.angle * 0.36 * RADIANS;
                const along = Math.sin(time * 0.53) * 4 * RADIANS;
                const [yaw, pitch] = setup.lenses === 'vertical' ? [across, along] : [along, across];
                // Past its viewing angle, a lens shows its neighbour's strips and the picture jumps. Stop just short of that.
                const edge = Math.atan(0.8 * Math.tan((setup.angle * RADIANS) / 2));
                const [mostYaw, mostPitch] = setup.lenses === 'vertical' ? [edge, 0.75] : [0.75, edge];
                const within = (value: number, most: number) => Math.max(-most, Math.min(most, value));
                if (isHeld) {
                    // Pick up from wherever the sway had taken it.
                    turn.yaw += yaw * sway;
                    turn.pitch += pitch * sway;
                    sway = 0;
                    idle = 0;
                    const speed = 0.0032 / dpr / (1 + zoom * 2);
                    turn.yaw = within(turn.yaw + pointer.deltaX * speed, mostYaw);
                    turn.pitch = within(turn.pitch + pointer.deltaY * speed, mostPitch);
                } else if (!still) {
                    idle += seconds;
                    if (idle > 2.5) {
                        sway += (1 - sway) * ease * 0.25;
                        turn.yaw -= turn.yaw * ease * 0.25;
                        turn.pitch -= turn.pitch * ease * 0.25;
                        time += seconds * sway;
                    }
                }
                const look = panel.look();
                const quick = still ? 1 : ease;
                const slider = panel.explaining(isHeld);
                steady += ((slider ? 1 : 0) - steady) * quick;
                overlay += ((slider === 'shift' ? 1 : 0) - overlay) * quick;
                if (Math.abs(steady - Math.round(steady)) < 0.002) steady = Math.round(steady);
                if (Math.abs(overlay - Math.round(overlay)) < 0.002) overlay = Math.round(overlay);
                zoom += ((look === 'close' ? 1 : 0) - zoom) * quick;
                cover += ((look === 'print' ? 0 : 1) - cover) * quick;
                if (Math.abs(cover - Math.round(cover)) < 0.002) cover = Math.round(cover);
                if (Math.abs(zoom - Math.round(zoom)) < 0.002) zoom = Math.round(zoom);
                view.yaw = within(turn.yaw + yaw * sway, mostYaw) * (1 - steady);
                view.pitch = within(turn.pitch + pitch * sway, mostPitch) * (1 - steady);
            },
            execute({resolution: {width, height, devicePixelRatio: dpr}}) {
                const setup = panel.setup();
                // The panel takes the left side, or the bottom on a phone held upright.
                const css = [width / dpr, height / dpr];
                const isPhone = css[0] < 768;
                const isWide = !isPhone || css[0] > css[1];
                const left = isWide ? (isPhone ? css[0] * 0.46 : PANEL) : 0;
                const free = {w: css[0] - left, h: isWide ? css[1] : css[1] * 0.46};
                const buttons = isPhone ? 50 : 70;
                const fit = Math.min((free.w * 0.84) / setup.width, ((free.h - buttons) * 0.84) / setup.height);
                const closest = Math.max(fit * 1.5, 15 * setup.lpi);
                const scale = fit * (closest / fit) ** zoom;

                const key = JSON.stringify([version, setup, width, height, scale.toFixed(3), cover, overlay, view.yaw.toFixed(5), view.pitch.toFixed(5)]);
                if (key === drawn) return;
                drawn = key;
                preview.draw(setup, {
                    size: [width, height],
                    centre: [(left + free.w / 2) * dpr, ((free.h - buttons * 0.8) / 2) * dpr],
                    scale: scale * dpr,
                    yaw: view.yaw,
                    pitch: view.pitch,
                    reveal: cover,
                    overlay,
                });
                const isVertical = setup.lenses === 'vertical';
                const {distance} = setup;
                panel.drawSection({
                    across: (isVertical ? -Math.sin(view.yaw) * Math.cos(view.pitch) : -Math.sin(view.pitch)) * distance,
                    away: Math.cos(view.yaw) * Math.cos(view.pitch) * distance,
                    apart: isVertical ? EYES : 0,
                });
            },
            destroy() {
                preview.destroy();
                panel.destroy();
            },
        });
    },
});
