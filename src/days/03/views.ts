/** One picture in the sequence. */
export interface View {
    name: string;
    blob: Blob;
    image: ImageBitmap;
    thumb: string;
}

const order = new Intl.Collator('en', {numeric: true, sensitivity: 'base'});

/** Reads pictures and puts them in filename order, so view_2 comes before view_10. */
export async function readViews(files: {name: string; blob: Blob}[]) {
    const failed: string[] = [];
    const views = await Promise.all(files.map(async ({name, blob}): Promise<View | undefined> => {
        try {
            // The preview never needs more than this. The export goes back to the original file.
            const full = await createImageBitmap(blob);
            const scale = Math.min(1, 1600 / Math.max(full.width, full.height));
            const image = scale === 1 ? full : await createImageBitmap(full, {resizeWidth: Math.round(full.width * scale), resizeHeight: Math.round(full.height * scale), resizeQuality: 'high'});
            if (image !== full) full.close();
            const canvas = document.createElement('canvas');
            [canvas.width, canvas.height] = [112, 112];
            const side = Math.min(image.width, image.height);
            const ctx = canvas.getContext('2d')!;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 112, 112);
            return {name, blob, image, thumb: canvas.toDataURL('image/jpeg', 0.8)};
        } catch {
            failed.push(name);
        }
    }));
    return {views: views.filter(view => !!view).sort((a, b) => order.compare(a.name, b.name)), failed};
}

/** Says what the sequence looks like, and what might be wrong with it. */
export function describe(views: View[]): {summary: string; problem?: string} {
    if (!views.length) return {summary: 'No images yet'};
    if (views.length === 1) return {summary: '1 image', problem: 'Add at least one more. A lens needs something to change to.'};
    const [first, last] = [views[0], views.at(-1)!].map(({name}) => name.replace(/\.\w+$/, ''));
    const summary = `${views.length} images, ${first} to ${last}`;
    const shapes = views.map(({image}) => image.width / image.height);
    if (Math.max(...shapes) / Math.min(...shapes) > 1.01) return {summary, problem: 'These aren’t all the same shape, so they may not line up.'};
    const parts = views.map(({name}) => /^(.*?)(\d+)\D*$/.exec(name));
    const isNumbered = parts.every(part => part && part[1] === parts[0]![1]);
    if (isNumbered) {
        const numbers = parts.map(part => Number(part![2]));
        const [low, high] = [Math.min(...numbers), Math.max(...numbers)];
        const missing = high - low < 200 ? Array.from({length: high - low + 1}, (_, i) => low + i).filter(n => !numbers.includes(n)) : [];
        // A regular step, such as every second frame, isn't a gap.
        const sorted = [...numbers].sort((a, b) => a - b);
        const isStepped = sorted.every((n, i) => !i || n - sorted[i - 1] === sorted[1] - sorted[0]);
        if (missing.length && !isStepped) return {summary, problem: `The numbering skips ${missing.slice(0, 4).join(', ')}${missing.length > 4 ? ' and more' : ''}.`};
    }
    return {summary};
}
