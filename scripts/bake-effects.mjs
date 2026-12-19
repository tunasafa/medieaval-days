// Bakes the film strips for fire, explosions and smoke into assets/effects.
// Fire and explosions are real fluid simulations (a gas that burns, rises, swirls
// and cools); smoke is a lit volume of noise. Nothing here comes from elsewhere.
//   node scripts/bake-effects.mjs [fire] [burst] [puff]
import { createRequire } from 'node:module';
import { mkdir, stat } from 'node:fs/promises';

const sharp = createRequire(process.env.SHARP_FROM || import.meta.url)('sharp');
const folder = new URL('../assets/effects/', import.meta.url).pathname;
const { floor, min, max, exp, hypot, sin, cos, PI, sqrt, abs, pow } = Math;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t, soft = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x, y, z) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1440662683); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const noise = (x, y, z) => {
    const i = floor(x), j = floor(y), k = floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    const row = (b, c) => mix(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u);
    return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w);
};
const fbm = (x, y, z, octaves) => { let sum = 0, size = 0.5, total = 0; for (let o = 0; o < octaves; o++) { sum += noise(x, y, z) * size; total += size; size *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 5.3; z = z * 2.03 + 9.7; } return sum / total; };

// A sheet of gas on a square grid, y up.
class Gas {
    constructor(n, seed) {
        Object.assign(this, { n, seed, t: 0 });
        for (const name of ['u', 'v', 'heat', 'soot', 'p', 'div', 'curl', 'a', 'b']) this[name] = new Float32Array(n * n);
    }
    at(f, x, y) { const n = this.n; x = clamp(x, 0, n - 1.001); y = clamp(y, 0, n - 1.001); const i = x | 0, j = y | 0, s = x - i, t = y - j, k = j * n + i; return (f[k] * (1 - s) + f[k + 1] * s) * (1 - t) + (f[k + n] * (1 - s) + f[k + n + 1] * s) * t; }
    // Carry a field along the flow; the second trip takes back most of the blur.
    carry(f, dt, keep = 1) {
        const { n, u, v, a, b } = this;
        for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) a[k] = this.at(f, i - u[k] * dt, j - v[k] * dt);
        for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
            const x = clamp(i - u[k] * dt, 0, n - 1.001), y = clamp(j - v[k] * dt, 0, n - 1.001), c = (y | 0) * n + (x | 0), back = this.at(a, i + u[k] * dt, j + v[k] * dt);
            b[k] = clamp(a[k] + (f[k] - back) * 0.5, min(f[c], f[c + 1], f[c + n], f[c + n + 1]), max(f[c], f[c + 1], f[c + n], f[c + n + 1])) * keep;
        }
        f.set(b);
    }
    step(dt, { lift, swirl, cool, smoulder, thin, drag = 0, feed, swell = null }) {
        const { n, u, v, heat, soot, p, div, curl } = this; this.t += dt; feed?.(this, dt);
        for (let k = 0; k < n * n; k++) v[k] += heat[k] * lift * dt;
        for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; curl[k] = (v[k + 1] - v[k - 1] - u[k + n] + u[k - n]) * 0.5; }
        for (let j = 2; j < n - 2; j++) for (let i = 2; i < n - 2; i++) { const k = j * n + i; let x = (abs(curl[k + 1]) - abs(curl[k - 1])) * 0.5, y = (abs(curl[k + n]) - abs(curl[k - n])) * 0.5; const l = 1 / (hypot(x, y) + 1e-4); x *= l; y *= l; u[k] += swirl * y * curl[k] * dt; v[k] -= swirl * x * curl[k] * dt; }
        for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; div[k] = (u[k + 1] - u[k - 1] + v[k + n] - v[k - n]) * 0.5 - (swell ? swell(i, j, this) : 0); }
        for (let pass = 0; pass < 36; pass++) for (let odd = 0; odd < 2; odd++) for (let j = 1; j < n - 1; j++) for (let i = 1 + (j + odd) % 2; i < n - 1; i += 2) { const k = j * n + i; p[k] += ((p[k - 1] + p[k + 1] + p[k - n] + p[k + n] - div[k]) * 0.25 - p[k]) * 1.7; }
        const hold = exp(-drag * dt);
        for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; u[k] = (u[k] - (p[k + 1] - p[k - 1]) * 0.5) * hold; v[k] = (v[k] - (p[k + n] - p[k - n]) * 0.5) * hold; }
        for (let i = 0; i < n; i++) { const e = n - 1; for (const f of [u, v]) { f[i] = 0; f[e * n + i] = f[(e - 1) * n + i]; f[i * n] = f[i * n + 1] * 0.5; f[i * n + e] = f[i * n + e - 1] * 0.5; } }
        const us = u.slice(), vs = v.slice(); this.carry(us, dt); this.carry(vs, dt); this.carry(heat, dt); this.carry(soot, dt, exp(-thin * dt)); u.set(us); v.set(vs);
        for (let k = 0; k < n * n; k++) { const h = heat[k], lost = min(h, (cool * h ** 3 + cool * 0.16) * dt); heat[k] = h - lost; soot[k] = min(1.6, soot[k] + lost * smoulder); }
    }
}

