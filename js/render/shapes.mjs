import * as THREE from '../../vendor/three/three.module.min.js';
import { LAYER } from './surfaces.mjs';

const UP = new THREE.Vector3(0, 1, 0);
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3();
const T = new THREE.Vector3(), E = new THREE.Vector3(), colour = new THREE.Color();
const euler = new THREE.Euler(), quaternion = new THREE.Quaternion(), step = new THREE.Vector3(), size = new THREE.Vector3();

// Collects textured primitives into one geometry. Texture coordinates are in
// world units, measured along each face, so masonry and planks never stretch.
export class Form {
    constructor(seed = 1) {
        this.position = [];
        this.normal = [];
        this.uv = [];
        this.color = [];
        this.make = [];
        this.matrix = new THREE.Matrix4();
        this.flip = false;
        this.state = { r: 1, g: 1, b: 1, layer: LAYER.plain, glow: 0, team: 0, bone: 0, jitter: 0 };
        this.seed = seed;
        this.vents = [];
    }

    // Where the renderer lets out smoke or fire.
    vent(x, y, z, kind = 'smoke', rate = 2) {
        const p = new THREE.Vector3(x, y, z).applyMatrix4(this.matrix);
        this.vents.push([p.x, p.y, p.z, kind, rate]);
        return this;
    }

    // Run `draw` once per wall of a box, with +z pointing out of that wall.
    faces(x, z, w, d, draw, sides = [0, 1, 2, 3]) {
        for (const i of sides) this.at(x + [0, w / 2, 0, -w / 2][i], 0, z + [d / 2, 0, -d / 2, 0][i], () => draw(i % 2 ? d : w, i), { ry: i * Math.PI / 2 });
        return this;
    }

    random() {
        this.seed = (this.seed * 16807 + 11) % 2147483647;
        return this.seed / 2147483647;
    }

    // Set the paint for the primitives that follow.
    use(hex, surface = 'plain', { glow = 0, team = 0, jitter = 0.05 } = {}) {
        colour.set(hex);
        const j = 1 + (this.random() - 0.5) * 2 * jitter;
        Object.assign(this.state, { r: colour.r * j, g: colour.g * j, b: colour.b * j, layer: LAYER[surface], glow: glow * 255, team: team * 255 });
        return this;
    }

    bone(index) { this.state.bone = index; return this; }

    at(x, y, z, draw, { ry = 0, rx = 0, rz = 0, s = 1, sx = s, sy = s, sz = s } = {}) {
        const saved = this.matrix, flipped = this.flip;
        this.matrix = saved.clone().multiply(new THREE.Matrix4().compose(step.set(x, y, z),
            quaternion.setFromEuler(euler.set(rx, ry, rz, 'YXZ')), size.set(sx, sy, sz)));
        if (sx * sy * sz < 0) this.flip = !this.flip;
        draw(this);
        this.matrix = saved;
        this.flip = flipped;
        return this;
    }

    vertex(p, n, u, v) {
        const { r, g, b, layer, glow, team, bone } = this.state;
        this.position.push(p.x, p.y, p.z);
        this.normal.push(n.x, n.y, n.z);
        this.uv.push(u, v);
        this.color.push(r, g, b);
        this.make.push(layer, glow, team, bone);
    }

    // Corner triples are [x, y, z]. Normals and texture coordinates are optional.
    tri(a, b, c, normals = null, uvs = null) {
        if (this.flip) { [b, c] = [c, b]; if (normals) normals = [normals[0], normals[2], normals[1]]; if (uvs) uvs = [uvs[0], uvs[2], uvs[1]]; }
        A.fromArray(a).applyMatrix4(this.matrix);
        B.fromArray(b).applyMatrix4(this.matrix);
        C.fromArray(c).applyMatrix4(this.matrix);
        N.subVectors(B, A).cross(E.subVectors(C, A));
        if (N.lengthSq() < 1e-9) return this;
        N.normalize();
        if (Math.abs(N.y) > 0.96) T.set(1, 0, 0); else T.set(N.z, 0, -N.x).normalize();
        E.crossVectors(N, T).normalize();
        [A, B, C].forEach((p, i) => {
            const normal = normals ? new THREE.Vector3().fromArray(normals[i]).transformDirection(this.matrix) : N;
            this.vertex(p, normal, uvs ? uvs[i][0] : p.dot(T), uvs ? uvs[i][1] : p.dot(E));
        });
        return this;
    }

