import { createRequire } from 'node:module';

// The light mesh of a figure: the one seen at the usual height and in every crowd.
//
// It must be thinned shell by shell. Joining points merely because they lie close welds a coat
// to the meat and bones inside it (js/render/wild.mjs), and those are scaled to nothing while
// the animal lives: every face tied to them collapses and leaves a hole in the flank.

const { MeshoptSimplifier } = createRequire(process.env.SHARP_FROM || import.meta.url)('meshoptimizer');
await MeshoptSimplifier.ready;

export const LIGHT = 0.23;             // share of the faces that stay

// place: x, y, z in world units. facing: normals, -127..127. hue: colours, 0..255. skin: four
// bytes a point, the first two its bones. `inner(bone)` tells the bones that stay hidden until
// the knife is out; their faces are thinned apart from the rest.
export function lighten({ near, place, facing, hue, skin, inner = () => false, share = LIGHT }) {
    const count = place.length / 3, traits = new Float32Array(count * 6), points = Float32Array.from(place);
    for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) { traits[i * 6 + c] = facing[i * 3 + c] / 127; traits[i * 6 + 3 + c] = hue[i * 3 + c] / 255; }
    const outer = [], hidden = [];
    for (let t = 0; t < near.length; t += 3) (inner(skin[near[t] * 4]) ? hidden : outer).push(near[t], near[t + 1], near[t + 2]);
    const thin = faces => {
        const goal = Math.round(faces.length / 3 * share) * 3;
        if (!faces.length) return faces;
        return MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(faces), points, 3, traits, 6, [0.25, 0.25, 0.25, 0.4, 0.4, 0.4], null, goal, 0.08, ['Permissive', 'Prune'])[0];
    };
    return Uint32Array.from([...thin(outer), ...thin(hidden)]);
}
