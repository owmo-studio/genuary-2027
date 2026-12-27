import type {Random} from '@owmo/engine';
import {ADVICE, BURSTS, DIALOGS, EVIL, EVIL_BUTTONS, HEADLINES, OFFERS, WORDS, fill, garbage} from './copy';
import {text, textWidth} from './font';
import {burst, makeCanvas, pixelIcon, snap, stamps, wordArt, type Ctx} from './shapes';
import type {Theme} from './themes';

export const BAR = 15;
type Box = [x: number, y: number, w: number, h: number];

const rect = (ctx: Ctx, color: string, ...[x, y, w, h]: Box) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

/** The raised or sunken edge that every part of a 90s interface is made from. */
export function bevel(ctx: Ctx, theme: Theme, [x, y, w, h]: Box, sunken = false, face = theme.face) {
    const [a, b] = sunken ? [theme.shade, theme.light] : [theme.light, theme.shade];
    rect(ctx, '#000000', x, y, w, h);
    rect(ctx, a, x, y, w - 1, h - 1);
    rect(ctx, b, x + 1, y + 1, w - 2, h - 2);
    rect(ctx, face, x + 1, y + 1, w - 3, h - 3);
}

const button = (ctx: Ctx, theme: Theme, label: string, box: Box) => {
    bevel(ctx, theme, box);
    text(ctx, label, box[0] + box[2] / 2, box[1] + (box[3] - 7) / 2, '#000000', {align: 'center'});
};

const icon = (ctx: Ctx, name: string, x: number, y: number, r: number, colors = ['#3366cc', '#ffcc00', '#ff3399']) => {
    ctx.drawImage(pixelIcon(`icon-${name}`, r * 2, colors), Math.round(x - r), Math.round(y - r));
};

function scrollbar(ctx: Ctx, theme: Theme, [x, y, w, h]: Box, at = 0.2) {
    rect(ctx, theme.light, x, y, w, h);
    for (let i = 0; i < h; i += 2) rect(ctx, theme.face, x + (i % 4 ? 0 : 1), y + i, w - 1, 1);
    bevel(ctx, theme, [x, y, w, 11]);
    bevel(ctx, theme, [x, y + h - 11, w, 11]);
    bevel(ctx, theme, [x, y + 11 + (h - 50) * at, w, 28]);
    for (let i = 0; i < 3; i++) {
        rect(ctx, '#000000', x + 5 - i, y + 4 + i, 1 + i * 2, 1);
        rect(ctx, '#000000', x + 5 - i, y + h - 5 - i, 1 + i * 2, 1);
    }
}

type Paint = (ctx: Ctx, theme: Theme, box: Box, random: Random) => void;
interface App {
    title: string;
    size: [number, number];
    paint: Paint;
}

const menu = (ctx: Ctx, items: string, x: number, y: number) => {
    for (const item of items.split(' ')) {
        text(ctx, item, x + 4, y + 3, '#000000');
        x += textWidth(item) + 11;
    }
};

/** A folder window. Its files are `[icon, name]` pairs. */
function folder(ctx: Ctx, theme: Theme, [x, y, w, h]: Box, files: [string, string][], status: string) {
    menu(ctx, 'File Edit View Help', x, y);
    bevel(ctx, theme, [x, y + 13, w, h - 25], true, '#ffffff');
    // A wider window fits more on each row.
    const columns = Math.max(4, Math.floor((w - 18) / 60));
    files.forEach(([kind, name], i) => {
        const cx = x + 28 + (i % columns) * ((w - 18) / columns);
        const cy = y + 34 + Math.floor(i / columns) * 48;
        icon(ctx, kind, cx, cy, 12);
        text(ctx, name, cx, cy + 16, '#000000', {align: 'center', max: 50});
    });
    scrollbar(ctx, theme, [x + w - 13, y + 14, 12, h - 28]);
    text(ctx, status, x + 4, y + h - 9, '#000000');
}

