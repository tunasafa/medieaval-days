import * as THREE from '../../vendor/three/three.module.min.js';
import { shared, visionPars, VISION } from './shading.mjs';
import { forgetAfterUpload } from './surfaces.mjs';

// Lakes and sea. The surface is a spectrum of wind waves turned into a looping,
// tiling film of slopes by a Fourier transform, the way film oceans are made. It
// is worked out once while the menu is up and needs no download.

// The shortest wave runs 22 times across the tile: six points each are enough to draw it.
const SIZE = 128, FRAMES = 32, SECONDS = 6.2, TILE = 460;
const { PI, sin, cos, sqrt, exp, hypot, min, max } = Math;

// In-place inverse transform of `count` numbers that lie `step` apart
function transform(re, im, start, step, count) {
    for (let i = 1, j = 0; i < count; i++) { let bit = count >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { const a = start + i * step, b = start + j * step; let t = re[a]; re[a] = re[b]; re[b] = t; t = im[a]; im[a] = im[b]; im[b] = t; } }
    for (let length = 2; length <= count; length <<= 1) {
        const half = length >> 1, wr = cos(2 * PI / length), wi = sin(2 * PI / length);
        for (let i = 0; i < count; i += length) { let r = 1, m = 0; for (let k = 0; k < half; k++) { const a = start + (i + k) * step, b = a + half * step, x = re[b] * r - im[b] * m, y = re[b] * m + im[b] * r; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; const n = r * wr - m * wi; m = r * wi + m * wr; r = n; } }
    }
}

