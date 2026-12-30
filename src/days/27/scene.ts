import type {RenderOptions, SceneTexture} from '@owmo/path-marcher';
import {bins, ceiling, stepLimit, type Lookup} from './indexing';
import {frame} from './linen';
import type {Tile} from './mosaic';
import type {Point} from './sections';

const material = /* glsl */ `
    float fleck(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
    }

    float mottling(vec2 p) {
        vec2 i = floor(p), f = smoothstep(vec2(0.), vec2(1.), fract(p));
        return mix(mix(fleck(i), fleck(i + vec2(1,0)), f.x),
                   mix(fleck(i + vec2(0,1)), fleck(i + 1.), f.x), f.y) - .5;
    }

    Material getMaterial(Hit hit) {
        Material m = newMaterial();
        // Match air on both sides of the surface: no Fresnel reflection.
        // Roughness still varies the way the clay scatters diffuse light.
        m.ior = 1.;
        vec2 p = hit.point.xy;
        if (hit.matID.x < 0.) {
            // Light grazes the actual ridges; the primer is nearly one colour.
            float thread = smoothstep(.002, .013, hit.point.z);
            m.albedo = mix(vec3(.51,.425,.31), vec3(.875,.842,.766), thread);
            m.roughness = 1.;
        } else {
            vec4 glaze = texelFetch(stones, ivec2(3, int(hit.matID.x)), 0);
            vec2 local = p + hit.matID.x * vec2(.41, .71);
            float grit = mottling(30. * p);
            float sand = mottling(13. * p);
            float stain = mottling(local * 2.3 + sand * .15);
            float wash = mottling(local * vec2(2., 9.) + stain);
            float pool = smoothstep(-.17, -.045, hit.matID.y);
            float dust = smoothstep(.29, .49, grit + .15 * wash);
            float rim = smoothstep(-.035, -.004, hit.matID.y + .016 * grit);
            m.albedo = pow(glaze.rgb, vec3(2.2)) *
                (1. + .33 * stain + .14 * wash + .08 * grit - .21 * pool - .34 * dust);
            // The clay shows through where the glaze runs off the lip.
            m.albedo = mix(m.albedo, vec3(.76,.54,.34), (.28 + .25 * sand) * rim);
            m.roughness = glaze.w;
        }
        return m;
    }
`;

const geometry = /* glsl */ `
    const float clothDepth = .024;
    float yarnHeight(vec2 p) {
        return clothDepth * textureLod(linen, p / ${frame}.0 + .5, 0.).r;
    }
    float backing(vec3 p) {
        // Above the thread tops the plane alone is a safe lower bound.
        float air = p.z - clothDepth;
        if (air > .04) return air;
        return max(air, .59 * (p.z - yarnHeight(p.xy)));
    }

    // Four finite segments in parallel. Signed in the interior; outside a
    // corner use distance to its endpoint rather than to an extended line.
    float cutDistance(vec2 p, vec4 ab, vec4 cd) {
        vec4 x = vec4(ab.xz, cd.xz), y = vec4(ab.yw, cd.yw);
        vec4 dx = x.yzwx - x, dy = y.yzwx - y;
        vec4 u = p.x - x, v = p.y - y;
        vec4 along = clamp((u * dx + v * dy) / (dx * dx + dy * dy), 0., 1.);
        vec4 a = u - along * dx, b = v - along * dy;
        vec4 sq = a*a + b*b;
        float d = sqrt(min(min(sq.x, sq.y), min(sq.z, sq.w)));
        return any(lessThan(dx * v, dy * u)) ? d : -d;
    }

    // The SDF and normal follow the same slight wander in the cut.
    float tileEdge(vec2 p, vec4 ab, vec4 cd, float id) {
        float drift = sin(dot(p, vec2(6.1, 8.2)) + id * 1.83);
        float nick = sin(dot(p, vec2(19.7, -16.2)) + id * .72);
        return cutDistance(p, ab, cd) + .006 * drift + .0026 * nick;
    }
    // The face falls very slightly towards the rounded lip.
    float crown(float edge) {
        float u = clamp(1. + edge / .32, 0., 1.);
        return .016 * u * u;
    }
    void testTile(inout SDF best, vec3 p, int id) {
        vec4 ab = texelFetch(stones, ivec2(0, id), 0);
        vec4 cd = texelFetch(stones, ivec2(1, id), 0);
        vec4 top = texelFetch(stones, ivec2(2, id), 0);
        vec2 centre = (ab.xy + ab.zw + cd.xy + cd.zw) * .25;
        float edge = tileEdge(p.xy, ab, cd, float(id)) - top.w;
        float face = p.z - top.x - dot(top.yz, p.xy - centre) + crown(edge);
        // Extrude down into the bed, then round the lip.
        vec2 q = vec2(edge, face) + top.w;
        float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - top.w;
        if (.95 * d < best.dist) best = SDF(.95 * d, vec3(float(id), edge, 0.));
    }
`;

