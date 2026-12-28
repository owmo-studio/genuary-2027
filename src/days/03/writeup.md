---
libraries: []
algorithmic: false
---

A lenticular print hides several pictures under a sheet of tiny lenses, so it moves, flips or gains depth as you turn it. This tool makes one from your own images. It weaves them together to match a real lens sheet, shows you the finished print in 3D, and exports a file at the exact size to print.

![The finished print, a close-up of its lenses, and the woven print with the lenses taken off](./looks.jpg)

## features

### What it does

- **Images:** choose or drop a sequence. It sorts them by number, spots gaps, and lets you drag them into a new order.
- **Sheets:** fifteen real sheets from four suppliers, from 20 to 100 lenses per inch (LPI), or your own numbers.
- **Preview:** turn the print by hand, zoom in on the lenses, or take the sheet off to see the woven print. A cutaway shows which view each eye is seeing.
- **Export:** a PNG at the printer's own resolution, with optional cut marks, or a full page for your paper. The size to print it at is in the file name.
- **Test page:** bands that find what your sheet really measures.

### Samples to print

Three sets come with it, made in Blender: a 3D scene, a motion loop and a two-image flip. You can download them from the tool.

## how it works

**Not tested on paper yet.** The method follows published guides, and the exports work in the tool's own simulation of the lenses. Nothing here has been checked with a real print and sheet, so start with the test page.

### 1. Every lens hides one strip of each picture

![Three lenses over six numbered strips each. The left eye sees strip 2 and the right eye sees strip 5](./graphics/lens.svg)

The pictures are cut into thin strips and woven together, with one strip from every picture under each lens. A lens magnifies a single strip until it fills the lens, and which strip you get depends on where you look from. Across the whole sheet, those strips add up to one complete picture.

- **Flip and motion:** turning the print moves both eyes on to the next picture.
- **3D:** each eye lands on a different picture. If those were taken from slightly different places, you see depth.

A lens reverses what's under it, so the strips go in backwards. View 1 is the one from the far left, and it sits on the right of each lens.

**3D needs lenses that run up and down,** because your eyes sit side by side. With lenses running side to side, both eyes see the same picture. You can still look over and under things by tipping the print, but it's flat when held still.

### 2. Set up the cameras for 3D

![The scene from above. Twelve cameras in a row all frame the same print surface, with the magnifier in front of it and the pegboard behind](./graphics/cameras.svg)

The scene is built at the size of the print, so one unit in Blender is one inch. A flat plane stands for the surface of the paper. Anything in front of it will float out of the print, and anything behind it will sink in.

Each camera sees a pyramid of space, called its **frustum**. Normally it's symmetrical, with the camera pointing at the middle of the picture. Here each one is skewed to the side, which is called an **off-axis** or asymmetric frustum.

![From above, two cameras turned inward have frames that cross in an X. Two off-axis cameras point straight ahead and share one flat frame](./graphics/frustums.svg)

Turning the cameras inward looks like the obvious way to aim them all at the same thing, but each one then frames a differently tilted plane. The views only agree in the middle. Towards the sides, things shrink or grow from view to view and stop lining up vertically, which is hard on the eyes. Off-axis frustums all meet at one flat rectangle, and that rectangle is the paper.

1. **Slide the camera, don't turn it.** All twelve point straight ahead, at right angles to the paper.
2. **Skew the frustum with lens shift.** Shifting the lens by as much as the camera moved, the other way, brings the frame back to the same 6 × 4 in rectangle. In Blender:
    - **Focal length:** sensor width × distance ÷ print width. Here that's 36 × 14 ÷ 6 = 84 mm.
    - **Shift X:** −(camera offset ÷ print width). The first camera is 1.2 in to the left, so its shift is 0.2. The last one's is −0.2.
    - **Shift Y** does the same job for cameras that move up and down. Still divide by the print's width, as long as the picture is wider than it is tall.
