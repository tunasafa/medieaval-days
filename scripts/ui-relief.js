// Carves the frames, buttons and icons of the interface. Runs in a browser, started by bake-ui.js.
// A shape becomes a height field; heights get light, cast shadow, worn edges and dirty crevices.
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = c => [c >> 16 & 255, c >> 8 & 255, c & 255];
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1440662683); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const noise = (x, y, s = 0) => {
    const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    return (hash(i, j, s) * (1 - u) + hash(i + 1, j, s) * u) * (1 - v) + (hash(i, j + 1, s) * (1 - u) + hash(i + 1, j + 1, s) * u) * v;
};
const fbm = (x, y, s = 0, octaves = 4) => { let sum = 0, size = 0.5, total = 0; for (let i = 0; i < octaves; i++) { sum += size * noise(x, y, s + i); total += size; size *= 0.5; x *= 2.03; y *= 2.03; } return sum / total; };
const dents = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y); let near = 9; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) near = Math.min(near, Math.hypot(i + u + hash(i + u, j + v, s) - x, j + v + hash(i + u, j + v, s + 9) - y)); return near; };

// (x, y) in design pixels -> colour, fine height, shine, gloss, metal. `edge` is the colour of worn corners.
const MATERIALS = {
    stone: { edge: 0xe9dfc6, at(x, y) {
        const broad = fbm(x / 70, y / 70, 1, 4), fine = fbm(x / 5, y / 5, 7, 3), tooled = noise((x + y * 0.7) / 2.1, (y - x * 0.7) / 15, 4), pit = clamp((0.2 - noise(x / 3.4, y / 3.4, 5)) * 5);
        return { c: mix(mix(rgb(0x857c6c), rgb(0xb5a98f), broad), rgb(0x6a6052), pit * 0.5 + clamp(fine - 0.6) * 0.8), h: fine * 1 + tooled * 1 - pit, s: 0.05, g: 8 };
    } },
    oak: { edge: 0xb28555, at(x, y) {
        const wave = fbm(x / 240, y / 34, 31, 3) * 9, ring = Math.sin(y / 3.4 + wave * 3.2) * 0.5 + 0.5, grain = fbm(x / 52, y / 1.7, 33, 3), broad = fbm(x / 160, y / 60, 35, 3);
        return { c: mix(mix(rgb(0x2b1a10), rgb(0x553520), broad * 0.6 + ring * 0.35), rgb(0x1a0e07), clamp((grain - 0.55) * 2.2)), h: grain * 1.2 + ring * 0.4, s: 0.12, g: 12 };
    } },
    timber: { edge: 0xe0b27a, at(x, y) { const m = MATERIALS.oak.at(x * 3, y * 3); return { ...m, c: [m.c[0] * 1.2 + 70, m.c[1] * 1.2 + 42, m.c[2] + 18] }; } },
    iron: { edge: 0xa9adad, at(x, y) {
        const broad = fbm(x / 30, y / 30, 42, 4), rust = clamp((fbm(x / 18, y / 18, 45, 4) - 0.6) * 4);
        return { c: mix(mix(rgb(0x33353a), rgb(0x50545a), broad), rgb(0x5c3a26), rust * 0.4), h: (1 - dents(x / 8, y / 8, 41)) * 1.5, s: 0.55, g: 26, metal: 0.35 };
    } },
    steel: { edge: 0xeef2f2, at(x, y) { const broad = fbm(x / 30, y / 30, 55, 4); return { c: mix(rgb(0x7b8790), rgb(0xb3bdc1), broad), h: broad * 0.6, s: 0.8, g: 28, metal: 0.8 }; } },
    bronze: { edge: 0xffe7a6, at(x, y) {
        const broad = fbm(x / 24, y / 24, 61, 4), green = clamp((fbm(x / 13, y / 13, 63, 3) - 0.62) * 4);
        return { c: mix(mix(rgb(0x6d4a1c), rgb(0xb88a3c), broad), rgb(0x55673f), green * 0.35), h: broad * 0.8 + fbm(x / 3, y / 3, 62, 2) * 0.5, s: 0.75, g: 24, metal: 0.75 };
    } },
    gold: { edge: 0xfff3c0, at(x, y) { const broad = fbm(x / 22, y / 22, 71, 4); return { c: mix(rgb(0xbd8726), rgb(0xf3cc66), broad), h: broad + fbm(x / 4, y / 4, 76, 2) * 0.6, s: 0.95, g: 24, metal: 0.9 }; } },
    crimson: { edge: 0xe07a55, at(x, y) { const broad = fbm(x / 40, y / 40, 91, 4), fine = fbm(x / 2.4, y / 2.4, 92, 2); return { c: mix(rgb(0x6f140d), rgb(0xae2c1b), broad * 0.85 + fine * 0.15), h: fine * 0.4, s: 0.28, g: 18 }; } },
    leather: { edge: 0x9a6a41, at(x, y) { const broad = fbm(x / 50, y / 50, 95, 4); return { c: mix(rgb(0x2a170e), rgb(0x4d2d1a), broad), h: (1 - dents(x / 3.4, y / 3.4, 96)) * 0.9, s: 0.16, g: 12 }; } },
    parchment: { edge: 0xfff4d2, at(x, y) { const broad = fbm(x / 40, y / 40, 97, 5), fine = fbm(x / 3, y / 3, 98, 2); return { c: mix(rgb(0xc9ae78), rgb(0xe8d5a6), broad * 0.8 + fine * 0.2), h: fine * 0.4, s: 0.03, g: 6 }; } },
    leaf: { edge: 0xa5d886, at(x, y) { const broad = fbm(x / 20, y / 20, 99, 4); return { c: mix(rgb(0x2c6b34), rgb(0x64a548), broad), h: broad, s: 0.1, g: 10 }; } },
    water: { edge: 0xacf3e0, at(x, y) {
        const ripple = fbm(x / 16, y / 3, 113, 3);
        return { c: mix(rgb(0x0d435b), rgb(0x38afa9), ripple), h: ripple * 1.6, s: 0.38, g: 19 };
    } }
};
const NAMES = Object.keys(MATERIALS);