// The top is a smaller polygon. Sweeping a small ball around its rim
// restores the full footprint, with softly worn corners as well as edges.
function inset({corners, bevel}: Tile) {
    const normals = corners.map(([x,y], i): Point => {
        const [xx, yy] = corners[(i + 1) % 4];
        const length = Math.hypot(xx - x, yy - y);
        return [(y - yy) / length, (xx - x) / length];
    });
    return corners.flatMap(([x, y], i) => {
        const a = normals[i], b = normals[(i + 3) % 4];
        const t = bevel / (1 + a[0] * b[0] + a[1] * b[1]);
        return [x + t * (a[0] + b[0]), y + t * (a[1] + b[1])];
    });
}

// The normal of a flat face is known. On the bevel, differentiate just
// the winning tile, never the whole collection six more times.
const normal = /* glsl */ `
    vec3 surfaceNormal(vec3 p) {
        vec3 id = map(p).matID;
        int i = int(id.x);
        if (i < 0) {
            vec2 d = vec2(.016, 0.);
            return vec3(yarnHeight(p.xy - d.xy) - yarnHeight(p.xy + d.xy),
                        yarnHeight(p.xy - d.yx) - yarnHeight(p.xy + d.yx), 2. * d.x);
        }
        vec4 top = texelFetch(stones, ivec2(2, i), 0);
        vec3 face = vec3(-top.yz, 1.);
        float edge = id.y + top.w;
        if (id.y <= -.32) return face;
        vec4 ab = texelFetch(stones, ivec2(0, i), 0);
        vec4 cd = texelFetch(stones, ivec2(1, i), 0);
        vec2 centre = (ab.xy + ab.zw + cd.xy + cd.zw) * .25;
        vec2 e = vec2(.001, 0.);
        vec2 side = vec2(
            tileEdge(p.xy + e.xy, ab, cd, id.x) - tileEdge(p.xy - e.xy, ab, cd, id.x),
            tileEdge(p.xy + e.yx, ab, cd, id.x) - tileEdge(p.xy - e.yx, ab, cd, id.x)
        ) / (2. * e.x);
        face.xy += side * .1 * clamp(1. + id.y / .32, 0., 1.);
        if (edge <= 0.) return face;
        float z = p.z - top.x - dot(top.yz, p.xy - centre) + crown(id.y);
        return edge * vec3(side, 0.) + max(0., z + top.w) * face;
    }
`;

export function scene(tiles: Tile[], linen: SceneTexture, lookup: Lookup = bins(tiles)): RenderOptions {
    const data = new Float32Array(16 * tiles.length);
    tiles.forEach((tile, i) => {
        const {height, slope, bevel, colour, roughness} = tile;
        data.set([...inset(tile), height, ...slope, bevel, ...colour, roughness], 16 * i);
    });
    return {
        noiseThreshold: 0,
        maxSamples: 4,
        maxBounces: 2,
        tileSize: 512,
        rayMarching: {stepScale: .84}, // allow for the slope of the crown and imperfect cuts
        displayTransform: /* glsl */ `
            vec3 displayTransform(vec4 hdr) {
                vec3 c = max(vec3(0.), hdr.rgb);
                vec3 highlight = max(c - .82, 0.);
                c = min(c, .82) + .18 * highlight / (.18 + highlight);
                return pow(c, vec3(1. / 2.2));
            }`,
        scene: {
            camera: {position: [0, 0, 2], lookAt: [0, 0, 0], fStop: 0, orthoScale: frame},
            bounds: {min: [-Infinity, -Infinity, -.01], max: [Infinity, Infinity, ceiling]},
            textures: {
                ...lookup.textures,
                linen,
                stones: {data, width: 4, height: tiles.length, format: 'rgba16f', filter: 'nearest'},
            },
            touchingGlass: false,
            map: geometry + /* glsl */ `
                SDF map(vec3 p) {
                    SDF best = SDF(min(backing(p), ${stepLimit}), vec3(-1.));
                    ${lookup.search}
                    return best;
                }`,
            getMaterial: material,
            surfaceNormal: normal,
            environment: 'vec3 environment(vec3 d) { return vec3(.212, .234, .265); }',
            lights: [
                {type: 'sun', angle: 13, direction: [-.86, .65, .51], emission: [137, 133, 126]},
            ],
        },
        // Smooth sampling noise only where opposite sides of a 3×3 patch
        // agree. At a cut, recover contrast without shifting the rim by
        // more than 3% in either direction.
        postShader: /* glsl */ `
            layout(location = 0) out vec4 out_rgba;
            void main() {
                ivec2 p = ivec2(gl_FragCoord.xy);
                ivec2 last = textureSize(uTexture, 0) - 1;
                vec3 c = texelFetch(uTexture, p, 0).rgb;
                vec3 sum = vec3(0.), dx = vec3(0.), dy = vec3(0.);
                for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
                    if (y == 0 && x == 0) continue;
                    vec3 a = texelFetch(uTexture, clamp(p + ivec2(x, y), ivec2(0), last), 0).rgb;
                    sum += a;
                    dx += float(x) * a;
                    dy += float(y) * a;
                }
                vec3 detail = c - sum / 8.;
                float edge = smoothstep(.07, .52, dot(dx, dx) + dot(dy, dy));
                float cloth = smoothstep(.72, .9, min(c.r, min(c.g, c.b)));
                vec3 change = mix(-.46 * detail, clamp(.36 * detail, -.03, .03), edge);
                out_rgba = vec4(c + (1. - cloth) * change, 1.);
            }`,
    };
}
