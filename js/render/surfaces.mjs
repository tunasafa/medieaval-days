import * as THREE from '../../vendor/three/three.module.min.js';

// Every surface in the game is generated here: no image files. Each layer holds
// a neutral tone (mid grey leaves the model's own colour unchanged), a height, a
// normal and a roughness. Terrain, buildings, animals and cloth share the set.

const SIZE = 256;
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

const table = new Uint8Array(512);
{
    let state = 20260719;
    const order = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
        state = Math.imul(state ^ (state >>> 13), 1274126177) + 11 >>> 0;
        const j = state % (i + 1);
        [order[i], order[j]] = [order[j], order[i]];
    }
    for (let i = 0; i < 512; i++) table[i] = order[i & 255];
}
const hash = (x, y, seed = 0) => table[(table[(x + seed * 37) & 255] + y + seed * 91) & 255] / 255;
const wrap = (v, n) => ((v % n) + n) % n;

// Value noise that repeats every `period` cells, so each layer tiles.
function noise(x, y, period, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const x0 = wrap(xi, period), x1 = wrap(xi + 1, period), y0 = wrap(yi, period), y1 = wrap(yi + 1, period);
    return mix(mix(hash(x0, y0, seed), hash(x1, y0, seed), u), mix(hash(x0, y1, seed), hash(x1, y1, seed), u), v);
}

function fbm(u, v, period, octaves, seed = 0) {
    let sum = 0, amplitude = 0.5, total = 0;
    for (let i = 0; i < octaves; i++) {
        sum += noise(u * period, v * period, period, seed + i) * amplitude;
        total += amplitude;
        amplitude *= 0.5;
        period *= 2;
    }
    return sum / total;
}

// Distance to the nearest and second nearest jittered point, with its identity.
function cells(u, v, period, seed = 0, jitter = 0.85) {
    const x = u * period, y = v * period, xi = Math.floor(x), yi = Math.floor(y);
    let near = 9, next = 9, id = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const cx = wrap(xi + i, period), cy = wrap(yi + j, period);
        const dx = xi + i + 0.5 + (hash(cx, cy, seed) - 0.5) * jitter - x, dy = yi + j + 0.5 + (hash(cx, cy, seed + 1) - 0.5) * jitter - y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < near) { next = near; near = d; id = hash(cx, cy, seed + 2); } else if (d < next) next = d;
    }
    return [near, next, id];
}

// Staggered courses of blocks. Returns the block's identity and the mortar gap.
function courses(u, v, rows, across, seed, gap) {
    const y = v * rows, row = Math.floor(y), fy = y - row;
    const offset = hash(row, 3, seed) * 0.6 + (row & 1) * 0.5;
    const x = wrap(u * across + offset, across), column = Math.floor(x), fx = x - column;
    const split = hash(column, row, seed + 5);
    let fxx = fx, id = hash(column, row, seed), width = 1;
    if (split > 0.62) { width = 0.5; fxx = fx * 2 % 1; id = hash(column + (fx > 0.5 ? 77 : 0), row, seed); }
    const edgeX = Math.min(fxx, 1 - fxx) * width * rows / across * 1, edgeY = Math.min(fy, 1 - fy);
    return [ease(0, gap, Math.min(edgeX, edgeY)), id, fxx, fy];
}

const grey = (t, r = 0) => [t + r, t, t - r];