// Distance from every covered pixel to the edge of its shape.
function distances(mask, W, H) {
    const far = 1e9, f = Float32Array.from(mask, m => m > 0.5 ? far : 0), n = Math.max(W, H), v = new Int32Array(n), z = new Float32Array(n + 1), a = new Float32Array(n);
    const sweep = (start, step, length) => {
        for (let q = 0; q < length; q++) a[q] = f[start + q * step];
        let k = 0; v[0] = 0; z[0] = -far; z[1] = far;
        for (let q = 1; q < length; q++) {
            let s = (a[q] + q * q - a[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]);
            while (k > 0 && s <= z[k]) { k--; s = (a[q] + q * q - a[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); }
            if (s <= z[k]) { v[0] = q; z[1] = far; continue; }
            v[++k] = q; z[k] = s; z[k + 1] = far;
        }
        k = 0;
        for (let q = 0; q < length; q++) { while (z[k + 1] < q) k++; f[start + q * step] = (q - v[k]) ** 2 + a[v[k]]; }
    };
    for (let x = 0; x < W; x++) sweep(x, W, H);
    for (let y = 0; y < H; y++) sweep(y * W, 1, W);
    return f.map(Math.sqrt);
}
function blur(source, W, H, r) {
    const a = Float32Array.from(source), b = new Float32Array(a.length);
    for (let pass = 0; pass < 2; pass++) {
        for (let y = 0; y < H; y++) { let s = 0; for (let x = -r; x <= r; x++) s += a[y * W + clamp(x, 0, W - 1)]; for (let x = 0; x < W; x++) { b[y * W + x] = s / (2 * r + 1); s += a[y * W + Math.min(W - 1, x + r + 1)] - a[y * W + Math.max(0, x - r)]; } }
        for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y <= r; y++) s += b[clamp(y, 0, H - 1) * W + x]; for (let y = 0; y < H; y++) { a[y * W + x] = s / (2 * r + 1); s += b[Math.min(H - 1, y + r + 1) * W + x] - b[Math.max(0, y - r) * W + x]; } }
    }
    return a;
}
const PROFILES = { chamfer: t => t, round: t => Math.sqrt(1 - (1 - t) ** 2), hollow: t => 1 - Math.sqrt(1 - t * t), ogee: t => t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2 };

