#version 300 es
precision highp float;

uniform sampler2D source;
uniform vec2 resolution;
uniform vec2 shift;
uniform int pass;
uniform float quantum;
out vec4 pixel;

// A JPEG-like round trip, not a file encoder. Discarding small high-frequency
// coefficients produces the actual ringing and 8x8 block boundaries.
vec3 separate(vec3 c) {
    float y = dot(c, vec3(.299, .587, .114));
    return vec3(y-.5, (c.b-y)*.564, (c.r-y)*.713);
}
vec3 combine(vec3 c) {
    return c.x+.5 + vec3(1.402*c.z, -.344*c.y-.714*c.z, 1.772*c.y);
}
float basis(int frequency, int sampleIndex) {
    if (frequency == 0) return 1.;
    return 1.41421356 * cos(.19634954 * float(frequency * (2*sampleIndex+1)));
}
void main() {
    ivec2 p = ivec2(gl_FragCoord.xy);
    bool horizontal = pass == 0 || pass == 3;
    ivec2 axis = horizontal ? ivec2(1,0) : ivec2(0,1);
    int k = (horizontal ? p.x : p.y) & 7;
    vec3 sum = vec3(0.);
    // Store signed coefficients in a regular 8-bit texture. Exact zero
    // matters here: a small positive bias would repeat in every block.
    const float zero = 128. / 255.;
    for (int i = 0; i < 8; i++) {
        ivec2 address = p + axis*(i-k);
        vec3 v;
        if (pass == 0) {
            v = separate(texture(source, (vec2(address)+.5+shift) / resolution).rgb);
            // Share each colour sample over a 2x2 neighbourhood.
            vec2 centre = vec2(address & ~1) + 1.;
            v.yz = separate(texture(source, (centre+shift) / resolution).rgb).yz;
        } else {
            v = texelFetch(source, address, 0).rgb - zero;
        }
        sum += v * (pass < 2 ? basis(k, i) / 8. : basis(i, k));
    }
    if (pass == 1) {
        vec2 frequency = vec2(p & 7);
        float band = dot(frequency, frequency);
        vec3 stepSize = quantum * vec3(9. + 1.08*band, 14. + 2.7*band, 14. + 2.7*band) / 2040.;
        sum = round(sum / stepSize) * stepSize;
    }
    pixel = vec4(pass == 3 ? combine(sum) : sum + zero, 1.);
}