export const APPS: Record<string, App> = {
    files: {
        title: 'My Stuff',
        size: [226, 142],
        paint(ctx, theme, box, random) {
            const names = random.selection.sample(['TAXES99', 'MIXTAPE', 'HOMEPAGE', 'NEWT.BMP', 'DOOMED', 'RECIPES', 'CHAT.LOG', 'MODEM', 'SAVE_ME', 'PLAN.TXT'], 8);
            folder(ctx, theme, box, names.map(name => [random.pick(['folder', 'folder', 'floppy', 'cassette', 'disc']), name]), '8 object(s)   1.44MB');
        },
    },
    drives: {
        title: 'My PC',
        size: [226, 142],
        paint(ctx, theme, box) {
            folder(ctx, theme, box, [['floppy', 'A:'], ['computer', 'C: (full)'], ['disc', 'D:'], ['folder', 'Printers'], ['globe', 'Dial-Up'], ['folder', 'Fonts']], '6 object(s)   3MB free');
        },
    },
    trash: {
        title: 'Trash',
        size: [226, 142],
        paint(ctx, theme, box) {
            folder(ctx, theme, box, [['floppy', 'Y2K_FIX'], ['folder', 'BACKUPS'], ['folder', 'WARNINGS'], ['cassette', 'DEMO.TAPE'], ['folder', 'THE 80S']], '5 object(s)   Not needed');
        },
    },
    browser: {
        title: 'Webfarer - Home Page',
        size: [196, 140],
        paint(ctx, theme, [x, y, w, h], random) {
            for (let i = 0; i < 3; i++) button(ctx, theme, ['<', '>', 'x'][i], [x + 1 + i * 16, y, 15, 14]);
            bevel(ctx, theme, [x + 52, y, w - 53, 14], true, '#ffffff');
            text(ctx, 'http://www.~me/index.htm', x + 56, y + 3, '#000000', {max: w - 62});
            bevel(ctx, theme, [x, y + 16, w, h - 16], true, '#000033');
            for (let i = 0; i < 50; i++) rect(ctx, '#ffffff', x + random.uniform(3, w - 16), y + random.uniform(20, h - 4), 1, 1);
            text(ctx, 'WELCOME!!', x + w / 2 - 6, y + 24, '#ffff00', {align: 'center', bold: true});
            for (let i = 0; i < 11; i++) rect(ctx, i % 2 ? '#000000' : '#ffcc00', x + 6 + i * ((w - 30) / 11), y + 37, (w - 30) / 11, 7);
            text(ctx, 'under construction', x + w / 2 - 6, y + 48, '#00ff99', {align: 'center'});
            icon(ctx, 'smiley', x + 26, y + 76, 13);
            icon(ctx, 'globe', x + w - 40, y + 76, 13);
            for (let i = 0; i < 3; i++) text(ctx, ['my links', 'guestbook', 'web ring'][i], x + w / 2 - 6, y + 62 + i * 11, '#33ccff', {align: 'center'});
            text(ctx, 'visitors', x + 16, y + h - 19, '#ffffff');
            [...String(random.integer(1000, 99999)).padStart(6, '0')].forEach((digit, i) => {
                rect(ctx, '#333333', x + 60 + i * 10, y + h - 22, 9, 12);
                text(ctx, digit, x + 62 + i * 10, y + h - 20, '#33ff33');
            });
            scrollbar(ctx, theme, [x + w - 13, y + 17, 12, h - 19]);
        },
    },
    audio: {
        title: 'Wave Wrangler 2.1',
        size: [284, 172],
        paint(ctx, theme, [x, y, w, h], random) {
            for (let i = 0; i < 6; i++) bevel(ctx, theme, [x + i * 15, y, 14, 13]);
            rect(ctx, '#cc0000', x + 5, y + 4, 5, 5);
            rect(ctx, '#009900', x + 20, y + 3, 5, 7);
            rect(ctx, '#000000', x + 98, y, 66, 13);
            text(ctx, '00:01:24:18', x + 131, y + 3, '#33ff33', {align: 'center'});
            for (let track = 0; track < 4; track++) {
                const top = y + 16 + track * 24;
                bevel(ctx, theme, [x, top, 50, 23]);
                text(ctx, ['Vocals', 'Guitar', 'Drums', 'Keys'][track], x + 4, top + 3, '#000000');
                for (let i = 0; i < 3; i++) rect(ctx, ['#ff0000', '#ffcc00', '#33cc33'][i], x + 5 + i * 9, top + 13, 6, 5);
                rect(ctx, track % 2 ? '#ccccff' : '#ffffff', x + 51, top, w - 51, 23);
                let level = 0.5;
                for (let i = 0; i < w - 54; i++) {
                    level = Math.min(1, Math.max(0.05, level + random.uniform(-0.17, 0.17)));
                    const size = Math.max(1, level * random.uniform(0.3, 1) * 20);
                    rect(ctx, theme.title[0], x + 52 + i, top + 11 - size / 2, 1, size);
                }
            }
            const top = y + 114;
            for (let i = 0; i < 10; i++) {
                const left = x + i * 17;
                bevel(ctx, theme, [left, top, 16, h - 114]);
                rect(ctx, '#000000', left + 9, top + 4, 4, h - 123);
                const level = random.uniform(0.3, 1) * (h - 125);
                for (let j = 0; j < level; j += 2) rect(ctx, j > 32 ? '#ff0000' : j > 24 ? '#ffff00' : '#33ff33', left + 9, top + h - 121 - j, 4, 1);
                bevel(ctx, theme, [left + 2, top + random.uniform(5, h - 128), 6, 8]);
            }
            rect(ctx, '#000000', x + 174, top, w - 174, h - 114);
            for (let i = 0; i < (w - 178) / 3; i++) {
                const size = (0.25 + 0.75 * Math.abs(Math.sin(i * 0.23 + 1))) * random.uniform(0.4, 1) * (h - 122);
                rect(ctx, `hsl(${i * 9}, 100%, 50%)`, x + 176 + i * 3, top + h - 118 - size, 2, size);
            }
        },
    },
    player: {
        title: 'CD Player',
        size: [182, 118],
        paint(ctx, theme, [x, y, w, h], random) {
            bevel(ctx, theme, [x, y, w, h - 34], true, '#000000');
            const bars = Math.floor((w - 10) / 8);
            const tall = (h - 44) / 4;
            for (let i = 0; i < bars; i++) {
                const cells = random.integer(2, Math.floor((h - 44) / 4));
                for (let j = 0; j < cells; j++) rect(ctx, theme.accents[j > tall * 0.6 ? 1 : j > tall * 0.34 ? 0 : 2], x + 6 + i * 8, y + h - 42 - j * 4, 6, 3);
            }
            text(ctx, 'TRACK 19  00:00', x + 6, y + 5, '#33ff33');
            rect(ctx, theme.shade, x + 2, y + h - 27, w - 4, 2);
            bevel(ctx, theme, [x + random.uniform(10, w - 30), y + h - 32, 7, 12]);
            ['|<', '<<', '>', '||', '>>', '>|'].forEach((label, i) => button(ctx, theme, label, [x + i * (w / 6), y + h - 17, w / 6 - 2, 16]));
        },
    },
    prompt: {
        title: 'Command Prompt',
        size: [236, 116],
        paint(ctx, theme, [x, y, w, h]) {
            bevel(ctx, theme, [x, y, w, h], true, '#000000');
            const lines = ['PORTHOLE 98 [Version 4.10.1999]', '(C) 1981-19100 Porthole Corp', '', 'C:\\> date', 'Current date is Fri 12-31-99', 'C:\\> y2kcheck /all', 'Checking... probably fine.', 'C:\\> _'];
            lines.forEach((value, i) => text(ctx, value, x + 6, y + 6 + i * 12, i === 6 ? '#ffff00' : '#cccccc'));
        },
    },
    chat: {
        title: 'Chat - #partyline',
        size: [204, 130],
        paint(ctx, theme, [x, y, w, h]) {
            bevel(ctx, theme, [x, y, w, h - 20], true, '#ffffff');
            const lines = [
                ['sk8r_dad', 'u still online??'],
                ['you', 'yeah why'],
                ['sk8r_dad', 'its almost midnight'],
                ['moonpie77', 'turn it OFF'],
                ['you', 'lol its just a date'],
                ['moonpie77', 'brb filling bathtub'],
                ['sk8r_dad', 'nice knowing u'],
            ];
            lines.forEach(([who, what], i) => {
                const color = who === 'you' ? '#0000cc' : i % 2 ? '#cc0066' : '#009933';
                text(ctx, who + ':', x + 5, y + 6 + i * 14, color);
                text(ctx, what, x + 10 + textWidth(who + ':'), y + 6 + i * 14, '#000000');
            });
            scrollbar(ctx, theme, [x + w - 13, y + 1, 12, h - 23], 0.9);
            bevel(ctx, theme, [x, y + h - 17, w - 42, 16], true, '#ffffff');
            text(ctx, 'relax :)', x + 5, y + h - 13, '#000000');
            button(ctx, theme, 'Send', [x + w - 40, y + h - 17, 40, 16]);
        },
    },
    defrag: {
        title: 'Defragmenting C:',
        size: [212, 140],
        paint(ctx, theme, [x, y, w, h], random) {
            bevel(ctx, theme, [x, y, w, h - 30], true, '#ffffff');
            const columns = Math.floor((w - 6) / 7);
            const rows = Math.floor((h - 36) / 7);
            const colors = ['#0066cc', '#33ccff', '#ff0000', '#ffffff', '#009999'];
            let run = 0;
            let color = 0;
            for (let i = 0; i < columns * rows; i++) {
                if (run-- <= 0) {
                    // Files start as long tidy runs and break into fragments further down the disk.
                    run = random.integer(0, Math.max(1, Math.round(30 * (1 - i / (columns * rows)))));
                    color = random.integer(0, 4);
                }
                rect(ctx, colors[color], x + 4 + (i % columns) * 7, y + 4 + Math.floor(i / columns) * 7, 6, 6);
            }
            text(ctx, '19% complete', x + 4, y + h - 26, '#000000');
            bevel(ctx, theme, [x, y + h - 15, w - 52, 14], true, '#ffffff');
            for (let i = 0; i < 4; i++) rect(ctx, theme.title[0], x + 3 + i * 8, y + h - 12, 6, 8);
            button(ctx, theme, 'Stop', [x + w - 48, y + h - 16, 48, 16]);
        },
    },
    mines: {
        title: 'Bomb Field',
        size: [130, 150],
        paint(ctx, theme, [x, y, w, h], random) {
            const cell = 14;
            const columns = Math.floor(w / cell);
            const rows = Math.floor((h - 24) / cell);
            rect(ctx, '#000000', x + 2, y + 3, 28, 15);
            rect(ctx, '#000000', x + w - 32, y + 3, 28, 15);
            text(ctx, '019', x + 7, y + 7, '#ff0000', {bold: true});
            text(ctx, '999', x + w - 27, y + 7, '#ff0000', {bold: true});
            icon(ctx, 'smiley', x + w / 2, y + 10, 9);
            for (let i = 0; i < columns * rows; i++) {
                const box: Box = [x + (i % columns) * cell, y + 24 + Math.floor(i / columns) * cell, cell, cell];
                const kind = random.uniform();
                if (kind < 0.55) bevel(ctx, theme, box);
                else {
                    rect(ctx, theme.shade, ...box);
                    rect(ctx, theme.face, box[0] + 1, box[1] + 1, cell - 1, cell - 1);
                    const count = random.integer(1, 3);
                    if (kind < 0.8) text(ctx, String(count), box[0] + 5, box[1] + 4, ['#0000ff', '#009900', '#ff0000'][count - 1], {bold: true});
                    else if (kind > 0.95) rect(ctx, '#000000', box[0] + 4, box[1] + 4, 7, 7);
                }
            }
        },
    },
    paint: {
        title: 'Untitled - Doodle',
        size: [206, 142],
        paint(ctx, theme, [x, y, w, h], random) {
            for (let i = 0; i < 12; i++) bevel(ctx, theme, [x + (i % 2) * 14, y + Math.floor(i / 2) * 14, 14, 14], i === 5);
            bevel(ctx, theme, [x + 31, y, w - 31, h - 20], true, '#ffffff');
            ctx.save();
            ctx.beginPath();
            ctx.rect(x + 33, y + 2, w - 36, h - 24);
            ctx.clip();
            const names = Object.keys(stamps);
            for (let i = 0; i < 7; i++) {
                const doodle = pixelIcon(random.pick(names), random.integer(12, 26), random.selection.sample(theme.accents, 3), random.integer(0, 9));
                ctx.drawImage(doodle, x + random.integer(34, w - 60), y + random.integer(2, h - 70), doodle.width * 2, doodle.height * 2);
            }
            ctx.restore();
            for (let i = 0; i < 22; i++) rect(ctx, `hsl(${(i % 11) * 33}, 100%, ${i < 11 ? 35 : 65}%)`, x + 32 + (i % 11) * 9, y + h - 18 + Math.floor(i / 11) * 9, 8, 8);
        },
    },
    demo: {
        title: 'PLASMA.EXE',
        size: [164, 126],
        paint(ctx, _theme, [x, y, w, h], random) {
            const [a, b, c] = [random.uniform(8, 20), random.uniform(8, 20), random.uniform(6)];
            for (let j = 0; j < h; j += 2) {
                for (let i = 0; i < w; i += 2) {
                    const v = Math.sin(i / a + c) + Math.sin(j / b) + Math.sin((i + j) / (a + b)) + Math.sin(Math.hypot(i - w / 2, j - h / 2) / 9);
                    rect(ctx, `hsl(${v * 90 + c * 60}, 100%, 55%)`, x + i, y + j, 2, 2);
                }
            }
            text(ctx, 'GREETZ TO 1999', x + w / 2 + 1, y + h - 13, '#000000', {align: 'center', bold: true});
            text(ctx, 'GREETZ TO 1999', x + w / 2, y + h - 14, '#ffffff', {align: 'center', bold: true});
        },
    },
};

