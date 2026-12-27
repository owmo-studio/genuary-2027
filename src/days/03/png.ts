/**
 * Writes a PNG a few rows at a time, so a print can be far larger than any canvas a browser allows.
 * It also records the resolution, which is what makes the file open at its real size.
 */
const table = Uint32Array.from({length: 256}, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
});

function chunk(name: string, data: Uint8Array) {
    const out = new Uint8Array(data.length + 12);
    const view = new DataView(out.buffer);
    view.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) out[4 + i] = name.charCodeAt(i);
    out.set(data, 8);
    let crc = 0xffffffff;
    for (let i = 4; i < data.length + 8; i++) crc = table[(crc ^ out[i]) & 255] ^ (crc >>> 8);
    view.setUint32(data.length + 8, (crc ^ 0xffffffff) >>> 0);
    return out;
}

/** @param fill Writes one row of RGB. */
export async function writePng(width: number, height: number, dpi: number, fill: (row: Uint8Array, y: number) => void, progress?: (done: number) => void) {
    const header = new Uint8Array(13);
    const view = new DataView(header.buffer);
    view.setUint32(0, width);
    view.setUint32(4, height);
    header.set([8, 2, 0, 0, 0], 8);
    const physical = new Uint8Array(9);
    const perMetre = Math.round(dpi / 0.0254);
    new DataView(physical.buffer).setUint32(0, perMetre);
    new DataView(physical.buffer).setUint32(4, perMetre);
    physical[8] = 1;

    const parts: BlobPart[] = [Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', header), chunk('sRGB', Uint8Array.of(0)), chunk('pHYs', physical)];
    const zip = new CompressionStream('deflate');
    const collect = (async () => {
        const reader = zip.readable.getReader();
        for (let next = await reader.read(); !next.done; next = await reader.read()) parts.push(chunk('IDAT', next.value));
    })();

    const writer = zip.writable.getWriter();
    const stride = width * 3;
    const batch = Math.max(1, Math.floor(4e6 / stride));
    let above = new Uint8Array(stride);
    let row = new Uint8Array(stride);
    for (let top = 0; top < height; top += batch) {
        const rows = Math.min(batch, height - top);
        const block = new Uint8Array(rows * (stride + 1));
        for (let i = 0; i < rows; i++) {
            fill(row, top + i);
            // Store the difference from the row above. Strips run down the page, so most of it is close to zero.
            const at = i * (stride + 1);
            block[at] = 2;
            for (let x = 0; x < stride; x++) block[at + 1 + x] = row[x] - above[x];
            [above, row] = [row, above];
        }
        await writer.write(block);
        progress?.((top + rows) / height);
    }
    await writer.close();
    await collect;
    parts.push(chunk('IEND', new Uint8Array(0)));
    return new Blob(parts, {type: 'image/png'});
}
