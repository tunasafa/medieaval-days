import { DETAIL, LAYER } from './surfaces.mjs';

// Rotate the normals and the metalwork together. A zero sweep allows the
// armillary to turn continuously. The telescope scans a limited arc of sky.
export const instrumentVertex = /* glsl */`
    bool turning = make.w == ${DETAIL.turntable}.0;
    mat2 bearing;
    if (turning) {
        float angle = time * (rim.w / 1024.0);
        #ifdef USE_INSTANCING
            angle += dot(instanceMatrix[3].xz, vec2(0.013, 0.021));
        #endif
        if (rim.z > 0.0) angle = sin(angle) * (rim.z / 1024.0);
        float c = cos(angle), s = sin(angle);
        bearing = mat2(c, -s, s, c);
    }
`;

// The same displacement runs for the colour, contact shade and shadow passes.
// The pole and crossbar stay fixed. Embroidery moves with its piece of cloth.
export const motionVertex = /* glsl */`
    if (turning) {
        vec2 centre = (rim.xy - 32768.0) / 16.0;
        transformed.xz = centre + bearing * (position.xz - centre);
    } else if (make.w == ${DETAIL.pendant}.0) {
        float arm = rim.x / 16.0, phase = rim.y / 1024.0, drop = rim.w / 16.0;
        #ifdef USE_INSTANCING
            phase += dot(instanceMatrix[3].xz, vec2(0.021, 0.027));
        #endif
        float angle = 0.16 * sin(time * sqrt(168.0 / drop) + phase) + 0.05 * sin(time * 1.3 + phase);
        transformed.xz += normalize(wind) * (arm * sin(angle));
        transformed.y += arm * (1.0 - cos(angle));
    } else if (make.w == ${DETAIL.pennant}.0 || make.w == ${DETAIL.banner}.0 || make.w == ${DETAIL.hanging}.0) {
        vec2 cloth = rim.xy / 1024.0;
        bool flying = make.w == ${DETAIL.pennant}.0;
        float freeEnd = flying ? cloth.x : cloth.y * min(1.0, rim.w / (16.0 * 24.0));
        vec2 at = position.xz;
        #ifdef USE_INSTANCING
            at += instanceMatrix[3].xz;
        #endif
        float phase = time * 3.8 - dot(at, vec2(0.081, 0.039)) - freeEnd * 3.5;
        float gust = 0.78 + 0.22 * sin(phase * 0.37 + position.y * 0.012);
        float fold = sin(phase) + 0.35 * sin(phase * 1.83 + cloth.y * 1.6);
        vec2 side = vec2(-wind.y, wind.x);
        // A wall-hanging can billow out from the wall, never through it.
        vec2 drift = (3.4 + 2.3 * fold) * wind + 1.6 * fold * side;
        if (flying) drift = 5.2 * fold * side + 1.6 * wind;
        if (make.w == ${DETAIL.hanging}.0) drift = vec2(1.7 * fold, 3.2 + 2.1 * fold);
        transformed.xz += freeEnd * gust * drift;
        transformed.y += freeEnd * (flying ? 1.8 * cos(phase + 0.3) : 0.9 * gust * (fold + 1.0));
    }
`;

// Glazing replaces wall weathering. The floor of a pool is glazed tile, seen
// through overlapping wave fronts. Keep everything in the opaque model batch.
export const finishSurface = /* glsl */`
    int detail = int(vMake.w + 0.5);
    bool cloth = detail == ${DETAIL.pennant} || detail == ${DETAIL.banner} || detail == ${DETAIL.hanging};
    bool wheel = layer == ${LAYER.rose} || layer == ${LAYER.moon};
    bool pane = (layer == ${LAYER.glass} || wheel || detail == ${DETAIL.screen}) && vRim.z > 0.0;
    bool water = detail == ${DETAIL.pool} || detail == ${DETAIL.stream};
    if (water) {
        // Cross the wave fronts at an angle to the joints of the tiled bed.
        vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * (vTile * vec2(0.28, 0.49));
        q += 0.29 * sin(q.yx * 1.7 + clock * vec2(1.2, -0.85));
        float ripple = mistNoise(q + vec2(clock * 0.72, -clock * 1.4));
        float wave = mistNoise(q.yx * 0.58 - vec2(clock * 0.75, clock * 0.38));
        float caustic = 1.0 - smoothstep(0.01, 0.085, abs(ripple + wave - 0.96));
        surfaceRelief = vec4(0.5 + (vec2(ripple, wave) - 0.5) * 0.34, 0.23, 0.92);
        surfaceTone.rgb = mix(vec3(0.25), surfaceTone.rgb, 0.32) * (0.66 + wave * 0.66 + caustic * 0.42);
    }
`;

