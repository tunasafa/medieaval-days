import { createRequire } from 'node:module';
import * as THREE from '../../vendor/three/three.module.min.js';
import { Form } from '../../js/render/shapes.mjs';
import { LAYER } from '../../js/render/surfaces.mjs';
import { lighten } from './lighten.mjs';

// Modelling clay for figures. A lump is a set of soft volumes that melt into one
// another; it is turned into an even skin, thinned out where the surface is flat,
// and tied to the bones it was built around, so joints bend instead of breaking.
// Cloth is a thin sheet with folds. Hard parts still come from Form.
// Only scripts/bake-figures.mjs uses this: the game loads the finished meshes.

const { MeshoptSimplifier } = createRequire(process.env.SHARP_FROM || import.meta.url)('meshoptimizer');
await MeshoptSimplifier.ready;

const { hypot, max, min, abs, sign, sqrt, exp, sin, cos, floor, PI } = Math;
const FUR = LAYER.fur, HIDE = LAYER.hide;
export const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
export const soft = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;

const hash3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 0x5bd1e995); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
// Value noise, 0..1.
export function noise(x, y, z) {
    const i = floor(x), j = floor(y), k = floor(z), f = x - i, g = y - j, h = z - k, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = h * h * (3 - 2 * h);
    const a = (p, q) => mix(hash3(i, j + p, k + q), hash3(i + 1, j + p, k + q), u);
    return mix(mix(a(0, 0), a(1, 0), v), mix(a(0, 1), a(1, 1), v), w);
}
export const fbm = (x, y, z) => noise(x, y, z) * 0.55 + noise(x * 2.1 + 9, y * 2.1, z * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 5, z * 4.3) * 0.15;

const melt = (a, b, k) => { if (k <= 0) return min(a, b); const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const tint = new THREE.Color(), V = new THREE.Vector3(), Q = new THREE.Matrix3();
const EYE = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const turned = turn => { if (!turn) return EYE; const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn, 'YXZ')).elements; return [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]]; };   // world to local rows

class Lump {
    constructor() { this.solids = []; }

    add(kind, bone, d, lo, hi, options) { this.solids.push({ kind, bone, d, lo, hi, k: 1, ...options }); return this; }

    // A limb: thick at one end, thin at the other, round at both.
    limb(bone, a, b, r1, r2, o = {}) {
        const lx = b[0] - a[0], ly = b[1] - a[1], lz = b[2] - a[2], l2 = lx * lx + ly * ly + lz * lz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2, sx = o.sx || 1, sz = o.sz || 1, least = min(1, sx, sz), m = max(r1, r2), mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2;
        const d = (x, y, z) => {
            x = (x - mx) / sx + mx; z = (z - mz) / sz + mz;
            const px = x - a[0], py = y - a[1], pz = z - a[2], t = px * lx + py * ly + pz * lz, u = t - l2, qx = px * l2 - lx * t, qy = py * l2 - ly * t, qz = pz * l2 - lz * t, x2 = qx * qx + qy * qy + qz * qz, y2 = t * t * l2, z2 = u * u * l2, k = sign(rr) * rr * rr * x2;
            return least * (sign(u) * a2 * z2 > k ? sqrt(x2 + z2) * il2 - r2 : sign(t) * a2 * y2 < k ? sqrt(x2 + y2) * il2 - r1 : (sqrt(x2 * a2 * il2) + t * rr) * il2 - r1);
        };
        return this.add('join', bone, d, [0, 1, 2].map(i => min(a[i], b[i]) - m * [sx, 1, sz][i] * (i === 1 ? 1 : 1.2)), [0, 1, 2].map(i => max(a[i], b[i]) + m * [sx, 1, sz][i] * (i === 1 ? 1 : 1.2)), o);
    }

    // Several limbs in a row.
    chain(bones, points, radii, o = {}) { for (let i = 1; i < points.length; i++) this.limb(Array.isArray(bones) ? bones[min(i - 1, bones.length - 1)] : bones, points[i - 1], points[i], radii[i - 1], radii[i], o); return this; }

    orb(bone, c, r, o = {}) {
        if (!Array.isArray(r)) r = [r, r, r];
        const m = turned(o.turn), [rx, ry, rz] = r, most = max(...r) * 1.02, d = (x, y, z) => {
            const px = x - c[0], py = y - c[1], pz = z - c[2], u = (px * m[0] + py * m[1] + pz * m[2]) / rx, v = (px * m[3] + py * m[4] + pz * m[5]) / ry, w = (px * m[6] + py * m[7] + pz * m[8]) / rz, k0 = hypot(u, v, w), k1 = hypot(u / rx, v / ry, w / rz);
            return k1 < 1e-9 ? -min(rx, ry, rz) : k0 * (k0 - 1) / k1;
        };
        const reach = o.turn ? [most, most, most] : r;
        return this.add(o.cut ? 'cut' : o.keep ? 'keep' : 'join', bone, d, c.map((v, i) => v - reach[i]), c.map((v, i) => v + reach[i]), o);
    }