export const waves = { value: new THREE.DataArrayTexture(new Uint8Array(4).fill(128), 1, 1, 1) };
async function makeWaves() {
    let seed = 7; const random = () => { seed = Math.imul(seed ^ seed >>> 15, 1 | seed); seed ^= seed + Math.imul(seed ^ seed >>> 7, 61 | seed); return ((seed ^ seed >>> 14) >>> 0) / 4294967296; }, bell = () => sqrt(-2 * Math.log(random() + 1e-9)) * cos(2 * PI * random());
    const wind = [0.87, 0.49], parts = [], reach = 22;
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
        const n = hypot(i, j); if (!n || n > reach) continue;
        const along = (i * wind[0] + j * wind[1]) / n, size = exp(-5.5 / (n * n)) / n ** 1.75 * (along > 0 ? along * along : along * along * 0.12) * exp(-((n / reach) ** 4));
        // The speed of every wave is rounded so that the film closes on itself
        parts.push({ i, j, re: bell() * size, im: bell() * size, turns: max(1, Math.round(sqrt(n) * 1.15)) });
    }
    const data = new Uint8Array(SIZE * SIZE * 4 * FRAMES), area = SIZE * SIZE, fields = Array.from({ length: 4 }, () => new Float64Array(area)); let steep = 0, tall = 0;
    for (let f = 0; f < FRAMES; f++) {
        const [a, b, c, d] = fields; for (const field of fields) field.fill(0);
        for (const { i, j, re, im, turns } of parts) {
            const t = -2 * PI * turns * f / FRAMES, hr = re * cos(t) - im * sin(t), hi = re * sin(t) + im * cos(t), n = hypot(i, j), put = (i, j, hr, hi) => {
                const k = (j + SIZE) % SIZE * SIZE + (i + SIZE) % SIZE;          // two real fields share one transform: slopes; height and crowding
                const sxr = -i * hi, sxi = i * hr, szr = -j * hi, szi = j * hr; a[k] += sxr - szi; b[k] += sxi + szr;
                c[k] += hr - hi * n; d[k] += hi + hr * n;
            };
            put(i, j, hr / 2, hi / 2); put(-i, -j, hr / 2, -hi / 2);
        }
        for (const [re, im] of [[a, b], [c, d]]) { for (let y = 0; y < SIZE; y++) transform(re, im, y * SIZE, 1, SIZE); for (let x = 0; x < SIZE; x++) transform(re, im, x, SIZE, SIZE); }
        if (!f) { for (let k = 0; k < area; k += 7) { steep += a[k] ** 2 + b[k] ** 2; tall += c[k] ** 2; } steep = sqrt(steep / (area / 7)); tall = sqrt(tall / (area / 7)); }
        const o = f * area * 4, byte = v => min(255, max(0, 127.5 + v * 40));
        for (let k = 0; k < area; k++) { data[o + k * 4] = byte(a[k] / steep * 1.2); data[o + k * 4 + 1] = byte(b[k] / steep * 1.2); data[o + k * 4 + 2] = byte(c[k] / tall); data[o + k * 4 + 3] = byte(d[k] / steep); }
        await new Promise(done => setTimeout(done));
    }
    const texture = new THREE.DataArrayTexture(data, SIZE, SIZE, FRAMES);
    Object.assign(texture, { format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
    forgetAfterUpload(texture);
    waves.value = texture;
}
if (globalThis.document && location.protocol !== 'file:') setTimeout(() => makeWaves(), 400);
// After a graphics card reset: the waves were dropped from memory once uploaded, so work them out again.
export const remakeWaves = () => makeWaves();

// The upper river and the lake share the same film of ripples.
export const waveSampling = /* glsl */`
    vec4 sea(vec2 at, float tile, float speed, float late) {
        float f = fract(time * speed / ${SECONDS.toFixed(1)} + late) * ${FRAMES}.0, a = floor(f);
        return (mix(texture(waves, vec3(at / tile, a)), texture(waves, vec3(at / tile, mod(a + 1.0, ${FRAMES}.0))), f - a) - 0.5) * 6.375;
    }`;

export function waterMaterial(own) {
    const uniforms = { ...own, waves, ...Object.fromEntries(VISION.map(name => [name, shared[name]])) };
    return new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false,
        vertexShader: `attribute vec2 corner; varying vec3 vPlace; uniform float time, swell;
            void main() { vec3 p = position; p.xz += corner;
                p.y = 0.4 + sin(p.x * 0.021 + time * 1.1) * sin(p.z * 0.017 - time * 0.8) * 1.6 * swell;
                vPlace = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
        fragmentShader: `precision highp sampler2DArray;
            varying vec3 vPlace; uniform vec3 shallow, deep, sky, zenith, sunColour, sunDirection, viewDirection; uniform float swell; uniform vec3 bankTone; uniform sampler2DArray waves; uniform sampler2D landMap;
            ${visionPars}
            ${waveSampling}
            float ground(vec2 at) { return texture2D(landMap, (at / ${Terrain.cell}.0 + 0.5) / vec2(${Terrain.nodes}, ${Terrain.nodeRows})).r; }
            void main() {
                vec2 at = vPlace.xz;
                vec4 land = texture2D(landMap, (at / ${Terrain.cell}.0 + 0.5) / vec2(${Terrain.nodes}, ${Terrain.nodeRows}));
                float depth = vPlace.y - land.r, shoreline = -land.g;
                if (depth < -0.5) discard;
                // Waves of three sizes, each turned so that the tiles never line up; gusts roughen some patches
                mat2 turn = mat2(0.82, -0.57, 0.57, 0.82), back = mat2(0.82, 0.57, -0.57, 0.82);
                float tile = ${TILE}.0 * (0.46 + 0.22 * swell);
                vec4 broad = sea(at, tile, 1.0, 0.0), small = sea(turn * at + 170.0, tile * 0.31, 1.35, 0.4), long_ = sea(back * at, tile * 3.3, 0.55, 0.7);
                float gust = smoothstep(0.25, 0.75, mistNoise(at / 520.0 + time * 0.02) * 0.65 + mistNoise(at / 190.0 - time * 0.03) * 0.35), calm = smoothstep(0.0, 60.0, shoreline);
                vec2 slope = (broad.xy * (0.035 + 0.115 * swell) + back * small.xy * (0.06 + 0.06 * swell) + turn * long_.xy * 0.075 * swell) * (0.5 + gust * 0.75) * (0.45 + 0.55 * calm);
                float high = broad.z * 0.6 + long_.z * 0.5 * swell + small.z * 0.2;
                vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
                float sink = 1.0 - exp(-max(depth, 0.0) / (30.0 + 10.0 * swell));
                vec3 body = mix(shallow * mix(0.5, 0.9, swell), deep, smoothstep(0.08, 0.95, sink)); body += shallow * (0.04 + 0.045 * swell) * max(high, 0.0) * sink;       // light shines through the crests
                float facing = max(dot(n, viewDirection), 0.0), mirror = 0.025 + 0.975 * pow(1.0 - facing, 5.0);
                vec3 reflected = reflect(-viewDirection, n);
                float cloud = mistNoise(at / 900.0 + reflected.xz * 1.6 + time * 0.012);
                vec3 skyTone = mix(sky, zenith, clamp(reflected.y * 1.25 - 0.15, 0.0, 1.0)) * (0.8 + cloud * 0.45);
                float light = 0.58 + 0.62 * max(dot(n, sunDirection), 0.0);
                vec3 colour = mix(body * light, skyTone, clamp(mirror * 1.35 + 0.02, 0.0, 0.6));
                // What stands on the far bank is mirrored in the water before it, and high ground
                // between here and the sun throws its shadow over it. Both walk over the heights.
                float jitterAt = mistNoise(at * 0.9) * 0.5 + 0.75, stands = 0.0, shade = 0.0, away = 9.0 * jitterAt;
                vec3 ray = normalize(reflect(-viewDirection, normalize(vec3(-slope.x * 0.55, 1.0, -slope.y * 0.55))));
                vec2 sunward = sunDirection.xz / max(sunDirection.y, 0.2);
                for (int i = 0; i < 6; i++) {
                    vec2 spot = at + ray.xz / max(ray.y, 0.2) * away;
                    stands = max(stands, smoothstep(0.0, 5.0 + away * 0.16, ground(spot) - away));
                    shade = max(shade, smoothstep(0.0, 8.0 + away * 0.1, ground(at + sunward * away) - away));
                    away *= 1.95;
                }
                colour = mix(colour, bankTone * (0.75 + 0.3 * cloud), stands * mix(0.72, 0.3, swell) * smoothstep(0.0, 6.0, depth));
                colour *= 1.0 - shade * 0.34;
                // Sun on the water: a soft sheen and hard sparks that come and go
                vec3 halfway = normalize(sunDirection + viewDirection), steep = normalize(vec3(-slope.x * 1.5 - small.x * 0.05, 1.0, -slope.y * 1.5 - small.y * 0.05));
                float shine = max(dot(n, halfway), 0.0), spark = max(dot(steep, halfway), 0.0);
                colour += sunColour * (pow(shine, 70.0) * 0.1 + pow(spark, 520.0) * 2.6 * (0.35 + gust)) * (1.0 - shade) * (1.0 - stands * 0.7);
                // Caustics dance over the bed where it is shallow
                float net = mistNoise(at / 8.5 + slope * 5.0 + time * 0.35) , web = mistNoise(at.yx / 7.3 - slope.yx * 5.0 - time * 0.3);
                colour += sunColour * pow(1.0 - abs(net - web), 9.0) * 0.16 * exp(-max(depth, 0.0) / 13.0) * smoothstep(0.5, 4.0, depth);
                // Foam: lines of surf that run up the bank, and torn caps on the steepest waves
                float lace = mistNoise(at / 6.2 + slope * 3.0 + time * 0.12) * 0.5 + mistNoise(at / 2.6 - time * 0.15) * 0.3 + mistNoise(at / 15.0 - time * 0.08) * 0.2;
                float surge = shoreline / (30.0 + swell * 16.0) + time * (0.1 + swell * 0.05) + mistNoise(at / 85.0) * 1.7, line = fract(surge), near = smoothstep(66.0 + swell * 46.0, 4.0, shoreline);
                float surf = smoothstep(0.0, 0.1, line) * smoothstep(0.62, 0.1, line) * near * (0.5 + swell * 0.5), brim = smoothstep(9.0 + swell * 5.0, 0.0, shoreline);
                // Only the sea breaks on its shore. Still water just laps at it, here and there.
                float open = smoothstep(0.55, 0.95, swell), laps = smoothstep(5.0, 0.0, shoreline) * smoothstep(0.5, 0.72, mistNoise(at / 60.0 + 4.0)) * 0.3;
                float edge = smoothstep(0.56, 0.86, lace * 0.72 + surf * 0.6 + brim * 0.5 - 0.06) * max(near, brim) * open * smoothstep(0.2, 0.55, mistNoise(at / 210.0 + 9.0) + 0.12) + laps * lace * (1.0 - open);
                float cap = smoothstep(2.9, 4.2, -broad.w + long_.z * 0.5 + gust * 0.9) * smoothstep(0.42, 0.72, lace + 0.08) * smoothstep(0.6, 1.0, swell) * smoothstep(90.0, 300.0, shoreline);
                float foam = clamp(edge * (0.62 + swell * 0.3) + cap * 0.8, 0.0, 0.94);
                colour = mix(colour, vec3(0.86, 0.91, 0.9) * (0.82 + lace * 0.3), foam);
                float alpha = clamp(max(smoothstep(-0.5, 4.0, depth) * mix(0.2, 0.975, pow(sink, 0.8)), foam * smoothstep(-0.5, 1.6, depth)), 0.0, 1.0);
                colour = applyVision(colour, vPlace);
                alpha = mix(1.0, alpha, smoothstep(0.02, 0.4, texture2D(worldVision, at / worldSize).r));
                gl_FragColor = vec4(colour, alpha);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }` });
}