/** Draws a whole window once, so it can be stamped thousands of times. */
export function makeWindow(theme: Theme, title: string, [width, height]: [number, number], paint: (ctx: Ctx, box: Box) => void) {
    const w = Math.round(width) + 8;
    const h = Math.round(height) + BAR + 9;
    const {canvas, ctx} = makeCanvas(w, h);
    bevel(ctx, theme, [0, 0, w, h]);
    const gradient = ctx.createLinearGradient(3, 0, w - 3, 0);
    gradient.addColorStop(0, theme.title[0]);
    gradient.addColorStop(1, theme.title[1]);
    ctx.fillStyle = gradient;
    ctx.fillRect(3, 3, w - 7, BAR);
    text(ctx, title, 7, 7, theme.titleInk, {bold: true, max: w - 58});
    for (let i = 0; i < 3; i++) {
        const x = w - 18 - i * 14 - (i ? 1 : 0);
        bevel(ctx, theme, [x, 5, 13, 11]);
        if (i === 0) text(ctx, 'x', x + 4, 5, '#000000');
        if (i === 1) {
            rect(ctx, '#000000', x + 3, 7, 7, 6);
            rect(ctx, theme.face, x + 4, 9, 5, 3);
        }
        if (i === 2) rect(ctx, '#000000', x + 3, 12, 5, 2);
    }
    paint(ctx, [4, BAR + 5, w - 9, h - BAR - 10]);
    return canvas;
}