    block(bone, c, half, round = 0.4, o = {}) {
        const m = turned(o.turn), [hx, hy, hz] = half.map(v => v - round), most = hypot(...half), d = (x, y, z) => {
            const px = x - c[0], py = y - c[1], pz = z - c[2], u = abs(px * m[0] + py * m[1] + pz * m[2]) - hx, v = abs(px * m[3] + py * m[4] + pz * m[5]) - hy, w = abs(px * m[6] + py * m[7] + pz * m[8]) - hz;
            return hypot(max(u, 0), max(v, 0), max(w, 0)) + min(max(u, v, w), 0) - round;
        };
        const reach = o.turn ? [most, most, most] : half;
        return this.add(o.cut ? 'cut' : o.keep ? 'keep' : 'join', bone, d, c.map((v, i) => v - reach[i]), c.map((v, i) => v + reach[i]), o);
    }

    // Keep only the side of a plane the normal points to.
    above(normal, level, k = 0.3) { return this.add('keep', null, (x, y, z) => level - (x * normal[0] + y * normal[1] + z * normal[2]), null, null, { k }); }

    distance(x, y, z) {
        let d = 1e3;
        for (const s of this.solids) d = s.kind === 'join' ? melt(d, s.d(x, y, z), s.k) : -melt(-d, s.kind === 'cut' ? s.d(x, y, z) : -s.d(x, y, z), s.k);
        return this.detail ? d - this.detail(x, y, z) : d;
    }
}

export class Clay extends Form {
    constructor(seed) { super(seed); this.skin = []; this.worn = false; }

    vertex(p, n, u, v) {
        const { r, g, b, layer, glow, team, bone } = this.state;
        this.position.push(p.x, p.y, p.z); this.normal.push(n.x, n.y, n.z); this.uv.push(u, v); this.color.push(r, g, b);
        this.make.push(layer, glow, team, 255); this.skin.push(bone, bone, 255, 0);
    }

    // Hand the points made since `from` to other bones: ties(x, y, z) gives [bone, bone, share of the first].
    tie(from, ties) {
        const back = this.matrix.clone().invert();
        for (let i = from / 3; i < this.position.length / 3; i++) { V.fromArray(this.position, i * 3).applyMatrix4(back); const [a, b, share] = ties(V.x, V.y, V.z); this.skin.splice(i * 4, 3, a, b, Math.round(share * 255)); }
        return this;
    }

    // A ready indexed skin in local space.
    stamp(points, normals, colours, makes, skins, uvs, index) {
        const n = new THREE.Vector3(), flip = this.flip;
        for (let t = 0; t < index.length; t += 3) for (const c of flip ? [0, 2, 1] : [0, 1, 2]) {
            const i = index[t + c];
            V.fromArray(points, i * 3).applyMatrix4(this.matrix); n.fromArray(normals, i * 3).transformDirection(this.matrix);
            this.position.push(V.x, V.y, V.z); this.normal.push(n.x, n.y, n.z); this.uv.push(uvs ? uvs[i * 2] : 0, uvs ? uvs[i * 2 + 1] : 0);
            this.color.push(...colours.slice(i * 3, i * 3 + 3)); this.make.push(...makes.slice(i * 3, i * 3 + 3), 255); this.skin.push(...skins.slice(i * 4, i * 4 + 4));
        }
        return this;
    }

