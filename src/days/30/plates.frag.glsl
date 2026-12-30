#version 300 es
precision highp float;

in vec2 pos;
out vec4 pixel;
uniform float px;
uniform vec3 groundA, groundB;
uniform sampler2D field;
uniform int count;
struct Plate {
    vec2 pitch, offset;
    float angle, stagger;
    ivec3 forms;
    float diversity;
    int pattern, finish;
    float wear, delay;
    int fault;
    vec2 size;
    float rounding, turn, weight, skip, seed, shine;
    bool hollow, punched;
    vec3 dark, light, leak;
};
uniform Plate layers[7];

const float PI = 3.14159265;
const int TONER = 1, ECHO = 2, FEED = 3, BUCKLE = 4, TEAR = 5;
const int MOSAIC = 6, BLOOM = 7;
mat2 rotate(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }

float grain(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031,.11369,.13787));
    q += dot(q, q.yzx + 19.19);
    return fract((q.x + q.y) * q.z);
}
float box(vec2 p, vec2 b, float r) {
    vec2 d = abs(p) - b + r;
    return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r;
}

// Negative inside. The rounding, depth of the notch and width of the stem
// can evolve continuously without swapping the original die for another one.
float die(vec2 p, int form, float r, float w) {
    vec2 a = abs(p);
    if (form == 0) return box(p, vec2(1), smoothstep(.10, .85, r));
    if (form == 1) return box(p, vec2(1), p.y > 0. ? .55 + r * .45 : .06 * r);
    if (form == 2) return box(rotate(.785398)*p, vec2(.71), .5*r);
    if (form == 3) return max(length(p + vec2(.94)) - 1.94, box(p, vec2(1), .03 + r * .25));
    if (form == 4) return max(length(p) - 1., .66 + w*.36 - length(p - vec2(.55 + r*.52,.15)));
    if (form == 5) return max((a.x * 1.92 + p.y - .82)*.462, -.86-p.y) - r*.065;
    if (form == 6) return min(box(p,vec2(1.,.16 + .35*w), .15*r), box(p,vec2(.16 + .35*w,1.), .15*r));
    if (form == 7) return max(length(p) - 1., -p.y - .6*r);
    if (form == 8) return max(min(box(p, vec2(.30 + .15*w,1.),.05*r),
                                   min(box(p,vec2(.68,.70),.06*r),box(p,vec2(1.,.37),.08*r))),
                               -p.y - .37);
    if (form == 9) return max(box(p,vec2(1),.05*r), (abs(p.y - .48 + a.x*(1.-.4*r)) - (.2+.28*w))*.75);
    if (form == 10) return max(length(vec2(a.x + .58*r,p.y)) - 1.04, box(p,vec2(1),.1));
    return max(length(p) - 1., .88 + .3*r - length(a - 1.));
}

vec4 fibres(vec2 p) {
    vec2 f = fract(p);
    vec2 smoothP = floor(p) + f*f*(3. - 2.*f);
    return textureLod(field, (smoothP + .5) / 128., 0.);
}