export const makeApp = (theme: Theme, name: string, random: Random, size = APPS[name].size) => {
    const app = APPS[name];
    return makeWindow(theme, app.title, size, (ctx, box) => app.paint(ctx, theme, box, random));
};

const alerts = ['stop', 'warn', 'info', 'ask'] as const;

function alertIcon(ctx: Ctx, kind: (typeof alerts)[number], x: number, y: number) {
    ctx.beginPath();
    if (kind === 'warn') {
        ctx.moveTo(x, y - 13);
        ctx.lineTo(x + 15, y + 12);
        ctx.lineTo(x - 15, y + 12);
        ctx.closePath();
    } else ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.fillStyle = {stop: '#ff0000', warn: '#ffff00', info: '#ffffff', ask: '#ffffff'}[kind];
    ctx.fill();
    ctx.strokeStyle = '#000000';
    ctx.stroke();
    ctx.save();
    ctx.translate(x, y - 6);
    ctx.scale(2, 2);
    const mark = {stop: 'X', warn: '!', info: 'i', ask: '?'}[kind];
    text(ctx, mark, 0.5, kind === 'warn' ? 1 : 0, {stop: '#ffffff', warn: '#000000', info: '#0000cc', ask: '#0000cc'}[kind], {align: 'center'});
    ctx.restore();
}