    // Options: colour, surface, team, glow, cell (grid step), tris (target), blend (bone falloff), detail(x,y,z) bumps, paint(p, n, c).
    clay({ colour = 0xffffff, surface = 'plain', team = 0, glow = 0, cell = 0.45, tris = 500, blend = 1.1, detail = null, paint = null, error = 0.06 }, build) {
        const lump = new Lump(); build(lump); lump.detail = detail;
        const joins = lump.solids.filter(s => s.kind === 'join'), pad = cell * 2.5 + (detail ? 0.6 : 0), lo = [0, 1, 2].map(i => min(...joins.map(s => s.lo[i])) - pad), hi = [0, 1, 2].map(i => max(...joins.map(s => s.hi[i])) + pad);
        const N = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 1), [nx, ny, nz] = N, grid = new Float32Array(nx * ny * nz).fill(1e3), at = (i, j, k) => (k * ny + j) * nx + i;
        for (const s of lump.solids) {
            const a = s.lo ? [0, 1, 2].map(i => s.kind === 'keep' ? 0 : max(0, floor((s.lo[i] - s.k - cell * 2 - lo[i]) / cell))) : [0, 0, 0], b = s.hi ? [0, 1, 2].map(i => s.kind === 'keep' ? N[i] - 1 : min(N[i] - 1, Math.ceil((s.hi[i] + s.k + cell * 2 - lo[i]) / cell))) : N.map(n => n - 1);
            for (let k = a[2]; k <= b[2]; k++) for (let j = a[1]; j <= b[1]; j++) for (let i = a[0]; i <= b[0]; i++) { const o = at(i, j, k), d = s.d(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell); grid[o] = s.kind === 'join' ? melt(grid[o], d, s.k) : -melt(-grid[o], s.kind === 'cut' ? d : -d, s.k); }
        }
        if (detail) for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = at(i, j, k); if (abs(grid[o]) < 3) grid[o] -= detail(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell); }
        // Surface nets: one point per crossed cell, one face per crossed edge.
        const ids = new Int32Array(nx * ny * nz).fill(-1), points = [], index = [], corner = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
        for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
            const o = at(i, j, k); let inside = 0, sx = 0, sy = 0, sz = 0, n = 0;
            for (let c = 0; c < 8; c++) if (grid[o + corner[c]] < 0) inside |= 1 << c;
            if (!inside || inside === 255) continue;
            for (let c = 0; c < 8; c++) for (const bit of [1, 2, 4]) { if (c & bit) continue; const e = c | bit; if ((inside >> c & 1) === (inside >> e & 1)) continue; const p = grid[o + corner[c]], q = grid[o + corner[e]], t = p / (p - q); sx += (c & 1) + (bit === 1 ? t : 0); sy += (c >> 1 & 1) + (bit === 2 ? t : 0); sz += (c >> 2) + (bit === 4 ? t : 0); n++; }
            ids[o] = points.length / 3; points.push(lo[0] + (i + sx / n) * cell, lo[1] + (j + sy / n) * cell, lo[2] + (k + sz / n) * cell);
        }
        for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
            const o = at(i, j, k), here = grid[o] < 0;
            for (const [step, u, v] of [[1, nx, nx * ny], [nx, nx * ny, 1], [nx * ny, 1, nx]]) { if (here === grid[o + step] < 0) continue; const a = ids[o], b = ids[o - u], c = ids[o - u - v], d = ids[o - v]; if (here) index.push(a, b, c, a, c, d); else index.push(a, c, b, a, d, c); }
        }
        let count = points.length / 3; const position = new Float32Array(points), e = 0.06, slope = (x, y, z, h) => [lump.distance(x + h, y, z) - lump.distance(x - h, y, z), lump.distance(x, y + h, z) - lump.distance(x, y - h, z), lump.distance(x, y, z + h) - lump.distance(x, y, z - h)];
        for (let i = 0; i < count; i++) for (let pass = 0; pass < 2; pass++) { const o = i * 3, [x, y, z] = position.subarray(o, o + 3), d = lump.distance(x, y, z), g = slope(x, y, z, e), l = hypot(...g) / (2 * e) || 1, step = max(-cell, min(cell, d / l)) / (hypot(...g) || 1); position[o] -= g[0] * step; position[o + 1] -= g[1] * step; position[o + 2] -= g[2] * step; }
        // Thin the skin, then keep only the points still in use.
        const normals = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) { const g = slope(position[i * 3], position[i * 3 + 1], position[i * 3 + 2], 0.14), l = hypot(...g) || 1; for (let c = 0; c < 3; c++) normals[i * 3 + c] = g[c] / l; }
        let faces = new Uint32Array(index);
        if (faces.length > tris * 3) [faces] = MeshoptSimplifier.simplifyWithAttributes(faces, position, 3, normals, 3, [0.5, 0.5, 0.5], null, tris * 3, error, []);
        const seen = new Map(), P = [], Nn = [], C = [], M = [], S = [], base = [0, 0, 0], out = [];
        for (const i of faces) { if (!seen.has(i)) seen.set(i, seen.size); out.push(seen.get(i)); }
        const shadeOf = (hex) => { tint.set(hex); return [tint.r, tint.g, tint.b]; };
        for (const i of seen.keys()) {
            const p = [...position.subarray(i * 3, i * 3 + 3)], n = [...normals.subarray(i * 3, i * 3 + 3)], weights = new Map(); let total = 0, best = null, most = -1; const c = { rgb: [0, 0, 0], surface, team, glow };
            for (const s of joins) { const w = exp(-max(0, s.d(...p)) / blend); weights.set(s.bone, (weights.get(s.bone) || 0) + w); if (w > most) { most = w; best = s; } const hue = shadeOf(s.colour ?? colour), q = w ** 3; total += q; for (let j = 0; j < 3; j++) c.rgb[j] += hue[j] * q; }
            c.rgb = c.rgb.map(v => v / total); if (best.surface) c.surface = best.surface; if (best.team !== undefined) c.team = best.team; if (best.glow !== undefined) c.glow = best.glow;
            paint?.(p, n, c);
            const top = [...weights].sort((a, b) => b[1] - a[1]).slice(0, 2), w0 = top[0][1] ** 1.6, w1 = (top[1]?.[1] || 0) ** 1.6;
            P.push(...p); Nn.push(...n); C.push(...c.rgb.map(clamp01)); M.push(LAYER[c.surface] ?? 0, c.glow * 255, c.team * 255); S.push(top[0][0], (top[1] || top[0])[0], Math.round(w0 / (w0 + w1) * 255), 255);
        }
        return this.stamp(P, Nn, C, M, S, null, out);
    }

    // Thin cloth: at(u, v) gives the place, ties(u, v) the bones [[bone, weight], [bone, weight]].
    // `hue(u, v)` gives whole cells their own [colour, team], for crisp stripes; paint then only shades.
    sheet({ colour = 0xffffff, surface = 'cloth', team = 0, nu = 12, nv = 8, thick = 0.35, loop = false, paint = null, lining = null, rim = true, hue = null }, at, ties) {
        const P = [], Nn = [], C = [], M = [], S = [], U = [], index = [], e = 1e-3, wide = nu + 1; tint.set(colour); const face = [tint.r, tint.g, tint.b]; tint.set(lining ?? colour); const back = [tint.r, tint.g, tint.b].map(v => v * (lining === null ? 0.72 : 1));
        const lengths = [0, 1].map(axis => { let l = 0; for (let i = 0; i < 12; i++) { const a = axis ? at(0.5, i / 12) : at(i / 12, 0.5), b = axis ? at(0.5, (i + 1) / 12) : at((i + 1) / 12, 0.5); l += hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); } return l; });
        for (const side of [0, 1]) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
            const u = i / nu, v = j / nv, p = at(u, v), wrap = x => loop ? x : clamp01(x), a = at(wrap(u + e), v), b = at(wrap(u - e), v), c = at(u, clamp01(v + e)), d = at(u, clamp01(v - e));
            let n = new THREE.Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]).cross(new THREE.Vector3(c[0] - d[0], c[1] - d[1], c[2] - d[2])).negate().normalize(); if (side) n.negate();
            const q = [p[0] + n.x * thick / 2, p[1] + n.y * thick / 2, p[2] + n.z * thick / 2], shade = { rgb: hue ? [1, 1, 1] : side ? [...back] : [...face], surface, team: side && lining !== null ? 0 : team, glow: 0 };
            paint?.(p, u, v, shade, side);
            const t = ties(u, v), w0 = t[0][1], w1 = t[1]?.[1] || 0;
            P.push(...q); Nn.push(n.x, n.y, n.z); C.push(...(hue ? shade.rgb : shade.rgb.map(clamp01))); M.push(LAYER[shade.surface] ?? 0, shade.glow * 255, shade.team * 255); S.push(t[0][0], (t[1] || t[0])[0], Math.round(w0 / (w0 + w1 || 1) * 255), 0); U.push(u * lengths[0], -v * lengths[1]);
        }
        const id = (s, i, j) => s * wide * (nv + 1) + j * wide + i, quad = (a, b, c, d) => index.push(a, b, c, a, c, d);
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { quad(id(0, i, j), id(0, i, j + 1), id(0, i + 1, j + 1), id(0, i + 1, j)); quad(id(1, i, j), id(1, i + 1, j), id(1, i + 1, j + 1), id(1, i, j + 1)); }
        if (rim) { for (let i = 0; i < nu; i++) { quad(id(0, i, nv), id(1, i, nv), id(1, i + 1, nv), id(0, i + 1, nv)); quad(id(0, i + 1, 0), id(1, i + 1, 0), id(1, i, 0), id(0, i, 0)); }
            if (!loop) for (let j = 0; j < nv; j++) { quad(id(0, 0, j), id(1, 0, j), id(1, 0, j + 1), id(0, 0, j + 1)); quad(id(0, nu, j + 1), id(1, nu, j + 1), id(1, nu, j), id(0, nu, j)); } }
        // Face winding follows the normal, whichever way the sheet was described.
        const g = (i, c) => P[i * 3 + c], [a, b, c] = index, ab = [0, 1, 2].map(k => g(b, k) - g(a, k)), ac = [0, 1, 2].map(k => g(c, k) - g(a, k)), facing = (ab[1] * ac[2] - ab[2] * ac[1]) * Nn[a * 3] + (ab[2] * ac[0] - ab[0] * ac[2]) * Nn[a * 3 + 1] + (ab[0] * ac[1] - ab[1] * ac[0]) * Nn[a * 3 + 2];
        if (facing < 0) for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
        if (!hue) return this.stamp(P, Nn, C, M, S, U, index);
        const cell = list => index.flatMap(i => list === P || list === Nn || list === C ? list.slice(i * 3, i * 3 + 3) : list === U ? list.slice(i * 2, i * 2 + 2) : list.slice(i * 4, i * 4 + 4)), c2 = cell(C), m2 = [], whole = nu * nv * 12;
        for (let k = 0; k < index.length; k++) { const q = Math.floor(k / 12), [rgb, own] = k < whole ? hue((q % nu + 0.5) / nu, (Math.floor(q / nu) + 0.5) / nv) : hue(0.5 / nu, 0.5 / nv); for (let j = 0; j < 3; j++) c2[k * 3 + j] = clamp01(c2[k * 3 + j] * rgb[j]); m2.push(LAYER[surface] ?? 0, 0, own * 255); }
        return this.stamp(cell(P), cell(Nn), c2, m2, cell(S), cell(U), index.map((_, i) => i));
    }

    // Painted or stitched figures laid on a sheet. Each stroke is a path in the
    // sheet's own (u, v) with a width; `wide` is the sheet's width over its height.
    trace({ colour = 0xffffff, surface = 'cloth', team = 0, lift = 0.35, wide = 1, both = false, paint = null }, at, strokes, ties) {
        const e = 1e-3;
        for (const { path, width, n = 20, loop = false } of strokes) for (const side of both ? [1, -1] : [1]) {
            const on = (u, v) => { u = clamp01(u); v = clamp01(v); const p = at(u, v), a = at(min(1, u + e), v), b = at(max(0, u - e), v), c = at(u, min(1, v + e)), d = at(u, max(0, v - e)), m = new THREE.Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]).cross(new THREE.Vector3(c[0] - d[0], c[1] - d[1], c[2] - d[2])).normalize().multiplyScalar(lift * side); return [p[0] + m.x, p[1] + m.y, p[2] + m.z]; };
            const spot = (t, q) => { const a = path(t), b = path(min(1, t + 0.01)), c = path(max(0, t - 0.01)); let dx = (b[0] - c[0]) * wide, dy = b[1] - c[1]; const l = hypot(dx, dy) || 1, w = (typeof width === 'function' ? width(t) : width) * (q - 0.5); return [a[0] - dy / l * w / wide, a[1] + dx / l * w]; };
            this.sheet({ colour, surface, team, nu: n, nv: 1, thick: 0.12, loop, rim: false, paint }, (u, v) => on(...spot(u, v)), (u, v) => ties(...spot(u, v)));
        }
        return this;
    }

    // Turned work with a smooth profile: [radius, height] or [radius, height, 1] for a crisp edge.
    spin(x, y, z, profile, { seg = 20, sx = 1, sz = 1 } = {}) {
        const n = profile.length, along = [], slope = i => { const [r0, y0] = profile[i], [r1, y1] = profile[i + 1], l = hypot(r1 - r0, y1 - y0) || 1; return [(y1 - y0) / l, (r0 - r1) / l]; };
        let run = 0; for (let i = 0; i < n; i++) { if (i) run += hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]); along.push(run); }
        for (let i = 0; i < n - 1; i++) {
            const here = slope(i), before = i && !profile[i][2] ? slope(i - 1) : here, after = i < n - 2 && !profile[i + 1][2] ? slope(i + 1) : here, n0 = [here[0] + before[0], here[1] + before[1]], n1 = [here[0] + after[0], here[1] + after[1]], mid = max(profile[i][0], profile[i + 1][0]);
            for (let k = 0; k < seg; k++) { const a = 2 * PI * k / seg, b = 2 * PI * (k + 1) / seg, p = (t, q) => [x + cos(t) * q[0] * sx, y + q[1], z + sin(t) * q[0] * sz], m = (t, q) => { const v = new THREE.Vector3(cos(t) * q[0] / sx, q[1], sin(t) * q[0] / sz).normalize(); return [v.x, v.y, v.z]; }, u = t => -t * mid, [q0, q1] = [profile[i], profile[i + 1]];
                this.tri(p(a, q0), p(a, q1), p(b, q1), [m(a, n0), m(a, n1), m(b, n1)], [[u(a), along[i]], [u(a), along[i + 1]], [u(b), along[i + 1]]]);
                this.tri(p(a, q0), p(b, q1), p(b, q0), [m(a, n0), m(b, n1), m(b, n0)], [[u(a), along[i]], [u(b), along[i + 1]], [u(b), along[i]]]); }
        }
        return this;
    }

    // A round rod along points with smooth joints: horns, bows, ropes, shafts.
    rod(points, radii, seg = 7) {
        if (points.length > 2 && seg > 5) {                                     // ease round the corners
            const from = points, wide = i => Array.isArray(radii) ? radii[i] : radii, at = i => from[max(0, min(from.length - 1, i))], dense = [], thick = [];
            for (let i = 0; i < from.length - 1; i++) for (let k = 0; k < 3; k++) { const t = k / 3, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; dense.push([0, 1, 2].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3))); thick.push(mix(wide(i), wide(i + 1), t)); }
            points = [...dense, from[from.length - 1]]; radii = [...thick, wide(from.length - 1)];
        }
        const c = points.map(p => new THREE.Vector3(...p)), n = c.length, r = i => Array.isArray(radii) ? radii[i] : radii, frames = []; let side = null;
        for (let i = 0; i < n; i++) { const t = c[min(n - 1, i + 1)].clone().sub(c[max(0, i - 1)]).normalize(); side = (side || (abs(t.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0))).clone(); side.sub(t.clone().multiplyScalar(side.dot(t))).normalize(); frames.push([side, t.clone().cross(side)]); }
        let run = 0; const ring = (i, k) => { const a = 2 * PI * k / seg, [u, v] = frames[i], d = u.clone().multiplyScalar(cos(a)).add(v.clone().multiplyScalar(sin(a))); return [c[i].clone().addScaledVector(d, r(i)).toArray(), d.toArray()]; };
        for (let i = 0; i < n - 1; i++) { const l = c[i].distanceTo(c[i + 1]), w = 2 * PI * max(r(i), r(i + 1)) / seg; for (let k = 0; k < seg; k++) { const [a, na] = ring(i, k), [b, nb] = ring(i, k + 1), [p, np] = ring(i + 1, k + 1), [q, nq] = ring(i + 1, k); this.tri(a, b, p, [na, nb, np], [[k * w, run], [k * w + w, run], [k * w + w, run + l]]).tri(a, p, q, [na, np, nq], [[k * w, run], [k * w + w, run + l], [k * w, run + l]]); } run += l; }
        for (const [i, way] of [[0, -1], [n - 1, 1]]) if (r(i) > 0.12) { const d = frames[i][0].clone().cross(frames[i][1]).multiplyScalar(way).toArray(); for (let k = 0; k < seg; k++) { const [a] = ring(i, k), [b] = ring(i, k + 1); if (way > 0) this.tri(c[i].toArray(), a, b, [d, d, d]); else this.tri(c[i].toArray(), b, a, [d, d, d]); } }
        return this;
    }

    // Join sections with sharp edges: blades, prows, hulls. Every section is a ring
    // of points; whichever way they run, the faces end up looking outwards.
    loft(sections, { close = true } = {}) {
        const n = sections[0].length, faces = [], all = sections.flat(), c = [0, 1, 2].map(k => all.reduce((sum, p) => sum + p[k], 0) / all.length);
        for (let i = 0; i < sections.length - 1; i++) for (let k = 0; k < n; k++) { const j = (k + 1) % n; faces.push([sections[i][k], sections[i][j], sections[i + 1][j]], [sections[i][k], sections[i + 1][j], sections[i + 1][k]]); }
        if (close) for (let k = 1; k < n - 1; k++) { const [first, last] = [sections[0], sections[sections.length - 1]]; faces.push([first[0], first[k + 1], first[k]], [last[0], last[k], last[k + 1]]); }
        let volume = 0; for (const [p, q, r] of faces) { const [a, b, d] = [p, q, r].map(v => v.map((x, k) => x - c[k])); volume += a[0] * (b[1] * d[2] - b[2] * d[1]) + a[1] * (b[2] * d[0] - b[0] * d[2]) + a[2] * (b[0] * d[1] - b[1] * d[0]); }
        for (const [p, q, r] of faces) if (volume < 0) this.tri(p, r, q); else this.tri(p, q, r);
        return this;
    }

    // Soft shade where parts lie close, measured by casting rays at the finished figure.
    shade(reach = 15, rays = 40) {
        const n = this.position.length / 9, P = this.position, boxes = [], order = Uint32Array.from({ length: n }, (_, i) => i), mid = new Float32Array(n * 3);
        for (let t = 0; t < n; t++) for (let c = 0; c < 3; c++) mid[t * 3 + c] = (P[t * 9 + c] + P[t * 9 + 3 + c] + P[t * 9 + 6 + c]) / 3;
        const build = (from, to) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = from; i < to; i++) for (let v = 0; v < 9; v++) { const x = P[order[i] * 9 + v], c = v % 3; if (x < lo[c]) lo[c] = x; if (x > hi[c]) hi[c] = x; } const node = { lo, hi, from, to }; boxes.push(node); if (to - from > 6) { const size = [0, 1, 2].map(c => hi[c] - lo[c]), axis = size.indexOf(max(...size)), part = [...order.subarray(from, to)].sort((a, b) => mid[a * 3 + axis] - mid[b * 3 + axis]); order.set(part, from); const half = (from + to) >> 1; node.a = build(from, half); node.b = build(half, to); } return node; };
        const root = build(0, n), hits = (o, d) => { const stack = [root]; while (stack.length) { const b = stack.pop(); let near = 0.05, far = reach, miss = false; for (let c = 0; c < 3; c++) { const inv = 1 / (d[c] || 1e-9); let t0 = (b.lo[c] - o[c]) * inv, t1 = (b.hi[c] - o[c]) * inv; if (t0 > t1) [t0, t1] = [t1, t0]; near = max(near, t0); far = min(far, t1); if (near > far) { miss = true; break; } } if (miss) continue; if (b.a) { stack.push(b.a, b.b); continue; }
            for (let i = b.from; i < b.to; i++) { const q = order[i] * 9, e1x = P[q + 3] - P[q], e1y = P[q + 4] - P[q + 1], e1z = P[q + 5] - P[q + 2], e2x = P[q + 6] - P[q], e2y = P[q + 7] - P[q + 1], e2z = P[q + 8] - P[q + 2], hx = d[1] * e2z - d[2] * e2y, hy = d[2] * e2x - d[0] * e2z, hz = d[0] * e2y - d[1] * e2x, a = e1x * hx + e1y * hy + e1z * hz; if (abs(a) < 1e-9) continue; const f = 1 / a, sx = o[0] - P[q], sy = o[1] - P[q + 1], sz = o[2] - P[q + 2], u = f * (sx * hx + sy * hy + sz * hz); if (u < 0 || u > 1) continue; const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = f * (d[0] * qx + d[1] * qy + d[2] * qz); if (v < 0 || u + v > 1) continue; const t = f * (e2x * qx + e2y * qy + e2z * qz); if (t > 0.08 && t < reach) return t; } } return 0; };
        const cache = new Map(), fan = Array.from({ length: rays }, (_, i) => { const y = 1 - (i + 0.5) / rays, r = sqrt(1 - y * y), a = i * 2.39996; return [cos(a) * r, y, sin(a) * r]; });
        for (let i = 0; i < this.position.length / 3; i++) {
            const p = P.slice(i * 3, i * 3 + 3), m = this.normal.slice(i * 3, i * 3 + 3), key = p.map(v => v.toFixed(2)).join() + m.map(v => v.toFixed(1)).join();
            if (!cache.has(key)) { const up = abs(m[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], t = [up[1] * m[2] - up[2] * m[1], up[2] * m[0] - up[0] * m[2], up[0] * m[1] - up[1] * m[0]], tl = hypot(...t), T = t.map(v => v / tl), B = [m[1] * T[2] - m[2] * T[1], m[2] * T[0] - m[0] * T[2], m[0] * T[1] - m[1] * T[0]], o = p.map((v, c) => v + m[c] * 0.12); let open = 0, all = 0; for (const [a, y, b] of fan) { const d = [0, 1, 2].map(c => T[c] * a + m[c] * y + B[c] * b), hit = hits(o, d); all += y; open += y * (hit ? hit / reach : 1); } cache.set(key, open / all); }
            const open = cache.get(key), layer = this.make[i * 4];       // light passes through hair, a little even through a short coat
            this.make[i * 4 + 3] = Math.round(clamp01(layer === FUR ? 0.36 + open * 0.7 : layer === HIDE ? 0.3 + open * 0.75 : 0.12 + open * 0.95) * 255);
        }
        return this;
    }

    // Pack into small indexed arrays, with a second, coarser set of faces for far views.
    // `inner(bone)`: parts hidden while an animal lives (lighten.mjs).
    pack(inner) {
        const total = this.position.length / 3, seen = new Map(), keep = [], index = new Uint32Array(total), round = (list, at, n, k) => { let s = ''; for (let i = 0; i < n; i++) s += Math.round(list[at + i] * k) + ','; return s; };
        for (let i = 0; i < total; i++) { const key = round(this.position, i * 3, 3, 64) + round(this.normal, i * 3, 3, 24) + round(this.uv, i * 2, 2, 8) + round(this.make, i * 4, 3, 0.25) + round(this.make, i * 4 + 3, 1, 0.06) + round(this.skin, i * 4, 4, 0.2) + round(this.color, i * 3, 3, 50); if (!seen.has(key)) { seen.set(key, keep.length); keep.push(i); } index[i] = seen.get(key); }
        const n = keep.length, place = new Float32Array(n * 3), out = { count: n, place: new Int16Array(n * 3), facing: new Int8Array(n * 3), tile: new Int16Array(n * 2), hue: new Uint8Array(n * 3), make: new Uint8Array(n * 4), skin: new Uint8Array(n * 4) };
        keep.forEach((from, i) => {
            for (let c = 0; c < 3; c++) { place[i * 3 + c] = this.position[from * 3 + c]; out.place[i * 3 + c] = Math.round(this.position[from * 3 + c] * 64); out.facing[i * 3 + c] = Math.round(max(-1, min(1, this.normal[from * 3 + c])) * 127); out.hue[i * 3 + c] = Math.round(sqrt(clamp01(this.color[from * 3 + c])) * 255); }
            for (let c = 0; c < 2; c++) out.tile[i * 2 + c] = max(-32767, min(32767, Math.round(this.uv[from * 2 + c] * 32)));
            for (let c = 0; c < 4; c++) { out.make[i * 4 + c] = Math.round(this.make[from * 4 + c]); out.skin[i * 4 + c] = Math.round(this.skin[from * 4 + c]); }
        });
        const faces = []; for (let i = 0; i < index.length; i += 3) if (index[i] !== index[i + 1] && index[i + 1] !== index[i + 2] && index[i] !== index[i + 2]) faces.push(index[i], index[i + 1], index[i + 2]);
        out.near = new Uint32Array(faces);
        out.far = lighten({ near: out.near, place, facing: out.facing, hue: out.hue, skin: out.skin, inner });
        return out;
    }
}

