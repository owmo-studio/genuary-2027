import type {Random} from '@owmo/engine';

export type Wallpaper = 'memphis' | 'paper' | 'split' | 'grid' | 'cup' | 'sky' | 'tiles';

export interface Theme {
    name: string;
    /** Wallpaper background, and a second tone for its pattern. */
    desk: [string, string];
    /** Window title bars run from the first colour to the second. */
    title: [string, string];
    titleInk: string;
    face: string;
    light: string;
    shade: string;
    accents: string[];
    walls: Wallpaper[];
}

// Colours stay on the 216-colour web palette, so flat areas pass through the dithering untouched.
const themes: Theme[] = [
    {
        name: 'Standard',
        desk: ['#009999', '#006666'],
        title: ['#000099', '#3399ff'],
        titleInk: '#ffffff',
        face: '#cccccc',
        light: '#ffffff',
        shade: '#666666',
        accents: ['#ffcc00', '#ff3399', '#00cccc', '#ff6633', '#ffffff'],
        walls: ['memphis', 'split', 'cup', 'tiles', 'sky'],
    },
    {
        name: 'Arcade',
        desk: ['#330066', '#660099'],
        title: ['#9900ff', '#ff3399'],
        titleInk: '#ffffff',
        face: '#ccccff',
        light: '#ffffff',
        shade: '#6666cc',
        accents: ['#ffff33', '#ff33cc', '#00ffcc', '#33ccff', '#ffffff'],
        walls: ['memphis', 'grid', 'tiles'],
    },
    {
        name: 'Bubble',
        desk: ['#33ccff', '#0099ff'],
        title: ['#ff33cc', '#ffcc33'],
        titleInk: '#330033',
        face: '#ffccff',
        light: '#ffffff',
        shade: '#996699',
        accents: ['#ffff33', '#ff3399', '#9933ff', '#00cc99', '#ffffff'],
        walls: ['memphis', 'sky', 'grid', 'split'],
    },
    {
        name: 'Loose leaf',
        desk: ['#ffffff', '#999999'],
        title: ['#009999', '#663399'],
        titleInk: '#ffffff',
        face: '#cccccc',
        light: '#ffffff',
        shade: '#666666',
        accents: ['#33cccc', '#ff6699', '#ffcc33', '#6666cc', '#ff6633'],
        walls: ['paper', 'cup'],
    },
    {
        name: 'Recess',
        desk: ['#ff3366', '#cc0033'],
        title: ['#663399', '#00cccc'],
        titleInk: '#ffffff',
        face: '#cccccc',
        light: '#ffffff',
        shade: '#666666',
        accents: ['#ffcc00', '#00cccc', '#663399', '#33cc66', '#ffffff'],
        walls: ['split', 'memphis', 'tiles'],
    },
    {
        name: 'Mustard',
        desk: ['#ffcc00', '#ff9900'],
        title: ['#ff0000', '#ff0000'],
        titleInk: '#ffffff',
        face: '#ffff99',
        light: '#ffffff',
        shade: '#996600',
        accents: ['#ff0000', '#000000', '#ffffff', '#0066cc', '#ff6600'],
        walls: ['tiles', 'split', 'memphis'],
    },
];

const weights = [4, 4, 3, 3, 3, 1.5];

export function pickTheme(random: Random) {
    const theme = random.selection.weightedPick(themes.map((value, i) => ({value, weight: weights[i]})));
    return {theme, wallpaper: random.pick(theme.walls)};
}
