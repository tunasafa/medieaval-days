// Composes sprigs, fronds and grass tufts from scanned leaves.
//
//   npm install --no-save sharp
//   node scripts/bake-foliage.mjs <folder with ambientCG downloads> [output folder]
//
// Source: ambientcg.com leaf and foliage sets, CC0. See docs/field-art.md.
// Every plant part becomes <name>.webp (colour, levelled to a neutral average so each
// climate can tint it) and <name>-m.webp: four grey tiles with the cut-out, the way
// each leaf faces (x, y) and how deep it lies inside the sprig. Stems enter at the
// bottom middle of the picture.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(process.env.SHARP_FROM || import.meta.url);
const sharp = require('sharp');
const [, , from, to = 'assets/surfaces/foliage'] = process.argv;
const SIZE = 512, S = 1024, { sin, cos, abs, min, max, hypot, PI, round, floor } = Math;

const linear = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const encode = v => { v = min(1, max(0, v)); return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); };
const mix = (a, b, t) => a + (b - a) * t, clamp01 = v => min(1, max(0, v));
let seed = 1; const random = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; }, spread = v => (random() * 2 - 1) * v;

// ---------------------------------------------------------------- leaf scans

// Cut a scan into single leaves, stem down. `stem` says where stems point in the scan.
const scans = new Map();
async function leaves(name, stem = 'down', least = 0.004) {
    const key = name + stem; if (scans.has(key)) return scans.get(key);
    const dir = path.join(from, name), pick = end => path.join(dir, fs.readdirSync(dir).find(f => f.includes(end) && f.endsWith('.jpg'))), turn = { down: 0, right: 90, left: 270, up: 180 }[stem];
    const open = async (file, grey) => { let picture = sharp(file).resize(S, S).removeAlpha(); if (turn) picture = sharp(await picture.rotate(turn).png().toBuffer()); return (grey ? picture.toColourspace('b-w').extractChannel(0) : picture.toColourspace('srgb')).raw().toBuffer(); };
    const mask = await open(pick('_Opacity'), true), tone = await open(pick('_Color')), seen = new Uint8Array(S * S), list = [];
    for (let start = 0; start < S * S; start++) {
        if (seen[start] || mask[start] < 128) continue;
        const stack = [start], cells = []; let x0 = S, x1 = 0, y0 = S, y1 = 0; seen[start] = 1;
        while (stack.length) { const k = stack.pop(), x = k % S, y = k / S | 0; cells.push(k); x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y); for (const n of [x > 0 ? k - 1 : -1, x < S - 1 ? k + 1 : -1, k - S, k + S]) if (n >= 0 && n < S * S && !seen[n] && mask[n] >= 128) { seen[n] = 1; stack.push(n); } }
        if (cells.length < S * S * least || x0 < 2 || x1 > S - 3) continue;
        const w = x1 - x0 + 7, h = y1 - y0 + 7, own = new Uint8Array(S * S), leaf = { w, h, rgb: new Float32Array(w * h * 3), a: new Float32Array(w * h) };
        for (const k of cells) own[k] = 1;
        const sum = [0, 0, 0]; for (const k of cells) for (let c = 0; c < 3; c++) sum[c] += linear(tone[k * 3 + c]) / cells.length;
        // Bleached rims from the scanner lamp take the colour of the leaf just inside.
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const px = x0 + x - 3, py = y0 + y - 3, o = y * w + x; if (px < 0 || py < 0 || px >= S || py >= S) continue; const k = py * S + px; leaf.a[o] = own[k] ? mask[k] / 255 : 0; let q = k; if (!own[k] || mask[k] < 250) { const cx = round(mix(px, (x0 + x1) / 2, 0.06)), cy = round(mix(py, (y0 + y1) / 2, 0.06)); if (own[cy * S + cx]) q = cy * S + cx; } for (let c = 0; c < 3; c++) leaf.rgb[o * 3 + c] = own[q] ? linear(tone[q * 3 + c]) : sum[c]; }
        leaf.mean = sum; list.push(leaf);
    }
    if (name === 'Foliage001') list.splice(0, list.length, ...list.filter(l => l.w / l.h < 0.13));            // straight blades only
    if (!list.length) throw new Error('No leaves found in ' + name);
    scans.set(key, list); return list;
}

