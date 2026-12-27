import {BLEED, MARGIN, page, pixels, place, printPitch, slide, stripsIn, testPitches, type Setup} from './optics';
import {writePng} from './png';

/** One view, reduced to what the lenses can show: one column for each lens, and as much detail along the lens as the picture has. */
interface Strip {
    data: Uint8ClampedArray;
    along: number;
}

export type Job = {kind: 'print'; setup: Setup; sizes: string; views: Blob[]} | {kind: 'test'; setup: Setup; sizes: string};
export type Reply = {done: number} | {file: Blob; width: number; height: number} | {error: string};

/** The print seen as lenses side by side: `across` them, then `along` them. */
function layout(setup: Setup) {
    const isVertical = setup.lenses === 'vertical';
    const bleed = setup.marks ? BLEED : 0;
    const across = isVertical ? setup.width : setup.height;
    const along = isVertical ? setup.height : setup.width;
    const pitch = printPitch(setup);
    const half = Math.ceil((across / 2 + bleed) * pitch + 1);
    return {isVertical, bleed, across, along, pitch, half, lenses: half * 2 + 1};
}

async function reduce(blob: Blob, view: number, views: number, setup: Setup): Promise<Strip> {
    const {isVertical, bleed, across, along, pitch, half, lenses} = layout(setup);
    const image = await createImageBitmap(blob);
    // Draw the picture as it sits on the print, at close to its own resolution.
    const own = Math.min(image.width / setup.width, image.height / setup.height);
    const detail = Math.min(own, setup.dpi, 4096 / Math.max(setup.width, setup.height));
    const [w, h] = [Math.max(1, Math.round(setup.width * detail)), Math.max(1, Math.round(setup.height * detail))];
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d', {willReadFrequently: true})!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, ...place(image.width, image.height, w, h));
    image.close();
    const source = ctx.getImageData(0, 0, w, h).data;

    // Average the width of each lens. Reading single columns would make fine detail shimmer.
    const [size, rows] = isVertical ? [w, h] : [h, w];
    const total = Math.ceil(((along + bleed * 2) / along) * rows);
    const pad = (total - rows) / 2;
    const data = new Uint8ClampedArray(lenses * total * 3);
    const [stepA, stepB] = isVertical ? [4, w * 4] : [w * 4, 4];
    const shift = isVertical ? setup.shift : 0;
    for (let lens = 0; lens < lenses; lens++) {
        const edge = (side: number) => slide((lens - half + side) / pitch / across + 0.5, view, views, shift) * size;
        const from = Math.min(size - 1, Math.max(0, Math.round(edge(-0.5))));
        const to = Math.min(size, Math.max(from + 1, Math.round(edge(0.5))));
        for (let b = 0; b < total; b++) {
            const line = Math.min(rows - 1, Math.max(0, Math.round(b - pad))) * stepB;
            let [red, green, blue] = [0, 0, 0];
            for (let a = from; a < to; a++) {
                const i = a * stepA + line;
                red += source[i];
                green += source[i + 1];
                blue += source[i + 2];
            }
            const o = (b * lenses + lens) * 3;
            data[o] = red / (to - from);
            data[o + 1] = green / (to - from);
            data[o + 2] = blue / (to - from);
        }
    }
    return {data, along: total};
}

type Fill = (row: Uint8Array, y: number) => void;

/** One line of black text on white, as big as fits. */
function write(text: string, width: number, height: number) {
    const canvas = new OffscreenCanvas(Math.max(1, width), Math.max(1, height));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const font = (px: number) => (ctx.font = `${px}px Arial, Helvetica, sans-serif`);
    font(height * 0.42);
    font(height * 0.42 * Math.min(1, canvas.width / ctx.measureText(text).width));
    ctx.fillText(text, canvas.width / 2, canvas.height * 0.55);
    return {width: canvas.width, height: canvas.height, data: ctx.getImageData(0, 0, canvas.width, canvas.height).data};
}

/** Puts the picture on the paper, with a line below it that says what size to print at. The picture itself is never scaled. */
async function writePage(setup: Setup, sizes: string, width: number, height: number, fill: Fill, progress: (done: number) => void) {
    const {dpi} = setup;
    const sheet = page(width, height, setup);
    if (!sheet.fits) throw new Error('the picture is bigger than the paper');
    const line = Math.round(MARGIN * dpi);
    // With cut marks on, the line is already in their margin.
    const isWritten = !setup.marks && sheet.top >= line * 2;
    const text = isWritten ? write(sizes, width, line) : undefined;
    const below = sheet.top + height + Math.round(line / 2);
    const place: Fill = (row, y) => {
        if (sheet.width !== width) row.fill(255);
        if (y >= sheet.top && y < sheet.top + height) return fill(row.subarray(sheet.left * 3, (sheet.left + width) * 3), y - sheet.top);
        row.fill(255);
        if (!text || y < below || y >= below + text.height) return;
        for (let x = 0; x < text.width; x++) row.fill(text.data[((y - below) * text.width + x) * 4], (sheet.left + x) * 3, (sheet.left + x) * 3 + 3);
    };
    return {file: await writePng(sheet.width, sheet.height, dpi, place, progress), width: sheet.width, height: sheet.height};
}

