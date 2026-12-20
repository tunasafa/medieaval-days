import * as THREE from '../../vendor/three/three.module.min.js';
import { shared, visionPars } from './shading.mjs';

// Waterfalls: a sheet of water from the lip of a cliff to the pool below, with a ring of
// foam where it lands. Each is one strip of a single mesh, and the water's fall is a
// picture sliding down it in the shader, so it costs about the same as one building.

export function fallsMesh(falls, { shallow, sun }) {
    const position = [], place = [], index = [];
    const vertex = (x, y, z, u, v, kind, length) => { position.push(x, y, z); place.push(u, v, kind, length); return position.length / 3 - 1; };
    for (const fall of falls) {
        const { x, y, dx, dy, width, top, foot } = fall, reach = Math.hypot(foot.x - x, foot.y - y), sx = -dy, sy = dx, half = Math.max(30, width * 0.55);
        const rows = 14, cols = 6, length = top + reach, first = position.length / 3;
        for (let j = 0; j <= rows; j++) {
            const t = j / rows, d = reach * (0.12 * t + 0.88 * t * t), ground = Terrain.elevation(x + dx * d, y + dy * d);
            // The sheet arcs out over the edge, then hangs; where rock juts out it pours over it.
            const h = Math.max(top * (1 - t ** 1.6) + 0.5, ground + 3 * (1 - t)), spread = half * (1 + t * 0.35);
            for (let i = 0; i <= cols; i++) { const u = i / cols * 2 - 1; vertex(x + dx * d + sx * u * spread, h, y + dy * d + sy * u * spread, u, t, 0, length); }
        }
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = first + j * (cols + 1) + i, b = a + 1, c = a + cols + 1, e = c + 1; index.push(a, c, b, b, c, e); }
        // Foam on the pool, a little beyond the foot.
        const cx = x + dx * reach, cz = y + dy * reach, r = half * 1.6, centre = vertex(cx, 0.9, cz, 0, 0, 1, length), ring = 18;
        for (let i = 0; i <= ring; i++) { const a = i / ring * Math.PI * 2; vertex(cx + Math.cos(a) * r * 1.2, 0.9, cz + Math.sin(a) * r * 0.9, Math.cos(a), Math.sin(a), 1, length); }
        for (let i = 0; i < ring; i++) index.push(centre, centre + 2 + i, centre + 1 + i);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('place', new THREE.Float32BufferAttribute(place, 4));
    geometry.setIndex(index);
    const uniforms = { shallow: { value: new THREE.Color(shallow) }, sunColour: { value: new THREE.Color(sun) },
        ...Object.fromEntries(['worldVision', 'worldSize', 'worldEdge', 'mist', 'time', 'cloudShade', 'noiseMap'].map(name => [name, shared[name]])) };
    const material = new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: `attribute vec4 place; varying vec4 vPlace4; varying vec3 vPlace;
            void main() { vPlace4 = place; vPlace = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying vec4 vPlace4; varying vec3 vPlace; uniform vec3 shallow, sunColour;
            ${visionPars}
            void main() {
                float u = vPlace4.x, v = vPlace4.y, span = vPlace4.w, alpha; vec3 colour;
                if (vPlace4.z < 0.5) {
                    // Streaks that run down faster as they fall, torn at the sides.
                    float speed = time * (0.9 + v * 1.6), across = u * 9.0;
                    float streak = mistNoise(vec2(across * 1.7, v * span / 18.0 - speed * 7.0)) * 0.6 + mistNoise(vec2(across * 4.3 + 3.0, v * span / 7.0 - speed * 13.0)) * 0.4;
                    float edge = 1.0 - smoothstep(0.55 + streak * 0.3, 1.0, abs(u));
                    colour = mix(shallow * 1.25, vec3(0.93, 0.96, 0.97), smoothstep(0.35, 0.75, streak) * 0.85 + v * 0.15);
                    colour *= 0.78 + 0.32 * sunColour.g;
                    alpha = edge * mix(0.62, 0.95, streak) * smoothstep(0.0, 0.04, v);
                } else {
                    float r = length(vPlace4.xy), churn = mistNoise(vPlace.xz / 9.0 + time * 0.6) * 0.6 + mistNoise(vPlace.xz / 4.0 - time * 0.9) * 0.4;
                    colour = vec3(0.9, 0.94, 0.95) * (0.85 + churn * 0.2);
                    alpha = smoothstep(1.0, 0.25, r + (churn - 0.5) * 0.5) * (0.55 + churn * 0.4);
                }
                gl_FragColor = vec4(applyVision(colour, vPlace), alpha * smoothstep(0.02, 0.4, texture2D(worldVision, vPlace.xz / worldSize).r) );
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }` });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    return mesh;
}
