import type {Resolution} from '@owmo/engine';
import type {Machine, Part} from './machine';
import {clamp, mix, rail, rotate, type Point} from './score';
import {postX, postY} from './drive';

// On a tall table the instruments move off the corners onto two wider panels.
// The paper and the mechanics, including their coordinate system, stay put.
export function layout({width, height, devicePixelRatio}: Resolution, full = window === window.top || frameElement?.matches('.artwork-full .stage')) {
    const tall = height > width * 1.03;
    const w = 1200, h = tall ? 1310 : 900;
    const room = 64 * devicePixelRatio;
    const side = (width - height * w / h) / 2;
    const top = full && side < 112 * devicePixelRatio && height > room * 4
        ? Math.max(0, room - Math.max(0, height - width * h / w) / 2) : 0;
    const scale = Math.min(width / (w + 52), (height - top) / (h + 60));
    const cx = width / 2, cy = (height + top) / 2 - 4 * scale;
    const sockets: Point[] = tall
        ? [[143, 542], [253, 542], [363, 542], [473, 542]]
        : [[336, 329], [400, 329], [336, 393], [400, 393]];
    const cap = tall ? 1.68 : 1;
    // The drive nestles against the platter. On the taller case the same
    // assembly lies flat across the lower instrument panel.
    const belt: Point = tall ? [-318, 542] : [-330, 330];
    const dial: Point = tall ? [-8, 542] : [-387, 387];
    const mounting = tall ? 0 : Math.PI / 4;
    const gear = tall ? 1.65 : 1;
    const beltAxis = (x: number, y: number) => rotate(x, y, -mounting)[0] / gear;
    const counter: Point = tall ? [361, -538] : [344, -376];
    const radius = clamp(21 * devicePixelRatio / scale, 36, 78);

    function socketAt(x: number, y: number) {
        const distances = sockets.map(([u, v]) => Math.hypot(x - u, y - v));
        const nearest = Math.min(...distances);
        return nearest < clamp(radius, 34 * cap, 46 * cap) ? distances.indexOf(nearest) : -1;
    }

    function partAt(x: number, y: number, m: Machine): Part | undefined {
        const near = (u: number, v: number, dx: number, dy: number) => Math.abs(x - u) < Math.max(dx, radius) && Math.abs(y - v) < Math.max(dy, radius);
        const [across, along] = rotate(x, y - (m.left + m.right) / 2, -m.tilt);
        const slide = across - m.drive.position;
        if (Math.abs(slide) < 26 && along >= m.lift + m.barrel - 55 && along < 0) return 'pen';
        if (Math.abs(slide) < 38 && Math.abs(along) < 55) return 'pen';
        if (Math.abs(along) < Math.max(27, radius * .55)) {
            if (Math.abs(across - m.drive.leftStop + 68) < 33) return 'leftStop';
            if (Math.abs(across - m.drive.rightStop - 68) < 33) return 'rightStop';
        }
        if (near(-rail, m.left, 46, 54)) return 'left';
        if (near(rail, m.right, 46, 54)) return 'right';
        if (Math.abs(slide) < Math.max(40, radius) && Math.abs(along) < Math.max(62, radius)) return 'pen';
        const bridge = mix(m.left, m.right, (x + rail) / (2 * rail));
        if (Math.abs(x) < rail && Math.abs(y - bridge) < Math.max(24, radius * .65)) return 'bridge';
        const [u, v] = rotate(x - belt[0], y - belt[1], -mounting);
        const distance = Math.hypot(x - dial[0], y - dial[1]) / gear;
        const post = u < 0 ? postX(m.drive.xTrim) : postY(m.drive.yTrim);
        const fromPost = Math.hypot(u / gear - post, v / gear);
        if (fromPost < clamp(radius / gear, 32, 48) && fromPost < distance) return u < 0 ? 'xTrim' : 'yTrim';
        if (distance < 48) return 'speed';
        const socket = socketAt(x, y);
        if (socket !== -1) return socket;
        if (Math.hypot(x, y) < 426) return 'platter';
    }

    return {w, h, tall, scale, cx, cy, sockets, cap, counter, belt, dial, gear, mounting, beltAxis, partAt, socketAt};
}

export type View = ReturnType<typeof layout>;
