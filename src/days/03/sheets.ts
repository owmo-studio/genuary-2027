/** Lenses and print sizes. Every figure is one a maker or seller publishes, except `distance`, which is a starting point. */
export interface Sheet {
    id: string;
    name: string;
    group: string;
    /** Lenses per inch. */
    lpi: number;
    /** Full viewing angle in degrees. The views repeat beyond it. */
    angle: number;
    /** Thickness in inches. */
    thickness: number;
    /** Usual viewing distance in inches. */
    distance: number;
    goodFor: string;
    /** The pitch the seller measured for printing, in lines per inch. Without one, it's worked out from the viewing distance. */
    tested?: number;
}

const HAND = 14;

export const SHEETS: Sheet[] = [
    {id: '3dr-50', group: '3DReactions', name: '50 LPI', lpi: 50, angle: 54, thickness: 0.0275, distance: HAND, goodFor: 'flips and motion'},
    {id: '3dr-52', group: '3DReactions', name: '52 LPI', lpi: 52, angle: 51, thickness: 0.024, distance: HAND, goodFor: 'flips and motion', tested: 51.93},
    {id: 'vt-60-3d', group: 'VueThru', name: '60 LPI 3D', lpi: 60, angle: 35, thickness: 0.028, distance: HAND, goodFor: '3D'},
    {id: 'pacur-40', group: 'Pacur Lenstar Plus', name: '40 LPI VLF', lpi: 40, angle: 49, thickness: 0.033, distance: 36, goodFor: 'larger prints'},
    {id: 'pacur-50', group: 'Pacur Lenstar Plus', name: '50 LPI Motion', lpi: 50, angle: 54, thickness: 0.024, distance: HAND, goodFor: 'motion'},
    {id: 'pacur-62', group: 'Pacur Lenstar Plus', name: '62 LPI Poster', lpi: 62, angle: 42, thickness: 0.027, distance: 24, goodFor: 'posters and displays'},
    {id: 'pacur-75', group: 'Pacur Lenstar Plus', name: '75 LPI Universal', lpi: 75, angle: 49, thickness: 0.018, distance: HAND, goodFor: 'all effects'},
    {id: 'pacur-100-3d', group: 'Pacur Lenstar Plus', name: '100 LPI 3D', lpi: 100, angle: 31, thickness: 0.0215, distance: HAND, goodFor: '3D only'},
    {id: 'pacur-100', group: 'Pacur Lenstar Plus', name: '100 LPI TRU', lpi: 100, angle: 47, thickness: 0.014, distance: HAND, goodFor: 'special effects'},
    {id: 'dp-20-3d', group: 'DP Lenticular', name: '20 LPI 3D', lpi: 20, angle: 37, thickness: 0.118, distance: 96, goodFor: 'large 3D prints'},
    {id: 'dp-20', group: 'DP Lenticular', name: '20 LPI Motion', lpi: 20, angle: 54, thickness: 0.0768, distance: 96, goodFor: 'large flips and motion'},
    {id: 'dp-28-3d', group: 'DP Lenticular', name: '28 LPI 3D', lpi: 28, angle: 37, thickness: 0.0846, distance: 72, goodFor: 'medium to large 3D prints'},
    {id: 'dp-50-3d', group: 'DP Lenticular', name: '50 LPI 3D', lpi: 50, angle: 41, thickness: 0.034, distance: 24, goodFor: '3D', tested: 49.95},
    {id: 'dp-50', group: 'DP Lenticular', name: '50 LPI Motion', lpi: 50, angle: 54, thickness: 0.024, distance: HAND, goodFor: 'motion and portraits', tested: 49.95},
    {id: 'dp-60', group: 'DP Lenticular', name: '60 LPI Poster', lpi: 60, angle: 39, thickness: 0.03, distance: 24, goodFor: '3D, flips and motion'},
];

/** Print sizes in inches, short side first. */
export const SIZES: {id: string; name: string; size: [number, number]}[] = [
    {id: '4x6', name: '4 × 6 in', size: [4, 6]},
    {id: '5x7', name: '5 × 7 in', size: [5, 7]},
    {id: '8x10', name: '8 × 10 in', size: [8, 10]},
    {id: '11x14', name: '11 × 14 in', size: [11, 14]},
    {id: '16x20', name: '16 × 20 in', size: [16, 20]},
    {id: 'a5', name: 'A5, 148 × 210 mm', size: [148 / 25.4, 210 / 25.4]},
    {id: 'a4', name: 'A4, 210 × 297 mm', size: [210 / 25.4, 297 / 25.4]},
    {id: 'a3', name: 'A3, 297 × 420 mm', size: [297 / 25.4, 420 / 25.4]},
];

/** Paper a printer takes, in inches, short side first. */
export const PAPERS: {id: string; name: string; size: [number, number]}[] = [
    {id: '4x6', name: '4 × 6 in', size: [4, 6]},
    {id: '5x7', name: '5 × 7 in', size: [5, 7]},
    {id: '8x10', name: '8 × 10 in', size: [8, 10]},
    {id: 'letter', name: 'Letter, 8.5 × 11 in', size: [8.5, 11]},
    {id: 'legal', name: 'Legal, 8.5 × 14 in', size: [8.5, 14]},
    {id: '11x14', name: '11 × 14 in', size: [11, 14]},
    {id: 'tabloid', name: 'Tabloid, 11 × 17 in', size: [11, 17]},
    {id: '13x19', name: '13 × 19 in', size: [13, 19]},
    {id: 'a5', name: 'A5, 148 × 210 mm', size: [148 / 25.4, 210 / 25.4]},
    {id: 'a4', name: 'A4, 210 × 297 mm', size: [210 / 25.4, 297 / 25.4]},
    {id: 'a3', name: 'A3, 297 × 420 mm', size: [297 / 25.4, 420 / 25.4]},
];

/** Dots per inch. Matching the printer's own setting keeps it from rescaling the strips. */
export const RESOLUTIONS = [300, 360, 600, 720, 1200, 1440];