// Light behind glass comes from the room and sky. Rippled glass catches a
// travelling reflection from moving clouds. Each window has its own phase.
// The camera is orthographic, so its view vector in view space is always +Z.
export const finishLight = /* glsl */`
    float intact = 1.0 - smoothstep(0.3, 0.83, vTint.a);
    if (pane) {
        bool paper = detail == ${DETAIL.screen};
        vec2 p = vRim.xy / max(vRim.zw, vec2(0.01));
        float phase = vMake.y * 0.91 + dot(vPlace, vec3(0.021, 0.014, 0.037));
        float flame = 0.96 + 0.108 * sin(clock * 2.6 + phase) + 0.055 * sin(clock * 6.1 - phase * 1.3);
        float edge = min(min(p.x, 1.0 - p.x), min(p.y, 1.0 - p.y));
        float reveal = wheel ? 1.0 : 0.45 + 0.55 * smoothstep(0.0, 0.18, edge);
        float lamp = wheel ? 1.25 : 0.44 + 1.48 * max(0.0, 1.0 - length((p - vec2(0.48, 0.32)) * vec2(1.02, 1.32)));
        vec3 colour = diffuseColor.rgb * reveal;
        diffuseColor.rgb = colour * (paper ? 0.53 : 0.23);
        totalEmissiveRadiance += colour * glow * lamp * flame * intact;
        if (!paper) {
            vec3 ray = reflect(vec3(0.0, 0.0, -1.0), normal);
            vec3 worldRay = ray * mat3(viewMatrix);
            float cloud = mistNoise(vPlace.xy * 0.021 + worldRay.xz * 1.6 + clock * 0.13);
            float band = p.y + p.x * 0.36 + worldRay.x * 0.42 + worldRay.z * 0.23 + cloud * 0.37;
            band += 0.17 * sin(phase * 0.45 + clock * 0.82);
            float gleam = 1.0 - smoothstep(0.02, 0.155, abs(band - 1.2));
            float lead = smoothstep(0.025, 0.22, max(max(surfaceTone.r, surfaceTone.g), surfaceTone.b));
            vec3 sky = vec3(worldRay.x, abs(worldRay.y) + 0.5, worldRay.z);
            vec3 reflection = skyAt(mat3(viewMatrix) * normalize(sky), 0.18);
            totalEmissiveRadiance += reflection * (0.035 + 0.24 * p.y * p.y + 0.46 * gleam) * lead * reveal * intact * (wheel ? 0.38 : 1.0);
        }
    } else if (layer == ${LAYER.glass} && detail == ${DETAIL.turntable}) {
        // The unlit telescope lens sees the horizon sweep across its curved
        // surface. A small glint follows the actual sun as the barrel turns.
        vec3 ray = reflect(vec3(0.0, 0.0, -1.0), normal);
        float horizon = smoothstep(-0.15, 0.16, (ray * mat3(viewMatrix)).y);
        diffuseColor.rgb *= 0.13;
        totalEmissiveRadiance += skyAt(ray, 0.1) * mix(vec3(0.03), vec3(0.26, 0.58, 0.83), horizon) * intact;
        #if NUM_DIR_LIGHTS > 0
            float glint = smoothstep(0.98, 1.0, dot(ray, directionalLights[0].direction));
            totalEmissiveRadiance += directionalLights[0].color * glint * glint * intact;
        #endif
    } else if (water) {
        float shine = smoothstep(0.046, 0.14, dot(surfaceRelief.xy - 0.5, vec2(0.8, 0.58)));
        if (detail == ${DETAIL.stream}) {
            float jet = sin(vTile.y * 0.71 - clock * 23.0 + dot(vPlace.xz, vec2(0.12, 0.07)));
            totalEmissiveRadiance += vec3(0.62, 0.91, 1.0) * (0.28 + jet * 0.23 + shine * 0.55) * intact;
        } else {
            totalEmissiveRadiance += vec3(0.55, 0.84, 0.98) * (0.04 + shine * shine * 0.34) * intact;
        }
    } else {
        if (detail == ${DETAIL.lantern} || detail == ${DETAIL.pendant} || detail == ${DETAIL.hearth}) {
            float phase = dot(vPlace, vec3(0.26, 0.07, 0.18));
            glow *= intact * (0.76 + 0.14 * sin(phase + clock * 4.3) + 0.10 * sin(phase * 1.57 - clock * 7.4));
            if (detail == ${DETAIL.hearth}) glow *= 0.36 + mistNoise(vTile * 0.21 - vec2(0.0, clock * 1.8));
        }
        totalEmissiveRadiance += diffuseColor.rgb * glow * 2.6;
    }
`;