// ------------------------------------------------------------------- canvas

class Sheet {
    constructor() { const n = S * S; this.rgb = new Float32Array(n * 3); this.a = new Float32Array(n); this.nx = new Float32Array(n); this.ny = new Float32Array(n); this.deep = new Float32Array(n).fill(1); }

    // Lay a leaf down: (x, y) is its stem, 0..1 with y up; `angle` 0 points up.
    leaf(leaf, x, y, angle, length, { wide = 1, shade = 1, tint = [1, 1, 1], tilt = 0.5, shadow = 0.42, from: start = 0, cup = 0.6, flip = random() > 0.5, deep = 1 } = {}) {
        const h = length * S, w = h * leaf.w / leaf.h * wide, c = cos(angle), s = sin(angle), px = x * S, py = (1 - y) * S, pad = S * 0.012, lean = random() * PI * 2, tx = cos(lean) * tilt * random(), ty = sin(lean) * tilt * random() + 0.12;
        const corners = [[-w / 2, 0], [w / 2, 0], [-w / 2, -h], [w / 2, -h]].map(([u, v]) => [px + u * c - v * s, py + u * s + v * c]), x0 = max(0, floor(min(...corners.map(p => p[0])) - pad)), x1 = min(S - 1, max(...corners.map(p => p[0])) + pad), y0 = max(0, floor(min(...corners.map(p => p[1])) - pad)), y1 = min(S - 1, max(...corners.map(p => p[1])) + pad);
        const at = (qx, qy) => { const dx = qx - px, dy = qy - py; let u = (dx * c + dy * s) / w + 0.5, v = 1 + (-dx * s + dy * c) / h; if (flip) u = 1 - u; return [u, v]; };
        const pick = (u, v) => { if (u < 0 || v < 0 || u > 1 || v > 1 - start) return null; const fx = min(leaf.w - 1.001, u * (leaf.w - 1)), fy = min(leaf.h - 1.001, v * (leaf.h - 1)), i = floor(fx), j = floor(fy), a = fx - i, b = fy - j, o = j * leaf.w + i; return [o, a, b]; };
        const alpha = p => p ? (leaf.a[p[0]] * (1 - p[1]) + leaf.a[p[0] + 1] * p[1]) * (1 - p[2]) + (leaf.a[p[0] + leaf.w] * (1 - p[1]) + leaf.a[p[0] + leaf.w + 1] * p[1]) * p[2] : 0;
        if (shadow) for (let qy = y0; qy <= y1; qy++) for (let qx = x0; qx <= x1; qx++) { const k = qy * S + qx; if (this.a[k] < 0.05) continue; let sum = 0; for (const [i, j] of [[0, 0], [3, 2], [-3, 2], [2, -4], [-2, 5]]) sum += alpha(pick(...at(qx - S * 0.006 + i, qy - S * 0.009 + j))); if (sum > 0) this.deep[k] *= 1 - shadow * sum / 5; }
        for (let qy = y0; qy <= y1; qy++) for (let qx = x0; qx <= x1; qx++) {
            const [u, v] = at(qx, qy), p = pick(u, v); if (!p) continue; const a = alpha(p); if (a < 0.02) continue;
            const k = qy * S + qx, o = p[0] * 3, f = a, b = 1 - a, side = (u - 0.5) * 2 * (flip ? -1 : 1), bend = side * cup + (abs(side) < 0.12 ? -side * 3 : 0);
            for (let i = 0; i < 3; i++) this.rgb[k * 3 + i] = this.rgb[k * 3 + i] * b + leaf.rgb[o + i] * tint[i] * shade * f;
            const nx = bend * c + tx, ny = -bend * s + ty;
            this.nx[k] = this.nx[k] * b + nx * f; this.ny[k] = this.ny[k] * b + ny * f; this.deep[k] = this.deep[k] * b + deep * f; this.a[k] = max(this.a[k], a);
        }
        return this;
    }

