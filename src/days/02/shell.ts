import type {Random} from '@owmo/engine';
import {NOTICES} from './copy';
import {H, TASKBAR, W, makeIcon, type Rect, type makeDesktop} from './desktop';
import {text} from './font';
import {makeCanvas} from './shapes';
import type {Theme} from './themes';
import {APPS, BAR, MENU, bevel, makeApp, makeDialog, paintMenu} from './windows';

/** Anything with a title bar. The crash adds its own, which exist only as pixels on the wreck. */
interface Panel extends Rect {
    /** The larger number is in front. */
    z: number;
    isDialog?: boolean;
    /** Only real windows have these. */
    app?: {id: number; name?: string; title: string; sprite: HTMLCanvasElement; isMinimized?: boolean; normal?: {sprite: HTMLCanvasElement; rect: Rect}};
    onMove?: (x: number, y: number) => void;
    onClose?: () => void;
}
interface Icon extends Rect {
    label: string;
    open: () => void;
    plain: HTMLCanvasElement;
    chosen: HTMLCanvasElement;
    isChosen: boolean;
}
interface Menu extends Rect {
    items: string[];
    isMain: boolean;
    at: number;
}
/** After midnight the desktop can only ask for repaints, and the crash decides how well they go. */
export interface Screen {
    show: (rect: Rect) => void;
    hide: (rect: Rect, except?: Rect) => void;
    carry: (drag: object, from: Rect, to: Rect, sprite?: HTMLCanvasElement, isIcon?: boolean) => void;
    trouble: (x: number, y: number, isClosing: boolean) => void;
}

const SHADOW = 4;
const FLOOR = H - TASKBAR;
const has = ({x, y, w, h}: Rect, px: number, py: number, slack = 0) => px >= x - slack && py >= y - slack && px < x + w + slack && py < y + h + slack;
const clamp = (value: number, low: number, high: number) => Math.round(Math.max(low, Math.min(high, value)));
const withShadow = ({x, y, w, h}: Rect): Rect => ({x, y, w: w + SHADOW, h: h + SHADOW});
const only = ({x, y, w, h}: Rect): Rect => ({x, y, w, h});

