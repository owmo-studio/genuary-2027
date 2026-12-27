/** Everything the preview and the export need to know about a print. Lengths are in inches. */
export interface Setup {
    lpi: number;
    angle: number;
    thickness: number;
    distance: number;
    /** A pitch found with a test print. 0 works it out instead. */
    tested: number;
    width: number;
    height: number;
    dpi: number;
    /** Lenses running up and down change the picture from side to side, and are the only ones that give depth. */
    lenses: 'vertical' | 'horizontal';
    /** Slides the views apart, as a share of the picture's width from the first view to the last. It moves the whole scene towards or away from you. */
    shift: number;
    /** Printing straight on the sheet's flat back needs a mirrored file. */
    mirror: boolean;
    /** Adds picture beyond the edge, and marks to cut along. */
    marks: boolean;
    /** The paper it's printed on, short side first. Without one, the file is just the picture. */
    paper?: [number, number];
}

export const BLEED = 0.125;
export const MARGIN = 0.25;

/**
 * How far the print sits behind the lens, as light sees it. Real sheets bend light by amounts nobody publishes.
 * But at half the viewing angle you see exactly the edge of a lens's own strip, and that fixes the number.
 */
export const depth = ({lpi, angle}: Pick<Setup, 'lpi' | 'angle'>) => 0.5 / lpi / Math.tan((angle * Math.PI) / 360);

/**
 * The strips have to be slightly wider than the lenses. From where you stand, you look through the lenses near the
 * edge at a slant and see print that's further out, so the strips spread to meet your eye.
 */
export const printPitch = (setup: Pick<Setup, 'lpi' | 'angle' | 'distance' | 'tested'>) => setup.tested || setup.lpi / (1 + depth(setup) / setup.distance);

export const dotsPerLens = (setup: Setup) => setup.dpi / printPitch(setup);

/** Which view an eye sees through the middle of the print, counted from 0. `offset` is how far the eye is to the side. */
export function viewAt(setup: Setup, views: number, offset: number) {
    const strip = 0.5 - (depth(setup) * printPitch(setup) * offset) / setup.distance;
    return Math.min(views - 1, Math.floor((1 - (strip - Math.floor(strip))) * views));
}

export function pixels({width, height, dpi, marks}: Setup) {
    const extra = marks ? BLEED + MARGIN : 0;
    return {width: Math.round((width + extra * 2) * dpi), height: Math.round((height + extra * 2) * dpi)};
}

/**
 * The whole file: the picture at its true size, in the middle of the paper. The paper turns to match the picture,
 * or the other way if that's the only way it fits. `fits` is false when neither does.
 */
export function page(width: number, height: number, {paper, dpi}: Pick<Setup, 'paper' | 'dpi'>) {
    if (!paper) return {width, height, left: 0, top: 0, fits: true};
    const [short, long] = paper.map(side => Math.round(side * dpi));
    const ways = width >= height ? [[long, short], [short, long]] : [[short, long], [long, short]];
    const way = ways.find(([w, h]) => w >= width && h >= height);
    const [w, h] = way ?? ways[0];
    return {width: w, height: h, left: Math.floor((w - width) / 2), top: Math.floor((h - height) / 2), fits: !!way};
}

export interface Part {
    view: number;
    /** The lens this strip belongs to, counted from the one in the middle of the print. */
    lens: number;
    /** Share of the pixel it covers. */
    share: number;
}

/**
 * What one column of pixels holds. Strips rarely land on whole pixels, so a pixel on a boundary takes a share of each side.
 * Rounding instead would drift, then jump, and show as bands across the print.
 * @param at Left edge of the pixel, in inches from the middle of the print.
 */
export function stripsIn(at: number, size: number, pitch: number, views: number): Part[] {
    const parts: Part[] = [];
    const start = (at * pitch + 0.5) * views;
    const end = ((at + size) * pitch + 0.5) * views;
    for (let strip = Math.floor(start); strip < end; strip++) {
        const share = (Math.min(end, strip + 1) - Math.max(start, strip)) / (end - start);
        if (share < 1e-6) continue;
        const lens = Math.floor(strip / views);
        // A lens flips what's under it, so the first view goes on the right.
        parts.push({view: views - 1 - (strip - lens * views), lens, share});
    }
    return parts;
}

/** Where a view's picture is read, from 0 to 1 across. The picture grows a little so that sliding it never shows an edge. */
export const slide = (u: number, view: number, views: number, shift: number) =>
    views < 2 ? u : 0.5 + (u - 0.5) * (1 - Math.abs(shift)) + shift * (view / (views - 1) - 0.5);

/** Where to draw a picture so it fills the print. What doesn't fit is cropped evenly. */
export function place(w: number, h: number, width: number, height: number) {
    const scale = Math.max(width / w, height / h);
    return [(width - w * scale) / 2, (height - h * scale) / 2, w * scale, h * scale] as const;
}

/** Test pitches, lowest first. Each is a thousandth away from the next. */
export const testPitches = (setup: Setup) => Array.from({length: 11}, (_, i) => printPitch({...setup, tested: 0}) * (1 + (i - 5) / 1000));