    // Twigs and stems: a tapering stroke along points.
    twig(points, r0, r1, colour = [0.09, 0.06, 0.035], deep = 0.8) {
        for (let i = 0; i < points.length - 1; i++) { const [ax, ay] = points[i], [bx, by] = points[i + 1], steps = Math.ceil(hypot(bx - ax, by - ay) * S); for (let q = 0; q <= steps; q++) { const t = q / steps, r = mix(r0, r1, (i + t) / (points.length - 1)) * S, x = mix(ax, bx, t) * S, y = (1 - mix(ay, by, t)) * S; for (let j = -Math.ceil(r); j <= r; j++) for (let k = -Math.ceil(r); k <= r; k++) { const d = hypot(j, k) / r; if (d > 1) continue; const px = round(x + k), py = round(y + j); if (px < 0 || py < 0 || px >= S || py >= S) continue; const o = py * S + px, light = 0.65 + 0.55 * (1 - d) - k / r * 0.2; for (let c = 0; c < 3; c++) this.rgb[o * 3 + c] = colour[c] * light; this.a[o] = 1; this.nx[o] = k / r * 0.8; this.ny[o] = -j / r * 0.8; this.deep[o] = deep; } } }
        return this;
    }

    blot(x, y, r, colour, { deep = 1, squash = 1 } = {}) { const R = r * S; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = hypot(i, j / squash) / R; if (d > 1) continue; const px = round(x * S + i), py = round((1 - y) * S + j); if (px < 0 || py < 0 || px >= S || py >= S) continue; const o = py * S + px, l = 0.7 + 0.5 * (1 - d * d) - (i + j) / R * 0.12; for (let c = 0; c < 3; c++) this.rgb[o * 3 + c] = colour[c] * l; this.a[o] = 1; this.nx[o] = i / R * 0.9; this.ny[o] = -j / R * 0.9; this.deep[o] = deep; } return this; }

    async save(name, { chroma = 0.88 } = {}) {
        const n = SIZE * SIZE, rgb = new Float32Array(n * 3), m = [0, 1, 2, 3].map(() => new Float32Array(n)), mean = [0, 0, 0]; let weight = 0;
        for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) { const k = y * SIZE + x; for (const o of [y * 2 * S + x * 2, y * 2 * S + x * 2 + 1, (y * 2 + 1) * S + x * 2, (y * 2 + 1) * S + x * 2 + 1]) { const a = this.a[o]; m[0][k] += a / 4; m[1][k] += this.nx[o] * a; m[2][k] += this.ny[o] * a; m[3][k] += this.deep[o] * a; for (let c = 0; c < 3; c++) rgb[k * 3 + c] += this.rgb[o * 3 + c] * a; } const a = m[0][k] * 4; if (a > 0) { for (let c = 1; c < 4; c++) m[c][k] /= a; for (let c = 0; c < 3; c++) { rgb[k * 3 + c] /= a; mean[c] += rgb[k * 3 + c] * m[0][k]; } weight += m[0][k]; } }
        const middle = (mean[0] * 0.25 + mean[1] * 0.65 + mean[2] * 0.1) / weight;
        for (let k = 0; k < n; k++) { if (!m[0][k]) continue; const l = rgb[k * 3] * 0.25 + rgb[k * 3 + 1] * 0.65 + rgb[k * 3 + 2] * 0.1; for (let c = 0; c < 3; c++) { const tone = rgb[k * 3 + c] / max(0.004, l); rgb[k * 3 + c] = 0.3 * (l / middle) ** 0.85 * mix(1, tone, chroma); } }
        // Colour runs on under the cut-out, so distant mip levels show no dark fringe.
        let level = { w: SIZE, rgb, a: Float32Array.from(m[0], v => v > 0.1 ? 1 : 0) }; const chain = [level];
        while (level.w > 1) { const w = level.w / 2, next = { w, rgb: new Float32Array(w * w * 3), a: new Float32Array(w * w) }; for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { let t = 0; for (const o of [y * 2 * level.w + x * 2, y * 2 * level.w + x * 2 + 1, (y * 2 + 1) * level.w + x * 2, (y * 2 + 1) * level.w + x * 2 + 1]) { t += level.a[o]; for (let c = 0; c < 3; c++) next.rgb[(y * w + x) * 3 + c] += level.rgb[o * 3 + c] * level.a[o]; } if (t) for (let c = 0; c < 3; c++) next.rgb[(y * w + x) * 3 + c] /= t; next.a[y * w + x] = min(1, t); } chain.push(next); level = next; }
        for (let i = chain.length - 2; i >= 0; i--) { const here = chain[i], up = chain[i + 1]; for (let y = 0; y < here.w; y++) for (let x = 0; x < here.w; x++) { const k = y * here.w + x, q = (y >> 1) * up.w + (x >> 1), a = min(1, here.a[k]); for (let c = 0; c < 3; c++) here.rgb[k * 3 + c] = here.rgb[k * 3 + c] * a + up.rgb[q * 3 + c] * (1 - a); } }
        const tone = Buffer.alloc(n * 3), grey = Buffer.alloc(n * 4); for (let k = 0; k < n * 3; k++) tone[k] = encode(rgb[k]);
        for (let t = 0; t < 4; t++) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) { const k = y * SIZE + x, v = t === 0 ? m[0][k] : m[0][k] ? (t === 3 ? m[3][k] : clamp01(m[t][k] * 0.45 + 0.5)) : t === 3 ? 0.8 : 0.5; grey[((t >> 1) * SIZE + y) * SIZE * 2 + (t & 1) * SIZE + x] = round(clamp01(v) * 255); }
        fs.mkdirSync(to, { recursive: true });
        await sharp(tone, { raw: { width: SIZE, height: SIZE, channels: 3 } }).webp({ quality: 80, smartSubsample: true, effort: 6 }).toFile(path.join(to, name + '.webp'));
        await sharp(grey, { raw: { width: SIZE * 2, height: SIZE * 2, channels: 1 } }).webp({ quality: 78, effort: 6 }).toFile(path.join(to, name + '-m.webp'));
        if (process.env.PREVIEW) { const out = Buffer.alloc(n * 4); for (let k = 0; k < n; k++) { for (let c = 0; c < 3; c++) out[k * 4 + c] = encode(rgb[k * 3 + c] * mix(0.45, 1, m[3][k]) * [1, 1, 1][c]); out[k * 4 + 3] = m[0][k] * 255; } await sharp(out, { raw: { width: SIZE, height: SIZE, channels: 4 } }).png().toFile(path.join(process.env.PREVIEW, name + '.png')); }
        console.log(name, (weight / n * 100).toFixed(0) + '% covered');
    }
}