// Damage belongs to the sheet, not to the screen. Keep the grain, weak
// patches and fractures in place while the layer moves in the stack.
float distress(inout vec2 sheet, Plate m, float damage, float ruin, out float rip, out vec2 stain) {
    rip = -1.;
    stain = vec2(0.);
    if (damage == 0.) return 1.;
    mat2 axis = rotate(m.seed);
    vec2 q = axis * sheet;
    vec4 coarse = fibres(q * 3.7 + m.seed) - .5;
    vec4 fine = fibres(q * vec2(12., 21.) + m.seed) - .5;
    vec4 grit = textureLod(field, (q * vec2(76., 185.) + m.seed) / 128., 0.) - .5;
    stain = coarse.ra + .69*fine.gb + .23*grit.ar;
    // Geometry gives way later than ink. A young copy barely bends at all.
    float bend = damage * damage;
    float transfer = 1.;
    if (m.fault == TONER) {
        float streak = fibres(vec2(q.x*106., q.y*1.3) + m.seed).r;
        float dry = .55*coarse.a + .3*fine.a + .38*grit.a + .45*streak;
        transfer -= smoothstep(.42, .63, dry + .35*damage) * smoothstep(0., .29, damage);
        float dots = length(fract(q * (114. + mod(m.seed, 62.))) - .5);
        transfer *= 1. - .78 * ruin * smoothstep(.18, .48, dots + .43*stain.x);
    } else if (m.fault == ECHO) {
        // Repeated impressions drag into a succession of offset outlines.
        float trail = floor(q.x*15. + 2.*coarse.g);
        q.y += ruin * (.19*sin(trail + m.seed) + .057*fine.a);
        sheet = transpose(axis) * q;
        transfer *= 1. - ruin * smoothstep(-.16, .21, stain.y);
    } else if (m.fault == FEED) {
        // A slipping roller holds a line, then jumps ahead in narrow bands.
        float row = sheet.y*8. + m.seed + .36*coarse.b + .12*fine.b;
        float stop = grain(vec2(floor(row), m.seed));
        float band = 1. - smoothstep(.005, .035 + .44*damage*stop, fract(row));
        sheet.x += band * bend * (.38*stop - .16 + .045*grit.g);
        sheet.y -= band * damage * fract(row) / 8.;
        transfer -= band * .76*damage*stop;
        float stripe = grain(vec2(floor(sheet.y*91.), m.seed)) - .5;
        sheet.x += (.54*stripe + .16*fine.g) * ruin;
        transfer *= 1. - ruin*smoothstep(-.13, .21, stripe + .42*stain.x);
    } else if (m.fault == BUCKLE) {
        vec2 pull = .50*coarse.xy + .061*fine.xy;
        sheet += transpose(axis) * pull * bend * smoothstep(-.4, .21, coarse.z);
        sheet += .19*ruin*sin(32.*q.yx + 7.*coarse.gr + 2.*fine.xy);
        transfer *= 1. - ruin*smoothstep(-.21, .3, coarse.r + .26*fine.r);
    } else if (m.fault == TEAR) {
        float seam = q.y * 3.8 + m.seed + .32*coarse.b + .076*fine.b + .02*grit.b;
        float slide = grain(vec2(floor(seam),m.seed)) - .5;
        sheet += transpose(axis) * vec2(.33*slide + .02*grit.x, 0.) * bend;
        float gap = damage * (.15 + .2*coarse.b + .09*fine.b) - .039;
        rip = (gap - abs(fract(seam + .5) - .5)) / 3.8;
        float shard = grain(floor(q*vec2(7.,13.) + fine.rg) + m.seed) - .5;
        sheet += transpose(axis) * vec2(shard*.52, .16*slide) * ruin;
        transfer *= 1. - ruin*smoothstep(-.16, .11, shard + grit.b*.27);
    } else if (m.fault == MOSAIC) {
        // Failing digital tiles freeze at a single source address.
        vec2 block = sheet * vec2(66., 112.);
        vec4 code = texelFetch(field, ivec2(floor(block + m.seed)) & 127, 0);
        sheet += ((.5-fract(block)) / vec2(66.,112.) + (code.rg-.5)*.39*ruin) * bend;
        transfer *= 1. - smoothstep(.51, .62, code.b * ruin);
    } else if (m.fault == BLOOM) {
        // A wet impression diffuses into pools with tide marks at the edges.
        float wet = coarse.g + .22*fine.a + .09*grit.r;
        sheet += .28*bend*wet*normalize(coarse.xy + .08);
        rip = (.31*damage + abs(wet) - .64) * .09;
        stain.y += .39*sin(wet*54.);
        transfer *= 1. - ruin*smoothstep(.15, .31, abs(wet));
    }
    return transfer;
}

