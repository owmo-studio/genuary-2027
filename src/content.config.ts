import {defineCollection} from 'astro:content';
import {glob} from 'astro/loaders';
import {z} from 'astro/zod';

const writeups = defineCollection({
    loader: glob({
        base: './src',
        pattern: ['days/*/writeup.md', 'template/writeup.md'],
        generateId: ({entry}) => entry.replace(/\/writeup\.md$/, ''),
    }),
    schema: z.object({
        /** Libraries used on top of @owmo/engine. */
        libraries: z.array(z.string()).default([]),
        /** Works that make something new on every refresh. The day's page tags them as algorithmic art, and its refresh button says so. */
        algorithmic: z.boolean().default(false),
    }),
});

export const collections = {writeups};