// name: [world units per repeat, normal strength, (u, v) => [height, tone, roughness]]
const LAYERS = {
    grass: [150, 3.2, (u, v) => {
        const clump = fbm(u, v, 6, 3, 1), blade = fbm(u, v, 52, 2, 4), h = clump * 0.45 + blade * 0.55;
        const straw = ease(0.62, 0.8, fbm(u, v, 30, 2, 9));
        const t = 0.62 + h * 0.76;
        return [h, [t * (1 + straw * 0.26), t * (1 + straw * 0.08), t * (1 - straw * 0.2)], 0.95];
    }],
    meadow: [170, 3, (u, v) => {
        const h = fbm(u, v, 40, 3, 21) * 0.6 + fbm(u, v, 5, 2, 23) * 0.4, bare = ease(0.55, 0.72, fbm(u, v, 9, 3, 27));
        const t = 0.66 + h * 0.66;
        return [h - bare * 0.12, [t * (1 + bare * 0.1), t, t * (1 - bare * 0.07)], 0.95];
    }],
    dirt: [140, 3.6, (u, v) => {
        const [near, , id] = cells(u, v, 17, 31), stone = id > 0.8 ? ease(0.36, 0.16, near) * (id - 0.72) * 3 : 0;
        const h = fbm(u, v, 12, 4, 33) * 0.7 + stone * 0.5, t = 0.68 + fbm(u, v, 12, 4, 33) * 0.46 + fbm(u, v, 40, 2, 35) * 0.16 + stone * 0.07;
        return [h, grey(t, 0.015), 0.96];
    }],
    rock: [310, 8, (u, v) => {
        // Weathered beds: warped strata, ridges and a few hairline joints.
        const wx = fbm(u, v, 4, 4, 41) - 0.5, wy = fbm(u, v, 4, 4, 45) - 0.5;
        const bed = Math.abs(wrap(v * 7 + wy * 3.4 + wx * 1.2, 1) - 0.5) * 2, ridge = 1 - Math.abs(fbm(u + wx * 0.2, v + wy * 0.2, 6, 5, 47) * 2 - 1);
        const [near, next] = cells(u + wx * 0.34, v + wy * 0.34, 5, 49), joint = ease(0, 0.05, next - near), grit = fbm(u, v, 32, 3, 51);
        const h = ease(0, 0.8, bed) * 0.22 + ridge * 0.42 + grit * 0.24 + joint * 0.12;
        return [h, grey(0.48 + h * 0.74 + (wx + wy) * 0.24, 0.012 + wx * 0.04), 0.92];
    }],
    sand: [130, 2.6, (u, v) => {
        const bend = fbm(u, v, 4, 3, 61);
        const ripple = 0.5 + 0.5 * Math.sin((v * 13 + bend * 2.4 + Math.sin(u * Math.PI * 4) * 0.35) * Math.PI * 2);
        const h = ripple * 0.6 + fbm(u, v, 60, 2, 63) * 0.3;
        return [h, grey(0.84 + ripple * 0.14 + fbm(u, v, 70, 1, 66) * 0.18, 0.01), 0.97];
    }],
    snow: [210, 2, (u, v) => {
        const h = fbm(u, v, 5, 4, 71) * 0.8 + fbm(u, v, 50, 2, 73) * 0.2;
        return [h, [0.9 + h * 0.16, 0.92 + h * 0.15, 0.97 + h * 0.12], 0.72];
    }],
    gravel: [110, 4.5, (u, v) => {
        const [near, next, id] = cells(u, v, 15, 81), h = ease(0.02, 0.3, next - near) * 0.8 + fbm(u, v, 30, 2, 83) * 0.2;
        return [h, grey(0.5 + h * 0.4 + id * 0.36, (id - 0.5) * 0.06), 0.88];
    }],
    litter: [120, 3.4, (u, v) => {
        const [near, next, id] = cells(u, v, 24, 91), h = ease(0, 0.4, next - near) * 0.5 + id * 0.5;
        const t = 0.55 + h * 0.7;
        return [h, [t * (0.95 + id * 0.35), t * (1.02 - id * 0.05), t * 0.86], 0.95];
    }],
    masonry: [116, 5.5, (u, v) => {
        const [gap, id, , fy] = courses(u, v, 8, 5, 101, 0.16), grain = fbm(u, v, 26, 3, 103);
        const h = gap * (0.62 + id * 0.18) + grain * 0.2;
        return [h, grey((0.5 + gap * 0.3) + id * 0.3 + grain * 0.24 - (1 - fy) * 0.05 * gap, (id - 0.5) * 0.07), 0.9];
    }],
    ashlar: [128, 3.6, (u, v) => {
        const [gap, id] = courses(u, v, 5, 3, 111, 0.07), grain = fbm(u, v, 20, 4, 113);
        return [gap * 0.72 + grain * 0.16 + id * 0.05, grey(0.66 + gap * 0.16 + id * 0.16 + grain * 0.18, (id - 0.5) * 0.04), 0.82];
    }],
    plaster: [190, 1.8, (u, v) => {
        const stain = fbm(u, v, 5, 4, 121), grain = fbm(u, v, 46, 2, 123), chip = ease(0.71, 0.75, fbm(u, v, 9, 4, 126));
        return [stain * 0.3 + grain * 0.4 - chip * 0.3, grey(0.82 + stain * 0.26 + grain * 0.1 - chip * 0.17, chip * 0.03), 0.93];
    }],
    planks: [84, 4.4, (u, v) => {
        const x = u * 7, board = Math.floor(x), fx = x - board, id = hash(board, 7, 131);
        const grain = fbm(u, v * 0.13 + id, 56, 2, 133), joint = ease(0, 0.035, Math.abs(wrap(v + id, 1) - 0.5));
        const gap = ease(0, 0.1, Math.min(fx, 1 - fx)) * joint;
        return [gap * 0.7 + grain * 0.28, grey(0.42 + gap * 0.28 + id * 0.26 + grain * 0.32, 0.02 * id), 0.86];
    }],
    logs: [96, 7, (u, v) => {
        const y = v * 5, row = Math.floor(y), fy = y - row, id = hash(row, 9, 141), round = Math.sqrt(Math.max(0, 1 - (fy * 2 - 1) ** 2));
        const bark = fbm(u * 0.5 + id, v * 2, 24, 3, 143);
        return [round * 0.8 + bark * 0.2, grey(0.34 + round * 0.4 + bark * 0.36 + id * 0.12), 0.9];
    }],
    tile: [72, 6.5, (u, v) => {
        const y = v * 6, row = Math.floor(y), fy = y - row, x = u * 8, column = Math.floor(x), fx = x - column;
        const id = hash(column, row, 151), pan = Math.sin(fx * Math.PI);
        const h = pan * 0.55 + (1 - fy) * 0.4;
        return [h, grey(0.46 + pan * 0.34 + id * 0.28 + (1 - fy) * 0.12 + ease(0.12, 0, fy) * -0.26, (id - 0.5) * 0.08), 0.72];
    }],
    slate: [84, 4.4, (u, v) => {
        const y = v * 7, row = Math.floor(y), fy = y - row, x = wrap(u * 7 + (row & 1) * 0.5, 7), column = Math.floor(x), fx = x - column;
        const id = hash(column, row, 161), gap = ease(0, 0.08, Math.min(fx, 1 - fx)) * ease(0, 0.13, fy);
        return [gap * 0.5 + (1 - fy) * 0.45, grey(0.5 + gap * 0.22 + id * 0.36 + fbm(u, v, 30, 2, 163) * 0.14, (id - 0.5) * 0.05), 0.66];
    }],
    thatch: [100, 5, (u, v) => {
        const row = wrap(v * 4 + fbm(u, 0.2, 14, 2, 171) * 0.5, 1), straw = fbm(u, v * 0.1, 88, 2, 173);
        const h = straw * 0.6 + (1 - row) * 0.35;
        return [h, grey(0.44 + straw * 0.6 + (1 - row) * 0.2, 0.03), 0.98];
    }],
    cloth: [60, 1.8, (u, v) => {
        const weave = (Math.sin(u * 256 * 0.7854) * Math.sin(v * 256 * 0.7854)) * 0.5 + 0.5, fold = fbm(u, v * 0.4, 7, 2, 181);
        return [weave * 0.25 + fold * 0.6, grey(0.78 + fold * 0.34 + weave * 0.05), 0.9];
    }],
    metal: [54, 2.2, (u, v) => {
        const [near] = cells(u, v, 9, 191, 0.5), scratch = fbm(u, v * 0.2, 60, 1, 193);
        return [near * 0.7 + scratch * 0.1, grey(0.8 + (1 - near) * 0.22 + scratch * 0.16), 0.34];
    }],
    leaf: [64, 6, (u, v) => {
        const [near, next, id] = cells(u, v, 9, 201), h = ease(0.75, 0.05, near) * 0.8 + id * 0.2, t = 0.42 + h * 0.74;
        return [h, [t * (0.94 + id * 0.2), t, t * (0.95 - id * 0.14)], 0.85];
    }],
    brick: [92, 3.6, (u, v) => {
        const [gap, id] = courses(u, v, 11, 5, 211, 0.16), grain = fbm(u, v, 34, 2, 213);
        return [gap * 0.5 + grain * 0.25, grey(0.66 + gap * 0.14 + id * 0.16 + grain * 0.22, (id - 0.5) * 0.05), 0.93];
    }],
    fur: [40, 4, (u, v) => {
        const lock = fbm(u, v * 0.3, 30, 3, 221), tuft = fbm(u, v, 8, 2, 223);
        return [lock * 0.7 + tuft * 0.3, grey(0.5 + lock * 0.64 + tuft * 0.3), 0.96];
    }],
    plain: [80, 0.6, (u, v) => { const n = fbm(u, v, 18, 3, 231); return [n, grey(0.94 + n * 0.12), 0.8]; }],
    scale: [32, 5, (u, v) => {
        const y = v * 6, row = Math.floor(y), fy = y - row, x = wrap(u * 6 + (row & 1) * 0.5, 6), fx = x - Math.floor(x);
        const arc = ease(0.62, 0.48, Math.hypot(fx - 0.5, (1 - fy) * 0.62)), id = hash(Math.floor(x), row, 241);
        return [arc * 0.6 + fy * 0.3, grey(0.5 + arc * 0.34 + fy * 0.16 + id * 0.14), 0.4];
    }]
};