    quad(a, b, c, d, double = false) {
        this.tri(a, b, c).tri(a, c, d);
        if (double) this.tri(a, c, b).tri(a, d, c);
        return this;
    }

    // Centre x and z, base y.
    box(x, y, z, w, h, d, { taper = 1, taperZ = taper, dx = 0, dz = 0, bottom = false } = {}) {
        const a = w / 2, b = d / 2, p = a * taper, q = b * taperZ, t = y + h;
        const low = [[x - a, y, z + b], [x + a, y, z + b], [x + a, y, z - b], [x - a, y, z - b]];
        const top = [[x - p + dx, t, z + q + dz], [x + p + dx, t, z + q + dz], [x + p + dx, t, z - q + dz], [x - p + dx, t, z - q + dz]];
        for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(low[i], low[j], top[j], top[i]); }
        if (p > 0.01 && q > 0.01) this.quad(top[0], top[1], top[2], top[3]);
        if (bottom) this.quad(low[3], low[2], low[1], low[0]);
        return this;
    }

    cyl(x, y, z, r, h, { r2 = r, seg = 10, cap = true, smooth = true, from = 0, arc = Math.PI * 2, bottom = false } = {}) {
        const slope = (r - r2) / (h || 1);
        for (let i = 0; i < seg; i++) {
            const a = from + arc * i / seg, b = from + arc * (i + 1) / seg;
            const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), mid = (r + r2) / 2;
            const p = [[x + ca * r, y, z + sa * r], [x + cb * r, y, z + sb * r], [x + cb * r2, y + h, z + sb * r2], [x + ca * r2, y + h, z + sa * r2]];
            const na = [ca, slope, sa], nb = [cb, slope, sb], u = t => -t * mid;
            this.tri(p[0], p[3], p[2], smooth && [na, na, nb], [[u(a), y], [u(a), y + h], [u(b), y + h]]);
            this.tri(p[0], p[2], p[1], smooth && [na, nb, nb], [[u(a), y], [u(b), y + h], [u(b), y]]);
            if (cap && r2 > 0.01) this.tri([x, y + h, z], p[2], p[3]);
            if (bottom) this.tri([x, y, z], p[0], p[1]);
        }
        return this;
    }

    cone(x, y, z, r, h, options = {}) { return this.cyl(x, y, z, r, h, { ...options, r2: 0 }); }

    // Surface of revolution from [radius, height] pairs.
    lathe(x, y, z, profile, { seg = 14, sharp = false } = {}) {
        let run = 0;
        for (let k = 1; k < profile.length; k++) {
            const [r0, y0] = profile[k - 1], [r1, y1] = profile[k], length = Math.hypot(r1 - r0, y1 - y0);
            const ny = (r0 - r1) / (length || 1), nr = (y1 - y0) / (length || 1), mid = Math.max(r0, r1);
            for (let i = 0; i < seg; i++) {
                const a = Math.PI * 2 * i / seg, b = Math.PI * 2 * (i + 1) / seg;
                const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
                const p = (c, s, r, t) => [x + c * r, y + t, z + s * r], na = [ca * nr, ny, sa * nr], nb = [cb * nr, ny, sb * nr];
                const ua = -a * mid, ub = -b * mid;
                this.tri(p(ca, sa, r0, y0), p(ca, sa, r1, y1), p(cb, sb, r1, y1), !sharp && [na, na, nb], [[ua, run], [ua, run + length], [ub, run + length]]);
                this.tri(p(ca, sa, r0, y0), p(cb, sb, r1, y1), p(cb, sb, r0, y0), !sharp && [na, nb, nb], [[ua, run], [ub, run + length], [ub, run]]);
            }
            run += length;
        }
        return this;
    }

    // Ellipsoid. `lump` pushes the surface in and out for rock and foliage.
    ball(x, y, z, r, { sx = 1, sy = 1, sz = 1, seg = 10, rings = Math.max(4, seg * 0.6 | 0), lump = 0, half = false, flat = false } = {}) {
        const salt = this.random() * 100;
        const point = (i, j) => {
            const phi = (half ? 0.5 : 1) * Math.PI * j / rings, theta = Math.PI * 2 * (i % seg) / seg;
            const nx = Math.sin(phi) * Math.cos(theta), ny = Math.cos(phi), nz = Math.sin(phi) * Math.sin(theta);
            const k = r * (1 + lump * (Math.sin(nx * 3.1 + salt) * Math.cos(nz * 4.3 + salt * 1.7) + Math.sin(ny * 5.3 + salt * 0.7 + nx * 2.2) * 0.6));
            return { p: [x + nx * k * sx, y + ny * k * sy, z + nz * k * sz], n: [nx / sx, ny / sy, nz / sz], uv: [theta * r * Math.max(sx, sz), phi * r * sy] };
        };
        for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
            const a = point(i, j), b = point(i + 1, j), c = point(i + 1, j + 1), d = point(i, j + 1);
            if (i === seg - 1) { b.uv[0] = c.uv[0] = Math.PI * 2 * r * Math.max(sx, sz); }
            if (j) this.tri(a.p, b.p, c.p, !flat && [a.n, b.n, c.n], [a.uv, b.uv, c.uv]);
            if (half || j < rings - 1) this.tri(a.p, c.p, d.p, !flat && [a.n, c.n, d.n], [a.uv, c.uv, d.uv]);
        }
        return this;
    }

    // A round beam between two points.
    beam(a, b, r, r2 = r, seg = 6) {
        const from = new THREE.Vector3().fromArray(a), to = new THREE.Vector3().fromArray(b), length = from.distanceTo(to);
        if (length < 0.01) return this;
        const saved = this.matrix;
        this.matrix = saved.clone().multiply(new THREE.Matrix4().compose(from,
            new THREE.Quaternion().setFromUnitVectors(UP, to.sub(from).normalize()), new THREE.Vector3(1, 1, 1)));
        this.cyl(0, 0, 0, r, length, { r2, seg });
        this.matrix = saved;
        return this;
    }

    // A square beam between two points.
    bar(a, b, w, d = w) {
        const from = new THREE.Vector3().fromArray(a), to = new THREE.Vector3().fromArray(b), length = from.distanceTo(to);
        if (length < 0.01) return this;
        const saved = this.matrix;
        this.matrix = saved.clone().multiply(new THREE.Matrix4().compose(from,
            new THREE.Quaternion().setFromUnitVectors(UP, to.sub(from).normalize()), new THREE.Vector3(1, 1, 1)));
        this.box(0, 0, 0, w, length, d, { bottom: true });
        this.matrix = saved;
        return this;
    }

    curve(points, r, r2 = r, seg = 6) {
        for (let i = 1; i < points.length; i++) {
            const t0 = (i - 1) / (points.length - 1), t1 = i / (points.length - 1);
            this.beam(points[i - 1], points[i], r + (r2 - r) * t0, r + (r2 - r) * t1, seg);
        }
        return this;
    }

    // Extrude a convex [x, y] outline along z, facing +z.
    slab(outline, z, depth) {
        const front = outline.map(([x, y]) => [x, y, z + depth / 2]), back = outline.map(([x, y]) => [x, y, z - depth / 2]);
        for (let i = 1; i < outline.length - 1; i++) {
            this.tri(front[0], front[i], front[i + 1]);
            this.tri(back[0], back[i + 1], back[i]);
        }
        for (let i = 0; i < outline.length; i++) { const j = (i + 1) % outline.length; this.quad(front[j], front[i], back[i], back[j]); }
        return this;
    }

    // Two pitched planes with eaves. The ridge runs along x, or z when `turn`.
    gable(x, y, z, w, h, d, { over = 8, thick = 5, turn = false, sag = 0 } = {}) {
        return this.at(x, y, z, () => {
            const [W, D] = turn ? [d, w] : [w, d], a = W / 2 + over, half = D / 2, rise = h / half, b = half + over, low = -over * rise;
            const n = sag ? 5 : 1, dip = t => -sag * 4 * t * (1 - t);
            for (const s of [1, -1]) for (let i = 0; i < n; i++) {
                const x0 = -a + 2 * a * i / n, x1 = -a + 2 * a * (i + 1) / n, d0 = dip(i / n), d1 = dip((i + 1) / n);
                const p = [[x0, low, b * s], [x1, low, b * s], [x1, h + d1, 0], [x0, h + d0, 0]], q = p.map(([px, py, pz]) => [px, py + thick, pz]);
                const order = s > 0 ? [0, 1, 2, 3] : [1, 0, 3, 2];
                this.quad(...order.map(k => q[k]));
                this.quad(...order.map(k => p[k]).reverse());
                if (s > 0) this.quad(p[0], p[1], q[1], q[0]); else this.quad(p[1], p[0], q[0], q[1]);
                if (i === 0) { if (s > 0) this.quad(p[3], p[0], q[0], q[3]); else this.quad(p[0], p[3], q[3], q[0]); }
                if (i === n - 1) { if (s > 0) this.quad(p[1], p[2], q[2], q[1]); else this.quad(p[2], p[1], q[1], q[2]); }
            }
        }, { ry: turn ? Math.PI / 2 : 0 });
    }

    // The wall under a gable.
    gableWall(x, y, z, w, h, d, { turn = false } = {}) {
        return this.at(x, y, z, () => {
            const [W, D] = turn ? [d, w] : [w, d], a = W / 2, b = D / 2;
            this.tri([a, 0, b], [a, 0, -b], [a, h, 0]).tri([-a, 0, -b], [-a, 0, b], [-a, h, 0]);
        }, { ry: turn ? Math.PI / 2 : 0 });
    }

    hip(x, y, z, w, h, d, { over = 8, ridge = 0.45, thick = 4 } = {}) {
        const a = w / 2 + over, b = d / 2 + over, r = w >= d ? Math.max(0, w / 2 - d / 2 * (1 - ridge)) : 0, s = d > w ? Math.max(0, d / 2 - w / 2 * (1 - ridge)) : 0;
        const c = [[x - a, y, z + b], [x + a, y, z + b], [x + a, y, z - b], [x - a, y, z - b]], e = c.map(([p, q, t]) => [p, q + thick, t]);
        for (let i = 0; i < 4; i++) this.quad(c[i], c[(i + 1) % 4], e[(i + 1) % 4], e[i]);
        const top = y + thick + h;
        if (r || !s) {
            const l = [x - r, top, z], m = [x + r, top, z];
            this.quad(e[0], e[1], m, l).quad(e[2], e[3], l, m).tri(e[1], e[2], m).tri(e[3], e[0], l);
        } else {
            const l = [x, top, z + s], m = [x, top, z - s];
            this.quad(e[1], e[2], m, l).quad(e[3], e[0], l, m).tri(e[0], e[1], l).tri(e[2], e[3], m);
        }
        return this.quad(c[3], c[2], c[1], c[0]);
    }

    // A concave tiled roof whose corners sweep up.
    swept(x, y, z, w, h, d, { over = 22, lift = 13, top = 0.12, rows = 5, columns = 6, thick = 4 } = {}) {
        const a = w / 2 + over, b = d / 2 + over, ta = Math.max(top * w, w - d > 0 ? (w - d) / 2 * 0.9 : 0, 3), tb = Math.max(top * d, d - w > 0 ? (d - w) / 2 * 0.9 : 0, 3);
        const point = (side, t, s) => {                     // t: eave to ridge, s: -1..1 along the side
            const k = t * 0.94 + 0.06 * Math.sin(t * Math.PI / 2), hx = mixed(a, ta, k), hz = mixed(b, tb, k);
            const rise = h * Math.pow(t, 1.55) + lift * Math.pow(Math.abs(s), 3.2) * (1 - t) ** 2;
            const bow = 1 + 0.05 * Math.pow(Math.abs(s), 3) * (1 - t);
            const px = side % 2 ? hx * bow : s * hx * bow, pz = side % 2 ? s * hz * bow : hz * bow;
            return side === 0 ? [x + px, y + rise, z + pz] : side === 1 ? [x + px, y + rise, z - pz] : side === 2 ? [x - px, y + rise, z - pz] : [x - px, y + rise, z + pz];
        };
        for (let side = 0; side < 4; side++) for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
            const s0 = -1 + 2 * i / columns, s1 = -1 + 2 * (i + 1) / columns, t0 = j / rows, t1 = (j + 1) / rows;
            const p = [point(side, t0, s0), point(side, t0, s1), point(side, t1, s1), point(side, t1, s0)];
            this.quad(...p);
            if (j === 0) { const q = p.slice(0, 2).map(([px, py, pz]) => [px, py - thick, pz]); this.quad(q[0], q[1], p[1], p[0]); }
        }
        const under = [0, 1, 2, 3].map(side => point(side, 0, -1)).map(([px, , pz]) => [px, y - thick, pz]);
        return this.quad(under[3], under[2], under[1], under[0]).box(x, y + h - 1, z, ta * 2, 3, tb * 2);
    }

    // A row of merlons around a rectangle.
    battlement(x, y, z, w, d, { size: s = 9, h = 11, gap = 9, thick = 6, taper = 1 } = {}) {
        for (const [length, deep, along] of [[w, d, true], [d, w, false]]) {
            const n = Math.max(2, Math.round((length + gap) / (s + gap))), pitch = (length - s) / (n - 1);
            for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
                const u = -length / 2 + s / 2 + i * pitch, v = side * (deep / 2 - thick / 2);
                if (!along && (i === 0 || i === n - 1)) continue;
                if (along) this.box(x + u, y, z + v, s, h, thick, { taper }); else this.box(x + v, y, z + u, thick, h, s, { taper });
            }
        }
        return this;
    }

    ringOf(n, r, draw, from = 0) {
        for (let i = 0; i < n; i++) { const a = from + Math.PI * 2 * i / n; this.at(Math.cos(a) * r, 0, Math.sin(a) * r, () => draw(i), { ry: -a }); }
        return this;
    }

    get triangles() { return this.position.length / 9; }

    // `ground` darkens the lowest courses, where walls meet wet soil.
    finish({ ground = 0 } = {}) {
        const geometry = new THREE.BufferGeometry(), n = this.position.length / 3;
        const shade = new Uint16Array(n * 3);
        for (let i = 0; i < n; i++) {
            const k = ground ? 0.66 + 0.34 * Math.min(1, Math.max(0, this.position[i * 3 + 1]) / ground) : 1;
            for (let c = 0; c < 3; c++) shade[i * 3 + c] = Math.min(1, this.color[i * 3 + c] * k) * 65535;
        }
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
        geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
        geometry.setAttribute('color', new THREE.BufferAttribute(shade, 3, true));
        geometry.setAttribute('make', new THREE.BufferAttribute(new Uint8Array(this.make), 4));
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();
        return geometry;
    }
}

const mixed = (a, b, t) => a + (b - a) * t;