/** Weaves the views together at the printer's own resolution. */
export async function interlace(setup: Setup, sizes: string, sources: Blob[], progress: (done: number) => void) {
    const strips: Strip[] = [];
    for (const [i, source] of sources.entries()) {
        strips.push(await reduce(source, i, sources.length, setup));
        progress(((i + 1) / sources.length) * 0.4);
    }
    const {isVertical, bleed, along, pitch, half, lenses} = layout(setup);
    const {width, height} = pixels(setup);
    const {dpi} = setup;
    const [sizeA, sizeB] = isVertical ? [width, height] : [height, width];

    // Every row holds the same pattern of strips, so work it out once.
    const pattern = Array.from({length: sizeA}, (_, a) => {
        const parts = stripsIn((a - sizeA / 2) / dpi, 1 / dpi, pitch, strips.length);
        return parts.map(({view, lens, share}) => ({data: strips[view].data, along: strips[view].along, lens: Math.min(lenses - 1, Math.max(0, lens + half)), share}));
    });
    const margin = setup.marks ? Math.round(MARGIN * dpi) : 0;
    const trim = setup.marks ? Math.round((MARGIN + BLEED) * dpi) : 0;
    const hair = Math.max(1, Math.round(dpi / 150));
    const isMark = (at: number, size: number) => Math.abs(at - trim) < hair / 2 || Math.abs(at - (size - trim)) < hair / 2;

    // The sizes go in the bottom margin, between the cut marks, so the picture stays clear.
    const text = write(sizes, width - trim * 2 - margin, margin);
    const textX = Math.round((width - text.width) / 2);

    const fill = (row: Uint8Array, y: number) => {
        const inY = y >= margin && y < height - margin;
        for (let x = 0; x < width; x++) {
            const o = (setup.mirror ? width - 1 - x : x) * 3;
            const inX = x >= margin && x < width - margin;
            if (!inX || !inY) {
                const isInk = (!inX && !inY) ? false : inX ? isMark(x, width) && (y < margin * 0.8 || y >= height - margin * 0.8) : isMark(y, height) && (x < margin * 0.8 || x >= width - margin * 0.8);
                const isText = y >= height - margin && x >= textX && x < textX + text.width;
                // Read from the file's own left, so the words stay readable when the picture is mirrored.
                const across = setup.mirror ? text.width - 1 - (x - textX) : x - textX;
                row[o] = row[o + 1] = row[o + 2] = isInk ? 0 : isText ? text.data[((y - height + margin) * text.width + across) * 4] : 255;
                continue;
            }
            const [a, b] = isVertical ? [x, y] : [y, x];
            const place = (b + 0.5 - sizeB / 2) / dpi / (along + bleed * 2) + 0.5;
            let [red, green, blue] = [0.5, 0.5, 0.5];
            for (const part of pattern[a]) {
                const line = Math.min(part.along - 1, Math.max(0, place * part.along - 0.5));
                const low = Math.floor(line);
                const mix = (line - low) * part.share;
                const i = (low * lenses + part.lens) * 3;
                const j = low + 1 < part.along ? i + lenses * 3 : i;
                const keep = part.share - mix;
                red += part.data[i] * keep + part.data[j] * mix;
                green += part.data[i + 1] * keep + part.data[j + 1] * mix;
                blue += part.data[i + 2] * keep + part.data[j + 2] * mix;
            }
            row[o] = red;
            row[o + 1] = green;
            row[o + 2] = blue;
        }
    };
    return writePage(setup, sizes, width, height, fill, done => progress(0.4 + done * 0.6));
}

/**
 * Bands of black and white strips, each at a slightly different pitch. Under the sheet, the right one turns
 * black or white all at once, and the others show bars. The lenses always run up and down it.
 */
export async function pitchTest(setup: Setup, sizes: string, progress: (done: number) => void) {
    const {across, along} = layout({...setup, marks: false});
    const {dpi} = setup;
    const [width, height] = [Math.round(across * dpi), Math.round(along * dpi)];
    const pitches = testPitches(setup);
    const band = height / pitches.length;
    const label = Math.min(width * 0.2, dpi * 0.8);

    const text = new OffscreenCanvas(Math.round(label), height);
    const ctx = text.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, text.width, height);
    ctx.fillStyle = '#000';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.min(band * 0.7, label * 0.27)}px Arial, Helvetica, sans-serif`;
    pitches.forEach((pitch, i) => {
        ctx.fillText(pitch.toFixed(2), label / 2, (i + 0.5) * band);
    });
    const words = ctx.getImageData(0, 0, text.width, height).data;

    const rows = pitches.map(pitch => Uint8Array.from({length: width}, (_, x) => {
        let light = 0;
        for (const {view, share} of stripsIn((x - width / 2) / dpi, 1 / dpi, pitch, 2)) light += view * share;
        return light * 255;
    }));
    const fill = (row: Uint8Array, y: number) => {
        const i = Math.min(pitches.length - 1, Math.floor(y / band));
        const isGap = y - i * band < dpi * 0.02;
        for (let x = 0; x < width; x++) {
            const o = (setup.mirror ? width - 1 - x : x) * 3;
            row[o] = row[o + 1] = row[o + 2] = x < text.width ? words[(y * text.width + x) * 4] : isGap ? 255 : rows[i][x];
        }
    };
    return writePage(setup, sizes, width, height, fill, progress);
}
