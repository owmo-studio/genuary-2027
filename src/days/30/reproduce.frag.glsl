#version 300 es
precision highp float;

in vec2 pos;
out vec4 pixel;
uniform sampler2D source, compressed, response;
uniform int method;
uniform vec4 machine;
uniform vec2 drift;
uniform float px, strength, amount, tonalLoss;

const float TAU = 6.2831853;
const vec3 paper = vec3(1., .957, .86);
mat2 rotate(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
vec2 uv(vec2 p) { return p + .5; }
vec3 readInk(vec2 p) { return texture(source, uv(p + .003*drift)).rgb; }
float grey(vec3 c) { return dot(c,vec3(.299,.587,.114)); }
float hash(vec2 p) {
    vec3 v = fract(p.xyx * vec3(.1031,.11369,.13787));
    v += dot(v, v.yzx + 19.19);
    return fract((v.x + v.y)*v.z);
}

// Each separation samples its own rotated grid. At high densities the
// islands of ink join up, leaving little circles of unprinted paper.
float screenDot(float angle, vec2 shift, vec3 channel) {
    float frequency = 84. + machine.x*94.;
    mat2 axis = rotate(angle + machine.y);
    vec2 grid = axis * pos * frequency;
    vec2 f = fract(grid)-.5;
    vec3 c = readInk(pos - transpose(axis)*f/frequency + shift);
    float ink = 1. - dot(channel, c);
    float d = ink < .5 ? length(f) : length(abs(f)-.5);
    float r = sqrt(max(0., min(ink, 1.-ink)) / 3.141593);
    float aa = .55*px*frequency;
    float spot = 1. - smoothstep(r-aa, r+aa, d);
    return mix(ink < .5 ? spot : 1.-spot, ink, smoothstep(.32,.58,px*frequency));
}
vec3 halftone() {
    vec2 slip = strength*vec2(.001+machine.z*.004, machine.w*.0035);
    vec3 density = vec3(screenDot(.262, slip, vec3(1,0,0)),
                        screenDot(1.309, -slip, vec3(0,1,0)),
                        screenDot(.0, slip.yx, vec3(0,0,1)));
    float key = screenDot(.785, vec2(0.), vec3(.299,.587,.114));
    return paper*(1. - .85*density)*(1. - .31*key);
}

// Spot inks are printed separately, slightly out of register. Their
// overlap darkens the paper instead of replacing the earlier impression.
vec3 risograph(float dust) {
    vec2 slip = rotate(machine.x*TAU) * vec2((.0035+.012*machine.y)*strength,0.);
    vec3 a = readInk(pos + slip);
    vec3 b = readInk(pos - slip.yx);
    vec3 c = readInk(pos - slip);
    vec3 blue = mix(vec3(.09,.19,.88),vec3(.01,.69,.59),machine.z);
    vec3 red = mix(vec3(1.,.06,.37),vec3(1.,.36,.01),machine.w);
    vec3 result = paper;
    result *= mix(vec3(1.), blue, .93*smoothstep(.13,1.04,1.-a.r+dust*.27));
    result *= mix(vec3(1.), red, .94*smoothstep(.12,1.04,1.-b.g-dust*.23));
    result *= mix(vec3(1.), vec3(1.,.88,.05), .87*smoothstep(.13,1.04,1.-c.b+dust*.22));
    return result + .07*dust;
}

// The video signal carries much less colour detail than luminance.
vec3 tape(float dust) {
    float lines = 278. + 194.*machine.x;
    float row = floor(pos.y*lines);
    float wobble = sin(pos.y*17.+machine.z*TAU);
    float tracking = hash(vec2(floor(row/7.),machine.w)) - .5;
    vec2 p = pos + vec2((.006*wobble + .026*tracking + .004*dust)*strength, 0.);
    float y = grey(readInk(p));
    vec2 lag = vec2((.0035+.0135*machine.y)*strength, 0.);
    vec3 c = .48*readInk(p-lag) + .32*readInk(p-2.*lag) + .20*readInk(p+lag);
    float scan = sin(TAU*pos.y*lines) * (1.-smoothstep(.28,.58,px*lines));
    return y + 1.42*(c-grey(c)) + .11*dust + .075*scan + .11*tracking;
}

// A small indexed palette and a 4x4 ordered dither, like an early web GIF.
vec3 indexed() {
    const int bayer[16] = int[16](0,8,2,10, 12,4,14,6, 3,11,1,9, 15,7,13,5);
    float size = min(floor(1./px), 194. + floor(206.*machine.y));
    vec2 cell = floor(pos*size);
    ivec2 id = ivec2(cell) & 3;
    float threshold = (float(bayer[id.x + id.y*4])+.5)/16.;
    vec3 levels = floor(1. + clamp(machine.xzw, 0., 1.)*3.);
    return floor(readInk((cell+.5)/size)*levels + threshold)/levels;
}

vec3 engraving(vec3 c) {
    vec2 p = rotate(machine.x*TAU) * pos;
    float frequency = 116. + 72.*machine.w;
    float aa = px*frequency*.63;
    float y = grey(c);
    float sweep = p.y*frequency + (1.+2.*machine.y)*sin(11.*p.x + 8.*p.y) + .73*y;
    float hatch = p.x*frequency*.86 + 1.24*sin(18.*p.y + 2.*y);
    float lines = smoothstep(.5*y-aa,.5*y+aa,abs(fract(sweep)-.5));
    float crosshatch = smoothstep(y-aa,y+aa,abs(fract(hatch)-.5));
    vec3 ink = mix(vec3(.05,.11,.19), c*.68, .63+.31*machine.z);
    vec3 bright = mix(paper, c*1.38+.11, .78);
    return mix(bright, ink, max(lines,crosshatch));
}

// Partial re-exposure reverses just part of each dye's tonal curve.
vec3 solarise(vec3 c) {
    vec2 delta = vec2(.001 + .0025*machine.w, 0.);
    vec3 blur = .25*(readInk(pos+delta)+readInk(pos-delta)+readInk(pos+delta.yx)+readInk(pos-delta.yx));
    vec3 reversal = mix(c, blur, .35) * (1.06 + 1.32*machine.x) + machine.yzw;
    vec3 dyes = .51 - .49*cos(TAU*reversal);
    return mix(dyes, dyes.gbr, .24) + 1.13*(c-blur);
}

// Moving the paper while the scanner head passes over it repeats some
// strips, omits others and separates the three reads of the same line.
vec3 flatbed() {
    mat2 axis = rotate(machine.z*1.57);
    vec2 p = axis*pos;
    float f = 10.+14.*machine.x;
    float wave = sin(p.y*f*TAU + machine.y*TAU);
    float drag = smoothstep(-.56,.86,wave);
    p.x += strength*(.095*wave + .006*sin(p.y*816.))*drag;
    p.y = mix(p.y, floor(p.y*f+.5)/f, .98*strength*drag);
    vec2 offset = vec2(.003+.018*machine.w, .002)*strength;
    return vec3(readInk(transpose(axis)*(p+offset)).r, readInk(transpose(axis)*p).g,
                readInk(transpose(axis)*(p-offset)).b);
}

void main() {
    vec3 c = texture(source, uv(pos)).rgb;
    float dust = hash(gl_FragCoord.xy + machine.xy) - .5;
    vec3 copy;
    if (method == 0) copy = texture(compressed, uv(pos)).rgb;
    else if (method == 1) copy = halftone();
    else if (method == 2) copy = risograph(dust);
    else if (method == 3) copy = tape(dust);
    else if (method == 4) copy = indexed();
    else if (method == 5) copy = engraving(c);
    else if (method == 6) copy = solarise(c);
    else copy = flatbed();
    if (tonalLoss > 0.) {
        vec3 skew = vec3(texture(response, vec2(copy.r,.5)).r,
                         texture(response, vec2(copy.g,.5)).g,
                         texture(response, vec2(copy.b,.5)).b);
        copy = mix(copy, skew, tonalLoss*.78);
    }
    pixel = vec4(mix(c, clamp(copy, 0., 1.), amount), 1.);
}