class Relief {
    constructor(width, height, scale = 2) {
        const W = Math.round(width * scale), H = Math.round(height * scale);
        Object.assign(this, { width, height, scale, W, H, z: new Float32Array(W * H), kind: new Uint8Array(W * H), cover: new Float32Array(W * H) });
        this.sheet = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d', { willReadFrequently: true });
    }
    mask(draw) {
        const x = this.sheet; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, this.W, this.H); x.setTransform(this.scale, 0, 0, this.scale, 0, 0);
        x.fillStyle = x.strokeStyle = '#fff'; x.lineCap = x.lineJoin = 'round'; x.beginPath(); draw(x);
        const data = x.getImageData(0, 0, this.W, this.H).data;
        return Float32Array.from({ length: this.W * this.H }, (_, i) => data[i * 4 + 3] / 255);
    }
    // lift > 0 raises the shape, < 0 carves it. `flat` first levels what lies below to that height.
    add(draw, { mat = null, lift = 4, bevel = 4, profile = 'round', solid = true, flat = null } = {}) {
        const m = this.mask(draw), d = distances(m, this.W, this.H), curve = PROFILES[profile], s = this.scale, id = NAMES.indexOf(mat);
        for (let i = 0; i < m.length; i++) {
            if (m[i] <= 0) continue;
            if (flat !== null) this.z[i] += (flat * s - this.z[i]) * m[i];
            this.z[i] += lift * s * curve(Math.min(1, d[i] / (bevel * s)));
            if (id >= 0 && m[i] > 0.5) this.kind[i] = id;
            if (solid) this.cover[i] = Math.max(this.cover[i], m[i]);
        }
        return this;
    }
    cut(draw) { const m = this.mask(draw); for (let i = 0; i < m.length; i++) this.cover[i] *= 1 - m[i]; return this; }
    // `wrap` makes the materials meet at the left and right (and top and bottom) edges, for tiles.
    render({ ambient = 0.4, shadow = 1, wear = 1, dirt = 1, wrapX = false, wrapY = false, texture = 1 } = {}) {
        const { W, H, scale: s, cover } = this, z = blur(this.z, W, H, 1), n = W * H, top = Float32Array.from(z), colour = new Float32Array(n * 3), shine = new Float32Array(n), gloss = new Float32Array(n), metal = new Float32Array(n);
        const soft = blur(z, W, H, Math.max(1, Math.round(2.2 * s))), low = blur(z, W, H, Math.round(7 * s));
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
            if (!cover[i]) continue;
            const material = MATERIALS[NAMES[this.kind[i]]], u = x / s, v = y / s;
            let m = material.at(u, v);
            const blend = (other, t) => { if (t > 0) m = { ...m, c: mix(m.c, other.c, t), h: m.h + (other.h - m.h) * t }; };
            if (wrapX) blend(material.at(u - this.width, v), clamp((u / this.width - 0.8) / 0.2));
            if (wrapY) blend(material.at(u, v - this.height), clamp((v / this.height - 0.8) / 0.2));
            const bump = (z[i] - soft[i]) / (1.4 * s), rough = 0.55 + 0.6 * fbm(u / 9, v / 9, 121, 3);
            const tone = bump > 0 ? mix(m.c, rgb(material.edge), clamp(bump * 0.62 * wear * rough)) : mix(m.c, m.c.map(c => c * 0.3), clamp(-bump * 0.75 * dirt * rough));
            colour.set(tone, i * 3); shine[i] = m.s; gloss[i] = m.g; metal[i] = m.metal || 0; top[i] = z[i] + m.h * s * 0.5 * texture;
        }
        const light = [-0.40, -0.64, 0.66], flat = Math.hypot(light[0], light[1]), half = [light[0], light[1], light[2] + 1], long = Math.hypot(...half), out = new ImageData(W, H), steps = Math.round(16 * s), rise = light[2] / flat * 0.8;
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
            if (!cover[i]) continue;
            const at = (u, v) => { const q = clamp(v, 0, H - 1) * W + clamp(u, 0, W - 1); return cover[q] > 0.2 ? top[q] : top[i] - 0.6; };
            let nx = (at(x - 1, y) - at(x + 1, y)) * 0.5, ny = (at(x, y - 1) - at(x, y + 1)) * 0.5, nz = 1; const size = Math.hypot(nx, ny, nz); nx /= size; ny /= size; nz /= size;
            let shade = 0;
            for (let t = 2; t < steps; t += 2) {
                const u = Math.round(x + light[0] / flat * t), v = Math.round(y + light[1] / flat * t), q = v * W + u;
                if (u < 0 || v < 0) break;
                if (cover[q] >= 0.5) shade = Math.max(shade, clamp((z[q] - z[i] - t * rise) / (2.4 * s)));
            }
            const lit = 1 - shade * 0.72 * shadow, closed = clamp(1 - Math.max(0, low[i] - z[i]) / (13 * s), 0.35), facing = Math.max(0, nx * light[0] + ny * light[1] + nz * light[2]);
            const glint = Math.pow(Math.max(0, (nx * half[0] + ny * half[1] + nz * half[2]) / long), gloss[i]) * shine[i] * lit, m = metal[i];
            const sky = 0.42 + 1.05 * Math.pow(clamp((0.5 - ny * 0.5) * 0.75 - nx * 0.12 + 0.12), 1.7);
            const body = (ambient * closed + (1 - ambient) * 1.34 * facing * lit * closed) * (1 - m) + m * sky * (0.5 + 0.5 * lit) * closed;
            // Light is a little warm, shade a little cool.
            const warm = [1.04, 1, 0.95], cool = [0.94, 0.98, 1.08];
            for (let c = 0; c < 3; c++) { const v = colour[i * 3 + c], w = clamp(body); out.data[i * 4 + c] = v * body * (cool[c] + (warm[c] - cool[c]) * w) + glint * (m ? v * 0.75 + 80 : 130); }
            out.data[i * 4 + 3] = cover[i] * 255;
        }
        const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
        canvas.getContext('2d').putImageData(out, 0, 0);
        return canvas.toDataURL('image/webp', 0.9);
    }
}