// Several figures in one file: a length, a JSON list, then plain arrays stored as
// differences, which compress well.
export function bundle(figures) {
    const parts = [], list = {}; let at = 0; const add = bytes => { parts.push(bytes); at += bytes.length; };
    const delta = (list, step, Type) => { const n = list.length / step, out = new Type(list.length); for (let c = 0; c < step; c++) for (let i = 0, last = 0; i < n; i++) { const v = list[i * step + c]; out[c * n + i] = v - last; last = v; } return split(out); };
    const split = words => { const bytes = new Uint8Array(words.buffer), size = words.BYTES_PER_ELEMENT, n = words.length, out = new Uint8Array(bytes.length); for (let b = 0; b < size; b++) for (let i = 0; i < n; i++) out[b * n + i] = bytes[i * size + b]; return out; };
    for (const [type, m] of Object.entries(figures)) {
        list[type] = { at, count: m.count, near: m.near.length, far: m.far.length };
        add(delta(m.place, 3, Int16Array)); add(delta(m.tile, 2, Int16Array)); add(delta(m.facing, 3, Int8Array)); add(delta(m.hue, 3, Uint8Array)); add(delta(m.make, 4, Uint8Array)); add(delta(m.skin, 4, Uint8Array)); add(delta(Int32Array.from(m.near), 1, Int32Array)); add(delta(Int32Array.from(m.far), 1, Int32Array));
    }
    const head = Buffer.from(JSON.stringify(list)), size = Buffer.alloc(4); size.writeUInt32LE(head.length);
    return Buffer.concat([size, head, ...parts.map(p => Buffer.from(p.buffer, p.byteOffset, p.length))]);
}