3. **Travel about a sixth of the distance.** These cameras are 14 in away and cover 2.4 in from first to last. One [print studio's guide](https://parallaxprinting.squarespace.com/lenticular-3d-guide) suggests a sixth to a fifth. More gives stronger depth, but blurs whatever is far from the surface.
4. **Space them evenly and number them from the left.** For lenses running side to side, move the camera up and down instead and start from the top.

**For another distance,** choose it first and work the rest out from there. These are for a print 6 in wide, with 1 unit as 1 inch and a 36 mm sensor:

| Seen from | Focal length | Camera travel | Shift X, first to last |
| --- | --- | --- | --- |
| 14 in | 84 mm | 2.4 in | 0.2 to −0.2 |
| 2 ft | 144 mm | 4 in | 0.33 to −0.33 |
| 3 ft | 216 mm | 6 in | 0.5 to −0.5 |
| 6 ft | 432 mm | 12 in | 1 to −1 |

**If the scene isn't built at the size of the print,** keep the proportions. For 3 ft and a 6 in print, the cameras go 6 times as far away as the frame is wide at the focal plane, and travel exactly one frame width. The focal length and shift stay the same.

Some choices in the scene help too. The tools overlap at different depths, the pegboard's holes give your eyes something to line up with, and nothing that floats forward touches the left or right edge.

Motion and flips are simpler: keep the camera still and change the scene. Leaving most of the picture unchanged hides the ghosting between frames.

### 3. Choose what sits on the paper

The plane where the frustums meet is the **focal plane**. The renders put it at the front of the toolbox, but it can still be moved afterwards.

![The first and last views laid over each other, three times. The ruler lines up in the first, the pencil in the second and the magnifier in the third](./graphics/focal-plane.jpg)

These are the first and last views laid over each other, with the focal plane set back, as rendered, and brought forward. Whatever lines up is on the focal plane. It looks as if it's right on the paper, and it's the sharpest part of the print. The more something doubles, the further it floats or sinks, and the softer it gets.

The **Focal plane** slider moves it without rendering again. It slides each view sideways by a little more than the last, until a different depth lines up. That has the same effect as changing the lens shift, and works cleanly because the cameras weren't turned. The pictures are enlarged slightly so no edges show.

Put the focal plane on whatever has to be sharp, such as a face or lettering. For the most depth overall, pick something in the middle, so the front and back double by about the same amount.

### 4. Line the strips up with the lenses

There are always as many strips under a lens as there are images: twelve images, twelve strips. That part is simple. What needs care is exactly where each group of strips sits.

![An eye above seven lenses. The lines through the outer lenses land further out than the lenses themselves](./graphics/strips.svg)

You look straight down through the lenses in the middle of the paper, but at a slant through those near its edges. A lens doesn't show what's directly below it. It shows whatever your line of sight lands on, and at the edges that's slightly further out. So the strips there move out to meet it.

![Three lenses. In the middle, the eye sees view 3. At the edge it sees view 1, until the strips move over and it sees view 3 again](./graphics/edges.svg)

Some strips do end up under the lens next door, but from where you stand, each lens still shows its own twelve. No view is lost or cut off, including the first and last. The shift only makes the edges of the paper show the same view as the middle. The diagrams exaggerate it.

**The closer you are, the bigger the shift,** because you see the edges at a steeper slant. From far away you look at every lens almost straight on, and the strips can sit right under them. For a 50 LPI sheet, that's 49.93 groups of strips per inch from 14 in away, and 49.99 from 6 ft.

**The wider the print, the more it matters.** The middle looks right either way. This is what happens at each edge if you skip the shift, with twelve views on a 50 LPI sheet seen from 14 in:

| Print width | Edges are off by | What you see |
| --- | --- | --- |
| 6 in | 2 or 3 views | 3D still works, but a flip changes at one edge before the other |
| 16 in | about half a lens | part of the picture jumps to the wrong set of views |

Two settings control this:

- **Viewing distance** is the estimate. Set it to where the print will be seen from. It doesn't have to be exact: if it's a bit off, the edges show a neighbouring view.
- **Strips per inch** is the measured number, and replaces the estimate. Sheets and printers are both slightly off, so print the test page, look at it from your viewing distance, and enter the number of the band that turns black all at once. That includes the shift for distance too.

Strips and printer dots rarely match either. At 720 dpi, a 50 LPI lens covers 14.4 dots. A dot that falls between two strips takes a share of each colour, which avoids visible bands.

### 5. What's set in the render, and what in the tool

| In the render | In the tool |
| --- | --- |
| How strong the depth is, from how far the cameras travel | Which depth sits on the paper, with **Focal plane** |
| How many views there are | How many strips go under each lens, to match |
| Whether the cameras move sideways or up and down | Which way the lenses run. It has to match the cameras |
| The shape of the picture | Print size, sheet, viewing distance and printer |

**When you render,** choose the viewing distance first. Put the cameras that far from the focal plane, at the size of the print, and use lens shift to set the plane where you want it.

**In the tool,** enter the same distance and leave **Focal plane** at "As made". It's there for fine-tuning, or for pictures you can't render again. It isn't a replacement for lens shift: these views would have to slide by 40% of the picture's width if they'd been rendered without it, which is far more than the slider allows.

Changing the viewing distance later never changes the pictures, only the spacing of the strips. The print still works, but the depth looks most natural from the distance it was rendered for.

### 6. Pick a sheet

![Twelve views spread by a 54 degree sheet and a 35 degree sheet. The eyes are 2.1 views apart on the first and 3.4 on the second](./graphics/angle.svg)

Two numbers matter. **The viewing angle decides the effect.** A narrow sheet packs the views closer together, so your eyes land further apart in the sequence and see more depth. A wide sheet holds each picture for longer as you turn it, which suits flips and motion. The numbers above are for twelve views held 14 in away.

**Standing further back brings your eyes closer together in the sequence.** With twelve views:

| Seen from | 54° sheet | 35° sheet |
| --- | --- | --- |
| 14 in | 2.1 views apart | 3.4 views apart |
| 2 ft | 1.2 | 2.0 |
| 3 ft | 0.8 | 1.3 |
| 6 ft | 0.4 | 0.7 |

Below one view, both eyes land on the same picture in places, so the depth turns flat or patchy. A narrower sheet moves them apart again. More views smooth out the patches, if they fit.

**The LPI decides the distance.** Fine lenses disappear up close. Coarse ones are visible, but hold more views and work from across a room.

| For | LPI | Angle | Seen from |
| --- | --- | --- | --- |
| Small flips and motion | 50 to 75 | 49 to 54° | in the hand |
| Small 3D prints | 60 to 100 | 31 to 35° | in the hand |
| 3D posters | 50 to 60 | 39 to 41° | about 2 ft |
| Large 3D prints | 20 to 28 | 37° | 6 to 8 ft |
| Large flips and motion | 20 to 40 | 49 to 54° | 3 to 8 ft |

The LPI and angles come from the sheets in the tool, and the distances are estimates. Any sheet can do any effect, only less well. A 50 LPI, 54° sheet will show 3D, but with less depth than a narrow one.

### 7. Work out how many images fit

Divide the printer's resolution by the LPI. That's how many dots fit under a lens, and each view needs at least one.

| LPI | 360 dpi | 600 dpi | 720 dpi | 1440 dpi |
| --- | --- | --- | --- | --- |
| 20 | 18 | 30 | 36 | 72 |
| 28 | 12 | 21 | 25 | 51 |
| 40 | 9 | 15 | 18 | 36 |
| 50 | 7 | 12 | 14 | 28 |
| 60 | 6 | 10 | 12 | 24 |
| 75 | 4 | 8 | 9 | 19 |
| 100 | 3 | 6 | 7 | 14 |

**These are upper limits, not targets.** Ink spreads, and printers don't always place dots as finely as they claim, so expect fewer to stay separate.

- **Flip:** 2 images, or 3 at most.
- **Motion:** 8 to 12.
- **3D:** about 12, or more if they fit. Too few and the depth jumps as you move.

## make one

1. Pick the size and sheet, then set the viewing distance and your printer's resolution.
2. Print the test page at 100%, with scaling and borderless off. Use the paper and settings you'll use for the real print.
3. Lay the sheet on it, ridges up, and enter the number of the band that matches.
4. Load your images in order. For 3D, set the focal plane.
5. Export, and print it the same way as the test page. Any scaling ruins the effect.
6. Line up the sheet before you stick it down. If the picture changes along a slant, the sheet is slightly turned.

## sources

- Parallax Printing's guides to [lenticular sheets](https://parallaxprinting.squarespace.com/lenticular-printing), [3D](https://parallaxprinting.squarespace.com/lenticular-3d-guide), [motion](https://parallaxprinting.squarespace.com/lenticular-animation-guide) and [flips](https://parallaxprinting.squarespace.com/lenticular-flip-guide): camera travel, focal plane, image counts and choosing a sheet. They're written for large prints.
- [UCSF's guide to lenticular images](https://www.cgl.ucsf.edu/home/meng/docs/UsersGuide/lenticular.html): resolution divided by LPI, the pitch test and printing without scaling.
- [Stereoscopy.com's lenticular FAQ](https://www.stereoscopy.com/faq/lenticular.html): how the lenses and strips work.

Sheet specifications come from their suppliers and are listed in [`sheets.ts`](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/03/sheets.ts). The strip spacing and the number of views between your eyes are worked out from the geometry, in [`optics.ts`](https://github.com/owmo-studio/genuary-2027/blob/main/src/days/03/optics.ts).