export function makeDialog(theme: Theme, random: Random, date: string, [title, message] = random.pick(DIALOGS), choices = [['OK'], ['OK', 'Cancel'], ['Abort', 'Retry', 'Fail'], ['Yes', 'YES'], ['Oh no']], face?: HTMLCanvasElement, isGarbled = !face && random.chance(0.12)) {
    const value = isGarbled ? garbage(random, 24) : fill(message, date);
    // Wrap long messages on to a second line.
    const words = value.split(' ');
    const lines = [''];
    for (const word of words) {
        if (textWidth(`${lines.at(-1)} ${word}`) > 150) lines.push(word);
        else lines[lines.length - 1] = `${lines.at(-1)} ${word}`.trim();
    }
    const width = Math.max(150, 62 + Math.max(...lines.map(line => textWidth(line))));
    const kind = random.pick(alerts);
    const buttons = random.pick(choices);
    return makeWindow(theme, title, [width, 66], (ctx, [x, y, w, h]) => {
        if (face) ctx.drawImage(face, x + 6, y + 5);
        else alertIcon(ctx, kind, x + 22, y + 21);
        lines.forEach((line, i) => text(ctx, line, x + 48, y + 17 - (lines.length - 1) * 5 + i * 11, '#000000'));
        const size = 44;
        const left = x + (w - buttons.length * (size + 5) + 5) / 2;
        buttons.forEach((label, i) => button(ctx, theme, label, [left + i * (size + 5), y + h - 18, size, 16]));
    });
}

