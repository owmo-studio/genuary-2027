import {createRenderer, type Renderer} from '@owmo/path-marcher';
import type {Grains} from './grains';
import {constants, grainTextures, middleOf, showGLSL, type Look} from './look';
import {PLATE_GLSL} from './plate';

export interface TraceOptions {
    samples: number;
    /** How often light scatters inside a grain, per grain width. Starch is slightly milky. */
    milky?: number;
    /** How much more a grain bends light than the varnish around it. The two were matched on purpose. */
    bend?: number;
    /** Varnish between the grains and the silver, in grain widths. */
    varnish?: number;
    tileSize?: number;
    onProgress?: (share: number) => void;
    /** Called after each pass over the whole picture, with the samples that every pixel has by then. */
    onSweep?: (samples: number) => void;
}

/** The plate as a real object: grains of dyed glass set in carbon, with the silver behind them and a lamp behind that. */
export function tracePlate(gl: WebGL2RenderingContext, grains: Grains, photo: ImageBitmap, look: Look, options: TraceOptions): Renderer {
    const {samples, milky = 2, bend = 1.03, varnish = 0.12, tileSize = 256, onProgress, onSweep} = options;
    const [x, y] = middleOf(look);
    let swept = 0;
    return createRenderer(gl, {
        samples,
        tileSize,
        glslLibrary: showGLSL(look),
        presentation: {displayTransform: 'vec3 displayTransform(vec4 hdr) { return showLinear(hdr.rgb); }'},
        bounceLimits: {maxSurfaceHits: 16},
        onProgress: ({sample, samplesPerTile, tileIndex, tileCount, sweepStart, sweepEnd}) => {
            // Sweeps can take different numbers of samples, so count samples instead.
            const done = sweepStart - 1 + ((sweepEnd - sweepStart + 1) * tileIndex + (sample - sweepStart + 1)) / tileCount;
            onProgress?.(Math.min(1, done / samplesPerTile));
            if (sweepStart - 1 > swept) onSweep?.(swept = sweepStart - 1);
        },
        scene: {
            camera: {position: [x, y, 2], lookAt: [x, y, 0], focalLength: 35, sensorHeight: 24, fStop: 0, orthoScale: look.tall},
            bounds: {min: [-Infinity, -Infinity, -0.6], max: [Infinity, Infinity, 0.3]},
            textures: {...grainTextures(grains), photo: {data: photo, srgb: true}},
            environment: 'vec3 environment(vec3 direction) { return vec3(0.0); }',
            // One look-up finds the only grain that a ray can touch here, so millions cost no more than one.
            map: /* glsl */ `
                SDF map(vec3 p) {
                    SDF silver = SDF(p.z + THICK * 1.2 + ${varnish.toFixed(4)}, vec3(0.0));
                    SDF carbon = SDF(abs(p.z) - THICK * 0.62, vec3(1.0, 0.0, 0.0));
                    Grain g = grainAt(p.xy);
                    vec2 rim = vec2(g.edge + RIM, abs(p.z) - g.thick + RIM);
                    float d = min(max(rim.x, rim.y), 0.0) + length(max(rim, 0.0)) - RIM;
                    return opUnion(opUnion(silver, carbon), SDF(d * 0.85, vec3(2.0, g.kind, g.number)));
                }`,
            // The renderer puts this before `map`, so the plate's functions go first here.
            surfaceMaterial: constants(look) + PLATE_GLSL + /* glsl */ `
                Material getMaterial(Hit hit) {
                    Material mat = newMaterial(hit.matID);
                    Grain g = grainAt(hit.point.xy);
                    mat.albedo = vec3(0.012);
                    mat.roughness = 1.0;
                    if (hit.matID.x < 0.5) {
                        // The lamp is even and soft, so the silver is as good as a glowing picture.
                        mat.albedo = vec3(0.0);
                        mat.emission = backlight() * silverAt(hit.point.xy, g);
                    } else if (hit.matID.x > 1.5) {
                        const float DEEPEST = 80.0;
                        mat.transmission = 1.0;
                        mat.ior = ${bend.toFixed(4)};
                        mat.roughness = 0.0;
                        mat.absorptionCoefficient = DEEPEST;
                        // The carbon on and in a grain soaks up every colour alike.
                        float carbon = -log(max(wornAt(hit.point.xy, g), 0.005)) / max(thicknessAt(g), 0.05);
                        mat.albedo = max(1.0 - (g.absorbs * dyeAt(hit.point.xy, g) + carbon) / DEEPEST, vec3(0.0));
                        mat.cloudiness = ${milky.toFixed(4)};
                    }
                    return mat;
                }`,
        },
    });
}