// ---- Shapes
const box = (a, b, w, h, r = 0) => x => { x.roundRect(a, b, w, h, r); x.fill(); };
const rim = (a, b, w, h, t, r = 0) => x => { x.roundRect(a, b, w, h, r); x.roundRect(a + t, b + t, w - 2 * t, h - 2 * t, Math.max(0, r - t)); x.fill('evenodd'); };
const disc = (a, b, r) => x => { x.arc(a, b, r, 0, TAU); x.fill(); };
const hoop = (a, b, outer, inner) => x => { x.moveTo(a + outer, b); x.arc(a, b, outer, 0, TAU); x.closePath(); x.moveTo(a + inner, b); x.arc(a, b, inner, 0, TAU, true); x.closePath(); x.fill('evenodd'); };
const dots = (list, r) => x => { for (const [a, b] of list) { x.moveTo(a + r, b); x.arc(a, b, r, 0, TAU); } x.fill(); };
const line = (width, ...points) => x => { x.lineWidth = width; points.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.stroke(); };
const poly = (...points) => x => { points.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fill(); };
const path = (d, width = 0) => x => { const p = new Path2D(d); if (width) { x.lineWidth = width; x.stroke(p); } else x.fill(p, 'evenodd'); };
const words = (text, a, b, font) => x => { x.font = font; x.textAlign = 'center'; x.fillText(text, a, b); };
const moved = (draw, dx, dy, turn = 0, sx = 1, sy = sx) => x => { x.save(); x.translate(dx, dy); x.rotate(turn); x.scale(sx, sy); draw(x); x.restore(); };
// An ivy leaf pointing along `turn`.
const leaf = (a, b, turn, size) => moved(path('M0 0C-.1-.35 0-.75-.12-1 .2-.95.42-.7.5-.5.62-.62.8-.62.98-.55.95-.3 1.2-.1 1.6 0 1.2.1.95.3.98.55.8.62.62.62.5.5.42.7.2.95-.12 1 0 .75-.1.35 0 0Z'), a, b, turn, size);
// Four petals around a boss, the ornament of gothic mouldings.
const flower = (a, b, size, turn = 0) => x => { for (let i = 0; i < 4; i++) { const q = turn + i * TAU / 4; moved(path('M0 0C.35-.55 1-.5 1 0 1 .5.35.55 0 0Z'), a, b, q, size)(x); } };
// A vine that runs along x: waves with a curl and leaves in each bend.
function vine(length, height, step, seed = 1) {
    const stems = [], leaves = [];
    for (let from = 0, k = 0; from < length - 1; from += step, k++) {
        const up = k % 2 ? 1 : -1, to = Math.min(length, from + step), centre = (from + to) / 2, curl = [];
        stems.push(x => { x.lineWidth = height * 0.085; x.beginPath(); x.moveTo(from, 0); x.bezierCurveTo(from + step * 0.25, up * height * 1.15, from + step * 0.75, up * height * 1.15, to, 0); x.stroke(); });
        for (let t = 0; t <= 40; t++) { const q = up * Math.PI / 2 - up * t / 40 * 1.35 * TAU, r = height * 0.72 * (1 - t / 40 * 0.78); curl.push([centre + Math.cos(q) * r, -up * height * 0.1 + Math.sin(q) * r]); }
        stems.push(x => { for (let i = 1; i < curl.length; i++) { x.beginPath(); x.lineWidth = height * 0.085 * (1 - i / curl.length * 0.5); x.moveTo(...curl[i - 1]); x.lineTo(...curl[i]); x.stroke(); } });
        for (const [j, size] of [[40, 0.24], [10, 0.22 + 0.06 * hash(k, seed, 3)], [21, 0.2]]) { const [a, b] = curl[j], [c, d] = curl[j - 2]; leaves.push(leaf(a, b, Math.atan2(b - d, a - c) + (j < 40 ? up * 1.1 : 0), height * size)); }
    }
    return { stems: x => stems.forEach(draw => draw(x)), leaves: x => leaves.forEach(draw => { x.beginPath(); draw(x); }) };
}
// Joints between dressed stones. Rows and stones repeat after `width`.
const joints = (width, rows, height, stones, seed = 1, left = 0, top = 0) => x => {
    x.save(); x.beginPath(); x.rect(left, top, width, rows * height); x.clip(); x.lineWidth = 2.4; x.lineCap = 'butt';
    for (let j = 0; j <= rows; j++) line(2.4, [left, top + j * height], [left + width, top + j * height])(Object.assign(x, (x.beginPath(), {})));
    for (let j = 0; j < rows; j++) for (let i = 0; i < stones; i++) { const a = left + ((i + (j % 2) * 0.5 + (hash(i, j, seed) - 0.5) * 0.35) / stones * width + width) % width; x.beginPath(); line(2.4, [a, top + j * height], [a, top + (j + 1) * height])(x); }
    x.restore();
};