const FRAMES = 64, CELL = 128;
// Average a fine field down to one frame of the strip, fading at the borders.
function shrink(field, n) {
    const out = new Float32Array(CELL * CELL), s = n / CELL;
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) { let sum = 0; for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) sum += field[(y * s + j) * n + x * s + i]; out[(CELL - 1 - y) * CELL + x] = sum / s / s * soft(1, 9, x) * soft(1, 9, CELL - 1 - x) * soft(1, 14, CELL - 1 - y); }
    return out;
}
async function save(name, frames, cell = CELL, quality = 88) {
    const across = Math.round(sqrt(frames.length)), size = across * cell, data = Buffer.alloc(size * size);
    frames.forEach((frame, f) => { for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) data[((f / across | 0) * cell + y) * size + f % across * cell + x] = clamp(frame[y * cell + x]) * 255; });
    const path = `${folder}${name}.webp`; await sharp(data, { raw: { width: size, height: size, channels: 1 } }).webp({ quality, effort: 6 }).toFile(path);
    console.log(`${name}.webp ${Math.round((await stat(path)).size / 1024)} KB`);
}

// Several sheets of gas behind one another give the flame its depth.
function film(layers, count, every, options, warm = 0, n = 256) {
    const sheets = Array.from({ length: layers }, (_, i) => new Gas(n, i * 31.7 + 3)), frames = [];
    for (const gas of sheets) options.start?.(gas);
    for (let f = -warm; f < count; f++) {
        for (let s = 0; s < every; s++) for (const gas of sheets) gas.step(1 / 60, options.rules(gas));
        if (f < 0) continue;
        const heat = new Float32Array(n * n), soot = new Float32Array(n * n);
        for (let k = 0; k < n * n; k++) { let cold = 1, dark = 1; for (const gas of sheets) { cold *= 1 - clamp(gas.heat[k] * options.bright); dark *= exp(-gas.soot[k] * options.dense); } heat[k] = 1 - cold; soot[k] = 1 - dark; }
        frames.push({ heat: shrink(heat, n), soot: shrink(soot, n) });
    }
    return frames;
}

async function fire() {
    const spare = 18, n = 256, shots = film(3, FRAMES + spare, 2, { bright: 0.62, dense: 0.6, rules: gas => ({ lift: 430, swirl: 9, cool: 2.5, smoulder: 0.5, thin: 1.4, drag: 0.9, feed: (g, dt) => {
        const { t, seed } = g;
        for (let j = 5; j < 24; j++) for (let i = 50; i < 206; i++) {
            const x = (i - 128) / 72, edge = soft(1, 0.5, abs(x)), tongue = fbm(i * 0.052 + seed, t * 2.1, seed * 1.7, 2), lit = soft(0.42, 0.6, tongue + edge * 0.1) * edge * soft(24, 12, j + abs(x) * 8);
            const k = j * n + i; if (lit > 0.02) { g.heat[k] = max(g.heat[k], lit * 1.15); g.v[k] += lit * 900 * dt; g.u[k] += (fbm(i * 0.06, t * 2.6 + 40, seed, 2) - 0.5) * 900 * dt; }
        }
    } }) }, 50);
    // The end melts into the beginning, so the strip runs round for ever.
    await save('fire', Array.from({ length: FRAMES }, (_, f) => { const w = soft(0, 1, f / spare), foot = k => { const x = (k % CELL - 64) / 40, up = CELL - 1 - (k / CELL | 0); return soft(2 + x * x * 12, 20 + x * x * 10, up + 3); }; return shots[f].heat.map((v, k) => (f < spare ? mix(shots[f + FRAMES].heat[k], v, w) : v) * foot(k)); }));
}

async function burst() {
    const shots = film(4, FRAMES, 2, { bright: 0.62, dense: 0.95,
        start: g => { const { n, seed } = g; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i - 128, y = j - 84, r = hypot(x, y), a = Math.atan2(y, x), edge = 10 + 24 * fbm(cos(a) * 2.6 + seed, sin(a) * 2.6, seed, 4), k = j * n + i, e = 0.5, f = 0.055; g.heat[k] = soft(edge, edge - 4, r) * (0.7 + fbm(i * 0.14, j * 0.14, seed, 3) * 1.1);
            const turn = (a, b) => fbm(a * f + seed, b * f, seed * 2, 3); g.u[k] = (turn(i, j + e) - turn(i, j - e)) * 4200; g.v[k] = -(turn(i + e, j) - turn(i - e, j)) * 4200; } },
        rules: gas => ({ lift: 120, swirl: 12, cool: 1.15 + min(1, gas.t) * 1.2, smoulder: 1.25, thin: 0.2 + soft(0.9, 2.1, gas.t) * 3.2, drag: 1.4,
            swell: (i, j, g) => { const h = g.heat[j * g.n + i]; return h > 0.05 ? h * (g.t < 0.13 ? 24 * (0.2 + 0.95 * noise(i * 0.05 + g.seed, j * 0.05, g.t * 9)) : 2.2 * exp(-(g.t - 0.13) * 4) * noise(i * 0.07, j * 0.07 + g.seed, g.t * 3)) : 0; } }) });
    await save('burst-heat', shots.map(s => s.heat)); await save('burst-smoke', shots.map(s => s.soot));
}

