/** A 5 × 7 bitmap font. Each glyph is five columns of hex, with the top pixel in the lowest bit. */
const GLYPHS =
    '0000000000 00005F0000 0007000700 147F147F14 242A7F2A12 2313086462 3649562050 0005030000 001C224100 0041221C00 2A1C7F1C2A 08083E0808 00A0600000 0808080808 0060600000 2010080402 ' +
    '3E5149453E 00427F4000 4261514946 2141454B31 1814127F10 2745454539 3C4A494930 0171090503 3649494936 064949291E 0036360000 0056360000 0008142241 1414141414 4122140800 0201510906 ' +
    '324979413E 7E1111117E 7F49494936 3E41414122 7F4141413E 7F49494941 7F09090901 3E4149497A 7F0808087F 00417F4100 2040413F01 7F08142241 7F40404040 7F020C027F 7F0408107F 3E4141413E ' +
    '7F09090906 3E4151215E 7F09192946 4649494931 01017F0101 3F4040403F 1F2040201F 3F4038403F 6314081463 0708700807 6151494543 007F414100 0204081020 0041417F00 0402010204 4040404040 ' +
    '0001020400 2054545478 7F48444438 3844444428 384444487F 3854545418 087E090102 18A4A4A47C 7F08040478 00447D4000 4080847D00 7F10284400 00417F4000 7C04180478 7C08040478 3844444438 ' +
    'FC24242418 18242418FC 7C08040408 4854545424 043F444020 3C4040207C 1C2040201C 3C4030403C 4428102844 1CA0A0A07C 4464544C44 0008364100 00007F0000 0041360800 0201020402';

const font = GLYPHS.split(' ').map(hex => {
    let columns = hex.match(/../g)!.map(pair => parseInt(pair, 16));
    // Trimming the empty columns makes the spacing proportional.
    while (columns.length > 1 && !columns[0]) columns = columns.slice(1);
    while (columns.length > 1 && !columns.at(-1)) columns = columns.slice(0, -1);
    return columns.length === 1 && !columns[0] ? [0, 0] : columns;
});

const glyph = (character: string) => font[character.charCodeAt(0) - 32] ?? font[31];

export const textWidth = (text: string, bold = false) => [...text].reduce((sum, c) => sum + glyph(c).length + (bold ? 2 : 1), -1);

/** Calls back once for each lit pixel, so text can become any kind of shape. */
export function eachPixel(text: string, visit: (x: number, y: number) => void) {
    let pen = 0;
    for (const character of text) {
        const columns = glyph(character);
        columns.forEach((bits, x) => {
            for (let y = 0; y < 8; y++) if (bits & (1 << y)) visit(pen + x, y);
        });
        pen += columns.length + 1;
    }
}

export interface TextOptions {
    bold?: boolean;
    align?: 'left' | 'center' | 'right';
    /** Cuts the text off with an ellipsis. */
    max?: number;
}

export function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, color: string, {bold = false, align = 'left', max}: TextOptions = {}) {
    if (max && textWidth(value, bold) > max) {
        while (value && textWidth(value + '...', bold) > max) value = value.slice(0, -1);
        value += '...';
    }
    const width = textWidth(value, bold);
    let pen = Math.round(x - (align === 'center' ? width / 2 : align === 'right' ? width : 0));
    ctx.fillStyle = color;
    for (const character of value) {
        const columns = glyph(character);
        columns.forEach((bits, column) => {
            for (let row = 0; row < 8; row++) {
                if (!(bits & (1 << row))) continue;
                let end = row;
                while (bits & (1 << (end + 1))) end++;
                ctx.fillRect(pen + column, y + row, bold ? 2 : 1, end - row + 1);
                row = end;
            }
        });
        pen += columns.length + (bold ? 2 : 1);
    }
}
