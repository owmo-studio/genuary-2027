/** Where the cameras go for a set of 3D views. Distances share one unit, measured across the frame at the focal plane. */
export interface Rig {
    /** Width of the frame at the focal plane, in the scene's own units. */
    frame: number;
    /** From the cameras to the focal plane, in the scene's own units. */
    distance: number;
    /** From the first camera to the last, as a share of the distance. */
    spread: number;
    views: number;
}

export const SENSOR = 36;

/** Blender counts lens shift in frame widths, so moving the frame back takes the camera's offset divided by its width. */
export function rig({frame, distance, spread, views}: Rig) {
    const travel = distance * spread;
    const cameras = Array.from({length: views}, (_, i) => {
        const x = (i / (views - 1) - 0.5) * travel;
        return {x, shift: -x / frame};
    });
    return {focal: (SENSOR * distance) / frame, travel, side: travel / 2, gap: travel / (views - 1), cameras};
}

/** One camera that steps through every view, one per frame, so rendering the animation gives numbered files. */
export function blenderScript(setup: Rig) {
    const {focal, cameras} = rig(setup);
    const n = (value: number) => String(+value.toFixed(5));
    return `# Lenticular camera. The focal plane is the origin, and the camera looks along +Y.
import bpy, math
data = bpy.data.cameras.new('Lenticular')
cam = bpy.data.objects.new('Lenticular', data)
scene = bpy.context.scene
scene.collection.objects.link(cam)
data.sensor_fit, data.sensor_width, data.lens = 'HORIZONTAL', ${SENSOR}, ${n(focal)}
data.clip_end = max(data.clip_end, ${n(setup.distance * 4)})
cam.rotation_euler = (math.pi / 2, 0, 0)
views = [${cameras.map(({x, shift}) => `(${n(x)}, ${n(shift)})`).join(', ')}]
for frame, (x, shift) in enumerate(views, 1):
    cam.location = (x, ${n(-setup.distance)}, 0)
    data.shift_x = shift
    cam.keyframe_insert('location', frame=frame)
    data.keyframe_insert('shift_x', frame=frame)
scene.camera = cam
scene.frame_start, scene.frame_end = 1, len(views)
scene.frame_set(1)
`;
}