// Sixteen different clouds: how thick they are, and how much sun reaches them.
async function puff() {
    const cell = 256, n = 136, sun = [-0.7, 0.62, 0.36], thick = [], light = [];
    for (let v = 0; v < 16; v++) {
        const body = new Float32Array(n ** 3), seed = v * 13.7 + 2, lumps = Array.from({ length: 9 }, (_, i) => { const a = hash(v, i, 1) * 6.28, b = hash(v, i, 2) * 2 - 1, r = i ? 0.3 + hash(v, i, 3) * 0.22 : 0; return [cos(a) * r * sqrt(1 - b * b), sin(a) * r * sqrt(1 - b * b), b * r, i ? 0.34 + hash(v, i, 4) * 0.24 : 0.62]; });
        for (let z = 0, k = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, k++) {
            const px = x / n * 2 - 1, py = y / n * 2 - 1, pz = z / n * 2 - 1, r = hypot(px, py, pz); if (r > 0.97) continue;
            let near = 1; for (const [lx, ly, lz, lr] of lumps) near = min(near, hypot(px - lx, py - ly, pz - lz) / lr);
            const form = 1.02 - near * 0.62, wide = fbm(px * 1.9 + seed, py * 1.9, pz * 1.9, 2), fold = fbm(px * 4.1 + seed, py * 4.1 + 9, pz * 4.1, 5); body[k] = soft(0.2, 0.62, form + (wide - 0.5) * 0.9 + (fold - 0.5) * 1.6 - 0.3) * soft(0.97, 0.7, r);
        }
        const voxel = (x, y, z) => { x = (x * 0.5 + 0.5) * n; y = (y * 0.5 + 0.5) * n; z = (z * 0.5 + 0.5) * n; return x < 1 || y < 1 || z < 1 || x >= n - 1 || y >= n - 1 || z >= n - 1 ? 0 : body[(z | 0) * n * n + (y | 0) * n + (x | 0)]; };
        // Light that gets through to every point
        const open = new Float32Array(n ** 3); for (let z = 0, k = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, k++) if (body[k] > 0.01) { let sum = 0; for (let s = 1; s < 15; s++) { const d = s * 0.055; sum += voxel(x / n * 2 - 1 + sun[0] * d, y / n * 2 - 1 + sun[1] * d, z / n * 2 - 1 + sun[2] * d); } open[k] = exp(-sum * 0.3) * 0.82 + exp(-sum * 0.07) * 0.18; }
        const t = new Float32Array(cell * cell), l = new Float32Array(cell * cell);
        for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
            const px = (x + 0.5) / cell * 2 - 1, py = 1 - (y + 0.5) / cell * 2; let through = 1, shine = 0; for (let s = 0; s < 64; s++) { const pz = 1 - (s + hash(x, y, 3)) / 32, d = voxel(px + (hash(x, y, s) - 0.5) * 0.012, py + (hash(y, x, s) - 0.5) * 0.012, pz); if (d < 0.01) continue; const a = 1 - exp(-d * 0.17), i = ((pz * 0.5 + 0.5) * n | 0) * n * n + ((py * 0.5 + 0.5) * n | 0) * n + ((px * 0.5 + 0.5) * n | 0); shine += through * a * (open[i] || 0); through *= 1 - a; }
            t[y * cell + x] = 1 - through; l[y * cell + x] = through < 0.995 ? shine / (1 - through) : 0.5;
        }
        // Thin edges keep the tone of the cloud next to them, so no dark seams appear.
        const spread = new Float32Array(l); for (let pass = 0; pass < 6; pass++) for (let y = 1; y < cell - 1; y++) for (let x = 1; x < cell - 1; x++) { const k = y * cell + x; if (t[k] > 0.06) continue; let sum = 0, w = 1e-4; for (const o of [-1, 1, -cell, cell]) { const a = t[k + o] + 0.004; sum += spread[k + o] * a; w += a; } spread[k] = sum / w; }
        thick.push(t); light.push(spread);
    }
    await save('puff-thick', thick, cell, 86); await save('puff-light', light, cell, 80);
}

await mkdir(folder, { recursive: true });
const wanted = process.argv.slice(2), jobs = { fire, burst, puff };
await Promise.all(Object.entries(jobs).filter(([name]) => !wanted.length || wanted.includes(name)).map(([, job]) => job()));