const pattern = (ctx: Ctx, [x, y, w, h]: Box, random: Random, colors: string[]) => {
    const [a, b] = random.selection.sample(colors, 2);
    const kind = random.integer(0, 2);
    rect(ctx, a, x, y, w, h);
    for (let j = 0; j < h; j += 4) for (let i = 0; i < w; i += 4) if ([(i + j) % 16 < 8, (i / 8 + Math.floor(j / 8)) % 2 < 1, j % 16 < 8][kind]) rect(ctx, b, x + i, y + j, Math.min(4, w - i), Math.min(4, h - j));
};

/** Popup ads, news flashes and screen savers. This is where the loudest 90s graphics live. */
export function makePopup(theme: Theme, random: Random) {
    const kind = random.integer(0, 3);
    if (kind === 0) {
        const value = random.pick(HEADLINES);
        const width = textWidth(value, true) * 2 + 20;
        const [paper, ink] = random.pick([['#ffff00', '#000000'], ['#000000', '#ffffff'], ['#ff0000', '#ffffff'], ['#ffffff', '#cc0000']]);
        return makeWindow(theme, 'NEWS FLASH - Webfarer', [width, 52], (ctx, [x, y, w, h]) => {
            rect(ctx, paper, x, y, w, h - 13);
            ctx.save();
            ctx.translate(x + 10, y + 13);
            ctx.scale(2, 2);
            text(ctx, value, 0, 0, ink, {bold: true});
            ctx.restore();
            text(ctx, 'Live from 1/1/1900', x + 4, y + h - 9, '#000000');
        });
    }
    if (kind === 1) {
        const label = random.pick(BURSTS);
        const star = snap({canvas: burst(random, label, 40, theme.accents)}, ['#000000', '#ffffff', ...theme.accents]);
        const offer = random.pick(OFFERS);
        return makeWindow(theme, 'Advertisement', [196, 92], (ctx, box) => {
            const [x, y, w, h] = box;
            pattern(ctx, box, random, theme.accents);
            ctx.drawImage(star, x + 2, y + 3);
            rect(ctx, '#000000', x + 90, y + 14, w - 96, 38);
            rect(ctx, '#ffffff', x + 91, y + 15, w - 98, 36);
            offer.forEach((line, i) => text(ctx, line, x + 90 + (w - 96) / 2, y + 22 + i * 13, i ? '#cc0000' : '#0000cc', {align: 'center', bold: true}));
            button(ctx, theme, 'Click here', [x + 104, y + h - 26, 74, 17]);
        });
    }
    const word = random.pick(WORDS);
    const art = wordArt(random, word, Math.max(3, Math.min(7, Math.floor(210 / textWidth(word)))), theme.accents);
    const isSaver = kind === 2;
    return makeWindow(theme, isSaver ? 'Screen Saver Preview' : 'Fancy Text 97', [art.width + 20, art.height + 14], (ctx, box) => {
        rect(ctx, isSaver ? '#000000' : '#ffffff', ...box);
        if (isSaver) for (let i = 0; i < 60; i++) rect(ctx, '#ffffff', box[0] + random.uniform(box[2] - 1), box[1] + random.uniform(box[3] - 1), 1, 1);
        ctx.drawImage(art, box[0] + 9, box[1] + 6);
    });
}

/** An error from the bug itself, which is having a lovely time. */
export const makeEvilDialog = (theme: Theme, random: Random, date: string) => makeDialog(theme, random, date, random.pick(EVIL), EVIL_BUTTONS, pixelIcon('icon-evil', 32, theme.accents));

