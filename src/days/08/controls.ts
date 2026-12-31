import type {InputsHandler, PointerState} from '@owmo/engine';
import {inks, type Machine, type Part} from './machine';
import {endOfScale, maxSpeed, postTravel, sweep} from './drive';
import {clamp, rotate} from './score';
import type {View} from './view';

type Grip = {part: Part; x: number; y: number; initial: number; moved: boolean};
export type Hands = {focus?: Part; pot?: {socket: number; x: number; y: number}};
const isFeed = (part: Part) => part === 'left' || part === 'right' || part === 'bridge';
const isStop = (part: Part) => part === 'leftStop' || part === 'rightStop';
const isPost = (part: Part) => part === 'xTrim' || part === 'yTrim';
const detent = (value: number, mark: number) => Math.abs(value - mark) < .065 ? mark : value;

export function connect(inputs: InputsHandler, canvas: HTMLCanvasElement, machine: Machine, view: () => View, redraw: () => void) {
    const hands: Hands = {};
    const grips = new Map<number, Grip>();
    const drive = machine.drive;
    let lastSpeed = 1;

    // Two hands can do different things, but not drive the same bearing twice.
    function available(part: Part) {
        const held = machine.held;
        if (held.has(part)) return false;
        if (part === 'bridge') return !held.has('left') && !held.has('right');
        if (isFeed(part)) return !held.has('bridge');
        if (typeof part === 'number') return !hands.pot;
        return true;
    }

    function point({x, y}: PointerState) {
        const {scale, cx, cy} = view();
        return {x: (x - cx) / scale, y: (y - cy) / scale};
    }

    function value(part: Part) {
        if (part === 'pen') return machine.pressure;
        if (part === 'speed' || isPost(part) || isStop(part)) return drive[part];
        return 0;
    }

    function press(pointer: PointerState) {
        const {x, y} = point(pointer);
        const part = view().partAt(x, y, machine);
        if (part === undefined || !available(part)) return;
        grips.set(pointer.id, {part, x, y, initial: value(part), moved: false});
        if (typeof part === 'number') hands.pot = {socket: part, x, y};
        machine.hold(part);
        canvas.style.cursor = 'grabbing';
        redraw();
    }

    function speed(rate: number) {
        if (drive.speed) lastSpeed = drive.speed;
        machine.adjust('speed', detent(detent(detent(rate, 0), 1), maxSpeed));
    }

    // Turn the graduated rim, or slide a finger up/down from the hub.
    function knobAt(x: number, y: number) {
        const {dial, gear} = view();
        const dx = x - dial[0], dy = y - dial[1];
        const angle = clamp(Math.atan2(dx, -dy), -sweep, sweep);
        return {radius: Math.hypot(dx, dy) / gear, speed: (1 + angle / sweep) * maxSpeed / 2};
    }

    function move(pointer: PointerState) {
        const grip = grips.get(pointer.id);
        if (!grip) return;
        const {x, y} = point(pointer);
        const {part, initial} = grip;
        const dx = x - grip.x, dy = y - grip.y;
        const layout = view();
        if (part === 'platter') {
            if (Math.hypot(x, y) > 24 && Math.hypot(grip.x, grip.y) > 24) {
                machine.turn(Math.atan2(grip.x * y - grip.y * x, grip.x * x + grip.y * y));
            }
        } else if (isFeed(part)) {
            machine.shift(part, dy);
        } else {
            // These adjustments are absolute, relative to the initial grip.
            // A little dead travel keeps a tap distinct from a drag.
            const distance = part === 'pen' ? Math.abs(dy) : Math.hypot(dx, dy);
            if (!grip.moved && distance * layout.scale < 4) return;
            grip.moved = true;
            if (typeof part === 'number') {
                hands.pot = {socket: part, x, y};
            } else if (part === 'speed') {
                if (knobAt(grip.x, grip.y).radius < 23) {
                    speed(initial + (dx - dy) / (56 * layout.gear));
                } else {
                    const knob = knobAt(x, y);
                    if (knob.radius > 9) speed(knob.speed);
                }
            } else if (isPost(part)) {
                const t = layout.beltAxis(dx, dy) / postTravel;
                machine.adjust(part, detent(initial + (part === 'xTrim' ? -t : t), 0));
            } else if (isStop(part)) {
                machine.adjust(part, initial + rotate(dx, dy, -machine.tilt)[0]);
            } else if (part === 'pen') {
                machine.adjust('pen', detent(initial + dy / 60, 1));
            }
            redraw();
            return;
        }
        grip.x = x;
        grip.y = y;
        redraw();
    }

    function release(pointer: PointerState, cancelled: boolean) {
        const grip = grips.get(pointer.id);
        if (!grip) return;
        if (!cancelled) move(pointer);
        const {part, moved} = grip;
        if (!cancelled && part === 'speed' && !moved) {
            const knob = knobAt(grip.x, grip.y);
            speed(knob.radius < 23 ? (drive.speed ? 0 : lastSpeed) : knob.speed);
        }
        if (typeof part === 'number') {
            const target = view().socketAt(hands.pot!.x, hands.pot!.y);
            if (!cancelled && !moved) machine.dip(part);
            else if (!cancelled && target !== -1) machine.swap(part, target);
            hands.pot = undefined;
        }
        grips.delete(pointer.id);
        machine.release(part);
        describe();
        if (!grips.size) canvas.style.cursor = '';
        redraw();
    }

    inputs.bind({input: 'pointerdown', command: {execute: press}});
    inputs.bind({input: 'pointermove', command: {execute: move}});
    for (const input of ['pointerup', 'pointercancel'] as const) {
        inputs.bind({input, command: {execute: pointer => release(pointer, input === 'pointercancel')}});
    }

    // Name the parts, not the possibilities. Focus is drawn on the machine itself.
    const panel = document.createElement('div');
    panel.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;clip-path:inset(50%);';
    const names = {
        speed: 'Motor speed', xTrim: 'X pulley', yTrim: 'Y pulley',
        left: 'Left feed', right: 'Right feed', bridge: 'Bridge',
        leftStop: 'Left buffer', rightStop: 'Right buffer', platter: 'Turntable', pen: 'Pen pressure',
    };
    const parts: Part[] = [...Object.keys(names) as (keyof typeof names)[], 0, 1, 2, 3];
    let key: Part | undefined;
    function up() {
        if (key === undefined) return;
        machine.release(key);
        key = undefined;
        redraw();
    }
    const buttons = parts.map(part => {
        const button = document.createElement('button');
        button.type = 'button';
        button.addEventListener('focus', () => { hands.focus = part; redraw(); });
        button.addEventListener('blur', () => { hands.focus = undefined; up(); redraw(); });
        button.addEventListener('click', () => {
            if (part === 'speed') speed(drive.speed ? 0 : lastSpeed);
            if (typeof part === 'number') machine.dip(part);
            if (isStop(part)) machine.adjust(part, part === 'leftStop' ? -endOfScale : endOfScale);
            if (isPost(part)) machine.adjust(part, 0);
            describe();
            redraw();
        });
        button.addEventListener('keydown', e => {
            if (e.metaKey || e.altKey || e.ctrlKey) return;
            if (e.key === 'Enter' || e.key === ' ') {
                if (part === 'speed' || isStop(part) || isPost(part) || typeof part === 'number') return;
                e.preventDefault();
                if (!e.repeat && available(part)) {
                    key = part;
                    machine.hold(part);
                }
            } else if (e.key.startsWith('Arrow')) {
                const dir = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
                if (part === 'platter') machine.turn(dir * Math.PI / 90);
                else if (isFeed(part)) machine.shift(part, dir * 9);
                else if (typeof part === 'number') machine.swap(part, (part + dir + 4) % 4);
                else if (part === 'speed') speed(drive.speed + (e.key === 'ArrowUp' || e.key === 'ArrowRight' ? .1 : -.1));
                else if (isPost(part)) machine.adjust(part, value(part) + dir * (part === 'xTrim' ? -.1 : .1));
                else if (isStop(part)) machine.adjust(part, value(part) + dir * 12);
                else if (part === 'pen') machine.adjust(part, machine.pressure + dir * .1);
                describe();
                e.preventDefault();
            }
            redraw();
        });
        button.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') up(); });
        panel.append(button);
        return button;
    });
    document.body.append(panel);
    window.addEventListener('blur', up);
    function describe() {
        parts.forEach((part, i) => {
            let text = typeof part === 'number' ? `Socket ${part + 1}, ${inks[machine.rack[part]].name}` : names[part];
            if (part === 'speed' || isStop(part) || isPost(part) || part === 'pen') text += ', ' + Number(value(part).toFixed(2));
            if (buttons[i].textContent !== text) buttons[i].textContent = text;
        });
    }
    describe();
    return {
        hands,
        destroy() {
            window.removeEventListener('blur', up);
            panel.remove();
        },
    };
}