// --------------------------------------------------------------- plant parts

const one = list => list[floor(random() * list.length)];
// A branching sprig filled with leaves, back to front.
async function sprig(name, sets, { count = 90, length = 0.2, reach = 0.86, fan = 1, wide = 1, seed: start = 7, chroma, snow = 0 } = {}) {
    seed = start; const list = []; for (const [set, stem, least] of sets) list.push(...await leaves(set, stem, least)); const sheet = new Sheet(), twigs = [], ends = [];
    const main = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [0.5 + sin(t * 3 + start) * 0.03 * t, t * reach * 0.86]; }); twigs.push([main, 0.011, 0.004]);
    for (let i = 0; i < 12; i++) { const t = 0.1 + i / 12 * 0.84, m = i % 2 ? 1 : -1, base = main[floor(t * 8)], long = (0.42 - abs(t - 0.45) * 0.42) * fan * (0.85 + random() * 0.3), a = m * (1.15 - t * 0.55) + spread(0.12), pts = Array.from({ length: 5 }, (_, k) => { const q = k / 4; return [base[0] + sin(a * (1 - q * 0.15)) * long * q, base[1] + cos(a * (1 - q * 0.15)) * long * q]; }); twigs.push([pts, 0.006, 0.0025]); for (let k = 1; k < 5; k++) ends.push([pts[k], a, 0.4 + k * 0.15]); }
    for (let k = 2; k < 9; k++) ends.push([main[k], 0, 0.8]);
    const placed = Array.from({ length: count }, (_, i) => { const [[x, y], a, r] = ends[i % ends.length]; return { x: x + spread(0.035), y: y + spread(0.035), a: a + spread(1.25), l: length * (0.72 + random() * 0.5), rank: random() * 0.7 + r * 0.3 + i / count * 0.3 }; }).sort((p, q) => p.rank - q.rank);
    const half = floor(count * 0.35); placed.forEach((p, i) => { if (i === half) for (const t of twigs) sheet.twig(...t); const q = i / count; sheet.leaf(one(list), p.x, p.y, p.a, p.l, { wide: wide * (0.62 + random() * 0.42), shade: 0.72 + q * 0.34 + spread(0.12), tint: [1 + spread(0.1), 1 + spread(0.04), 1 + spread(0.12)], deep: 0.5 + q * 0.5, tilt: 0.95 }); });
    if (snow) frost(sheet, snow); await sheet.save(name, { chroma });
}
// Snow settles on whatever lies on top.
function frost(sheet, amount) { for (let k = 0; k < S * S; k++) { if (sheet.a[k] < 0.02) continue; const x = k % S, y = k / S | 0, n = sin(x * 0.031 + sin(y * 0.017) * 2) * 0.5 + sin(y * 0.043 + x * 0.013) * 0.5, q = clamp01((sheet.deep[k] - 0.74 + n * 0.34) * 3) * amount; for (let c = 0; c < 3; c++) sheet.rgb[k * 3 + c] = mix(sheet.rgb[k * 3 + c], [0.86, 0.9, 0.96][c] * 1.1, q); } }
// A conifer bough: flat fronds in pairs along a drooping stem.
async function bough(name, { snow = 0, seed: start = 3, chroma = 0.85 } = {}) {
    seed = start; const list = (await leaves('LeafSet019', 'right')).sort((a, b) => b.h - a.h).slice(0, 3), sheet = new Sheet(), n = 13;
    for (const layer of [0, 1]) for (let i = layer ? 0 : 1; i < n; i++) { const t = i / (n - 1), y = 0.02 + t * 0.64, long = mix(0.52, 0.3, t ** 1.4) * (0.88 + random() * 0.22); for (const m of [-1, 1]) sheet.leaf(one(list), 0.5 + m * 0.006, y + spread(0.012), m * (1.12 - t * 0.62) + spread(0.1), long, { wide: 1.02, shade: layer ? 1.05 + spread(0.1) : 0.66, deep: layer ? 1 : 0.55, tint: [1 + spread(0.08), 1, 1 + spread(0.1)], tilt: 0.7, cup: 0.45 }); }
    sheet.leaf(list[0], 0.5, 0.5, spread(0.05), 0.49, { shade: 1.12, tilt: 0.4 }); sheet.twig([[0.5, 0], [0.502, 0.35], [0.5, 0.66]], 0.012, 0.003, [0.1, 0.065, 0.04], 0.9); if (snow) frost(sheet, snow); await sheet.save(name, { chroma });
}
// A feather palm leaf.
async function frond(name) {
    seed = 11; const list = await leaves('Foliage001', 'down', 0.002), sheet = new Sheet(), n = 34;
    for (const m of [-1, 1]) for (let i = 0; i < n; i++) { const t = i / (n - 1), y = 0.1 + t * 0.84, long = 0.5 * sin(PI * (0.16 + t * 0.78)) ** 0.7 * (0.94 + random() * 0.12); sheet.leaf(one(list), 0.5, y, m * (1.32 - t * 0.78) + spread(0.07), long, { wide: 1.5, shade: 0.8 + random() * 0.42, deep: 0.72 + random() * 0.28, tint: [1 + spread(0.12), 1, 1], tilt: 0.6, cup: 0.5, shadow: 0.3 }); }
    sheet.twig([[0.5, 0], [0.5, 0.5], [0.5, 0.97]], 0.014, 0.003, [0.3, 0.3, 0.09], 1); await sheet.save(name);
}
// Tufts stand on the bottom edge. Blades fan out, shorter towards the rim.
async function tuft(name, { blades = 46, sets = [['Foliage001', 'down', 0.002]], heads = null, height = 0.86, fan = 0.62, wide = 1.5, headSize = 0.3, seed: start = 5, flowers = null, chroma = 0.88, tints = [[1, 1, 1]], foot = 0.16 } = {}) {
    seed = start; const list = []; for (const [set, stem, least] of sets) list.push(...await leaves(set, stem, least)); const tops = []; if (heads) for (const [set, stem, least] of heads.sets) tops.push(...await leaves(set, stem, least)); const sheet = new Sheet();
    for (let i = 0; i < blades; i++) { const q = i / blades, x = spread(1) * foot, a = (x / foot * 0.55 + spread(0.5)) * fan, tall = height * (0.55 + random() * 0.45) * (1 - abs(a) * 0.22); sheet.leaf(one(list), 0.5 + x, -0.01, a, tall, { wide, shade: 0.6 + q * 0.5, deep: 0.45 + q * 0.55, tint: one(tints), tilt: 0.7, shadow: 0.35 }); }
    if (tops.length) for (let i = 0; i < heads.count; i++) { const x = ((i * 7 % heads.count + random()) / heads.count * 2 - 1) * foot * 0.95, a = (x / foot * 0.5 + spread(0.35)) * fan * 0.8; sheet.leaf(one(tops), 0.5 + x, heads.base ?? 0, a, height * (0.82 + random() * 0.26) * (heads.scale ?? 1), { wide: heads.wide ?? 1.25, shade: 0.9 + random() * 0.3, tint: heads.tint || [1, 1, 1], tilt: 0.5, shadow: 0.35 }); }
    if (flowers) for (let i = 0; i < flowers; i++) { const x = 0.5 + spread(0.34), y = 0.42 + random() * 0.46, r = 0.026 + random() * 0.012; sheet.twig([[0.5 + (x - 0.5) * 0.4, 0.1], [x, y]], 0.003, 0.002, [0.12, 0.2, 0.05], 0.9); for (let p = 0; p < 6; p++) { const a = p / 6 * PI * 2 + random(); sheet.blot(x + cos(a) * r * 0.85, y + sin(a) * r * 0.7, r * 0.62, [0.95, 0.95, 0.95], { deep: 1 }); } sheet.blot(x, y, r * 0.42, [0.75, 0.5, 0.08]); }
    await sheet.save(name, { chroma });
}

