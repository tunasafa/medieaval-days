import * as THREE from '../../vendor/three/three.module.min.js';
import { shared, visionPars } from './shading.mjs';

// Waterfalls and the rivers that feed them, as one mesh. All movement is palette cycling
// (as Mark Ferrari painted water): every point carries the time the water takes to get there,
// and a band of colours turns through those times, so the water runs, quickens down the fall
// and spreads out across the pool. Nothing moves on the CPU.
//
// Each fall is built from the ground: the sheet leaves the brink at the speed of the river,
// falls as a thrown thing does, and is kept in front of any rock that juts out under it.

const GRAVITY = 265;                       // world units per second squared (a man is 47 units tall)
const KIND = { river: 0, brink: 1, sheet: 2, veil: 3, pool: 4, trail: 5 };
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function fallsMesh(falls, streams, { shallow, deep, sun }) {
    const position = [], flow = [], side = [], index = [];
    let half = 1;
    const vertex = (x, y, z, u, time, kind, k) => { position.push(x, y, z); flow.push(u, time, kind, k); side.push(u * half, half); return position.length / 3 - 1; };
    // A strip of rows, each row a list of vertices from left to right.
    const strip = rows => {
        for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i + 1 < rows[j].length; i++) {
            const a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i], d = rows[j + 1][i + 1];
            index.push(a, c, b, b, c, d);
        }
    };
    const ground = (x, y) => Terrain.elevation(x, y);

    // The rivers above the falls: a ribbon of water over their bed, quickening to the brink.
    const brinkTime = [];
    for (const stream of streams) {
        const points = stream.points, rows = [];
        let length = 0;
        const run = points.map((p, i) => (length += i ? Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) : 0));
        let time = 0;
        points.forEach((p, i) => {
            const before = points[Math.max(0, i - 1)], after = points[Math.min(points.length - 1, i + 1)];
            const tx = after.x - before.x, ty = after.y - before.y, tl = Math.hypot(tx, ty) || 1, sx = -ty / tl, sy = tx / tl;
            const speed = 70 * (1 + 1.6 * ease(length - 700, length, run[i]));
            if (i) time += (run[i] - run[i - 1]) / speed;
            // A little wider than the bed: the banks rise through it, so the ground draws the shore.
            // Over its last stretch the river gathers to the width of the fall it pours into.
            const fall = falls[stream.fall], gather = fall ? ease(length - 260, length, run[i]) : 0;
            half = p.r * 1.12 * (1 - gather) + (fall ? Math.max(30, fall.width * 0.5) : 0) * gather; const level = ground(p.x, p.y) + 6, row = [];
            for (let c = 0; c <= 8; c++) { const u = c / 4 - 1; row.push(vertex(p.x + sx * u * half, level, p.y + sy * u * half, u, time, KIND.river, run[i] / length)); }
            rows.push(row);
        });
        strip(rows);
        brinkTime[stream.fall] = time;
    }

    falls.forEach((fall, n) => {
        const { x, y, dx, dy, width, top, foot } = fall, sx = -dy, sy = dx;
        half = Math.max(30, width * 0.5);
        const reach = Math.hypot(foot.x - x, foot.y - y), cols = Math.max(6, Math.min(16, Math.round(half / 18))), R = 30;
        const speed = 70 * 2.6, start = brinkTime[n] ?? 0;
        // Where the rock face lies at each height, across the width: the sheet keeps in front of it.
        // Rock may jut out further down, so the sheet must clear all of it, out to the water.
        const face = (u, z) => {
            let past = -64;
            for (let d = -64; d < reach + 400; d += 8) {
                const h = ground(x + dx * d + sx * u * half, y + dy * d + sy * u * half);
                if (h > z + 3) past = d + 8; else if (h < 1 && d > past + 40) break;
            }
            return past;
        };
        const across = Array.from({ length: cols + 1 }, (_, c) => c / cols * 2 - 1);
        // The brink: the river curls over the edge.
        // Where the edge is not straight, the water runs on over the rock to where it drops.
        // The glass runs on to exactly where the sheet begins, so no rock shows between them,
        // and bends down over its last stretch as water does over a lip.
        const edge = across.map(u => face(u, top - 40) + 18), brink = [];
        const lip = across.map((u, c) => { const rock = face(u, top); return Math.max(edge[c], rock > -64 ? rock + 26 : -64); });
        const lipZ = [];
        for (let j = 0; j <= 8; j++) {
            const t = j / 8;
            brink.push(across.map((u, c) => {
                const d = -24 + (24 + lip[c]) * t, bend = t * t * t;
                let z = Math.max(ground(x + dx * d + sx * u * half, y + dy * d + sy * u * half) + 7, top + 6 - 6 * bend);
                if (j === 8) lipZ[c] = z;
                return vertex(x + dx * d + sx * u * half, z, y + dy * d + sy * u * half, u, start + (24 + lip[c]) * t / speed, KIND.brink, t); }));
        }
        strip(brink);
        // The sheet, and a thinner veil just in front of it.
        for (const [kind, out, narrow] of [[KIND.sheet, 0, 1], [KIND.veil, 7, 0.86]]) {
            const rows = [], last = lip.slice();
            for (let j = 0; j <= R; j++) {
                const k = (j / R) ** 1.45, drop = top * k, z = top - drop, fallTime = Math.sqrt(2 * drop / GRAVITY);
                const thrown = speed * fallTime, spread = 1 + 0.08 * k;
                rows.push(across.map((u, c) => {
                    const rock = face(u * narrow * spread, z), d = Math.max(last[c], lip[c] + thrown, rock > -64 ? rock + 26 : -64) + out * (0.3 + k);
                    last[c] = d;
                    const w = u * narrow * spread * half;
                    // The first row of the sheet is the last row of the lip.
                    const height = j === 0 && kind === KIND.sheet ? lipZ[c] : Math.min(z, lipZ[c] - drop * 0.02);
                    return vertex(x + dx * d + sx * w, Math.max(height, 0.6), y + dy * d + sy * w, u, start + (24 + lip[c]) / speed + fallTime + (kind === KIND.veil ? 0.37 : 0), kind, k);
                }));
            }
            strip(rows);
        }
        // Where it lands: a boil of foam, and foam carried off down the water.
        const landing = Math.max(face(0, 0) + 8, speed * Math.sqrt(2 * top / GRAVITY)), cx = x + dx * landing, cz = y + dy * landing, radius = Math.max(80, half * 1.7);
        const centre = vertex(cx, 0.8, cz, 0, 0, KIND.pool, n * 0.37), rings = [];
        for (let r = 1; r <= 4; r++) {
            const row = [];
            for (let a = 0; a <= 28; a++) {
                const angle = a / 28 * Math.PI * 2, ra = radius * r / 4;
                row.push(vertex(cx + Math.cos(angle) * ra * 1.15, 0.8, cz + Math.sin(angle) * ra * 0.9, r / 4, angle, KIND.pool, n * 0.37));
            }
            rings.push(row);
        }
        for (let a = 0; a < 28; a++) index.push(centre, rings[0][a + 1], rings[0][a]);
        strip(rings);
        const trail = [], long = radius * 3;
        for (let j = 0; j <= 10; j++) {
            const t = j / 10, d = radius * 0.4 + long * t, w = radius * (0.9 + 0.8 * t);
            trail.push([-1, -0.5, 0, 0.5, 1].map(u => vertex(cx + dx * d + sx * u * w, 0.7, cz + dy * d + sy * u * w, u, t, KIND.trail, n * 0.37)));
        }
        strip(trail);
    });

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 4));
    geometry.setAttribute('side', new THREE.Float32BufferAttribute(side, 2));
    geometry.setIndex(index);
    const uniforms = { shallow: { value: new THREE.Color(shallow) }, deep: { value: new THREE.Color(deep) }, sunColour: { value: new THREE.Color(sun) },
        ...Object.fromEntries(['worldVision', 'worldSize', 'worldEdge', 'mist', 'time', 'cloudShade', 'noiseMap'].map(name => [name, shared[name]])) };
    const material = new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: `attribute vec4 flow; attribute vec2 side; varying vec4 vFlow; varying vec2 vSide; varying vec3 vPlace;
            void main() { vFlow = flow; vSide = side; vPlace = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying vec4 vFlow; varying vec2 vSide; varying vec3 vPlace; uniform vec3 shallow, deep, sunColour;
            ${visionPars}
            // Streaks in flow space: across the water in world units, along it in seconds of travel.
            // The picture is fixed to the water and the water runs through it, so it stretches where
            // the water runs fast.
            float streaks(float across, float along, float width) {
                return mistNoise(vec2(across / width, along)) * 0.6 + mistNoise(vec2(across / (width * 0.4) + 7.0, along * 2.3 + 3.0)) * 0.4;
            }
            // Strands of water, white as they take in air, streaming down ever faster.
            void sheetLook(float u, float across, float run, float k, bool veil, out vec3 colour, out float alpha) {
                vec3 foamColour = vec3(0.9, 0.95, 0.97);
                float strand = streaks(across, run * 2.2, veil ? 11.0 : 7.0);
                float clump = mistNoise(vec2(across / 38.0 + 3.0, run * 0.9));
                float air = clamp(k * 0.85 + clump * 0.35 + (veil ? 0.2 : 0.0), 0.0, 1.0);
                float white = smoothstep(0.75 - air * 0.6, 0.95 - air * 0.4, strand);
                colour = mix(mix(deep * 1.15, shallow * 1.3, 0.35 + 0.4 * strand), foamColour, white);
                colour *= 0.82 + 0.26 * strand;
                // The edges fray more the further it falls, and the foot is lost in spray.
                float ragged = mistNoise(vec2(across / 24.0 + 11.0, run * 1.4));
                float edge = 1.0 - smoothstep(min(0.97, mix(0.88, 0.6, k) + ragged * 0.2), 1.0, abs(u));
                alpha = edge * (veil ? white * 0.55 : mix(0.72, 0.98, white)) * (1.0 - smoothstep(0.86, 1.0, k) * 0.55);
                // Water still thick over the lip hides what lies behind it, above and below alike.
                if (!veil) alpha = max(alpha, edge * 0.97 * (1.0 - smoothstep(0.0, 0.2, k)));
            }
            void main() {
                float u = vFlow.x, t = vFlow.y, k = vFlow.w, across = vSide.x, alpha;
                int kind = int(vFlow.z + 0.5);
                vec3 foamColour = vec3(0.9, 0.95, 0.97), colour;
                if (kind == ${KIND.river}) {
                    // A river runs fastest down the middle and drags along its banks, so each lane
                    // gets here later the nearer it is to the bank. Everything below is laid out in
                    // those times and slides downstream with the water.
                    float lane = 1.0 - 0.62 * u * u, run = t / lane - time;
                    float calm = smoothstep(0.78, 1.0, k);                               // smooth and glassy before the brink
                    // Long lines of the current, drawn out along the flow.
                    float lines = mistNoise(vec2(across / 7.0 + 3.0, run * 0.55)) * 0.55 + mistNoise(vec2(across / 2.6 + 11.0, run * 1.6)) * 0.45;
                    // Rough water over the shallows comes and goes in patches, with rows of small standing waves.
                    float rough = smoothstep(0.55, 0.8, mistNoise(vPlace.xz / 260.0 + 4.0)) * (1.0 - calm);
                    float riffle = smoothstep(0.6, 0.9, mistNoise(vec2(across / 22.0, run * 0.7)) * 0.75 + mistNoise(vec2(across / 7.0, run * 1.6)) * 0.25) * rough * 0.6;
                    // Foam flecks drift down, gathering along the banks.
                    float bank = smoothstep(0.55, 1.0, abs(u));
                    float fleck = smoothstep(0.72, 0.88, mistNoise(vec2(across / 3.5 + mistNoise(vec2(run * 0.3, across / 60.0)) * 3.0, run * 0.7))) * (0.04 + bank * 0.45 + rough * 0.25);
                    // Deep and dark down the channel, clear over the stones by the banks.
                    float depth = 1.0 - u * u;
                    colour = mix(shallow * 1.15 + vec3(0.03, 0.02, 0.0), deep * 0.95, depth * 0.85);
                    colour *= 0.92 + 0.16 * mix(lines, 0.5, calm * 0.6);
                    colour += vec3(0.05, 0.07, 0.08) * calm * (0.5 + 0.5 * lines);                  // the sky in the smooth water
                    colour = mix(colour, foamColour, clamp(riffle * 0.45 + fleck * 0.6, 0.0, 1.0));
                    float shore = 1.0 - smoothstep(0.86, 1.0, abs(u) + (mistNoise(vPlace.xz / 22.0) - 0.5) * 0.18);
                    alpha = mix(0.5, 0.93, depth) * shore + fleck * bank * 0.3;
                    // Close to the brink the river already wears the colour of the fall it becomes.
                    float near = smoothstep(0.9, 1.0, k);
                    if (near > 0.0) {
                        vec3 sheet; float sheetAlpha;
                        sheetLook(u, across, t - time, 0.0, false, sheet, sheetAlpha);
                        colour = mix(colour, sheet, near * 0.8);
                        alpha = mix(alpha, max(alpha, sheetAlpha * shore), near);
                    }
                } else if (kind == ${KIND.brink}) {
                    // Smooth glass bending over the edge, lines of the flow drawn out across it.
                    float run = t - time * 0.8, lines = streaks(across, run * 1.6, 14.0);
                    colour = mix(deep * 1.2, shallow * 1.45, 0.25 + 0.5 * lines) + vec3(0.25) * smoothstep(0.6, 1.0, k) * lines;
                    alpha = mix(0.93, 0.97, k) * (1.0 - smoothstep(0.88, 1.0, abs(u))) * smoothstep(0.0, 0.2, k);
                    // Over the lip the glass turns, by degrees, into the top of the falling sheet.
                    vec3 sheet; float sheetAlpha;
                    sheetLook(u, across, t - time, 0.0, false, sheet, sheetAlpha);
                    float turn = smoothstep(0.0, 0.7, k);
                    colour = mix(colour, sheet, turn);
                    alpha = mix(alpha, sheetAlpha, turn);
                } else if (kind == ${KIND.sheet} || kind == ${KIND.veil}) {
                    bool veil = kind == ${KIND.veil};
                    sheetLook(u, across, t - time * (veil ? 1.15 : 1.0), k, veil, colour, alpha);
                    // The veil grows out of the sheet a little way down, never from a hard top edge.
                    if (veil) alpha *= smoothstep(0.0, 0.14, k);
                } else if (kind == ${KIND.pool}) {
                    // Rings of foam spreading out from where the water strikes.
                    float r = u, churn = mistNoise(vPlace.xz / 9.0 + time * 0.4) * 0.6 + mistNoise(vPlace.xz / 4.0 - time * 0.7) * 0.4;
                    float p = fract(r * 2.4 - time * 0.42 + churn * 0.35 + k);
                    float ring = smoothstep(0.0, 0.18, p) * (1.0 - smoothstep(0.32, 0.62, p));
                    float foam = (1.0 - r) * 0.8 + ring * 0.45 * (1.0 - r * 0.6);
                    colour = foamColour * (0.88 + churn * 0.16);
                    alpha = clamp(foam, 0.0, 1.0) * (1.0 - smoothstep(0.5, 1.0, r + (churn - 0.5) * 0.45));
                } else {
                    // Foam drifting away, drawn out into lines.
                    float s = t, bend = mistNoise(vec2(s * 1.5 + k, 0.3)) * 60.0, lines = smoothstep(0.6, 0.85, streaks(across + bend, (s - time * 0.05) * 3.0 + k, 16.0)) * smoothstep(0.3, 0.7, mistNoise(vPlace.xz / 70.0 + time * 0.02));
                    colour = foamColour;
                    alpha = lines * 0.22 * (1.0 - s) * (1.0 - s) * (1.0 - smoothstep(0.55, 1.0, abs(u)));
                }
                colour *= 0.78 + 0.3 * sunColour.g;
                gl_FragColor = vec4(applyVision(colour, vPlace), alpha * smoothstep(0.02, 0.4, texture2D(worldVision, vPlace.xz / worldSize).r));
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }` });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    return mesh;
}
