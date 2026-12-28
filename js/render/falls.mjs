import * as THREE from '../../vendor/three/three.module.min.js';
import { shared, visionPars, VISION, mistNoise } from './shading.mjs';
import { waveSampling, waves } from './water.mjs';

// Each column follows a parcel of water. Its clock reads zero at the brink,
// negative seconds on the river and positive seconds as it accelerates down.
const GRAVITY = 265;
const CURRENT = 0, SPRAY = 1, POOL = 2;
const { min, max, hypot, sqrt, sin, cos } = Math;
const mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function fallGeometry(ground, elevation) {
    const position = [], flow = [], side = [], index = [], impacts = [];
    const vertex = (x, y, z, u, time, kind, progress, across, along) => {
        position.push(x, y, z);
        flow.push(u, time, kind, progress);
        side.push(across, along);
        return position.length / 3 - 1;
    };
    const strip = rows => {
        for (let j = 1; j < rows.length; j++) for (let i = 1; i < rows[j].length; i++) {
            const a = rows[j - 1][i - 1], b = rows[j - 1][i], c = rows[j][i - 1], d = rows[j][i];
            index.push(a, c, b, b, c, d);
        }
    };

    for (const { points, fall } of ground.streams) {
        const { x, y, dx, dy, width, top } = ground.falls[fall], half = width / 2;
        const great = ground.map === 'great-waterfall', speed = great ? 154 : 174;
        const count = max(10, Math.ceil(half / 6)), duration = sqrt(2 * top / GRAVITY);
        const rock = (d, w) => elevation(x + dx * d - dy * w, y + dy * d + dx * w);
        const lane = Array.from({ length: count + 1 }, (_, i) => {
            const u = i * 2 / count - 1, w = u * half;
            // Locate the actual edge in each lane. Average over neighbours to
            // keep the heightfield's grid out of the silhouette.
            let d = -48;
            while (d < 68 && rock(d, w) > top - 42) d += 4;
            return { u, w, edge: d };
        });
        const edge = i => lane[max(0, min(count, i))].edge;
        lane.forEach((p, i) => {
            const { w } = p;
            p.lip = (edge(i - 2) + 2 * edge(i - 1) + 3 * edge(i) + 2 * edge(i + 1) + edge(i + 2)) / 9 + 12;
            p.speed = speed * (0.95 + 0.1 * mistNoise(w / 75, 12) + 0.055 * sin(w / 29));
        });

        // Build the river and curtain as ONE strip. There is only one row of
        // vertices at the bend, including the two corners against the rocks.
        const rows = [], last = points.length - 1, surface = great ? 9 : 6;
        let clock = 0, distance = 0;
        for (let i = last; i >= 0; i--) {
            const p = points[i], before = points[max(0, i - 1)], after = points[min(last, i + 1)];
            if (i < last) {
                const step = hypot(after.x - p.x, after.y - p.y);
                distance += step;
                const current = great ? 65 + 40 * ease(400, 180, p.r) : 70;
                clock -= step / mix(current, speed, ease(750, 0, distance));
            }
            const gather = ease(great ? 380 : 140, 0, distance);
            // Parallel sections on the wide river keep inside bends from
            // folding over themselves. Narrow streams can follow each turn.
            const tx = after.x - before.x, ty = after.y - before.y, len = hypot(tx, ty) || 1;
            const ax = great ? dx : mix(tx / len, dx, gather), ay = great ? dy : mix(ty / len, dy, gather);
            const radius = mix(p.r * 1.075, half, gather);
            const level = mix(elevation(p.x, p.y) + surface, top, gather);
            rows.push(lane.map(({ u, lip }) => {
                const offset = lip * gather, w = u * radius;
                return vertex(p.x + dx * offset - ay * w, level, p.y + dy * offset + ax * w,
                    u, clock, CURRENT, 0, w, -distance);
            }));
        }
        rows.reverse();
        const veil = [], landings = [];
        for (let j = 1; j <= 38; j++) {
            const t = j / 38, drop = t * t, height = top * (1 - drop), run = duration * t;
            const surfaceRow = [], sprayRow = [];
            for (const p of lane) {
                const { u, w, lip } = p;
                const spread = w * (1 + 0.045 * drop);
                const folds = (sin(w / 18 + t * 1.5) * 5 + sin(w / 8.3 + t * 3) * 2) * t;
                let d = lip + p.speed * run + folds;
                // The smaller fjord falls can meet a projecting ledge.
                if (!great) {
                    d = max(p.last ?? lip, d);
                    const limit = d + 56;
                    while (d < limit && rock(d, spread) > height + 1) d += 4;
                    p.last = d;
                }
                const px = x + dx * d - dy * spread, pz = y + dy * d + dx * spread;
                surfaceRow.push(vertex(px, height, pz, u, run, CURRENT, drop, w, d - lip));
                const out = (12 + 19 * mistNoise(w / 30, t * 2)) * t;
                sprayRow.push(vertex(px + dx * out, height, pz + dy * out, u, run, SPRAY, drop, w, d - lip));
                if (j === 38) landings.push({ x: px, z: pz, d });
            }
            rows.push(surfaceRow);
            veil.push(sprayRow);
        }

        // A wide, irregular line of impact, with a rounded end at either
        // bank. The spray particles use these same landing positions.
        impacts.push({ dx, dy, width, top, landings });
        const pool = [], radius = min(176, max(78, half * 0.44)), span = half * 1.045;
        const pad = Math.ceil(radius * count / (2 * span));
        for (let j = -4; j <= 12; j++) {
            const row = [], along = j * radius / 4;
            for (let i = -pad; i <= count + pad; i++) {
                const w = (2 * i / count - 1) * span;
                const d = landings[max(0, min(count, i))].d + along;
                row.push(vertex(x + dx * d - dy * w, 1, y + dy * d + dx * w,
                    max(0, Math.abs(w) - span) / radius, along / radius, POOL, 0, w, along));
            }
            pool.push(row);
        }
        strip(pool);
        strip(rows);
        strip(veil);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 4));
    geometry.setAttribute('side', new THREE.Float32BufferAttribute(side, 2));
    geometry.setIndex(index);
    geometry.userData.impacts = impacts;
    return geometry;
}
