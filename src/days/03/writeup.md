---
libraries: []
algorithmic: false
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

Wide sheets, around 50°, are made for flips and motion. They work, but show less depth.

### 2. Decide the viewing distance and number of views

Write down how far away the print will be seen from. You'll need it twice. Closer gives more depth, because your eyes land on views that are further apart.

Then divide your printer's dpi by the LPI. That's the most views that fit, and about 12 is a good number. At 720 dpi, a 60 LPI sheet holds 12.

### 3. Build the scene around the paper

In Blender, work at the size of the print, with 1 unit as 1 inch. Decide what should sit right on the paper, and put it at the **focal plane**. Anything nearer the camera floats out of the print, and anything further sinks in.

### 4. Set up the cameras

![From above, two cameras turned inward have frames that cross in an X. Two off-axis cameras point straight ahead and share one flat frame](./graphics/frustums.svg)

1. Place the cameras your viewing distance away from the focal plane.
2. Spread them evenly from left to right, over about a sixth of that distance.
3. Point them all straight ahead. Don't turn them inward, or the views only line up in the middle.
4. Set the focal length and Shift X, so every camera frames the same rectangle on the focal plane. This skews each view into an **off-axis frustum**.

For a print 6 in wide, with a 36 mm sensor:

| Seen from | Focal length | Camera travel | Shift X, first to last |
| --- | --- | --- | --- |
| 14 in | 84 mm | 2.4 in | 0.2 to −0.2 |
| 2 ft | 144 mm | 4 in | 0.33 to −0.33 |
| 3 ft | 216 mm | 6 in | 0.5 to −0.5 |

For any other size:

- **Focal length** = 36 × distance ÷ print width
- **Shift X** = camera position ÷ print width, with the sign flipped

If your scene isn't at print scale, multiply every distance by the same amount. The focal length and shift stay the same.

### 5. Render and load the views

Render one image per camera, numbered from the left, and drop them all on the tool.

### 6. Set up the print

1. Enter the print size, sheet and printer resolution.
2. Set **Viewing distance** to the one from step 2.
3. Leave **Focal plane** at "As made", unless you want to adjust it.

**Why viewing distance matters:** you look straight down through the lenses in the middle of the paper, but at a slant through those at the edges. The strips there move slightly to meet your eye. Your pictures don't change, and no view is lost.

![Three lenses. In the middle, the eye sees view 3. At the edge it sees view 1, until the strips move over and it sees view 3 again](./graphics/edges.svg)

**What the focal plane does:** these are the first and last views laid over each other as the slider moves. Whatever lines up sits on the paper and is sharpest.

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
