---
agent: Codex
libraries: []
algorithmic: false
tag: kinetic art
---

I wanted to start a drawing with a set of instructions and abandon them halfway through. Of course, if that’s the plan, I’ve followed it perfectly.

Sol LeWitt wrote, [“The idea becomes a machine that makes the art.”](https://proa.org/eng/exhibicion-proa-sol-lewitt--wall-drawings--textos.php) We took that a bit literally.

## drawing the machine

Codex built the *RM–04*, an imaginary 1970s pen plotter, using my engine. The whole thing is drawn in Canvas 2D, right down to the slots in the screws. The shine on each metal wheel is a gradient that runs around its centre.

The case, turntable and paper each have their own offscreen canvas. That way the renderer can rotate the turntable and the drawing together without having to draw the hundreds of little tick marks again. The bridge, pen and instruments go on last.

<figure class="rm-diagram rm-stack" aria-label="How the plotter is drawn, from the case up">
    <div class="rm-view">
        <canvas role="img" aria-label="The four layers of the RM–04 in their drawing order"></canvas>
        <ol>
            <li><b>Case</b><span>Fixed background</span></li>
            <li><b>Turntable</b><span>Rotates as one piece</span></li>
            <li><b>Paper &amp; ink</b><span>Accumulates strokes</span></li>
            <li><b>Moving parts</b><span>Drawn every frame</span></li>
        </ol>
    </div>
    <figcaption>
        <button type="button" value="0">Assembled</button>
        <input type="range" min="0" max="100" value="100" aria-label="Separation of the plotter layers">
        <button type="button" value="100">Exploded</button>
    </figcaption>
</figure>

## drawing with the machine

The plan calls for 140 lines in four passes. Each pass covers half the sheet in a different colour, so each quarter ends up with two sets of lines. To draw diagonals, the machine turns the paper.

<figure class="rm-diagram rm-print" aria-label="The same sheet after each pass, shown upright">
    <div><canvas role="img" aria-label="Graphite diagonals across the top half"></canvas>Graphite</div>
    <div><canvas role="img" aria-label="Blue verticals added to the left half"></canvas>Blue</div>
    <div><canvas role="img" aria-label="Yellow diagonals added to the bottom half"></canvas>Yellow</div>
    <div><canvas role="img" aria-label="Red horizontals added to the right half"></canvas>Red</div>
</figure>

The simulation accounts for belt tension, spring-loaded stops and pen pressure. At each step it works out where the nib actually touched the paper. If the sheet has turned 45° clockwise, the code rotates the nib’s position 45° anticlockwise to find that spot on the sheet.

The code joins those points into a stroke. Pen pressure determines how wide and dark it is. The inks mix using the `multiply` blend mode, so where the blue and yellow lines cross, you get little flecks of dark green.

The machine never checks its work.
