import * as THREE from '../../vendor/three/three.module.min.js';
import { shared, visionPars } from './shading.mjs';

// Wakes. Every ship remembers the path its bow has taken; a ribbon of water is laid
// along that path and spreads as it ages: churned wash in the middle, two broken
// crests at the sides. A skirt of foam laps at the waterline of the hull.

const { hypot, min, max, sin, cos, exp } = Math;
const AGE = 4.6, STEP = 9, ACROSS = 6, ROWS = 2600, VERTICES = ROWS * (ACROSS + 1);

const vertexShader = /* glsl */`
    attribute vec4 wash; attribute vec4 hull;
    varying vec4 vWash; varying vec4 vHull; varying vec3 vPlace;
    void main() { vWash = wash; vHull = hull; vPlace = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
// wash: across -1..1, way along, age, strength    hull: half width here, half beam, length (0 for the trail), seed
const fragmentShader = /* glsl */`
    varying vec4 vWash; varying vec4 vHull; varying vec3 vPlace;
    ${visionPars}
    void main() {
        vec2 at = vPlace.xz; float u = vWash.x, age = vWash.z, power = vWash.w, side = abs(u), wide = side * vHull.x;
        float broad = mistNoise(at / 15.0 + time * 0.1), fine = mistNoise(at / 5.2 - time * 0.16), lace = broad * 0.5 + fine * 0.32 + mistNoise(at / 2.3 + time * 0.2) * 0.18;
        float foam = 0.0, sheen = 0.0;
        if (vHull.z > 0.0) {
            // Skirt: distance from the waterline, in world units
            float x = u * vHull.x, z = vWash.y, l = vHull.z * 0.5, t = clamp(z / l, -1.0, 1.0), bow = max(t, 0.0);
            float beam = vHull.y * (1.0 - pow(abs(t), 3.0) * (t > 0.0 ? 1.0 : 0.55)), out_ = max(abs(x) - beam, (abs(z) - l) * 0.8);
            float reach = 3.4 + power * (3.2 + bow * 8.0);
            foam = smoothstep(reach, 0.0, out_) * smoothstep(0.64 - power * 0.14, 0.86 - power * 0.12, lace + smoothstep(reach * 0.8, 0.0, out_) * (0.16 + power * 0.12)) * (0.6 + power * 0.4);
        } else {
            float fresh = exp(-age * 0.46), old = age / ${AGE.toFixed(1)};
            // Wash left by the hull: solid at first, then torn into lace
            float core = smoothstep(vHull.y * (1.15 + age * 0.22), vHull.y * 0.15, wide);
            foam = core * smoothstep(0.22 + old * 0.5, 0.56 + old * 0.44, lace + core * 0.22) * fresh;
            // Crests: a row of short waves, each running out a little further than the last
            float along = vWash.y, ridge = fract((along - wide * 1.25) / 25.0 + broad * 0.3), crest = smoothstep(0.0, 0.2, ridge) * smoothstep(0.75, 0.25, ridge);
            float arm = smoothstep(0.3, 0.78, side) * smoothstep(1.0, 0.86, side);
            foam = max(foam, arm * crest * smoothstep(0.36 + old * 0.36, 0.66 + old * 0.4, lace + 0.12) * exp(-age * 0.75) * smoothstep(0.0, 0.25, age));
            sheen = (crest - 0.4) * arm * exp(-age * 0.5) * 0.24 + core * fresh * 0.1 + sin(along * 0.16 + broad * 2.0) * 0.05 * (1.0 - side) * fresh;
            foam *= power; sheen *= power;
        }
        float a = clamp(foam * 0.92, 0.0, 0.95), glaze = abs(sheen) * (1.0 - a);
        if (a + glaze < 0.006) discard;
        vec3 tone = mix(sheen > 0.0 ? vec3(0.62, 0.78, 0.78) : vec3(0.02, 0.07, 0.09), vec3(0.84, 0.9, 0.89) * (0.78 + fine * 0.3), a / (a + glaze));
        gl_FragColor = vec4(applyVision(tone, vPlace), a + glaze);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
    }`;

export class Wakes {
    constructor(scene) {
        this.trails = new Map(); this.hulls = [];
        const geometry = this.geometry = new THREE.BufferGeometry(), index = new Uint32Array(ROWS * ACROSS * 6);
        for (const [name, size] of [['position', 3], ['wash', 4], ['hull', 4]]) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(VERTICES * size), size).setUsage(THREE.DynamicDrawUsage));
        geometry.setIndex(new THREE.BufferAttribute(index, 1).setUsage(THREE.DynamicDrawUsage));
        const uniforms = Object.fromEntries(['worldVision', 'worldSize', 'worldRadius', 'mist', 'time', 'cloudShade', 'noiseMap'].map(name => [name, shared[name]]));
        this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
        Object.assign(this.mesh, { frustumCulled: false, renderOrder: 2.6 });
        scene.add(this.mesh);
    }

    clear() { this.trails.clear(); this.hulls.length = 0; }

    // Called for every ship in view, each frame.
    sail(id, x, z, heading, speed, length, beam, effects, delta) {
        const s = sin(heading), c = cos(heading), power = min(1, speed / 70), bx = x + s * length * 0.46, bz = z + c * length * 0.46;
        this.hulls.push({ x, z, s, c, length, beam, power });
        let trail = this.trails.get(id); if (!trail) this.trails.set(id, trail = { points: [], way: 0, beam, length, seed: id * 0.618 % 1 });
        const last = trail.points[trail.points.length - 1], gap = last ? hypot(bx - last.x, bz - last.z) : 1e9;
        if (power > 0.08 && gap > STEP) {
            if (last && gap > 260) trail.points.length = 0;
            trail.way += min(gap, 260); trail.points.push({ x: bx, z: bz, s, c, age: 0, way: trail.way, power });
        }
        trail.head = power > 0.08 ? { x: bx, z: bz, s, c, age: 0, way: trail.way + (gap < 260 ? gap : 0), power } : null;
        // Spray thrown up at the bow
        if (effects && power > 0.45) for (let i = effects.often(length * 0.11 * power, delta); i--;) { const m = Math.random() < 0.5 ? -1 : 1, k = length * (0.3 + Math.random() * 0.16); effects.drops(x + s * k + c * m * beam * 0.7, 3, z + c * k - s * m * beam * 0.7, { count: 1, speed: 10, up: 42, size: 1.5, dx: c * m * 26, dz: -s * m * 26, alpha: 0.7 }); }
    }

    update(delta) {
        const { position, wash, hull } = this.geometry.attributes, index = this.geometry.index.array; let rows = 0, triangles = 0;
        const row = (x, z, px, pz, half, way, age, power, beam, length, seed, join) => {
            if (rows >= ROWS) return;
            for (let i = 0; i <= ACROSS; i++) {
                const u = i / ACROSS * 2 - 1, v = rows * (ACROSS + 1) + i; position.setXYZ(v, x + px * half * u, 1.6, z + pz * half * u); wash.setXYZW(v, u, way, age, power); hull.setXYZW(v, half, beam, length, seed);
                if (join && i) { index[triangles++] = v - ACROSS - 2; index[triangles++] = v - ACROSS - 1; index[triangles++] = v; index[triangles++] = v - ACROSS - 2; index[triangles++] = v; index[triangles++] = v - 1; }
            }
            rows++;
        };
        for (const [id, trail] of this.trails) {
            for (const p of trail.points) p.age += delta;
            while (trail.points.length && trail.points[0].age > AGE) trail.points.shift();
            if (!trail.points.length && !trail.head) { this.trails.delete(id); continue; }
            const line = trail.head ? [...trail.points, trail.head] : trail.points; trail.head = null;
            if (line.length < 2) continue;
            line.forEach((p, i) => {
                // Square to the path, eased so that turns stay smooth
                const a = line[max(0, i - 2)], b = line[min(line.length - 1, i + 2)], dx = b.x - a.x, dz = b.z - a.z, l = hypot(dx, dz) || 1, half = trail.beam * 0.35 + trail.length * 0.5 * (1 - exp(-p.age * 0.75));
                row(p.x, p.z, dz / l, -dx / l, half, p.way, p.age, p.power * min(1, (AGE - p.age) * 1.2), trail.beam, 0, trail.seed, i > 0);
            });
        }
        for (const h of this.hulls) { const half = h.beam + 22, l = h.length * 0.5 + 20; for (let i = 0; i <= 4; i++) { const t = (i / 4 * 2 - 1) * l; row(h.x + h.s * t, h.z + h.c * t, h.c, -h.s, half, t, 0, h.power, h.beam, h.length, 0, i > 0); } }
        this.hulls.length = 0;
        this.geometry.setDrawRange(0, triangles); this.mesh.visible = triangles > 0;
        for (const a of [position, wash, hull]) { a.clearUpdateRanges(); a.addUpdateRange(0, rows * (ACROSS + 1) * a.itemSize); a.needsUpdate = true; }
        this.geometry.index.clearUpdateRanges(); this.geometry.index.addUpdateRange(0, triangles); this.geometry.index.needsUpdate = true;
    }
}