export const layerNames = Object.keys(LAYERS);
export const LAYER = Object.fromEntries(layerNames.map((name, i) => [name, i]));
export const layerScale = layerNames.map(name => 1 / LAYERS[name][0]);

let textures = null;

export function surfaceTextures(anisotropy = 4) {
    if (textures) return textures;
    const count = layerNames.length, pixels = SIZE * SIZE;
    const tone = new Uint8Array(pixels * 4 * count), relief = new Uint8Array(pixels * 4 * count);
    const heights = new Float32Array(pixels);
    layerNames.forEach((name, layer) => {
        const [, strength, shade] = LAYERS[name], start = layer * pixels * 4;
        for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
            const k = y * SIZE + x, o = start + k * 4, [h, colour, rough] = shade((x + 0.5) / SIZE, (y + 0.5) / SIZE);
            heights[k] = h;
            for (let c = 0; c < 3; c++) tone[o + c] = clamp01(colour[c] * 0.5) * 255;
            tone[o + 3] = clamp01(h) * 255;
            relief[o + 2] = rough * 255;
        }
        for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
            const left = heights[y * SIZE + (x + SIZE - 1) % SIZE], right = heights[y * SIZE + (x + 1) % SIZE];
            const below = heights[(y + SIZE - 1) % SIZE * SIZE + x], above = heights[(y + 1) % SIZE * SIZE + x];
            const nx = (left - right) * strength, ny = (below - above) * strength, length = Math.hypot(nx, ny, 1), o = start + (y * SIZE + x) * 4;
            relief[o] = (nx / length * 0.5 + 0.5) * 255;
            relief[o + 1] = (ny / length * 0.5 + 0.5) * 255;
            // Creases gather shade.
            relief[o + 3] = clamp01(0.5 + (heights[y * SIZE + x] - (left + right + below + above) / 4) * 5 + heights[y * SIZE + x] * 0.55) * 255;
        }
    });
    const finish = data => {
        const texture = new THREE.DataArrayTexture(data, SIZE, SIZE, count);
        texture.format = THREE.RGBAFormat;
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.magFilter = THREE.LinearFilter;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.generateMipmaps = true;
        texture.anisotropy = anisotropy;
        texture.needsUpdate = true;
        return texture;
    };
    return textures = { tone: finish(tone), relief: finish(relief) };
}
