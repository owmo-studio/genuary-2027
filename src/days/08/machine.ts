import {clamp, duration, motor, nib, rail, rotate, score, type Phase, type Point} from './score.ts';
import {Drive, endOfScale, maxSpeed} from './drive.ts';

export const inks = [
    {name: 'Graphite', colour: '#252a2c', width: 3.5},
    {name: 'Ultramarine', colour: '#1548bd', width: 5.4},
    {name: 'Yellow', colour: '#f5b512', width: 6.6},
    {name: 'Vermilion', colour: '#e63b1b', width: 5.4},
];

export type Adjustment = 'speed' | 'xTrim' | 'yTrim' | 'leftStop' | 'rightStop' | 'pen';
export type Part = Adjustment | 'left' | 'right' | 'bridge' | 'platter' | number;
export type Stroke = {ink: number; pressure: number; points: Point[]};
const inRail = (y: number) => clamp(y, -385, 376);

export class Machine {
    // The numerical 'parts' are sockets, not colours. Changing their order
    // changes the next pickup, not the ink already in the pen.
    readonly rack = [0, 1, 2, 3];
    readonly held = new Set<Part>();
    readonly strokes: Stroke[] = [];
    readonly drive = new Drive(score[0].from);
    pressure = 1;
    private lifting = false;
    ink = 0;
    index = 0;
    phase: Phase = 'draw';
    private seconds = 0;
    private stroke?: Stroke;
    private command = motor(0, 'draw', 0);
    left = this.command.y - nib;
    right = this.left;
    angle = this.command.angle;

    constructor() {
        // Walk in during the last pass. There is no separate illustration of
        // the starting state: the machine makes all those marks itself.
        const opening = score.findIndex(line => line.socket === 3) + 16;
        while (this.index < opening) this.advance(duration(this.index, this.phase));
        this.advance(score[opening].seconds * .48);
    }

    get tilt() { return Math.atan2(this.right - this.left, 2 * rail); }
    get x() { return this.drive.position * Math.cos(this.tilt); }
    get y() { return (this.left + this.right) / 2 + this.drive.position * Math.sin(this.tilt); }
    get page() { return this.command.page; }
    get fresh() { return this.phase === 'load' && this.seconds >= duration(this.index, this.phase) / 2; }
    get down() { return this.phase === 'draw' && !this.lifting && this.pressure > 0; }
    get lift() { return this.down ? 0 : -14 + Math.min(0, this.pressure) * 14; }
    get barrel() { return (this.pressure - 1) * 10; }

    private tip() {
        // Ink belongs to the paper, not the machine. Turning the sheet under
        // a stationary nib is just as capable of making a mark as the motor.
        const [dx, dy] = rotate(0, nib, this.tilt);
        return rotate(this.x + dx, this.y + dy, -this.angle);
    }

    private trace(start: Point) {
        if (!this.down) return;
        const end = this.tip();
        const dx = end[0] - start[0], dy = end[1] - start[1];
        if (Math.hypot(dx, dy) < 1e-7) return;
        // A barely touching nib misses the low spots in the stock. The
        // surface is in sheet coordinates too, so the same gaps recur.
        if (this.pressure < .45) {
            const [x, y] = end;
            const gap = .19 + .13 * Math.sin(x * .18 + y * .09) + .1 * Math.cos(y * .15 - x * .27);
            if (this.pressure < gap) {
                this.stroke = undefined;
                return;
            }
        }
        if (!this.stroke || this.stroke.pressure !== this.pressure) {
            this.stroke = {ink: this.ink, pressure: this.pressure, points: [start]};
            this.strokes.push(this.stroke);
        }
        // Keep a straight ruling as two points, regardless of screen refresh rate.
        const points = this.stroke.points;
        const previous = points.at(-2);
        if (previous) {
            const u = start[0] - previous[0], v = start[1] - previous[1];
            if (dx * u + dy * v > 0 && Math.abs(dx * v - dy * u) < 1e-6) points.pop();
        }
        points.push(end);
    }

    hold(part: Part) {
        this.held.add(part);
        if (part === 'pen') {
            this.lifting = true;
            this.stroke = undefined;
        }
    }

    release(part: Part) {
        this.held.delete(part);
        if (part === 'pen') this.lifting = false;
    }

    adjust(part: Adjustment, value: number) {
        const d = this.drive;
        if (part === 'pen') {
            this.lifting = false;
            this.pressure = clamp(value, -.5, 2.4);
            if (!this.down) this.stroke = undefined;
        } else if (part === 'speed') {
            d.speed = clamp(value, 0, maxSpeed);
        } else if (part === 'xTrim' || part === 'yTrim') {
            d[part] = clamp(value, -1, 1);
        } else {
            const start = this.tip();
            // Both clamps can pass the zero engraving, but not one another.
            if (part === 'leftStop') d.leftStop = clamp(value, -endOfScale, d.rightStop - 20);
            else d.rightStop = clamp(value, d.leftStop + 20, endOfScale);
            this.trace(start);
        }
    }

    dip(socket: number) {
        this.ink = this.rack[socket];
        this.stroke = undefined;
    }

    swap(a: number, b: number) {
        [this.rack[a], this.rack[b]] = [this.rack[b], this.rack[a]];
    }

    shift(part: Part, dy: number) {
        const start = this.tip();
        if (part === 'left' || part === 'bridge') this.left = inRail(this.left + dy);
        if (part === 'right' || part === 'bridge') this.right = inRail(this.right + dy);
        this.trace(start);
    }

    turn(angle: number) {
        // A quick turn between pointer samples still draws an arc, not a chord.
        const steps = Math.ceil(Math.abs(angle) * 36);
        for (let i = 0; i < steps; i++) {
            const start = this.tip();
            this.angle += angle / steps;
            this.trace(start);
        }
    }

    advance(seconds: number) {
        const speed = this.drive.speed;
        if (!speed) return;
        seconds *= speed;
        while (seconds > 1e-12) {
            const span = duration(this.index, this.phase);
            const dt = Math.min(span - this.seconds, seconds, speed / 120);
            seconds -= dt;
            this.seconds += dt;

            const start = this.tip();
            const next = motor(this.index, this.phase, this.seconds);
            // Apply travel, never targets. A held wheel misses teeth. Releasing
            // it couples it to the next tooth, not the one it should have met.
            const travel = this.drive.step(next.x - this.command.x, next.y - this.command.y, dt / speed, this.down ? this.pressure : 0);
            if (!this.held.has('bridge')) {
                if (!this.held.has('left')) this.left = inRail(this.left + travel);
                if (!this.held.has('right')) this.right = inRail(this.right + travel);
            }
            if (!this.held.has('platter')) this.angle += next.angle - this.command.angle;
            this.command = next;
            this.trace(start);
            if (this.seconds < span - 1e-9) continue;

            this.seconds = 0;
            if (this.phase === 'draw') {
                this.stroke = undefined;
                this.phase = 'feed';
            } else if (this.phase === 'feed' && this.index === score.length - 1) {
                this.phase = 'exhibit';
            } else if (this.phase === 'exhibit') {
                this.phase = 'load';
            } else {
                if (this.phase === 'load') this.strokes.length = 0;
                const old = score[this.index].socket;
                this.index = (this.index + 1) % score.length;
                const socket = score[this.index].socket;
                if (socket !== old) this.dip(socket);
                this.phase = 'draw';
            }
        }
    }
}
