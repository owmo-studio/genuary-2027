import {clamp} from './score.ts';

export const maxSpeed = 3;
export const sweep = .75 * Math.PI;
export const dialAngle = (speed: number) => (speed / maxSpeed * 2 - 1) * sweep;

// Centres of the two drive pulleys, measured along their common slot.
export const postTravel = 35;
const pitch = 66;
export const postX = (trim: number) => -pitch - trim * postTravel;
export const postY = (trim: number) => pitch + trim * postTravel;
export const endOfScale = 341;

// The belt takes up part of a commanded step before the load moves.
// Keep the lag and velocity in real time, independent of the motor clock.
class Spring {
    lag = 0;
    velocity = 0;

    follow(travel: number, dt: number, play: number, frequency: number) {
        const before = this.lag;
        this.lag -= travel * play;
        const rate = frequency * (1 - .45 * play);
        this.velocity -= (rate * rate * this.lag + rate * (.72 - .47 * play) * this.velocity) * dt;
        this.lag += this.velocity * dt;
        return travel + this.lag - before;
    }
}

export class Drive {
    speed = 1;
    xTrim = 0;
    yTrim = 0;
    leftStop = -endOfScale;
    rightStop = endOfScale;
    rotation = 0;
    private order: number;
    private readonly slide = new Spring();
    private readonly feed = new Spring();

    constructor(start: number) {
        this.order = start;
    }

    // Each post sets the throw of one axis. They share a belt, so the
    // distance between them sets a third quantity: the play on reversal.
    get slack() {
        return Math.max(0, (2 * pitch - (postY(this.yTrim) - postX(this.xTrim))) / (2 * postTravel));
    }

    private get target() {
        return clamp(this.order, this.leftStop, this.rightStop);
    }

    get position() {
        return clamp(this.target + this.slide.lag, this.leftStop - 25, this.rightStop + 25);
    }

    step(dx: number, dy: number, dt: number, load: number) {
        const previous = this.target;
        const requested = dx * (1 + .55 * this.xTrim);
        const wasFree = this.order === previous;
        // Beyond the end of the slide the clutch slips, rather than storing
        // an unlimited amount of travel when someone keeps changing ratios.
        this.order = clamp(this.order + requested, -400, 400);
        const travel = this.target - previous;

        // At a stop the motor can still wind the belt. The plunger absorbs
        // the impact, with a little of it transmitted to the cross-feed.
        if (wasFree && this.order !== this.target) {
            const impact = clamp(requested / dt, -900, 900);
            this.slide.velocity += impact * .85;
            this.feed.velocity += impact * .23;
        }
        const stress = Math.max(0, this.speed - 1) * .075 + Math.max(0, load - 1) * .12;
        const play = clamp(this.slack * (1 + stress * 2) + stress, 0, 1);
        this.slide.follow(travel, dt, play, 34);
        const feed = this.feed.follow(dy * (1 + .65 * this.yTrim), dt, play, 28);
        this.rotation = (this.rotation + dt * this.speed * 3.6) % (Math.PI * 2);
        return feed;
    }
}
