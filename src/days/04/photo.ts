import type {Look} from './look';
import {EXPOSURES} from './exposure';
import {GRAINS_PER_INCH} from './grains';

/** A photo that's ready to expose, with the plate that fits it. */
export interface Photo {
    name: string;
    /** Upside down, because the plate counts from the bottom up. */
    image: ImageBitmap;
    /** The plate's size in inches. The long side is always 6, and the short side follows the photo, so nothing is cropped. */
    plate: [number, number];
}

const LONG_SIDE = 6;
const MOST_PIXELS = 4096;

/** Reads a photo without sending it anywhere. */
export async function readPhoto(name: string, blob: Blob): Promise<Photo> {
    const full = await createImageBitmap(blob);
    const scale = Math.min(1, MOST_PIXELS / Math.max(full.width, full.height));
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [full.width, full.height].map(side => Math.max(1, Math.round(side * scale)));
    const ctx = canvas.getContext('2d')!;
    // See-through parts let all the light in.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.setTransform(1, 0, 0, -1, 0, canvas.height);
    ctx.drawImage(full, 0, 0, canvas.width, canvas.height);
    const inches = LONG_SIDE / Math.max(full.width, full.height);
    const plate = [full.width, full.height].map(side => Math.max(0.5, Math.round(side * inches * 100) / 100)) as [number, number];
    full.close();
    return {name, image: await createImageBitmap(canvas), plate};
}

/** The whole plate, seen straight on: exposed through fresh dyes, and looked at once they have worn. */
export const wholePlate = ({plate}: Photo): Look => ({
    plate,
    middle: [0.5, 0.5],
    tall: plate[1] * GRAINS_PER_INCH,
    light: 23.5,
    exposure: EXPOSURES.worn,
    dyes: 'worn',
});
