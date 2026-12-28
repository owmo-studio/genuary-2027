import type {Random} from '@owmo/engine';
import {makeHome, type Occasion, type Plan} from './evening';

// Two people have dinner. Everything after that is years.

/**
 * The evenings of one life together, in order, forever. When one runs out, somebody else's begins.
 * Every evening knows what kind it was and who came, and nothing on screen ever says so.
 */
export function makeYears(random: Random): (evening: number) => Plan {
    const plans: Plan[] = [];
    let lives = 0;

    function live(luck: Random) {
        const before = makeHome(luck.fork('before'));
        const home = makeHome(luck.fork('home'), true);
        const hasCat = luck.chance(0.65);
        const add = (occasion: Occasion, count: number, more: Partial<Plan> = {}) => {
            plans.push({occasion, count, home, cat: hasCat && luck.chance(0.75), child: false, absent: false, ...more});
        };
        const maybe = (chance: number, ...evening: Parameters<typeof add>) => luck.chance(chance) && add(...evening);

        // How it starts.
        add('date', 2, {home: before, cat: false});
        add('moving', 2, {cat: hasCat});

        // Friends, while there's time for friends.
        add('supper', luck.integer(4, 6));
        maybe(0.6, 'cards', 4);

        // Then somebody small arrives, or doesn't.
        const child = luck.chance(0.75);
        if (child) {
            add('birthday', luck.integer(4, 6), {child});
            maybe(0.7, 'supper', luck.integer(4, 7), {child});
        }
        maybe(0.6, 'argument', luck.integer(3, 5), {child});
        add('supper', luck.integer(5, 7), {child: child && luck.chance(), absent: luck.chance(0.35)});

        // How it ends.
        const ending = luck.selection.weightedPick([{value: 'alone', weight: 45}, {value: 'everyone', weight: 30}, {value: 'two', weight: 25}]);
        if (ending === 'everyone') {
            // Three generations, if it went that way.
            add('birthday', 7, {child: true});
        } else if (ending === 'two') {
            add('date', 2);
        } else {
            // One place is still laid. The next time it isn't.
            add('supper', 2, {absent: true, cat: hasCat});
            add('alone', 1, {cat: hasCat});
        }
    }

    return evening => {
        while (plans.length <= evening) live(random.fork(`life ${lives++}`));
        return plans[evening];
    };
}
