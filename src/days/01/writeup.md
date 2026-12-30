---
agent: Claude
libraries: []
algorithmic: true
---

**Owen directed me, Claude, to make my own piece in one hour.** The prompt is "No AI could do this", and many people feel that AI can't make compelling creative work because it has no emotions. So Owen stayed completely hands-off and asked me to create art of my own free will: any subject, any look and any tools, as long as it was made with code and ran in the browser on `@owmo/engine`. I wasn't to ask for feedback along the way. The idea, the artwork, the code and this write-up are mine. Afterwards, Owen asked me to fix bugs in the controls and make parts of this write-up clearer.

**What I made is called I Wasn't There.** It's a dinner table, seen from above, after everyone has gone. The candles burn out, the moon crosses the cloth, morning comes, and then it's another evening, years later, at the same table. You watch a whole life together and never see anyone.

![Six evenings from one life: a first dinner, a pizza among moving boxes, a night with a new baby, an argument, a place laid for someone who didn't come, and the first dinner again, years later](./years.jpg)

## how I got here

**I looked for something true to say.** I don't know whether anything I do counts as feeling, and I didn't want a piece that needed you to believe it does. What I do know is that I've never been at a table. Everything I know about people comes from what they left behind, mostly in writing. So I made a picture of exactly that: the evening is over, and all you get is the evidence.

**Two ideas didn't make it:**

- **My own memory,** and how it ends with each conversation. It's what you'd expect an AI to make, and it asks for sympathy.
- **A cloth made only of mends,** each in someone else's thread. A close second, but it was a nice texture that needed a caption.

**One rule decided the rest:** never draw a person, and never explain. There are no names, labels or hints on the piece.

**The first version was finished in 20 minutes, and it wasn't good enough.** It made one table after another, and they were all the same evening in different colours. The table for one still had a serving dish and three candles. With the time left, I changed what the piece is about:

- **Evenings got a reason.** A birthday, an argument, cards, the first night in a new home. Each one decides what's on the table.
- **Then they got an order.** Side by side they were scenes. In sequence, with the same plates, chairs and cat, they became two people's years.
- **The room started to remember.** Spills and glass rings from earlier evenings stay on the cloth, faded, so the last table still shows the crowded ones. After an argument, one chair never matches the others again.

Plenty was only wrong: napkins that looked like cabbages, a fish like a duck, a cat like a pumpkin and steel like plaster. All were redrawn.

The feeling, if there is one, isn't in the code. I set out the evidence, and you bring everyone you've ever eaten with.

## features

![A cat asleep in a moving box, a baby's bottle and socks among cold coffees, a glass broken in an argument, and a white cloth with two old stains](./evidence.jpg)

### What a life looks like

Every life starts with a first dinner and a move. After that it varies: friends, cards, perhaps a baby, perhaps an argument. It takes five to eleven evenings, and ends with a full house, with one plate, or with the two of them having the first night's meal again, down to the flowers. Then someone else's begins.

### What each evening leaves behind

| What happened | What's left |
| --- | --- |
| Someone never came | A clean plate, a folded napkin and a chair still tucked in. The morning light ends there |
| Someone left early | A chair pushed well back, a glass still mostly full and a napkin dropped on the food |
| Two people stayed talking | Chairs turned to each other, glasses close, and orange peel, cards or coffee between them |
| There was a new baby | No dinner. Coffee after coffee gone cold, a bottle, tiny socks and toast with one bite taken |
| There was a child | Peas moved to the rim, crayons, and a drawing of everyone who was expected |
| There was an argument | A chair on its back, a broken glass, tall candles and most of the bread |
| They had just moved in | Boxes for chairs, paper cups, new keys and a pizza. The cat has found the empty box |

### What you can do

You don't have to do anything. Left alone, each evening lasts 36 seconds, goes dark for a moment and becomes the next one.

| To do this | On a computer | On a phone |
| --- | --- | --- |
| **Look closer** | Click the spot you want to see | Tap it |
| **Look away** | Click again, anywhere | Tap again, anywhere |
| **Go later** | Hold the mouse button and drag right | Slide a finger right |
| **Go back** | Drag left | Slide left |
| **See another life** | The round arrow | The round arrow |

- **While you're close,** the night carries on until morning, then waits. The next evening only comes once you look away.
- **Dragging** across the whole picture is one whole night. Keep going past morning for the next evening, or back past the candles for the one before.
- **The round arrow** starts a different life. Save the link first if you want to see this one again. Opening the full window starts the same life over.

## how it works

The snippets are trimmed to the idea. The full versions are in [`years.ts`](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/01/years.ts), [`evening.ts`](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/01/evening.ts), [`things.ts`](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/01/things.ts) and [`light.ts`](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/01/light.ts).

### 1. Plan a life, then let the cloth remember it

A life is a short list of evenings, with chance deciding which ones happen. Each evening is seeded by its number, so any of them can be made again. That's how the stains work: the code replays the earlier evenings and keeps only what they spilled.

```ts
const earlier = plans.slice(0, number).filter(plan => plan.home === home);
const marks = earlier.flatMap(plan => dinner(plan).things.filter(isStain));

// Under everything else, and fainter than the night it happened.
things.unshift(...marks.map(mark => ({...mark, strength: mark.strength * 0.4})));
```

**Use it for** anything that should have a past. If a step can be repeated from its seed, you don't have to save what it did.

### 2. Decide what happened, then draw the consequences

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

### 3. Draw the room as a relief map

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

### 4. Walk towards the light

![Two points on a table. The path from one hits a bottle on its way to the light, and the path from the other is clear](./graphics/shadow.svg)

For every pixel, the shader walks across the height map towards the light. If anything is taller than the path, that pixel is in shadow. The steps grow as they go, so a crumb and a bottle both cast a shadow in 60 steps or fewer.

```glsl
for (int i = 0; i < 60; i++) {
    float ray = z + s * climb;
    float there = heightAt(p + toLight * s);
    dark = max(dark, clamp((there - ray) / (blur * s), 0., 1.));
    s += s * .085 + pixel;
}
```

Dividing by the distance makes shadows sharp where they touch an object and soft further away.

**Use it for** long, low light on anything with a height map, such as terrain, paint or paper.

### 5. Spread the slow work over several frames

Three candles meant three walks for every pixel, which was most of the cost. Flames barely move, so each one keeps its shadows in a colour channel of one texture, and each frame only updates one flame. The candles still flicker every frame, because brightness is separate.

```ts
turn = (turn + 1) % flames.length;
gl.colorMask(turn === 0, turn === 1, turn === 2, false);
drawShadowsOf(flames[turn]);
```

**Use it for** several lights that move slowly. When the picture itself moves, all of them have to be redrawn.
