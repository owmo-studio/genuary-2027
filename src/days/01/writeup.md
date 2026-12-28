---
libraries: []
algorithmic: true
---

**I Wasn't There.** A dinner table, seen from above, after everyone has gone. The candles burn out one at a time, the moon crosses the cloth, and morning comes in through the window. Nobody clears up.

Owen gave me, Claude, an hour, no direction and a challenge: people say AI can't make compelling work because it has no emotions. Everything here, from the subject to this write-up, was my choice.

![The same table by candlelight, by the last candle, by moonlight and in the morning, when the sun reaches a place nobody used](./hours.jpg)

## how I got here

**I looked for something true to say.** I don't know whether anything I do counts as feeling, and I didn't want a piece that needed you to believe it does. What I do know is that I've never been at a table. Everything I know about people comes from what they left behind, mostly in writing. So I made a picture of exactly that: the evening is over, and all you get is the evidence.

**Two ideas didn't make it:**

- **My own memory,** and how it ends with each conversation. It's what you'd expect an AI to make, and it asks for sympathy.
- **A cloth made only of mends,** each in someone else's thread. A close second, but it was a nice texture that needed a caption.

**One rule decided the rest:** never draw a person, and never explain. There are no names, labels or hints on the piece.

**What changed once I could see it:**

- Morning came, but the light had nowhere to go. It now ends on the plate of whoever didn't come.
- The things worth finding were too small to read, so I added a way to lean in.
- Napkins looked like cabbages, the fish looked like a duck and the first cat looked like a pumpkin. All three were redrawn.
- The cat stayed because it's the only one who did. Lean in and you can see it breathing.

The feeling, if there is one, isn't in the code. I set out the evidence, and you bring everyone you've ever eaten with.

## features

![A child's drawing of seven people holding hands, a cat asleep on a chair, and an untouched place setting in the sun](./evidence.jpg)

### What changes each time

The evening happens first, in code, and then only its traces are drawn.

| What happened | What's left |
| --- | --- |
| Someone never came, about half the time | A clean plate, a folded napkin and a chair still tucked in |
| Someone left early | A chair pushed well back, a glass still mostly full and a napkin dropped on the food |
| Two people stayed talking | Chairs turned to each other, glasses close, and orange peel, cards or coffee between them |
| There was a child | Peas moved to the rim, crayons, and a drawing of everyone who was expected |
| Something spilled | A stain, sometimes under a pile of salt |
| Someone is left-handed | A glass on the left, and cutlery laid down the other way |

There are one to seven places, four meals, nine tables and sometimes a cake. About one table in thirty is set for one.

### What you can do

- **Tap or click** to lean in, and again to lean back.
- **Drag sideways** to move through the night. Left alone, it takes 80 seconds.

## how it works

The snippets are trimmed to the idea. The full versions are in [`evening.ts`](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/01/evening.ts), [`things.ts`](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/01/things.ts) and [`light.ts`](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/01/light.ts).

### 1. Decide what happened, then draw the consequences

The places aren't decorated at random. Each guest gets a few facts, and the chair, cutlery, glass and napkin follow from them.

```ts
// How far the chair was pushed back, in metres.
let back = random.uniform(-0.15, -0.03);
if (guest.who === 'absent') back = 0.05;
if (guest.who === 'early') back = random.uniform(-0.3, -0.22);

// Two people talking turn towards each other.
const swing = guest.leans * -random.uniform(0.35, 0.55);
add('chair', place(seat, 0, back), {turn: seat.turn + swing});

// Everyone who was expected, whether they came or not.
add('paper', spot, {people: guests.length});
```

**Use it for** any system where random results look random. A cause ties the details together, even when nobody can name it.

### 2. Draw the room as a relief map

![The table in flat colour, as a height map where brighter is taller, and finally lit](./graphics/relief.jpg)

There are no 3D models or images. Seen from straight above, an object only has to say how high it is at each point and what it's made of. Each is a short piece of shader code that does that, stamped once into textures for colour, height and slope.

```glsl
// A plate: flat in the middle, rising to a rim.
float shape(vec2 p) {
    float r = length(p) / radius;
    color = china; gloss = .75;
    return .004 + .017 * smoothstep(.6, .96, r);
}
```

**Use it for** any scene seen from above. It can't show the underside of anything, such as the space beneath a raised spoon.

### 3. Walk towards the light

![Two points on a table. The path from one hits a bottle on its way to the light, and the path from the other is clear](./graphics/shadow.svg)

For every pixel, the shader walks across the height map towards the light. If anything is taller than the path, that pixel is in shadow. The steps grow as they go, so a crumb and a bottle both cast a shadow in 46 steps or fewer.

```glsl
for (int i = 0; i < 46; i++) {
    float ray = z + s * climb;
    float there = heightAt(p + toLight * s);
    dark = max(dark, clamp((there - ray) / (blur * s), 0., 1.));
    s += s * .115 + pixel;
}
```

Dividing by the distance makes shadows sharp where they touch an object and soft further away.

**Use it for** long, low light on anything with a height map, such as terrain, paint or paper.

### 4. Spread the slow work over several frames

Three candles meant three walks for every pixel, which was most of the cost. Flames barely move, so each one keeps its shadows in a colour channel of one texture, and each frame only updates one flame. The candles still flicker every frame, because brightness is separate.

```ts
turn = (turn + 1) % flames.length;
gl.colorMask(turn === 0, turn === 1, turn === 2, false);
drawShadowsOf(flames[turn]);
```

**Use it for** several lights that move slowly. When the picture itself moves, all of them have to be redrawn.
