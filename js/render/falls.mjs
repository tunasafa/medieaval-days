import * as THREE from '../../vendor/three/three.module.min.js';
import { shared, visionPars, VISION, mistNoise } from './shading.mjs';
import { waveSampling, waves } from './water.mjs';

// Each column follows a parcel of water. Its clock reads zero at the brink,
// negative seconds on the river and positive seconds as it accelerates down.
const GRAVITY = 265;
const CURRENT = 0, SPRAY = 1, POOL = 2;
const { min, max, hypot, sqrt, sin } = Math;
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
                const folds = (sin(w / 21 + t * 1.5) * 3 + sin(w / 10 + t * 3)) * t;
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

export function fallsMesh(ground, waterUniforms) {
    const geometry = fallGeometry(ground, (x, z) => max(0, Terrain.sample(ground.height, x, z)));
    const uniforms = { ...waterUniforms, waves, ...Object.fromEntries(VISION.map(name => [name, shared[name]])) };
    const varyings = 'varying vec3 vPlace; varying vec4 vFlow; varying vec2 vSide;';
    const material = new THREE.ShaderMaterial({
        // The near surface must hide the underside when looking downstream.
        // Otherwise the last row of the falling sheet draws across the lip.
        uniforms, transparent: true, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true,
        vertexShader: `
            attribute vec4 flow;
            attribute vec2 side;
            ${varyings}
            void main() {
                vPlace = position;
                vFlow = flow;
                vSide = side;
                gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
            }`,
        fragmentShader: `precision highp sampler2DArray;
            uniform sampler2DArray waves;
            uniform sampler2D landMap;
            uniform vec3 shallow, deep, sky, sunColour, sunDirection, viewDirection;
            ${varyings}
            ${visionPars}
            ${waveSampling}
            void main() {
                vec2 at = vPlace.xz;
                vec2 landUV = (at / ${Terrain.cell}.0 + 0.5) / vec2(${Terrain.nodes}, ${Terrain.nodeRows});
                vec3 foam = mix(sky, vec3(1.0), 0.6), colour;
                float alpha;
                if (vFlow.z == ${POOL}.0) {
                    // Churn at the foot breaks into patches as the current fans out.
                    vec2 p = vSide - vec2(0.0, time * 58.0);
                    float bubbles = 0.5 * mistNoise(p / 37.0) + 0.32 * mistNoise(p / 9.0) + 0.18 * mistNoise(at / 3.0 - time);
                    float r = length(vFlow.xy) + (bubbles - 0.5) * 1.15;
                    float wake = 0.5 + 0.5 * sin(r * 16.0 - time * 3.2);
                    colour = mix(shallow, foam, smoothstep(0.1, 0.8, bubbles + 0.44 - r * 0.46));
                    alpha = (1.0 - smoothstep(0.0, 1.75, r)) * (0.78 + wake * 0.22);
                    alpha *= 1.0 - smoothstep(0.68, 1.0, max(vFlow.x, -vFlow.y));
                    alpha *= smoothstep(0.0, 50.0, -texture2D(landMap, landUV).g);
                } else {
                    // Advect both the broad folds and the fine threads on the same
                    // clock, so they roll over the lip and stretch as they fall.
                    float drop = vFlow.w, travel = vFlow.y - time;
                    float roll = smoothstep(-220.0, 62.0, vSide.y);
                    float w = vSide.x + (mistNoise(vec2(vSide.x / 48.0, travel * 1.7)) - 0.5) * 18.0;
                    w += (mistNoise(vec2(w / 13.0, travel * 4.7)) - 0.5) * (4.0 + drop * 18.0);
                    float fold = mistNoise(vec2(w / 31.0, travel * 0.9));
                    float thread = mistNoise(vec2(w / 6.0, travel * 3.7));
                    float froth = mistNoise(vec2(w / 3.2, travel * 11.0));
                    float air = fold * 0.52 + thread * 0.30 + froth * 0.18;
                    float bank = smoothstep(0.76, 1.0, abs(vFlow.x));
                    float crest = smoothstep(0.24, 0.86, air + drop * 0.29 + bank * 0.14);
                    colour = mix(mix(deep, shallow, 0.54), foam, crest);
                    alpha = (0.79 + 0.21 * crest) * (1.0 - smoothstep(0.85, 1.0, drop));
                    if (vFlow.z == ${SPRAY}.0) {
                        colour = foam;
                        alpha *= smoothstep(0.02, 0.38, drop) * smoothstep(0.52, 0.82, air);
                    } else if (roll < 1.0) {
                        vec4 wave = sea(at, 243.0, 1.0, 0.0) + 0.55 * sea(vec2(w, travel * 65.0), 96.0, 1.2, 0.4);
                        vec3 n = normalize(vec3(-wave.x * 0.13, 1.0, -wave.y * 0.13));
                        float shine = max(0.0, dot(reflect(-viewDirection, n), sunDirection));
                        float bed = texture2D(landMap, landUV).r;
                        float depth = vPlace.y - bed;
                        float eddy = mistNoise(at / 105.0 + wave.xy * 0.07);
                        vec3 river = mix(shallow, deep, smoothstep(0.0, 13.0, depth + eddy * 5.0));
                        river += sky * (0.045 + 0.16 * pow(1.0 - max(dot(n, viewDirection), 0.0), 3.0));
                        river += sunColour * pow(shine, 64.0) * 1.2 + shallow * max(-1.0, wave.z) * 0.08;
                        float white = air + wave.w * 0.065 + eddy * 0.16 + bank * 0.19 + roll * 0.13;
                        river = mix(river, foam, smoothstep(0.81, 1.03, white));
                        colour = mix(river, colour, roll);
                        alpha = mix(smoothstep(0.0, 3.0, depth) * 0.93, alpha, roll);
                    }
                    alpha *= 1.0 - smoothstep(0.945, 1.0, abs(vFlow.x));
                }
                float seen = texture2D(worldVision, clamp(at / worldSize, 0.0, 1.0)).r;
                alpha *= smoothstep(0.02, 0.4, seen);
                if (alpha < 0.01) discard;
                gl_FragColor = vec4(applyVision(colour, vPlace), alpha);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }`
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 3;
    return mesh;
}