void printLayer(inout vec3 colour, Plate m, float level, bool ghost) {
    vec2 sheet = rotate(m.angle) * pos + m.offset * m.pitch;
    float damage = smoothstep(m.delay, .80, m.wear);
    float ruin = smoothstep(.54 + .51*m.delay, .97, m.wear);
    if (ghost) sheet += rotate(m.seed) * vec2(.006 + damage*.046, 0.);
    float rip;
    vec2 stain;
    float transfer = distress(sheet, m, damage, ruin, rip, stain);
    // Offset alternating rows BEFORE wrapping. Each layer has its own register.
    vec2 grid = sheet / m.pitch;
    grid.x += mod(floor(grid.y + .5), 2.) * m.stagger;
    vec2 cell = floor(grid + .5);
    vec2 uv = (grid - cell) * 2.;
    float dice = grain(cell + m.seed);
    // Stick to the same family and keep each cell's character across copies.
    ivec2 id = ivec2(cell) + ivec2(m.seed * vec2(23., 37.));
    vec4 cut = texelFetch(field, id & 127, 0);
    vec4 detail = texelFetch(field, (id + 53) & 127, 0);
    int form = cut.x > m.diversity ? m.forms.x : cut.x > .34*m.diversity ? m.forms.y : m.forms.z;
    bool hollow = !m.punched && (m.hollow != (detail.y < .27*m.diversity));
    float roundness = clamp(m.rounding + (detail.x-.5)*.94, 0., 1.);
    float weight = clamp(m.weight + (cut.w-.5)*.68, 0., 1.);
    float variation = 1.;
    float angle = m.turn;
    if (m.pattern == 1) variation = mod(cell.x+cell.y, 2.) < 1. ? .55 + .39*m.weight : 1.;
    if (m.pattern == 2) angle += (mod(cell.x,2.) + 2.*mod(cell.y,2.)) * PI*.5;
    if (m.pattern == 3) variation = .6 + .4 * dice;
    if (m.pattern == 4) angle += dice * PI;
    if (m.pattern == 5) angle += (cell.y + cell.x)*.36;

    angle += (cut.y-.5) * (m.punched ? .35 : 1.12);
    if (detail.w < .17) angle += PI*.5;
    float squash = (cut.z-.5) * (m.punched ? .36 : .68);
    vec2 scale = m.size * variation * vec2(1.+squash, 1.-squash);
    scale *= m.punched ? .87 + .33*detail.z : .72 + .52*detail.z;
    // Fit the rotated die in its own cell, so the edge never vanishes at the repeat.
    vec2 ab = abs(vec2(cos(angle),sin(angle)));
    vec2 extent = vec2(dot(scale, ab), dot(scale, ab.yx));
    scale /= max(1., max(extent.x,extent.y) * 1.015);
    vec2 p = rotate(angle) * uv / scale;
    float d = die(p, form, roundness, weight);
    if (hollow) d = abs(d + .12 + .20*weight) - (.12 + .20*weight);
    if (m.punched) d = -d;
    float unit = .5 * min(scale.x*m.pitch.x, scale.y*m.pitch.y);
    float profile = d;
    d = max(d, rip / unit);
    float aa = px / unit;
    float shadow = (.035 + .07 * level) * .12 / unit;

    // Use the local slope for the light-facing edge and a longer shadow on the far side.
    // A neighbouring cell may hold a different shape. Fade the relief before the seam.
    float margin = 1. - max(abs(uv.x), abs(uv.y));
    float relief = smoothstep(0., .085, margin);
    float light = clamp((dFdy(d) - dFdx(d)) * .71 / aa, -1., 1.) * relief;
    if (dice < m.skip || d > shadow * 1.6 + aa) return;
    float cover = 1. - smoothstep(-aa*.65, aa*.65, d);
    if (ghost) {
        colour = mix(colour, mix(m.light, m.leak, damage), cover * transfer * .54 * sqrt(damage));
        return;
    }
    float gap = max(d, 0.);
    float occlusion = 1. - smoothstep(0., shadow * (1. - .58*light) + aa, gap);
    colour *= 1. - occlusion * (.32 - .14 * light) * relief * transfer;
    if (d > aa) return;

    float shine = m.shine + (m.punched ? 0. : detail.w - .5);
    vec2 dir = vec2(cos(shine),sin(shine));
    float wash = .5 + .48*dot(dir,p) + .14*pos.y + .10*(dice-.5);
    if (m.punched) wash = .54 + .49*dot(dir, pos);
    float tone = smoothstep(-.15, 1.1, wash);
    // Local exposure replaces the clean wash. Thresholding the full sheet's
    // gradient would divide the entire print down a single straight line.
    float density = (tone - .5) * (m.punched ? .18 : .69) + stain.x;
    tone = mix(tone, smoothstep(-.22, .22, density), damage);
    vec3 face = mix(m.dark, m.light, tone);
    float edge = 1. - smoothstep(.0, aa + .024, -d);
    float ink = 0.;
    if (m.finish == 1) {
        float dist = abs(profile + .13);
        ink = 1. - smoothstep(.012, .012 + aa, dist);
    } else if (m.finish == 2) {
        // Engraved lines following the silhouette, with a clear centre.
        float t = -profile * (4. + 3. * weight);
        float line = abs(fract(t)-.5);
        ink = (1. - smoothstep(.055,.055+aa*4.,line)) * (1.-smoothstep(2.9,3.,t));
    } else if (m.finish == 3) {
        float t = dot(dir,p)*.5 + .5;
        ink = (1.-smoothstep(.17,.17+aa*4.,abs(fract(t*9.)-.5))) * smoothstep(.45,.75,t);
    } else if (m.finish == 4) {
        face = mix(face, mix(m.light, m.dark, wash), smoothstep(-aa,aa,p.x)*.85*(1.-damage));
    } else if (m.finish == 5) {
        float t = atan(p.y + .85, p.x) * 4.6;
        face = mix(face, m.light, .38*fract(t));
    }
    if (m.punched) ink *= relief;
    vec3 lineColour = mix(m.light, vec3(1.,.96,.87), .58);
    face = mix(face, lineColour, ink*.75);
    face = mix(face, m.leak, smoothstep(.13, .46, stain.y)*smoothstep(.09, .84, damage));
    face *= 1. + edge * (.15*light - .055);
    face += edge * max(0., light) * .075;
    colour = mix(colour, face, cover * transfer);
}

void main() {
    vec3 colour = mix(groundA,groundB,.5+.38*pos.y-.16*pos.x);
    for(int i=0;i<7;i++) {
        if(i>=count) break;
        Plate m = layers[i];
        float level = float(i)/float(count);
        if (m.fault == ECHO && m.wear > m.delay) printLayer(colour, m, level, true);
        printLayer(colour, m, level, false);
    }
    float noise = grain(gl_FragCoord.xy) + grain(gl_FragCoord.yx+3.55) - 1.;
    pixel = vec4(colour + noise * .047, 1.);
}
