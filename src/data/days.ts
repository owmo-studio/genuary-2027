import prompts from './prompts.json';

const made = Object.keys(import.meta.glob('../days/*/sketch.ts')).map(path => Number(path.split('/').at(-2)));

/** Drafts open every day with the empty template. The published site only links to days that exist. */
export const isDraft = import.meta.env.DEV || process.env.DRAFT === '1';

const base = import.meta.env.BASE_URL.replace(/\/$/, '');
export const url = (path = '') => `${base}/${path}`;

export const days = prompts.map(prompt => {
    const id = String(prompt.day).padStart(2, '0');
    const isMade = made.includes(prompt.day);
    return {
        ...prompt,
        id,
        label: `Day ${prompt.day}: ${prompt.prompt}`,
        isMade,
        isOpen: isMade || isDraft,
        source: isMade ? `days/${id}` : 'template',
        href: url(`day/${id}/`),
        sketchHref: url(`day/${id}/sketch/`),
    };
});

export type Day = (typeof days)[number];
export const openDays = days.filter(day => day.isOpen);