const PARTS = {
    oak: () => sprig('oak', [['LeafSet016', 'down']], { count: 130, length: 0.19, seed: 7 }),
    beech: () => sprig('beech', [['LeafSet024', 'down']], { count: 125, length: 0.17, seed: 19 }),
    maple: () => sprig('maple', [['LeafSet027', 'down'], ['LeafSet021', 'down', 0.01]], { count: 92, length: 0.25, seed: 23, chroma: 0.95 }),
    olive: () => sprig('olive', [['LeafSet002', 'down']], { count: 105, length: 0.23, seed: 31, wide: 0.95 }),
    willow: () => sprig('willow', [['LeafSet013', 'down']], { count: 120, length: 0.26, seed: 37, wide: 0.75 }),
    fir: () => bough('fir'), snowfir: () => bough('snowfir', { snow: 1 }), palm: () => frond('palm'),
    grass: () => tuft('grass', { blades: 58 }),
    straw: () => tuft('straw', { blades: 44, tints: [[1.5, 1.15, 0.6], [1.2, 1.05, 0.6], [1, 1, 0.7]], heads: { sets: [['Foliage002', 'down', 0.002]], count: 8, scale: 1.05 }, seed: 9 }),
    wheat: () => tuft('wheat', { blades: 30, height: 0.74, fan: 0.4, foot: 0.3, tints: [[1.7, 1.2, 0.5]], heads: { sets: [['Foliage002', 'down', 0.002]], count: 26, scale: 1.3, wide: 1.15, tint: [1.35, 1.15, 0.75] }, seed: 13, chroma: 0.8 }),
    reed: () => tuft('reed', { blades: 34, height: 0.98, fan: 0.34, foot: 0.22, wide: 1.1, heads: { sets: [['Foliage002', 'down', 0.002]], count: 5, scale: 1 }, seed: 17 }),
    flower: () => tuft('flower', { blades: 40, height: 0.62, flowers: 16, seed: 21, chroma: 0.9 })
};
const only = process.env.ONLY?.split(',');
for (const [name, make] of Object.entries(PARTS)) if (!only || only.includes(name)) await make();