/** A working desktop: windows, icons, a menu and a taskbar. It always draws itself perfectly, which is more than the monitor will. */
export function makeShell(theme: Theme, {wallpaper, windows: layout}: ReturnType<typeof makeDesktop>, random: Random) {
    const {canvas, ctx} = makeCanvas(W, H);
    let time = '';
    let top = 0;
    let opened = 0;
    let screen: Screen | undefined;

    let panels: Panel[] = layout.map(({name, sprite, ...rect}) => ({...rect, z: ++top, app: {id: ++opened, name, title: APPS[name].title, sprite}}));
    const apps = () => panels.filter(panel => panel.app && !panel.app.isMinimized).sort((a, b) => a.z - b.z);
    const tasks = () => panels.filter(panel => panel.app && !panel.isDialog).sort((a, b) => a.app!.id - b.app!.id);
    const front = () => apps().at(-1);

    let menus: Menu[] = [];
    let marquee: {x: number; y: number; toX: number; toY: number} | undefined;
    let drag: {panel?: Panel; icons?: Icon[]; x: number; y: number; moved: boolean} | undefined;
    let last = {target: undefined as object | undefined, at: 0};

    const icons: Icon[] = (
        [
            ['computer', 'My PC', () => open('drives')],
            ['folder', 'My Stuff', () => open('files')],
            ['globe', 'Internet', () => open('browser')],
            ['floppy', 'Floppy A:', () => notify('floppy')],
            ['disc', 'CD-ROM D:', () => open('player')],
            ['bin', 'Trash', () => open('trash')],
        ] as [string, string, () => void][]
    ).map(([name, label, open], i) => ({
        x: 4,
        y: 10 + i * 66,
        w: 66,
        h: 48,
        label,
        open,
        plain: makeIcon(theme, `icon-${name}`, label),
        chosen: makeIcon(theme, `icon-${name}`, label, undefined, 0, true),
        isChosen: false,
    }));

    const BEGIN: Rect = {x: 3, y: FLOOR + 3, w: 58, h: 20};
    const CLOCK: Rect = {x: W - 148, y: FLOOR + 3, w: 144, h: 20};
    const TASKS: Rect = {x: 66, y: FLOOR + 3, w: CLOCK.x - 70, h: 20};
    const taskBox = (i: number, count: number): Rect => {
        const w = Math.min(92, Math.floor(TASKS.w / count));
        return {x: 68 + i * w, y: TASKS.y, w: w - 4, h: 20};
    };

    function render() {
        ctx.drawImage(wallpaper, 0, 0);
        for (const icon of icons) ctx.drawImage(icon.isChosen ? icon.chosen : icon.plain, icon.x, icon.y);
        for (const {x, y, w, h, app} of apps()) {
            ctx.fillStyle = 'rgba(0,0,0,.4)';
            ctx.fillRect(x + SHADOW, y + SHADOW, w, h);
            ctx.drawImage(app!.sprite, x, y);
        }
        if (marquee) {
            const [x, y, w, h] = [Math.min(marquee.x, marquee.toX), Math.min(marquee.y, marquee.toY), Math.abs(marquee.toX - marquee.x), Math.abs(marquee.toY - marquee.y)];
            for (const [color, offset] of [['#ffffff', 0], ['#000000', 1]] as [string, number][]) {
                ctx.fillStyle = color;
                for (let i = offset; i <= w; i += 2) for (const edge of [y, y + h]) ctx.fillRect(x + i, edge, 1, 1);
                for (let i = offset; i <= h; i += 2) for (const edge of [x, x + w]) ctx.fillRect(edge, y + i, 1, 1);
            }
        }

        bevel(ctx, theme, [0, FLOOR, W + 1, TASKBAR + 1]);
        bevel(ctx, theme, [BEGIN.x, BEGIN.y, BEGIN.w, BEGIN.h], menus.length > 0);
        theme.accents.slice(0, 4).forEach((color, i) => {
            ctx.fillStyle = color;
            ctx.fillRect(8 + (i % 2) * 6, FLOOR + 7 + Math.floor(i / 2) * 6, 5, 5);
        });
        text(ctx, 'Begin', 24, FLOOR + 10, '#000000', {bold: true});
        const [list, active] = [tasks(), front()];
        list.forEach((panel, i) => {
            const {x, y, w, h} = taskBox(i, list.length);
            bevel(ctx, theme, [x, y, w, h], panel === active);
            text(ctx, panel.app!.title, x + 8, y + 7, '#000000', {max: w - 14});
        });
        bevel(ctx, theme, [CLOCK.x, CLOCK.y, CLOCK.w, CLOCK.h], true);
        text(ctx, time, CLOCK.x + CLOCK.w / 2, CLOCK.y + 7, '#000000', {align: 'center'});
        for (const menu of menus) ctx.drawImage(paintMenu(theme, menu.items, {isMain: menu.isMain, chosen: menu.at, arrows: menu.isMain ? 1 : 0}), menu.x, menu.y);
    }

    /** Redraws the desktop, then passes on what changed. */
    function refresh(hidden?: Rect, shown?: Rect) {
        render();
        if (hidden) screen?.hide(hidden);
        if (shown) screen?.show(shown);
        screen?.hide(TASKS);
    }

    function raise(panel: Panel) {
        const wasFront = panel === front() && !panel.app?.isMinimized;
        panel.z = ++top;
        if (!panel.app || wasFront) return;
        panel.app.isMinimized = false;
        refresh(undefined, withShadow(panel));
    }

    function add(sprite: HTMLCanvasElement, title: string, spot: {x: number; y: number}, name?: string) {
        const [w, h] = [sprite.width, sprite.height];
        const panel: Panel = {x: clamp(spot.x, 0, W - w), y: clamp(spot.y, 0, FLOOR - h), w, h, z: ++top, isDialog: !name, app: {id: ++opened, name, title, sprite}};
        panels.push(panel);
        refresh(undefined, withShadow(panel));
        screen?.trouble(panel.x + w / 2, panel.y + h / 2, false);
    }

    /** Opens a program, or brings it forward if it's already running. */
    function open(name: string) {
        const running = panels.find(panel => panel.app?.name === name);
        if (running) return raise(running);
        const step = opened % 6;
        add(makeApp(theme, name, random.fork(name)), APPS[name].title, {x: 96 + step * 24, y: 26 + step * 20}, name);
    }

    function notify(key: keyof typeof NOTICES) {
        const sprite = makeDialog(theme, random.fork(`${key}${opened}`), '12/31/99', NOTICES[key], [['OK']], undefined, false);
        add(sprite, NOTICES[key][0], {x: (W - sprite.width) / 2 + (opened % 4) * 10, y: (FLOOR - sprite.height) / 2 + (opened % 4) * 10});
    }

    function close(panel: Panel, x: number, y: number) {
        panels = panels.filter(other => other !== panel);
        panel.onClose?.();
        refresh(withShadow(panel));
        screen?.trouble(x, y, true);
    }

    function minimize(panel: Panel) {
        panel.app!.isMinimized = true;
        refresh(withShadow(panel));
    }

    function maximize(panel: Panel) {
        const {app} = panel;
        if (!app?.name) return;
        const before = withShadow(panel);
        if (app.normal) {
            app.sprite = app.normal.sprite;
            Object.assign(panel, app.normal.rect);
            app.normal = undefined;
        } else {
            app.normal = {sprite: app.sprite, rect: only(panel)};
            app.sprite = makeApp(theme, app.name, random.fork(app.name), [W - 8, FLOOR - BAR - 9]);
            Object.assign(panel, {x: 0, y: 0, w: W, h: FLOOR});
        }
        refresh(before, withShadow(panel));
    }

    // The menu. "Programs" has a second level, and everything else gets an answer of some kind.
    const programs = ['browser', 'audio', 'player', 'prompt', 'chat', 'defrag', 'mines', 'paint', 'demo'];
    const actions: (() => void)[] = [() => {}, () => open('files'), () => notify('settings'), () => notify('find'), () => notify('help'), () => open('prompt'), () => notify('suspend'), () => notify('shutdown')];
    const LABELS = [
        ['Programs', 'Documents', 'Settings', 'Find...', 'Help', 'Run...', 'Suspend', 'Shut Down...'],
        ['Programs', 'Documents', 'Settings', 'Find 1999', 'Help!', 'Run Away...', 'Suspend Belief', 'Shut Down (too late)'],
    ];

    function pushMenu(items: string[], isMain: boolean, x: number, bottom?: number, y = 0) {
        const {width: w, height: h} = paintMenu(theme, items, {isMain});
        const menu = {items, isMain, at: -1, x, y: bottom === undefined ? y : bottom - h, w, h};
        menus.push(menu);
        refresh(undefined, menu);
    }
    function closeMenus(keep = 0) {
        const gone = menus.splice(keep);
        if (!gone.length) return;
        render();
        for (const menu of gone) screen?.hide(menu);
        if (!keep) screen?.show(BEGIN);
    }
    const rowAt = (menu: Menu, y: number) => clamp(Math.floor((y - menu.y - 3) / MENU[menu.isMain ? 'main' : 'small'].row), 0, menu.items.length - 1);
    function hover(x: number, y: number) {
        const menu = [...menus].reverse().find(item => has(item, x, y));
        if (!menu) return;
        const at = rowAt(menu, y);
        if (at === menu.at) return;
        menu.at = at;
        if (menu.isMain) closeMenus(1);
        if (menu.isMain && at === 0) pushMenu(programs.map(name => APPS[name].title), false, menu.x + menu.w - 3, undefined, menu.y);
        render();
        for (const item of menus) screen?.show(item);
    }

    /** Which title bar button is here: 0 closes, 1 maximises and 2 minimises. */
    function control(panel: Panel, x: number, y: number, slack: number) {
        const [across, down] = [panel.x + panel.w - 5 - x, y - panel.y];
        return down >= 4 - slack && down < 17 + slack && across >= -slack && across < 43 + slack ? clamp(Math.floor(across / 14.2), 0, 2) : -1;
    }

    render();

    return {
        canvas,
        icons: icons as readonly Rect[],
        /** The windows on show, for a crash that wants to aim at them. */
        get windows(): Rect[] {
            return apps().map(only);
        },
        /** The parts worth repainting: windows, the taskbar and the column of icons. */
        get landmarks(): Rect[] {
            return [...apps().map(only), {x: 0, y: FLOOR, w: W, h: TASKBAR}, {x: 0, y: 0, w: 74, h: 400}];
        },
        setClock(value: string) {
            if (value === time) return;
            time = value;
            render();
        },
        /** From here on, `next` decides what reaches the monitor. */
        handOver(next: Screen) {
            marquee = undefined;
            render();
            screen = next;
        },
        /** Lets people grab something that the crash has drawn. */
        adopt(rect: Rect, options: Pick<Panel, 'isDialog' | 'onMove' | 'onClose'> = {}) {
            panels.push({...rect, ...options, z: ++top});
            const copies = panels.filter(panel => !panel.app && !panel.onMove);
            if (copies.length > 50) panels.splice(panels.indexOf(copies[0]), 1);
        },
        /** Drops the crash's windows from an area that has been repainted. */
        forget(rect: Rect) {
            panels = panels.filter(panel => panel.app || panel.onMove || !has(rect, panel.x + panel.w / 2, panel.y + 10));
        },
        /** Returns false when there was nothing here to use. */
        press(x: number, y: number, isTouch: boolean): boolean {
            const slack = isTouch ? 7 : 0;
            const now = performance.now();
            const isDouble = (target: object) => {
                const isRepeat = last.target === target && now - last.at < 500;
                last = {target: isRepeat ? undefined : target, at: now};
                return isRepeat;
            };

            if (menus.length) {
                hover(x, y);
                const menu = [...menus].reverse().find(item => has(item, x, y));
                if (menu) {
                    const row = rowAt(menu, y);
                    if (menu.isMain && row === 0) return true;
                    closeMenus();
                    if (menu.isMain) actions[row]();
                    else open(programs[row]);
                    return true;
                }
                closeMenus();
                if (has(BEGIN, x, y, slack)) return true;
            }

            if (y >= FLOOR) {
                const list = tasks();
                const task = list.find((_, i) => has(taskBox(i, list.length), x, y, 2));
                if (has(BEGIN, x, y, slack)) {
                    pushMenu(LABELS[screen ? 1 : 0], true, 2, FLOOR + 2);
                    screen?.show(BEGIN);
                } else if (task) {
                    if (task === front()) minimize(task);
                    else raise(task);
                } else if (has(CLOCK, x, y)) notify(screen ? 'late' : 'clock');
                return true;
            }

            const panel = panels.filter(item => !item.app?.isMinimized && has(item, x, y, slack)).sort((a, b) => b.z - a.z)[0];
            if (panel) {
                const button = control(panel, x, y, slack);
                if (button === 0 || (panel.isDialog && y > panel.y + panel.h - 26)) {
                    close(panel, x, y);
                    return true;
                }
                raise(panel);
                if (button > 0 && panel.app?.name) {
                    if (button === 1) maximize(panel);
                    else minimize(panel);
                    return true;
                }
                if (y < panel.y + BAR + 4 + slack) {
                    if (isDouble(panel)) maximize(panel);
                    else if (!panel.app?.normal) drag = {panel, x: x - panel.x, y: y - panel.y, moved: false};
                    return true;
                }
                return !screen;
            }

            const icon = [...icons].reverse().find(item => has(item, x, y));
            if (icon || !screen) {
                if (!icon?.isChosen) for (const item of icons) item.isChosen = item === icon;
                refresh(undefined, icon);
            }
            if (icon) {
                if (isDouble(icon)) icon.open();
                else drag = {icons: [icon, ...icons.filter(item => item.isChosen && item !== icon)], x, y, moved: false};
                return true;
            }
            if (!screen) marquee = {x: Math.round(x), y: Math.round(y), toX: Math.round(x), toY: Math.round(y)};
            return !screen;
        },
        move(x: number, y: number) {
            if (menus.length) hover(x, y);
            if (marquee) {
                const next = {...marquee, toX: clamp(x, 0, W - 1), toY: clamp(y, 0, FLOOR - 1)};
                if (next.toX === marquee.toX && next.toY === marquee.toY) return;
                marquee = next;
                for (const icon of icons) icon.isChosen = icon.x + 50 > Math.min(marquee.x, next.toX) && icon.x + 16 < Math.max(marquee.x, next.toX) && icon.y + 48 > Math.min(marquee.y, next.toY) && icon.y < Math.max(marquee.y, next.toY);
                render();
            }
            if (!drag) return;
            const {panel} = drag;
            if (panel) {
                const from = only(panel);
                // Some of the title bar always stays within reach.
                const to = {...from, x: clamp(x - drag.x, 60 - panel.w, W - 40), y: clamp(y - drag.y, 0, FLOOR - 18)};
                if (to.x === from.x && to.y === from.y) return;
                drag.moved = true;
                Object.assign(panel, to);
                if (panel.onMove) return panel.onMove(to.x, to.y);
                if (panel.app) render();
                screen?.carry(drag, from, to, panel.app?.sprite);
                return;
            }
            const [dx, dy] = [Math.round(x - drag.x), Math.round(y - drag.y)];
            // A small wobble is still a click.
            if (!drag.moved && Math.hypot(dx, dy) < 4) return;
            if (!dx && !dy) return;
            drag.moved = true;
            drag.x += dx;
            drag.y += dy;
            const before = drag.icons!.map(only);
            for (const icon of drag.icons!) Object.assign(icon, {x: clamp(icon.x + dx, -20, W - 46), y: clamp(icon.y + dy, 0, FLOOR - 40)});
            render();
            drag.icons!.forEach((icon, i) => screen?.carry(drag!, before[i], only(icon), icon.chosen, true));
        },
        release(isTouch: boolean) {
            const done = drag;
            drag = undefined;
            if (marquee) {
                marquee = undefined;
                render();
            }
            if (!done?.icons) return;
            // There's no double click on a phone, so a tap opens things.
            if (!done.moved) {
                if (isTouch) done.icons[0].open();
                return;
            }
            const bin = icons.find(icon => icon.label === 'Trash');
            if (!bin || done.icons.includes(bin)) return;
            for (const icon of done.icons) {
                if (Math.abs(icon.x - bin.x) > 30 || Math.abs(icon.y - bin.y) > 30) continue;
                icons.splice(icons.indexOf(icon), 1);
                refresh(only(icon), only(bin));
            }
        },
    };
}
