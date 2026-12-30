---
agent: Claude
libraries: []
algorithmic: false
tag: tool
---

A lenticular print hides several pictures under a sheet of tiny lenses, so it moves, flips or gains depth as you turn it. This tool weaves your images together to match a real lens sheet, previews the finished print, and exports a file at the exact size to print.

![The finished print, a close-up of its lenses, and the woven print with the lenses taken off](./looks.jpg)

Below is a walkthrough for making a 3D one. **It hasn't been tested on paper yet.** The method follows published guides and the exports check out by calculation, so don't skip the test page in step 7.

## how it works

![Three lenses over six numbered strips each. The left eye sees strip 2 and the right eye sees strip 5](./graphics/lens.svg)

Every picture is cut into thin strips, and each lens covers one strip from each picture. Your eyes look through the lens from different angles, so each sees a different picture. If those pictures were taken from slightly different places, you see depth.

## make a 3D print, step by step

### 1. Choose a lens sheet

Pick one with a narrow viewing angle, about 30 to 40°, and lenses that run up and down the print. Then match the lenses per inch (LPI) to where it will be seen from:

- **In the hand:** 60 to 100 LPI
- **About 2 ft away:** 50 to 60 LPI
- **Across a room:** 20 to 28 LPI

Fine lenses disappear up close, but leave room for fewer views. Coarse ones hold more views and work from further away, but you can see the lenses if you get near.

![Twelve views spread by a 54 degree sheet and a 35 degree sheet. The eyes are 2.1 views apart on the first and 3.4 on the second](./graphics/angle.svg)

The angle matters because a narrow sheet packs the views closer together. Your eyes then land further apart in the sequence, and see more depth. Wide sheets, around 50°, are made for flips and motion. They still show 3D, only shallower. These numbers are for twelve views held 14 in away.

### 2. Decide the viewing distance and number of views

Write down how far away the print will be seen from. You'll need it twice. Closer gives more depth, for the same reason as a narrow sheet: your eyes land on views that are further apart.

Then divide your printer's dpi by the LPI to see how many views fit under each lens:

| LPI | 600 dpi | 720 dpi | 1440 dpi |
| --- | --- | --- | --- |
| 20 | 30 | 36 | 72 |
| 40 | 15 | 18 | 36 |
| 50 | 12 | 14 | 28 |
| 60 | 10 | 12 | 24 |
| 75 | 8 | 9 | 19 |
| 100 | 6 | 7 | 14 |

These are upper limits, because ink spreads and neighbouring views blend. About 12 is a good number for 3D. With too few, the depth jumps as you move.

### 3. Build the scene around the paper

In Blender, work at the size of the print, with 1 unit as 1 inch. Decide what should sit right on the paper, and put it at the **focal plane**. Anything nearer the camera floats out of the print, and anything further sinks in.

### 4. Set up the cameras

![From above, two cameras turned inward have frames that cross in an X. Two off-axis cameras point straight ahead and share one flat frame](./graphics/frustums.svg)

The space a camera sees is a pyramid, called its **frustum**. Turning the cameras inward gives each one a differently tilted frame, so things near the sides change size and height from view to view, which is hard on the eyes. Skewing the frustums instead keeps one flat frame for every view, and that frame is the paper.

1. Place the cameras your viewing distance away from the focal plane.
2. Spread them evenly from left to right, over about a sixth of that distance. So the outer cameras sit a twelfth of it to each side of the centre: for 3 ft, that's 3 in left and 3 in right. More gives stronger depth, but blurs whatever is far from the focal plane. A fifth is about the most to try.
3. Point them all straight ahead.
4. Set the focal length and Shift X, so every camera frames the same rectangle on the focal plane. This is what makes the frustum skewed, or **off-axis**. Set the camera's **Sensor Fit** to Horizontal first, so the numbers work for tall prints too.

Three distances are easy to mix up:

- **First to last:** the whole spread, from the left-most camera to the right-most.
- **Interaxial:** the gap between one camera and the next. Blender's stereo settings call it Interocular Distance.
- **Interocular:** the gap between a person's eyes, about 2.5 in. You don't set this one.

This works out the numbers for your print:

<camera-calculator></camera-calculator>

If your scene isn't at the size of the print, enter how wide the frame is at the focal plane, in Blender units. The script adds one camera that moves to the next view on each frame, looking along +Y with the focal plane at the origin. Paste it into Blender's Text Editor, run it, then set the render size to your print's shape and render the animation.

The sums are simple if you'd rather do them by hand. Focal length is 36 × distance ÷ print width, and Shift X is the camera's position ÷ print width, with the sign flipped.

### 5. Render and load the views

Render one image per view, numbered from the left. Before loading them, flick between the first and last:

- **What's on the focal plane** should stay still. If it moves, check Shift X.
- **Nearer things** should slide left, and further things right. If it's the other way round, the order is reversed.
- **For more or less depth,** change how far the cameras travel, work out Shift X again and render again. The tool can't change this later.

Then drop them all on the tool.

### 6. Set up the print

1. Enter the print size, sheet and printer resolution.
2. Set **Viewing distance** to the one from step 2.
3. Leave **Focal plane** at "As made", unless you want to adjust it.

**Why viewing distance matters:** you look straight down through the lenses in the middle of the paper, but at a slant through those at the edges. A lens shows whatever your line of sight lands on, so the strips there move out slightly to meet it. Each lens still has one strip for every image, and no view is lost.

The closer you are, the steeper the slant and the bigger the shift. It matters most on wide prints. Without it, a 6 in print seen from 14 in would be two or three views off at its edges, and a 16 in print would jump to the wrong set of views.

![Three lenses. In the middle, the eye sees view 3. At the edge it sees view 1, until the strips move over and it sees view 3 again](./graphics/edges.svg)

**What the focal plane does:** these are the first and last views laid over each other as the slider moves. Whatever lines up sits on the paper and is sharpest. The more something doubles, the further it floats or sinks, and the softer it gets.

![The first and last views laid over each other, three times. The ruler lines up in the first, the pencil in the second and the magnifier in the third](./graphics/focal-plane.jpg)

### 7. Print the test page

Sheets and printers are never exactly the size they claim, so measure yours.

1. Choose **Save test page**, and print it at 100% with scaling and borderless expansion off.
2. Lay the sheet on it, ridges up, with the lenses running up and down.
3. Close one eye, look from your viewing distance and tilt it slowly.
4. Find the band that turns black all at once, and enter its number in **Strips per inch**.

### 8. Export and print

Print with the same paper and settings as the test page. Any scaling ruins the effect.

### 9. Attach the sheet

Lay it on the print and turn it until the whole picture changes at once. If the change runs across at a slant, the sheet is slightly turned. Then stick it down.

## flips and motion

Keep the camera still and change the scene. Use 2 or 3 images for a flip and 8 to 12 for motion. The rest is the same, and the lenses can run either way.

The tool has a sample of each, plus the 3D scene, to download and print.

## sources

- Parallax Printing on [lens sheets](https://parallaxprinting.squarespace.com/lenticular-printing), [3D](https://parallaxprinting.squarespace.com/lenticular-3d-guide), [motion](https://parallaxprinting.squarespace.com/lenticular-animation-guide) and [flips](https://parallaxprinting.squarespace.com/lenticular-flip-guide)
- [UCSF's guide to lenticular images](https://www.cgl.ucsf.edu/home/meng/docs/UsersGuide/lenticular.html)
- [Stereoscopy.com's lenticular FAQ](https://www.stereoscopy.com/faq/lenticular.html)
