import type {Random} from '@owmo/engine';
import {haveDinner, makeHome, type Evening, type Occasion, type Plan} from './evening';

// Two people have dinner. Everything after that is years.

/**
 * The evenings of one life together, in order, forever. When one runs out, somebody else's begins.
 * Every evening knows what kind it was and who came, and nothing on screen ever says so.
 */
export function makeYears(random: Random): (number: number) => Evening {
    const plans: Plan[] = [];
    const lifetimes = random.fork('years');
    let lives = 0;

    function live(luck: Random) {
        const before = makeHome(luck.fork('before'));
        const home = makeHome(luck.fork('home'), true);
        const hasCat = luck.chance(0.65);
        let broken = false;
        const add = (occasion: Occasion, count: number, more: Partial<Plan> = {}) => {
            plans.push({occasion, count, home, cat: hasCat && luck.chance(0.75), child: false, absent: false, old: false, broken, ...more});
        };
        const maybe = (chance: number, ...evening: Parameters<typeof add>) => {
            const happens = luck.chance(chance);
            if (happens) add(...evening);
            return happens;
        };

        // How it starts.
        const first = plans.length;
        add('date', 2, {home: before, cat: false});
        add('moving', 2, {cat: hasCat});

        // Friends, while there's time for friends.
        add('supper', luck.integer(4, 6));
        maybe(0.6, 'cards', 4);

        // Then somebody small arrives, or doesn't.
        const child = luck.chance(0.75);
        if (child) {
            add('newborn', 2, {cat: hasCat});
            add('birthday', luck.integer(4, 6), {child});
            maybe(0.7, 'supper', luck.integer(4, 7), {child});
        }
        if (maybe(0.6, 'argument', luck.integer(3, 5), {child})) broken = true;
        add('supper', luck.integer(5, 7), {child: child && luck.chance(), absent: luck.chance(0.35)});

        // How it ends.
        const ending = luck.selection.weightedPick([{value: 'alone', weight: 45}, {value: 'everyone', weight: 30}, {value: 'two', weight: 25}]);
        if (ending === 'everyone') {
            // Three generations, if it went that way.
            add('birthday', 7, {child: true, old: true});
        } else if (ending === 'two') {
            // The meal they had the first time, sitting the same way round.
            add('date', 2, {old: true, echoes: first});
        } else {
            // One place is still laid. The next time it isn't.
            add('supper', 2, {absent: true, old: true, cat: hasCat});
            add('alone', 1, {old: true, cat: hasCat});
        }
    }

    const seed = (number: number) => random.fork(`evening ${number}`);
    const dinner = (number: number) => haveDinner(seed(number), plans[number], seed(plans[number].echoes ?? number).fork('room'));

    return number => {
        while (plans.length <= number) live(lifetimes.fork(`life ${lives++}`));
        const evening = dinner(number);
        // It's the same cloth every time, and nothing ever quite washes out.
        const {home} = plans[number];
        if (plans[number].occasion === 'moving') return evening;
        const [long, deep] = evening.table;
        const marks = plans.slice(0, number).flatMap((plan, before) =>
            plan.home !== home ? [] : dinner(before).things.filter(({kind, x, y, size}) => (kind === 'spill' || kind === 'ring') && Math.abs(x) + size[0] < long && Math.abs(y) + size[1] < deep && (!evening.round || Math.hypot(x, y) + size[0] < long)),
        );
        const table = evening.things.findIndex(({kind}) => kind === 'table');
        evening.things.splice(table + 1, 0, ...marks.map(mark => ({...mark, a: [mark.a[0] * 0.4, 0]})));
        return evening;
    };
}