/** A helpful floppy disk with a speech bubble. */
export function makeHelper(random: Random) {
    const lines = random.pick(ADVICE);
    const width = Math.max(...lines.map(line => textWidth(line))) + 18;
    const {canvas, ctx} = makeCanvas(Math.max(width, 110), 132);
    rect(ctx, '#000000', 0, 0, width, 52);
    rect(ctx, '#ffffcc', 1, 1, width - 2, 50);
    for (let i = 0; i < 12; i++) {
        rect(ctx, '#000000', 34 + i, 51 + i, 14 - i, 1);
        rect(ctx, '#ffffcc', 35 + i, 50 + i, 12 - i, 1);
    }
    lines.forEach((line, i) => text(ctx, line, 9, 9 + i * 13, '#000000'));
    ctx.drawImage(pixelIcon('icon-floppy', 34, ['#3366cc', '#ffcc00', '#ff3399']), 32, 62, 68, 68);
    // The label is its face.
    for (const x of [52, 72]) {
        rect(ctx, '#000000', x - 1, 97, 10, 10);
        rect(ctx, '#ffffff', x, 98, 8, 8);
        rect(ctx, '#ff0000', x + 3, 101, 3, 4);
    }
    rect(ctx, '#000000', 50, 111, 34, 11);
    for (let i = 0; i < 4; i++) {
        rect(ctx, '#ffffff', 52 + i * 8, 112, 6, 3);
        rect(ctx, '#ffffff', 54 + i * 8, 115, 2, 2);
        rect(ctx, '#ffffff', 56 + i * 8, 118, 4, 3);
    }
    return canvas;
}

const ITEMS = ['Programs', 'Documents', 'Settings', 'Find 1999', 'Undo Midnight', 'Help!', 'Run...', 'Run Away...', 'Suspend Belief', 'Shut Down (too late)'];

export const MENU = {main: {left: 22, row: 19}, small: {left: 4, row: 14}};

/** A Begin menu or a right-click menu, with one row selected. */
export function makeMenu(theme: Theme, random: Random) {
    const isMain = random.chance(0.6);
    const items = isMain ? ITEMS : random.selection.sample(['Open', 'Open With Tongs', 'Cut', 'Paste', 'Delete Century', 'Rename', 'Properties', 'Arrange Icons', 'Refresh', 'Panic'], 6);
    return paintMenu(theme, items, {isMain, chosen: random.integer(0, items.length - 1), arrows: isMain ? 4 : 0});
}

/** Rows at the top with `arrows` lead to another menu. */
export function paintMenu(theme: Theme, items: string[], {isMain = false, chosen = -1, arrows = 0}) {
    const {left, row} = MENU[isMain ? 'main' : 'small'];
    const width = left + Math.max(...items.map(item => textWidth(item))) + 40;
    const {canvas, ctx} = makeCanvas(width, items.length * row + 7);
    bevel(ctx, theme, [0, 0, canvas.width, canvas.height]);
    if (isMain) {
        const gradient = ctx.createLinearGradient(0, canvas.height, 0, 0);
        gradient.addColorStop(0, theme.title[0]);
        gradient.addColorStop(1, theme.title[1]);
        ctx.fillStyle = gradient;
        ctx.fillRect(3, 3, 17, canvas.height - 7);
        ctx.save();
        ctx.translate(8, canvas.height - 8);
        ctx.rotate(-Math.PI / 2);
        text(ctx, 'PORTHOLE 98', 0, 0, theme.titleInk, {bold: true});
        ctx.restore();
    }
    items.forEach((item, i) => {
        const y = 3 + i * row;
        if (i === chosen) rect(ctx, theme.title[0], left - 1, y, width - left - 3, row);
        text(ctx, item, left + 6, y + (row - 7) / 2, i === chosen ? theme.titleInk : '#000000');
        if (i < arrows) text(ctx, '>', width - 14, y + (row - 7) / 2, i === chosen ? theme.titleInk : '#000000');
    });
    return canvas;
}

/** A strip of the fatal error screen. */
export function makeBlueScreen(date: string) {
    const {canvas, ctx} = makeCanvas(420, 116);
    rect(ctx, '#0000cc', 0, 0, 420, 116);
    rect(ctx, '#cccccc', 160, 12, 100, 12);
    text(ctx, 'PORTHOLE 98', 210, 14, '#0000cc', {align: 'center', bold: true});
    const lines = [`A fatal exception 1900 has occurred on ${date}.`, 'The current century will be terminated.', '', '*  Press any key to return to 1999.', '*  Press CTRL+ALT+DEL to hide under your desk.'];
    lines.forEach((line, i) => text(ctx, line, 24, 36 + i * 13, '#ffffff'));
    return canvas;
}
