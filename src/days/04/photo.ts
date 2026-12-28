import type {Look} from './look';
import {EXPOSURES} from './exposure';
import {GRAINS_PER_INCH} from './grains';
import type {Lens} from './lens';

/** A photo that's ready to expose. */
export interface Photo {
    name: string;
    /** Upside down, because the plate counts from the bottom up. */
    image: ImageBitmap;
    /** The size to render it at, in pixels: the photo's own, unless it was too big. */
    size: [number, number];
    isShrunk: boolean;
}

/** The longest side to render. Bigger ones could run out of graphics memory. */
const LONGEST = 4096;

/** Reads a photo without sending it anywhere. */
export async function readPhoto(name: string, blob: Blob): Promise<Photo> {
    const full = await createImageBitmap(blob);
    const scale = Math.min(1, LONGEST / Math.max(full.width, full.height));
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [full.width, full.height].map(side => Math.max(1, Math.round(side * scale)));
    const ctx = canvas.getContext('2d')!;
    // See-through parts let all the light in.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.setTransform(1, 0, 0, -1, 0, canvas.height);
    ctx.drawImage(full, 0, 0, canvas.width, canvas.height);
    full.close();
    return {name, image: await createImageBitmap(canvas), size: [canvas.width, canvas.height], isShrunk: scale < 1};
}

/** How big the picture prints, in inches. This sets the grain too: a real plate has the same number of grains to the inch at any size. */
export const inches = ({size}: Photo, dpi: number) => size.map(side => side / dpi) as [number, number];

/** The lens that takes the photo. Only slightly soft, so that details stay clear. */
export const LENS: Lens = {soft: 0.00025, edge: 0.001, glow: 0.08, wide: 0.014, dim: 0.3};

/** The whole plate, seen straight on. The dyes are fresh and deep, and the silver responds like an old plate's. */
export const wholePlate = (photo: Photo, dpi: number): Look => ({
    plate: inches(photo, dpi),
    middle: [0.5, 0.5],
    tall: inches(photo, dpi)[1] * GRAINS_PER_INCH,
    light: 29.8,
    lamp: [1.006, 1, 1.015],
    exposure: EXPOSURES.old,
    dyes: 'fresh',
    depth: 1.2,
});
