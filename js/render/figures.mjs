import { Form } from './shapes.mjs';
import { Rig, TAU, BEASTS, RIDE, ramp, keys, personBones, personIdle, personWalk, personAttack, personWork, personFall, beastBones, beastGait, beastIdle, beastAttack, beastFall } from './rig.mjs';
import { person, weapon, shield, beast, METAL, GOLD } from './bodies.mjs';
import { wheel, boatHull, barrel, crate } from './props.mjs';

const { sin, cos, PI, abs, max, min } = Math;
const IRON = 0x6f757d, BLACK = 0x2a2a31, STEEL = 0xb6bcc4;

// ------------------------------------------------------------------ wardrobe
// One entry per people and role. `hold` and `attack` pick the clips.

const SKINS = { kingdom: 0xd2a582, emirate: 0xa87349, 'iron-host': 0xd0a074, 'night-court': 0xd9cfc9, 'warlike-clan': 0xc9936a };

const WARDROBE = {
    kingdom: {
        villager: { shirt: 0xc2a878, legs: 0x5a4a36, skirt: 7, hat: 'straw', hair: 0x6a4527, sleeves: 0xe0d2b0, shirtTeam: 0.45 },
        militia: { shirt: 0xffffff, shirtTeam: 0.9, sleeves: 0x9a8560, skirt: 9, skirtTeam: 0.9, hat: 'kettle', arms: ['spear', 'heater'], hold: 'spear', attack: 'thrust' },
        warrior: { armour: 'mail', tabard: true, skirt: 10, skirtColour: 0x8d939b, skirtTeam: 0, hat: 'nasal', arms: ['sword', 'heater'], hold: 'shield', attack: 'swing' },
        axeman: { armour: 'plate', tabard: true, hat: 'great', hatColour: STEEL, pauldron: STEEL, arms: ['halberd'], hold: 'two', attack: 'slam', wide: 1.06 },
        archer: { shirt: 0x5f7a3c, shirtTeam: 0.55, skirt: 8, hat: 'hood', hatColour: 0x4f6a34, hatTeam: 0.4, quiver: true, arms: ['bow'], hold: 'bow', attack: 'shoot' },
        crossbowman: { armour: 'leather', armourColour: 0x8a6340, shirtTeam: 0.35, sleeves: 0xb09468, skirt: 7, skirtColour: 0xffffff, skirtTeam: 0.8, hat: 'kettle', quiver: true, arms: ['crossbow'], hold: 'crossbow', attack: 'crank' },
        elite: { armour: 'mail', tabard: true, cape: true, capeLength: 25, skirt: 12, skirtColour: 0xffffff, skirtTeam: 0.9, hat: 'hood', hatColour: 0x30485a, hatTeam: 0.5, quiver: true, arms: ['longbow'], hold: 'bow', attack: 'shoot', wide: 1.05 },
        rider: { armour: 'plate', tabard: true, cape: true, capeLength: 22, hat: 'great', hatColour: STEEL, plume: true, pauldron: STEEL, arms: ['lance', 'heater'], hold: 'spear', attack: 'thrust', wide: 1.05 },
        crew: { shirt: 0x9a8058, skirt: 6, hat: 'cap', hatColour: 0xffffff, hatTeam: 0.8 }
    },
    emirate: {
        villager: { shirt: 0xeadfc4, shirtTeam: 0.2, legs: 0xd8c8a0, skirt: 14, hat: 'turban', hatColour: 0xffffff, hatTeam: 0.7, hair: 0x1f1713, beard: 0.4, boots: 0x7a5232, sash: true },
        militia: { shirt: 0xe4d3ac, legs: 0xc9ad7c, skirt: 9, skirtTeam: 0.8, skirtColour: 0xffffff, hat: 'veil', hatColour: 0xf2e8d0, arms: ['longspear', 'buckler'], hold: 'spear', attack: 'thrust', sash: true },
        warrior: { armour: 'leather', armourColour: 0xb58a4e, shirtTeam: 0.2, sleeves: 0xf0e4c8, legs: 0xffffff, skirt: 8, skirtColour: 0xffffff, skirtTeam: 0.9, hat: 'spike', hatColour: 0xc7b27a, arms: ['scimitar', 'buckler'], hold: 'shield', attack: 'swing', beard: 0.5, hair: 0x1f1713 },
        axeman: { armour: 'mail', armourColour: 0xcbb06c, hat: 'spike', hatColour: 0xd9b85a, cape: true, capeLength: 22, legs: 0xf0e4c8, skirt: 10, skirtColour: 0xffffff, skirtTeam: 1, arms: ['mace', 'mace'], hold: 'pair', attack: 'pair', wide: 1.05, beard: 0.7, hair: 0x1f1713 },
        archer: { shirt: 0xf0e4c8, legs: 0xe0cfa4, skirt: 12, sash: true, hat: 'turban', hatColour: 0xffffff, hatTeam: 0.9, quiver: true, arms: ['recurve'], hold: 'bow', attack: 'shoot', hair: 0x1f1713, beard: 0.3 },
        crossbowman: { armour: 'lamellar', armourColour: 0xc8a860, sleeves: 0xf0e4c8, skirt: 9, skirtColour: 0xffffff, skirtTeam: 0.8, hat: 'turban', hatColour: 0xf2e8d0, plume: true, quiver: true, arms: ['crossbow'], hold: 'crossbow', attack: 'crank', beard: 0.5, hair: 0x1f1713 },
        elite: { shirt: 0xffffff, shirtTeam: 1, sleeves: 0xf0e4c8, legs: 0xf0e4c8, hat: 'veil', hatColour: 0x2f3a44, cape: 0xf0e4c8, capeLength: 20, quiver: true, arms: ['javelin', 'buckler'], hold: 'spear', attack: 'throw', run: 0.8, wide: 0.95 },
        rider: { armour: 'mail', armourColour: 0xcbb06c, hat: 'turban', hatColour: 0xf2e8d0, plume: true, cape: true, capeLength: 21, legs: 0xf0e4c8, arms: ['longspear', 'buckler'], hold: 'spear', attack: 'thrust', beard: 0.5, hair: 0x1f1713 },
        crew: { shirt: 0xf0e4c8, skirt: 10, sash: true, hat: 'turban', hatColour: 0xffffff, hatTeam: 0.8, hair: 0x1f1713 }
    },
    'iron-host': {
        villager: { shirt: 0x7c8a86, shirtTeam: 0.35, legs: 0x4c4f52, skirt: 5, hat: 'cone', hatColour: 0xd2b168, hair: 0x1b1715, boots: 0x2b2522 },
        militia: { armour: 'leather', armourColour: 0x8d2f25, shirtTeam: 0.5, sleeves: 0x3c4448, legs: 0x3c4448, hat: 'cone', hatColour: 0x5c6268, hatTeam: 0.2, arms: ['spear', 'tower'], hold: 'spear', attack: 'thrust', hair: 0x1b1715 },
        warrior: { armour: 'lamellar', armourColour: 0x63686e, sleeves: 0x8d2f25, skirt: 11, skirtColour: 0x8d2f25, skirtTeam: 0.6, hat: 'lamellar', hatColour: 0x5c6268, pauldron: 0x8d2f25, pauldronSurface: 'scale', pauldronTeam: 0.5, arms: ['dao', 'tower'], hold: 'shield', attack: 'swing', hair: 0x1b1715 },
        axeman: { armour: 'lamellar', armourColour: 0x474b51, skirt: 12, skirtColour: 0x474b51, skirtTeam: 0.3, hat: 'horned', hatColour: 0x3d4046, pauldron: 0xffffff, pauldronSurface: 'scale', pauldronTeam: 0.8, arms: ['glaive'], hold: 'two', attack: 'slam', wide: 1.1 },
        archer: { shirt: 0x4f5c66, shirtTeam: 0.55, skirt: 11, skirtColour: 0x3c4448, skirtTeam: 0.2, hat: 'topknot', hair: 0x1b1715, quiver: true, pauldron: 0x8d2f25, pauldronSurface: 'scale', arms: ['hornbow'], hold: 'bow', attack: 'shoot' },
        crossbowman: { armour: 'lamellar', armourColour: 0x6b6258, sleeves: 0x3c4448, skirt: 9, skirtColour: 0xffffff, skirtTeam: 0.7, hat: 'lamellar', hatColour: 0x5c6268, arms: ['repeater'], hold: 'crossbow', attack: 'crank' },
        elite: { armour: 'lamellar', armourColour: 0x8d949c, skirt: 13, skirtColour: 0xffffff, skirtTeam: 0.8, hat: 'horned', hatColour: 0x8d949c, cape: 0x8d2f25, capeLength: 24, pauldron: 0xd9a440, pauldronSurface: 'scale', arms: ['mace', 'tower'], hold: 'shield', attack: 'swing', wide: 1.18 },
        rider: { armour: 'lamellar', armourColour: 0x63686e, hat: 'horned', hatColour: 0x3d4046, skirt: 8, skirtColour: 0x8d2f25, skirtTeam: 0.5, pauldron: 0xffffff, pauldronSurface: 'scale', pauldronTeam: 0.8, arms: ['glaive'], hold: 'two', attack: 'swing', wide: 1.08 },
        crew: { shirt: 0x4f5c66, skirt: 7, hat: 'cone', hatColour: 0xd2b168, hair: 0x1b1715, shirtTeam: 0.4 }
    },
    'night-court': {
        villager: { shirt: 0x4d4858, shirtTeam: 0.35, legs: 0x2f2d38, skirt: 12, hat: 'hood', hatColour: 0x3c3848, hair: 0x2a242c, boots: 0x1f1d24 },
        militia: { shirt: 0x3a3744, shirtTeam: 0.5, legs: 0x2a2832, skirt: 9, hat: 'mask', arms: ['rapier', 'bat'], hold: 'shield', attack: 'swing' },
        warrior: { armour: 'plate', armourColour: 0x4d4f5f, hat: 'great', hatColour: 0x4d4f5f, cape: true, arms: ['sword', 'bat'], hold: 'shield', attack: 'swing', pauldron: 0x6a6c7e },
        axeman: { armour: 'plate', armourColour: 0x3a3b48, hat: 'crown', hatColour: 0x3a3b48, cape: 0x2a2436, capeTeam: 0.4, capeLength: 30, skirt: 12, skirtColour: 0x2a2436, skirtTeam: 0.4, arms: ['scythe'], hold: 'two', attack: 'slam', wide: 1.05 },
        archer: { shirt: 0x3d3a48, shirtTeam: 0.3, legs: 0x2a2832, skirt: 13, hat: 'hood', hatColour: 0x2e2b38, hatTeam: 0.45, quiver: true, cape: 0x2e2b38, capeLength: 18, arms: ['bow'], hold: 'bow', attack: 'shoot' },
        crossbowman: { shirt: 0x28262f, skirt: 15, skirtColour: 0x28262f, robe: true, hat: 'beak', sash: true, arms: ['crossbow'], hold: 'crossbow', attack: 'crank', cape: 0x28262f, capeLength: 22 },
        elite: { shirt: 0x2c2636, shirtTeam: 0.4, legs: 0x1f1c26, hat: 'mask', cape: true, capeLength: 27, arms: ['dagger', 'dagger'], hold: 'pair', attack: 'pair', run: 0.7, wide: 0.94 },
        rider: { armour: 'plate', armourColour: 0x3a3b48, hat: 'crown', hatColour: 0x3a3b48, cape: true, capeLength: 24, arms: ['scythe'], hold: 'two', attack: 'swing' },
        crew: { shirt: 0x3a3744, skirt: 14, robe: true, hat: 'mask', sash: true }
    },
    'warlike-clan': {
        villager: { shirt: 0x8a6a44, shirtTeam: 0.25, legs: 0x5a4632, skirt: 6, collar: 0x9a8060, hair: 0xa85f2c, beard: 0.8, bare: true, sleeves: 0x8a6a44 },
        militia: { shirt: 0x7a5a3a, armour: 'fur', armourColour: 0x8a6a48, sleeves: 0xc9936a, bare: true, legs: 0x4c3a2a, skirt: 7, skirtColour: 0xffffff, skirtTeam: 0.85, hair: 0xa85f2c, beard: 1, arms: ['club', 'hide'], hold: 'shield', attack: 'swing' },
        warrior: { armour: 'leather', armourColour: 0x6f4d30, shirtTeam: 0.2, sleeves: 0xc9936a, bare: true, skirt: 9, skirtColour: 0xffffff, skirtTeam: 0.85, hat: 'horns', hatColour: 0x8d9196, collar: 0x7a6248, hair: 0xb8692e, beard: 1, arms: ['axe', 'round'], hold: 'shield', attack: 'swing', wide: 1.08 },
        axeman: { shirt: 0xc9936a, bare: true, sleeves: 0xc9936a, legs: 0x4c3a2a, skirt: 8, skirtColour: 0x6f4d30, hat: 'wolfhat', hatColour: 0x5f5a54, cape: 0x5f5a54, capeSurface: 'fur', capeLength: 22, sash: true, hair: 0x2d211a, beard: 1.1, arms: ['greataxe'], hold: 'two', attack: 'slam', wide: 1.16 },
        archer: { shirt: 0x6f7a48, shirtTeam: 0.4, skirt: 9, collar: 0x9a8060, hair: 0xd09a4c, beard: 0.6, quiver: true, bare: true, arms: ['bow'], hold: 'bow', attack: 'shoot' },
        crossbowman: { armour: 'fur', armourColour: 0x6f5638, sleeves: 0x5c4a34, skirt: 7, skirtColour: 0xffffff, skirtTeam: 0.8, hat: 'horns', hatColour: 0x8d9196, hair: 0xb8692e, beard: 0.8, arms: ['crossbow'], hold: 'crossbow', attack: 'crank', wide: 1.05 },
        elite: { armour: 'leather', armourColour: 0x57402c, hat: 'antlers', cape: 0x6a4c30, capeSurface: 'fur', capeLength: 26, sleeves: 0xc9936a, bare: true, sash: true, skirt: 9, skirtColour: 0xffffff, skirtTeam: 0.9, hair: 0x2d211a, beard: 1.1, arms: ['axe', 'axe'], hold: 'pair', attack: 'pair', wide: 1.14 },
        rider: { armour: 'fur', armourColour: 0x6f5638, sleeves: 0xc9936a, bare: true, hat: 'horns', hatColour: 0x8d9196, cape: true, capeLength: 20, hair: 0xb8692e, beard: 1.1, arms: ['warhammer'], hold: 'two', attack: 'slam', wide: 1.14 },
        crew: { shirt: 0x8a6a44, bare: true, sleeves: 0xc9936a, skirt: 6, collar: 0x7a6248, hair: 0xa85f2c, beard: 1 }
    }
};
const SHIELDS = new Set(['heater', 'kite', 'tower', 'bat', 'round', 'buckler', 'hide']);
const ROLE_FALLBACK = { ballista: 'crew', catapult: 'crew' };

function dress(f, b, people, role, only = null) {
    const o = { skin: SKINS[people], ...WARDROBE[people][role] };
    person(f, b, o);
    for (const [i, kind] of (only || o.arms || []).entries()) SHIELDS.has(kind) ? shield(f, b, kind, o) : weapon(f, b, kind, { side: i && o.hold === 'pair' ? 'L' : kind.includes('bow') && !kind.startsWith('cross') ? 'L' : 'R', wide: o.wide });
    return o;
}

const prefixed = (pose, k) => k ? Object.fromEntries(Object.entries(pose).map(([name, v]) => [k + name, v])) : pose;
const namesWith = (rig, k) => Object.fromEntries(Object.entries(rig.index).filter(([name]) => name.startsWith(k)).map(([name, i]) => [name.slice(k.length), i]));
const seated = (pose, k = '') => { const { hips, ...rest } = pose; return prefixed({ ...rest, ...RIDE, hips: [0, (hips?.[1] || 0) * 0.3, 0] }, k); };

// ------------------------------------------------------------------- on foot

const TOOLS = { chop: 'toolAxe', mine: 'toolPick', hammer: 'toolHammer', reap: 'toolSickle', carry: 'toolSack' };

function foot(people, type) {
    const rig = new Rig(), f = new Form(type.length * 13 + people.length), o = WARDROBE[people][type] || WARDROBE[people].militia, hold = o.hold || 'arms', run = o.run ?? 0.3;
    personBones(rig);
    const b = rig.index, worker = type === 'villager';
    if (worker) {
        for (const name of ['toolAxe', 'toolPick', 'toolHammer', 'toolSickle']) rig.bone(name, 'gripR', -7.6, 18.4, 0);
        rig.bone('toolSack', 'chest', 0, 30, -6);
    }
    dress(f, b, people, worker ? 'villager' : type);
    if (worker) {
        // Each people swings its own tools.
        const metal = { kingdom: STEEL, emirate: 0xc9a455, 'iron-host': IRON, 'night-court': 0x565868, 'warlike-clan': 0x8d9196 }[people];
        for (const [name, kind] of [['toolAxe', people === 'warlike-clan' ? 'greataxe' : 'woodaxe'], ['toolPick', people === 'iron-host' ? 'warhammer' : 'pick'], ['toolHammer', 'hammer'], ['toolSickle', people === 'night-court' ? 'dagger' : 'sickle']]) weapon(f, { gripR: b[name] }, kind, { colour: metal });
        f.bone(b.toolSack);
        if (people === 'iron-host') f.use(0x7d5834, 'planks').beam([-17, 35, -4], [17, 35, -4], 1, 1, 6).use(0xb9965a, 'thatch').cyl(-15, 20, -4, 5, 8, { r2: 5.6, seg: 8 }).cyl(15, 20, -4, 5, 8, { r2: 5.6, seg: 8 }).use(0x4a3626, 'cloth').beam([-15, 28, -4], [-15, 35, -4], 0.4, 0.4, 3).beam([15, 28, -4], [15, 35, -4], 0.4, 0.4, 3);       // shoulder pole
        else if (people === 'emirate') f.use(0xb9763c, 'thatch').cyl(0, 45.4, 0, 6, 7, { r2: 7.6, seg: 10 }).use(0xd9b659, 'plain').ball(0, 52, 0, 6, { sy: 0.45, seg: 9 });                                                                                             // basket on the head
        else if (people === 'warlike-clan') f.use(0x7d5a38, 'logs').beam([-15, 37.5, -2], [13, 37.5, -4], 3.6, 3.6, 8).beam([-13, 41, -6], [12, 41, -7], 2.8, 2.8, 7);
        else f.use(people === 'night-court' ? 0x4c4454 : 0xb59a68, 'cloth').ball(0, 31, -8, 6.6, { sy: 1.15, sz: 0.85, seg: 9 });
    }
    const shown = (pose, tool = null) => worker ? { ...pose, ...Object.fromEntries(Object.values(TOOLS).map(name => [name, [0, 0, 0, 0, 0, 0, name === tool ? 1 : 0]])) } : pose;
    const clips = {
        idle: { seconds: 3.2, pose: t => shown(personIdle(hold, t)) },
        walk: { seconds: 0.9, pose: t => shown(personWalk(hold, t, { run })) },
        attack: { seconds: 1.1, pose: t => shown(personAttack(o.attack || 'swing', hold, t), 'toolHammer') },
        die: { seconds: 1, loop: false, pose: t => shown(personFall(t)) }
    };
    if (worker) {
        for (const kind of ['chop', 'mine', 'hammer', 'reap']) clips[kind] = { seconds: { chop: 1, mine: 1.15, hammer: 0.75, reap: 1.5 }[kind], pose: t => shown(personWork(kind, t), TOOLS[kind]) };
        const up = people === 'emirate' ? { armR: [-2.7, 0, 0.1], handR: [-0.5] } : people === 'warlike-clan' ? { armR: [-2.1, 0, 0.3], handR: [-1.5], armL: [-2.1, 0, 0.3], handL: [-1.5] } : {};
        clips.carry = { seconds: 0.95, pose: t => { const p = personWalk('arms', t, { run: 0.1, lean: people === 'emirate' ? 0.02 : 0.24 }); return shown({ ...p, ...up }, 'toolSack'); } };
    }
    return { f, rig, clips, height: 47 * (o.wide > 1.1 ? 1.04 : 1), radius: 15, stride: 34 + run * 22, scale: o.wide > 1.12 ? 1.1 : 1 };
}

// ------------------------------------------------------------------- mounted

const MOUNTS = {
    kingdom: { kind: 'horse', seat: 25, z: -2, look: { cloth: 11, plates: STEEL, saddle: 0x6d3c22, reins: true } },
    emirate: { kind: 'camel', seat: 34, z: -2, look: { cloth: 5, saddle: 0xb5432e, reins: true, bells: true } },
    'iron-host': { kind: 'boar', seat: 14, z: -3, look: { plates: 0x63686e, saddle: 0x8d2f25, reins: true }, s: 1.16 },
    'night-court': { kind: 'wolf', seat: 14, z: -2, look: { saddle: 0x2a2436, plates: 0x3a3b48, reins: true }, s: 1.16 },
    'warlike-clan': { kind: 'bear', seat: 23, z: -3, look: { saddle: 0x7a5a3a, reins: true, bells: true }, s: 1.12 }
};

function mounted(people) {
    const { kind, seat, z, look, s = 1 } = MOUNTS[people], rig = new Rig(), f = new Form(kind.length * 17), o = WARDROBE[people].rider;
    beastBones(rig, kind); const mountBones = { ...rig.index };
    personBones(rig, 'body', 0, seat, z, 'r.');
    beast(f, mountBones, kind, look);
    f.at(0, seat, z, () => dress(f, namesWith(rig, 'r.'), people, 'rider'));
    const couch = people === 'kingdom' || people === 'emirate' ? { gripR: [1.15] } : {};
    return { f, rig, scale: s, height: seat + 48, radius: BEASTS[kind].l + 8, stride: BEASTS[kind].stride, tilt: 0.8, dust: kind === 'wolf' ? 0.4 : 1, clips: {
        idle: { seconds: 3.4, pose: t => ({ ...beastIdle(kind, t), ...seated(personIdle(o.hold, t), 'r.') }) },
        walk: { seconds: 0.8, pose: t => ({ ...beastGait(kind, t, kind === 'bear' ? 0.55 : 0.85), ...seated({ ...personIdle(o.hold, t), chest: [0.16 + sin(t * TAU) * 0.07, 0, 0], cape: [0.95 + sin(t * TAU * 2) * 0.16], ...couch }, 'r.') }) },
        attack: { seconds: 1.1, pose: t => ({ ...beastAttack(kind, t), ...seated(personAttack(o.attack, o.hold, t), 'r.') }) },
        die: { seconds: 1.15, loop: false, pose: t => ({ ...beastFall(kind, t), ...seated({ ...personIdle(o.hold, 0), chest: [0.5 * t, 0, -0.3 * t], armR: [-1 * t, 0, 1.2 * t], armL: [-0.7 * t, 0, 1.1 * t] }, 'r.') }) } } };
}

function elephant() {
    const rig = new Rig(), f = new Form(71); beastBones(rig, 'elephant'); const b = { ...rig.index };
    personBones(rig, 'neck', 0, 46, 22, 'm.'); personBones(rig, 'body', 0, 60, -9, 'a.'); personBones(rig, 'body', 0, 60, -2, 'c.');
    beast(f, b, 'elephant', { cloth: 24, plates: 0xcaa45a, tusks: true, bells: true });
    // Howdah: a little domed fort on its back
    f.bone(b.body).use(0xb5432e, 'cloth').box(0, 70, -5, 31, 4, 37).use(0x7a4a28, 'planks').box(0, 73, -5, 29, 3, 35);
    for (const [x, z, w, d] of [[0, 12, 29, 2], [0, -22, 29, 2], [14, -5, 2, 34], [-14, -5, 2, 34]]) f.use(0xffffff, 'planks', { team: 0.75 }).box(x, 75, z, w, 11, d).use(GOLD, 'metal').box(x, 86, z, w + 1, 1.6, d + 1);
    for (const x of [-13.4, 13.4]) for (const z of [-21, 11]) f.use(GOLD, 'metal').cyl(x, 74, z, 1.1, 37, { seg: 6 }); f.use(0xffffff, 'cloth', { team: 1 }).lathe(0, 111, -5, [[22, 0], [16, 5], [9, 11], [2, 15], [0, 16]], { seg: 12 }).use(GOLD, 'metal').cone(0, 126, -5, 1.6, 9, { seg: 6 });
    f.at(0, 46, 22, () => dress(f, namesWith(rig, 'm.'), 'emirate', 'crew')); f.at(0, 60, -9, () => dress(f, namesWith(rig, 'a.'), 'emirate', 'archer')); f.at(0, 60, -2, () => dress(f, namesWith(rig, 'c.'), 'emirate', 'militia', ['longspear']));
    const crew = t => ({ ...seated(personIdle('arms', t), 'm.'), ...prefixed(personIdle('bow', t), 'a.'), ...prefixed(personIdle('spear', t), 'c.') });
    return { f, rig, height: 128, radius: 40, stride: 88, tilt: 0.8, dust: 1.4, stomp: true, scale: 1.08, clips: {
        idle: { seconds: 4, pose: t => ({ ...beastIdle('elephant', t), ...crew(t) }) }, walk: { seconds: 1.5, pose: t => ({ ...beastGait('elephant', t, 0.14), ...crew(t) }) },
        attack: { seconds: 1.5, pose: t => ({ ...beastAttack('elephant', t), ...seated(personIdle('arms', t), 'm.'), ...prefixed(personAttack('shoot', 'bow', t), 'a.'), ...prefixed(personAttack('thrust', 'spear', t), 'c.') }) },
        die: { seconds: 1.8, loop: false, pose: t => ({ ...beastFall('elephant', t), ...crew(0) }) } } };
}

// ------------------------------------------------------------------- engines

// Shared chassis: four wheels on two axle bones.
function chassis(rig, f, { r = 12, w = 24, front = 30, back = -30, colour = 0x6b4a2e, spokes = 6, width = 4 } = {}) {
    rig.bone('base', null, 0, 0, 0);
    for (const [name, z] of [['axleF', front], ['axleB', back]]) { f.bone(rig.bone(name, 'base', 0, r, z)); for (const s of [-1, 1]) f.at(s * w, 0, z, () => wheel(f, 0, r, 0, r, colour, width, spokes), { ry: PI / 2 }); f.use(0x4a3626, 'planks').beam([-w, r, z], [w, r, z], 1.8, 1.8, 6); }
    f.bone(rig.index.base);
}
const rolling = t => ({ axleF: [t * TAU], axleB: [t * TAU], base: [0, 0, sin(t * TAU * 2) * 0.008, 0, abs(sin(t * TAU)) * 0.7, 0] });
const wreck = t => ({ base: [0.05 * ramp(0, 0.6, t), 0, 0.24 * ramp(0, 0.7, t), 0, -9 * ramp(0, 0.8, t), 0], axleF: [0, 0, 0, 0, -4 * t, 6 * t], axleB: [0, 0, 0.2 * t, 0, -4 * t, 0] });

function addCrew(rig, f, people, spots, role = 'crew') { spots.forEach(([x, y, z, ry = 0], i) => { const k = `c${i}.`; rig.bone(k + 'at', 'base', x, y, z); personBones(rig, k + 'at', x, y, z, k); f.at(x, y, z, () => dress(f, namesWith(rig, k), people, role)); rig.turn = { ...rig.turn, [k + 'at']: [0, ry, 0] }; }); return spots.length; }
const crewPose = (rig, n, pose) => Object.assign({ ...rig.turn }, ...Array.from({ length: n }, (_, i) => prefixed(pose(i), `c${i}.`)));

function engineClips(rig, crew, attackPose, { seconds = 2.5, idle = {}, work = 'hammer', march = 'arms' } = {}) {
    return { idle: { seconds: 3, pose: t => ({ ...idle, ...crewPose(rig, crew, i => personIdle('arms', (t + i * 0.37) % 1)) }) }, walk: { seconds: 1.5, pose: t => ({ ...idle, ...rolling(t), ...crewPose(rig, crew, i => personWalk(march, (t * 2 + i * 0.4) % 1, { run: 0.05, lean: 0.3 })) }) },
        attack: { seconds, pose: t => ({ ...idle, ...attackPose(t), ...crewPose(rig, crew, i => personWork(work, (t * 3 + i * 0.5) % 1)) }) },
        die: { seconds: 1.2, loop: false, pose: t => ({ ...idle, ...wreck(t), ...crewPose(rig, crew, () => personFall(t)) }) } };
}
// Throwing arm: free swing, rebound, then the crew winds it down.
const throwArm = (t, low, high) => t < 0.05 ? high * 0.86 + (high - high * 0.86) * ramp(0, 0.05, t) : t < 0.2 ? high + sin((t - 0.05) * 50) * 0.16 * (1 - (t - 0.05) / 0.15) : t < 0.9 ? high + (low - high) * ramp(0.26, 0.9, t) : t < 0.975 ? low : low + (high * 0.86 - low) * ((t - 0.975) / 0.025) ** 2;

function trebuchet() {
    const rig = new Rig(), f = new Form(81), T = 0x7a5836, D = 0x57402b; chassis(rig, f, { r: 11, w: 25, front: 34, back: -36 });
    rig.bone('arm', 'base', 0, 78, 6); rig.bone('weight', 'arm', 0, 78, 26); rig.bone('sling', 'arm', 0, 78, -72);
    f.bone(rig.index.base); for (const s of [-1, 1]) { f.use(T, 'planks').box(s * 18, 12, 0, 7, 7, 92).bar([s * 18, 18, 38], [s * 12, 80, 6], 6).bar([s * 18, 18, -28], [s * 12, 80, 6], 6).bar([s * 15, 46, 22], [s * 15, 46, -9], 4).bar([s * 31, 14, 6], [s * 14, 58, 6], 4.4); f.use(IRON, 'metal').box(s * 12, 74, 6, 9, 9, 9); }
    for (const z of [-42, -14, 14, 42]) f.use(T, 'planks').box(0, 12, z, 42, 6, 7); f.use(D, 'logs').at(-14, 23, -30, () => f.cyl(0, 0, 0, 5, 28, { seg: 8 }), { rz: -PI / 2 }); f.use(0xffffff, 'cloth', { team: 1 }).quad([-9, 52, 24], [9, 52, 24], [7, 74, 12], [-7, 74, 12], true); f.use(0x9b978c, 'rock'); for (let i = 0; i < 4; i++) f.ball(-6 + i % 2 * 12, 22 + (i > 1 ? 9 : 0), 28, 6, { seg: 7, flat: true, lump: 0.1 });
    f.bone(rig.index.arm).use(T, 'planks').bar([0, 78, 28], [0, 78, -26], 8, 8).bar([0, 78, -26], [0, 78, -74], 5.4, 5.4).use(IRON, 'metal').beam([-14, 78, 6], [14, 78, 6], 2.8, 2.8, 8); for (const z of [-40, -22, -4]) f.use(0xb99a66, 'cloth').box(0, 73.4, z, 9, 9, 3.4);
    f.bone(rig.index.weight).use(D, 'planks').box(0, 42, 26, 27, 28, 25, { bottom: true }).use(IRON, 'metal').box(0, 46, 26, 28, 3, 26).box(0, 64, 26, 28, 3, 26).beam([-9, 70, 26], [0, 79, 26], 1.6, 1.6, 5).beam([9, 70, 26], [0, 79, 26], 1.6, 1.6, 5).use(0x8d8778, 'rock').ball(-4, 71, 26, 8, { seg: 7, flat: true }).ball(7, 70, 24, 7, { seg: 7, flat: true });
    f.bone(rig.index.sling).use(0xb99a66, 'cloth').beam([0, 78, -73], [0, 56, -64], 0.7, 0.7, 4).use(0x8d8778, 'rock').ball(0, 53, -62, 6.4, { seg: 7, flat: true, lump: 0.1 });
    const n = addCrew(rig, f, 'kingdom', [[-32, 0, -34, 1.2], [32, 0, -28, -1.2]]), pose = a => ({ arm: [a], weight: [-a], sling: [a > 0.2 ? 1.2 - a * 0.4 : 0, 0, 0, 0, 0, 0, a > 0.4 ? 0.01 : 1] });
    return { f, rig, height: 112, radius: 40, stride: 70, tilt: 1, clips: engineClips(rig, n, t => pose(throwArm(t, -0.62, 1.62)), { seconds: 3, idle: pose(1.5) }) };
}

function hammerhead() {
    const rig = new Rig(), f = new Form(83), T = 0x2f2722, R = 0x4a372a; chassis(rig, f, { r: 13, w: 24, front: 27, back: -27, colour: 0x3c2d23, width: 6, spokes: 4 }); rig.bone('arm', 'base', 0, 27, -6); rig.bone('load', 'arm', 0, 27, -58);
    f.bone(rig.index.base); for (const s of [-1, 1]) { f.use(T, 'logs').beam([s * 16, 23, -46], [s * 16, 23, 46], 5.6, 5.6, 8).beam([s * 16, 24, 8], [s * 14, 70, 4], 5, 4, 8).beam([s * 16, 26, 40], [s * 14, 64, 6], 4, 3.4, 7); f.use(0xe8dec4, 'plain'); for (let i = 0; i < 3; i++) f.beam([s * 17, 27, 18 - i * 18], [s * 31, 35, 22 - i * 18], 2.2, 0.2, 5); }
    f.use(T, 'logs').beam([-19, 68, 5], [19, 68, 5], 5.4, 5.4, 8).use(0x8f6238, 'fur').box(0, 62, 0.4, 25, 12, 5); f.use(0xb99a66, 'cloth').at(-18, 27, -6, () => f.cyl(0, 0, 0, 6.6, 36, { seg: 9 }), { rz: -PI / 2 }); for (const z of [-38, 40]) f.use(T, 'logs').beam([-17, 23, z], [17, 23, z], 4.4, 4.4, 7);
    for (const s of [-1, 1]) f.at(s * 15, 72, 8, () => f.use(R, 'planks').curve([[0, 0, 0], [0, 9, 6], [0, 13, 14]], 3.6, 2.4, 6).beam([0, 13, 12], [0, 9, 24], 3.4, 1.4, 6).use(0xe8502c, 'plain', { glow: 0.7 }).ball(2, 14, 14, 1, { seg: 5 }).ball(-2, 14, 14, 1, { seg: 5 })); f.use(0xffffff, 'cloth', { team: 1 }).quad([-10, 32, 45], [10, 32, 45], [9, 60, 12], [-9, 60, 12], true);
    f.bone(rig.index.arm).use(R, 'logs').beam([0, 27, -2], [0, 27, -56], 4.4, 3.6, 8).use(IRON, 'metal').at(0, 25, -60, () => f.lathe(0, 0, 0, [[2, 0], [10, 3], [11.5, 9], [10, 9], [8.6, 4], [0, 2]], { seg: 10 })); f.bone(rig.index.load).use(0x7d786e, 'rock'); for (let i = 0; i < 5; i++) f.ball(cos(i * 1.3) * 4.4, 33 + i % 2 * 5, -60 + sin(i * 1.3) * 4.4, 5, { seg: 6, flat: true, lump: 0.14 });
    const n = addCrew(rig, f, 'warlike-clan', [[-34, 0, -22, 1.3], [34, 0, -14, -1.3]]), pose = a => ({ arm: [a], load: [0, 0, 0, 0, 0, 0, a > 0.5 ? 0.01 : 1] });
    return { f, rig, height: 92, radius: 36, stride: 80, tilt: 1, clips: engineClips(rig, n, t => pose(throwArm(t, 0.02, 1.42)), { seconds: 2.5, idle: pose(0.02) }) };
}

function midnightBell() {
    const rig = new Rig(), f = new Form(85), T = 0x2c2832, S = 0x565566; chassis(rig, f, { r: 14, w: 23, front: 28, back: -28, colour: 0x2a2630, spokes: 8, width: 3.4 }); rig.bone('bell', 'base', 0, 92, 8); rig.bone('arm', 'base', 0, 34, -10); rig.bone('load', 'arm', 0, 34, -62);
    f.bone(rig.index.base).use(T, 'planks').box(0, 14, 0, 38, 8, 88).use(S, 'ashlar').box(0, 22, 14, 32, 10, 34);
    for (const x of [-14, 14]) for (const z of [-4, 22]) { f.use(T, 'planks').bar([x, 30, z], [x * 0.8, 100, 8 + (z - 8) * 0.7], 4.6).use(S, 'metal').cone(x * 0.8, 108, 8 + (z - 8) * 0.7, 2.6, 15, { seg: 4, smooth: false }); f.curve([[x, 62, z], [x * 0.5, 75, 8 + (z - 8)], [0, 79, 8 + (z - 8)]], 1.9, 1.5, 5); }
    f.use(T, 'planks').box(0, 99, 8, 30, 6, 28).use(0x353746, 'slate', { team: 0.5 }).lathe(0, 105, 8, [[19, 0], [12, 12], [5, 30], [0, 48]], { seg: 4, sharp: true }).use(0xc79bff, 'plain', { glow: 1 }).ball(0, 155, 8, 2.6, { seg: 7 }); for (const s of [-1, 1]) f.use(BLACK, 'metal').curve([[s * 18, 28, 42], [s * 22, 38, 48], [s * 18, 46, 52]], 1.4, 1, 5).use(0xc79bff, 'plain', { glow: 1 }).ball(s * 18, 42, 52, 3.2, { seg: 6 });
    f.use(0xffffff, 'cloth', { team: 1 }).quad([-8, 26, 46], [8, 26, 46], [8, 60, 25], [-8, 60, 25], true); for (let i = 0; i < 5; i++) f.use(0x4a3428, 'plain').ball(-12 + i * 6, 27, -34 + i % 2 * 7, 4.6, { seg: 7 });
    f.bone(rig.index.bell).use(0xb08f48, 'metal').lathe(0, 62, 8, [[13.6, 0], [12, 3], [8.6, 12], [7, 20], [4, 25], [0, 26]], { seg: 14 }).use(BLACK, 'metal').beam([0, 80, 8], [0, 60, 8], 1.2, 1.2, 5).ball(0, 59, 8, 3, { seg: 7 }).use(T, 'planks').beam([-12, 92, 8], [12, 92, 8], 2.4, 2.4, 6);
    f.bone(rig.index.arm).use(0x453b45, 'planks').bar([0, 34, 4], [0, 34, -58], 5, 5).use(BLACK, 'metal').at(0, 32, -62, () => f.lathe(0, 0, 0, [[2, 0], [8, 3], [9, 8], [7.4, 8], [0, 2]], { seg: 10 })).beam([-14, 34, -10], [14, 34, -10], 2.4, 2.4, 6); f.bone(rig.index.load).use(0x4a3428, 'plain').ball(0, 41, -62, 6, { seg: 8 }).use(0xff8030, 'plain', { glow: 1 }).cyl(0, 46, -62, 2, 3.4, { seg: 6 });
    const n = addCrew(rig, f, 'night-court', [[-32, 0, -30, 1.2], [32, 0, 14, -1.4]]), pose = (a, bell = 0) => ({ arm: [a], bell: [bell], load: [0, 0, 0, 0, 0, 0, a > 0.5 ? 0.01 : 1] });
    const clips = engineClips(rig, n, t => pose(throwArm(t, -0.08, 1.2), sin(t * TAU * 2) * 0.6 * (1 - t * 0.8)), { seconds: 2.6, idle: pose(-0.08) }); clips.walk = { ...clips.walk, pose: (inner => t => ({ ...inner(t), bell: [sin(t * TAU) * 0.12] }))(clips.walk.pose) };
    return { f, rig, height: 158, radius: 36, stride: 88, tilt: 1, clips };
}

function walkingKeep() {
    const rig = new Rig(), f = new Form(87), W = 0x8d2f25, T = 0x5c4029; chassis(rig, f, { r: 10, w: 27, front: 36, back: -36, colour: 0x4a3526, width: 6 }); rig.bone('ram', 'base', 0, 26, 0);
    f.bone(rig.index.base).use(T, 'planks').box(26, 9, 0, 5, 7, 98).box(-26, 9, 0, 5, 7, 98); for (const z of [-46, -16, 16, 46]) for (const s of [-1, 1]) f.use(W, 'planks').cyl(s * 25, 14, z, 3, 34, { seg: 7 });
    for (const s of [-1, 1]) { f.use(0x63686e, 'scale').box(s * 28, 13, 0, 2.4, 29, 98); for (let i = 0; i < 6; i++) f.use(0xffffff, 'planks', { team: 0.8 }).at(s * 30, 28, -40 + i * 16, () => f.cyl(0, -0.6, 0, 6.6, 1.6, { seg: 8 }), { rz: -s * PI / 2 }).use(GOLD, 'metal').ball(s * 31.4, 28, -40 + i * 16, 1.6, { seg: 6 }); }
    f.use(0x4a5a58, 'tile', { team: 0.35 }).swept(0, 48, 0, 50, 17, 96, { over: 12, lift: 9 }).use(0xe4ddcc, 'plaster').box(0, 62, 0, 30, 18, 52); f.faces(0, 0, 30, 52, length => { f.use(0x17120e, 'plain').box(0, 69, 0.4, length * 0.6, 4, 1.4).use(W, 'planks').box(-length / 2, 62, 0, 3, 18, 3).box(length / 2, 62, 0, 3, 18, 3); }); f.use(0x4a5a58, 'tile', { team: 0.55 }).swept(0, 81, 0, 34, 20, 56, { over: 12, lift: 10 }).use(GOLD, 'metal').cone(0, 101, 0, 2.4, 10, { seg: 6 });
    for (const s of [-1, 1]) f.use(0x3c3a38, 'metal').beam([s * 10, 46, 26], [0, 30, 26], 0.9, 0.9, 4).beam([s * 10, 46, -26], [0, 30, -26], 0.9, 0.9, 4);
    f.bone(rig.index.ram).use(0x5f4028, 'logs').beam([0, 26, -42], [0, 26, 48], 6, 6.6, 9).use(IRON, 'metal').beam([0, 26, 46], [0, 26, 60], 8, 8, 9).use(0x4d5158, 'metal').beam([0, 26, 60], [0, 25, 72], 8, 3.4, 9); for (const s of [-1, 1]) f.use(GOLD, 'metal').curve([[s * 5, 31, 58], [s * 13, 35, 55], [s * 16, 42, 60]], 2, 0.4, 5).use(0xe8502c, 'plain', { glow: 0.8 }).ball(s * 4.6, 29.6, 65, 1.4, { seg: 5 });
    const blow = t => ({ ram: [0, 0, 0, 0, 0, keys([[0, { v: [24] }], [0.1, { v: [20] }], [0.45, { v: [0] }], [0.86, { v: [-22] }], [1, { v: [24] }]], t).v[0]], base: [0, 0, 0, 0, 0, t < 0.2 ? -sin(t * 5 * PI) * 2.4 : 0] });
    return { f, rig, height: 108, radius: 44, stride: 62, tilt: 1, clips: engineClips(rig, 0, blow, { seconds: 1.5 }) };
}

// A bolt thrower with each people's own silhouette.
function boltThrower(people) {
    const rig = new Rig(), f = new Form(89 + people.length), p = { kingdom: [0x7a5836, STEEL], emirate: [0x9a6b3a, 0xcaa45a], 'iron-host': [0x8d2f25, IRON], 'night-court': [0x2c2832, 0x565868], 'warlike-clan': [0x4a372a, 0x8d9196] }[people], [T, M] = p;
    chassis(rig, f, { r: 13, w: 19, front: 8, back: -24, colour: T, width: 3.6, spokes: people === 'night-court' ? 8 : 6 }); rig.bone('bowR', 'base', -8, 36, 20); rig.bone('bowL', 'base', 8, 36, 20); rig.bone('slide', 'base', 0, 38, 18);
    f.bone(rig.index.base).use(T, 'planks').box(0, 13, -8, 27, 6, 48).bar([-9, 18, 8], [0, 34, 4], 4).bar([9, 18, 8], [0, 34, 4], 4).bar([0, 18, -24], [0, 33, -6], 4).bar([0, 35, -38], [0, 37, 30], 6, 7).use(M, 'metal').box(0, 30, 18, 24, 14, 5).box(0, 34, 18, 12, 6, 7);
    if (people === 'iron-host') { f.use(0x7a5836, 'planks').box(0, 41, 2, 24, 15, 36).use(0x17120e, 'plain').box(0, 43, 20.4, 22, 12, 1); for (let i = 0; i < 12; i++) f.use(M, 'metal').at(-8.4 + i % 4 * 5.6, 45 + (i / 4 | 0) * 4, 21, () => f.cone(0, 0, 0, 1.3, 5, { seg: 4 }), { rx: PI / 2 }); }
    if (people === 'kingdom') f.use(0xffffff, 'planks', { team: 0.9 }).box(0, 20, 27, 36, 22, 3).use(STEEL, 'metal').box(0, 42, 27, 37, 2, 4);
    if (people === 'emirate') f.use(0xffffff, 'cloth', { team: 1 }).quad([-16, 64, 22], [16, 64, 22], [15, 70, -28], [-15, 70, -28], true).use(GOLD, 'metal').cyl(-15, 19, 20, 1, 46, { seg: 5 }).cyl(15, 19, 20, 1, 46, { seg: 5 }).cyl(-14, 19, -27, 1, 51, { seg: 5 }).cyl(14, 19, -27, 1, 51, { seg: 5 });
    if (people === 'night-court') for (const s of [-1, 1]) f.use(0x2c2a38, 'cloth', { team: 0.5 }).tri([s * 8, 44, 18], [s * 34, 60, 8], [s * 10, 34, 10]).tri([s * 34, 60, 8], [s * 8, 44, 18], [s * 10, 34, 10]).tri([s * 8, 44, 18], [s * 22, 66, 4], [s * 34, 60, 8]).tri([s * 22, 66, 4], [s * 8, 44, 18], [s * 34, 60, 8]);
    if (people === 'warlike-clan') f.use(0x8a6540, 'planks').curve([[0, 38, 28], [0, 44, 36], [0, 52, 40], [0, 54, 48]], 4.4, 3, 7).beam([0, 54, 45], [0, 50, 59], 4, 1.6, 6).use(0xe8dec4, 'plain').cone(-2.6, 56, 43, 1.2, 8, { seg: 4 }).cone(2.6, 56, 43, 1.2, 8, { seg: 4 }); else if (people !== 'iron-host') f.use(0xffffff, 'cloth', { team: 1 }).quad([-7, 22, -33], [7, 22, -33], [7, 36, -32], [-7, 36, -32], true);
    for (const [name, s] of [['bowR', -1], ['bowL', 1]]) f.bone(rig.index[name]).use(people === 'warlike-clan' ? 0xe0d4b4 : T, people === 'warlike-clan' ? 'plain' : 'planks').curve([[s * 8, 36, 20], [s * 20, 36, 24], [s * 33, 36, 18]], 2.9, 1.6, 6).use(0xeee6d2, 'plain').beam([s * 33, 36, 18], [0, 37, 6], 0.5, 0.5, 4);
    f.bone(rig.index.slide); if (people !== 'iron-host') f.use(0x9a7446, 'planks').beam([0, 40, -16], [0, 40, 32], 1.2, 1.2, 6).use(M, 'metal').beam([0, 40, 32], [0, 40, 42], 2.6, 0.2, 5);
    const n = addCrew(rig, f, people, [[0, 0, -48, 0]]), pose = (draw, bolt = 1) => ({ bowR: [0, -0.45 * draw, 0], bowL: [0, 0.45 * draw, 0], slide: [0, 0, 0, 0, 0, -12 * draw, bolt] });
    return { f, rig, height: 62, radius: 30, stride: 82, tilt: 1, clips: engineClips(rig, n, t => pose(t < 0.06 ? 1 - ramp(0, 0.05, t) * 1.15 : t < 0.2 ? -0.15 : ramp(0.25, 0.85, t), t > 0.6 ? 1 : 0.01), { seconds: 1.6, idle: pose(1) }) };
}

// ------------------------------------------------------------------ vehicles

function drawn(people, { kind, count = 2, gap = 24, at = 74, s = 1, look = {}, wheels, body, crew = [], role = 'crew', pose = 'idle', height, radius, seconds = 1.2, walkSpeed = 0.4, extra = null, rigExtra = null }) {
    const rig = new Rig(), f = new Form(91 + people.length); chassis(rig, f, wheels); rigExtra?.(rig);
    const teams = Array.from({ length: count }, (_, i) => `b${i}.`);
    teams.forEach((k, i) => { const x = count === 1 ? 0 : (i - (count - 1) / 2) * gap; rig.bone(k + 'at', null, x, 0, at); beastBones(rig, kind, k + 'at', x, 0, at, s, k); f.at(x, 0, at, () => beast(f, namesWith(rig, k), kind, look), { s }); });
    f.bone(rig.index.base).use(0x5a4029, 'planks'); const hitch = BEASTS[kind].h * s; for (const x of count === 1 ? [-gap / 2, gap / 2] : [0]) f.beam([x, wheels.r + 4, wheels.front], [x, hitch, at + 4], 1.9, 1.6, 6); if (count > 1) f.beam([-gap / 2, hitch + 2, at + BEASTS[kind].l * s * 0.6], [gap / 2, hitch + 2, at + BEASTS[kind].l * s * 0.6], 1.8, 1.8, 6);
    body(f, rig); f.bone(rig.index.base);
    const n = addCrew(rig, f, people, crew, role), o = WARDROBE[people][role], mix = fn => Object.assign({}, ...teams.map((k, i) => fn(k, i))), sit = (i, p) => crew[i][4] ? seated(p) : p;
    return { f, rig, height, radius, stride: BEASTS[kind].stride * s, tilt: 0.9, dust: 1, clips: {
        idle: { seconds: 3.4, pose: t => ({ ...mix((k, i) => beastIdle(kind, (t + i * 0.3) % 1, k)), ...crewPose(rig, n, i => sit(i, personIdle(o.hold || 'arms', t))), ...extra?.(t, 0) }) },
        walk: { seconds: 0.95, pose: t => ({ ...rolling(t), ...mix((k, i) => beastGait(kind, t, walkSpeed, k, i * 0.22, s)), ...crewPose(rig, n, i => sit(i, personIdle(o.hold || 'arms', t))), ...extra?.(t, 1) }) },
        attack: { seconds, pose: t => ({ ...mix((k, i) => beastIdle(kind, (t + i * 0.3) % 1, k)), ...crewPose(rig, n, i => sit(i, crew[i][4] ? personIdle('arms', t) : personAttack(o.attack || 'shoot', o.hold || 'bow', t))), ...extra?.(t, 2) }) },
        die: { seconds: 1.3, loop: false, pose: t => ({ ...wreck(t), ...mix(k => beastFall(kind, t, k, s)), ...crewPose(rig, n, () => personFall(t)), ...extra?.(0, 0) }) } } };
}

const vehicles = {
    kingdom: () => drawn('kingdom', { kind: 'horse', at: 76, gap: 25, look: { saddle: 0x6d3c22, reins: true, cloth: 4 }, wheels: { r: 12, w: 26, front: 27, back: -27, width: 5 }, crew: [[-11, 78, 8, 0.3], [11, 78, -6, -0.3], [0, 78, -16, 0]], role: 'archer', height: 128, radius: 50, body(f) {
        f.use(0x7a5836, 'planks').box(0, 14, 0, 46, 6, 72); for (const x of [-20, 20]) for (const z of [-28, 28]) f.box(x, 18, z, 5, 62, 5); f.use(0x9a7a52, 'planks').box(0, 20, 0, 42, 54, 58, { taper: 0.94 }); f.use(0xffffff, 'cloth', { team: 1 }).quad([-15, 26, 30.6], [15, 26, 30.6], [15, 68, 29.4], [-15, 68, 29.4], true); f.faces(0, 0, 43, 60, (w, i) => { if (i) f.use(0x17120e, 'plain').box(-w * 0.2, 46, 0, 3, 13, 2).box(w * 0.2, 46, 0, 3, 13, 2); f.use(0x54382a, 'planks').bar([-w / 2, 22, 1], [w / 2, 72, 0], 3).bar([w / 2, 22, 1], [-w / 2, 72, 0], 3); });
        f.use(0x54382a, 'planks').box(0, 74, 0, 52, 4, 68, { bottom: true }).use(0x7a5836, 'planks').battlement(0, 78, 0, 52, 68, { size: 9, h: 15, gap: 7, thick: 3.4 }); f.use(0x54382a, 'planks').cyl(21, 78, -29, 1.5, 52, { seg: 6 }).use(0xffffff, 'cloth', { team: 1 }).quad([21, 112, -29], [21, 112, -58], [21, 128, -56], [21, 128, -29], true); } }),
    emirate: () => drawn('emirate', { kind: 'camel', at: 66, gap: 25, look: { cloth: 4, reins: true, bells: true }, wheels: { r: 15, w: 20, front: -6, back: -7, colour: 0x9a6b3a, spokes: 8, width: 3 }, crew: [[-7, 20, 3, 0.2], [8, 20, -11, -0.2]], role: 'archer', walkSpeed: 0.75, height: 100, radius: 46, seconds: 0.9, body(f) {
        f.use(0x9a6b3a, 'planks').box(0, 16, -5, 34, 4, 34).use(0xffffff, 'planks', { team: 0.9 }).box(0, 20, 12, 34, 17, 2.4).box(16.6, 20, -3, 2.4, 14, 30).box(-16.6, 20, -3, 2.4, 14, 30).use(GOLD, 'metal').box(0, 37, 12, 35, 2, 3.4).curve([[-17, 35, 12], [-18, 39, -2], [-16, 33, -18]], 1.2, 1.2, 5).curve([[17, 35, 12], [18, 39, -2], [16, 33, -18]], 1.2, 1.2, 5); f.at(0, 29, 14, () => f.cyl(0, 0, 0, 5, 1, { seg: 12 }), { rx: PI / 2 });
        f.use(0x7a5232, 'planks').cyl(0, 20, -20, 1.5, 78, { seg: 6 }); for (const [y, w] of [[84, 22], [66, 15]]) f.use(0xffffff, 'cloth', { team: 1 }).tri([0, y + 14, -21], [-w, y - 4, -27], [0, y - 22, -23]).tri([-w, y - 4, -27], [0, y + 14, -21], [0, y - 22, -23]).use(0xf2e6cc, 'cloth').tri([0, y + 14, -21], [0, y - 22, -23], [w, y - 4, -27]).tri([0, y - 22, -23], [0, y + 14, -21], [w, y - 4, -27]); } }),
    'iron-host': () => drawn('iron-host', { kind: 'boar', s: 1.15, at: 70, gap: 30, look: { plates: 0x63686e, reins: true }, wheels: { r: 12, w: 25, front: 24, back: -24, colour: 0x4a3526, width: 6 }, crew: [[-10, 19, 10, 0.3], [10, 19, -12, -0.3]], role: 'crossbowman', walkSpeed: 0.3, height: 78, radius: 46, seconds: 1.3, body(f) {
        f.use(0x5c4029, 'planks').box(0, 13, 0, 46, 6, 70); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) f.use(i % 2 ? 0x63686e : 0xffffff, i % 2 ? 'scale' : 'planks', { team: i % 2 ? 0 : 0.85 }).box(s * 25, 12, -28 + i * 14, 3.4, 33, 12.6).use(GOLD, 'metal').ball(s * 27, 30, -28 + i * 14, 2, { seg: 6 }); for (const z of [-1, 1]) for (let i = 0; i < 3; i++) f.use(i === 1 ? 0xffffff : 0x63686e, i === 1 ? 'planks' : 'scale', { team: i === 1 ? 0.85 : 0 }).box(-15 + i * 15, 14, z * 36, 13.6, 30, 3.4);
        f.use(0x8d2f25, 'planks').cyl(-19, 18, -29, 1.8, 56, { seg: 6 }).cyl(19, 18, -29, 1.8, 56, { seg: 6 }).use(0xffffff, 'cloth', { team: 1 }).quad([-17, 50, -29], [17, 50, -29], [17, 72, -29], [-17, 72, -29], true); for (const s of [-1, 1]) f.use(METAL, 'metal').beam([s * 20, 26, 38], [s * 22, 32, 56], 1.4, 0.2, 5); } }),
    'night-court': () => drawn('night-court', { kind: 'horse', at: 70, gap: 25, look: { coat: 0x23222a, dark: 0x141318, plates: 0x3a3b48, reins: true }, wheels: { r: 15, w: 20, front: 25, back: -25, colour: 0x2a2630, spokes: 10, width: 2.8 }, crew: [[0, 26, 27, 0, true], [0, 22, -42, 0]], role: 'crossbowman', walkSpeed: 0.5, height: 116, radius: 46, rigExtra: rig => rig.bone('mirror', 'base', 0, 92, -4), extra: (t, mode) => ({ mirror: [0, t * TAU * (mode === 2 ? 2 : 1), 0] }), body(f, rig) {
        f.use(0x2c2832, 'planks').box(0, 16, -2, 18, 4, 76); f.at(0, 18, -4, () => f.use(0x33304a, 'planks', { team: 0.35 }).lathe(0, 0, 0, [[12, 0], [21, 9], [23, 22], [20, 40], [16, 44], [0, 46]], { seg: 8, sharp: true }), { sz: 1.18 }); f.faces(0, -4, 42, 48, (w, i) => { f.use(0xb9a8d8, 'metal').slab([[-8, 25], [8, 25], [8, 42], [0, 52], [-8, 42]], 0.6, 2).use(i % 2 ? 0x9fd8ff : 0xc79bff, 'plain', { glow: 0.9 }).slab([[-6, 27], [6, 27], [6, 41], [0, 49], [-6, 41]], 1.4, 2); }); for (const x of [-1, 1]) for (const z of [-1, 1]) f.use(0x565868, 'metal').cone(x * 15, 60, -4 + z * 17, 2.2, 17, { seg: 4 }).use(0xc79bff, 'plain', { glow: 1 }).ball(x * 19, 46, -4 + z * 24, 2.6, { seg: 6 }); f.use(0x2c2832, 'planks').box(0, 24, 30, 24, 4, 12).box(0, 20, -38, 24, 3, 12);
        f.bone(rig.index.mirror).use(0xb9a8d8, 'metal').cyl(0, 64, -4, 2, 14, { seg: 6 }).lathe(0, 0, 0, [], {}); f.at(0, 92, -4, () => { f.use(0xb9a8d8, 'metal').lathe(0, -1.8, 0, [[13, 0], [16, 0], [16, 3.6], [13, 3.6]], { seg: 16, sharp: true }).use(0xbfeaff, 'metal', { glow: 0.55 }).cyl(0, -1, 0, 13.4, 2, { seg: 16, bottom: true }); }, { rx: PI / 2 }); for (let i = 0; i < 8; i++) f.at(0, 92, -4, () => f.use(0xb9a8d8, 'metal').cone(0, 15, 0, 1.4, 7, { seg: 4 }), { rz: i * PI / 4 }); } }),
    'warlike-clan': () => drawn('warlike-clan', { kind: 'bear', count: 1, s: 1.12, gap: 26, at: 72, look: { reins: true, bells: true, saddle: 0x7a5a3a }, wheels: { r: 14, w: 24, front: 25, back: -25, colour: 0x5f4630, spokes: 4, width: 6 }, crew: [[-10, 20, 17, 0.2], [12, 20, -4, -0.2]], role: 'crewThrow', walkSpeed: 0.35, height: 104, radius: 46, seconds: 1.3, rigExtra: rig => rig.bone('hook', 'base', 0, 92, 6), extra: t => ({ hook: [sin(t * TAU) * 0.12, 0, cos(t * TAU) * 0.08] }), body(f, rig) {
        f.use(0x6a4a30, 'logs'); for (let i = 0; i < 5; i++) f.beam([-18 + i * 9, 17, -38], [-18 + i * 9, 17, 38], 4.4, 4.4, 7); for (const s of [-1, 1]) f.use(0x6a4a30, 'logs').beam([s * 21, 24, -36], [s * 21, 24, 36], 3, 3, 6).use(0xe8dec4, 'plain').beam([s * 18, 20, 38], [s * 24, 30, 52], 2.4, 0.3, 5).use(0xffffff, 'planks', { team: 1 }).at(s * 24, 27, -14, () => f.cyl(0, -1, 0, 9, 2, { seg: 12 }), { rz: -s * PI / 2 });
        for (const s of [-1, 1]) f.use(0x53391f, 'logs').beam([s * 15, 20, -30], [0, 98, -14], 3.4, 2.6, 6); f.beam([0, 18, -38], [0, 98, -14], 3, 2.6, 6).beam([0, 98, -16], [0, 94, 16], 3, 2.4, 6); for (let i = 0; i < 4; i++) f.use(0xb08a58, 'planks').box(-11, 22 + i * 3, -20, 16, 2.6, 34); f.use(0x9c9282, 'ashlar').box(11, 22, -27, 14, 9, 10).box(11, 31, -26, 10, 7, 8);
        f.bone(rig.index.hook).use(0xb99a66, 'cloth').beam([0, 94, 14], [0, 64, 14], 0.7, 0.7, 4).use(IRON, 'metal').curve([[0, 64, 14], [4, 60, 14], [0, 56, 14], [-4, 59, 14]], 1.4, 0.9, 5); } })
};
WARDROBE['warlike-clan'].crewThrow = { ...WARDROBE['warlike-clan'].crew, arms: ['javelin'], hold: 'spear', attack: 'throw', hat: 'horns', hatColour: 0x8d9196 };

// --------------------------------------------------------------------- ships

// A billowing sheet between a yard and the deck. Corners: bottom, top, widths.
function squareSail(f, z, y0, y1, w0, w1, colours, belly = 12) {
    const rows = 4, columns = colours.length * 2, point = (i, j) => { const u = i / columns * 2 - 1, t = j / rows; return [u * (w0 + (w1 - w0) * t), y0 + (y1 - y0) * t, z + belly * (1 - u * u * 0.75) * sin((0.16 + t * 0.8) * PI)]; };
    for (let i = 0; i < columns; i++) { const [c, team] = colours[i >> 1]; f.use(c, 'cloth', { team, jitter: 0.02 }); for (let j = 0; j < rows; j++) f.quad(point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1), true); }
    f.use(0x5a4029, 'planks').beam([-w1 - 4, y1 + 1, z], [w1 + 4, y1 + 1, z], 1.8, 1.8, 6);
}
function lateen(f, z, y0, long, tall, colour, team, lean = 1) {
    const a = [0, y0 + tall * 0.06, z + long * 0.5], c = [0, y0 + tall, z - long * 0.36], d = [0, y0 + 4, z - long * 0.62], rows = 5;
    const at = (u, v) => { const p = [0, 1, 2].map(k => a[k] + (c[k] - a[k]) * u + (d[k] - a[k]) * v), b = 13 * sin(min(1, u + v) * PI) * (0.5 + u * v * 2); return [p[0] + b * lean, p[1], p[2]]; };
    f.use(colour, 'cloth', { team }); for (let i = 0; i < rows; i++) for (let j = 0; j < rows - i; j++) { const u = i / rows, v = j / rows, s = 1 / rows, p = at(u, v), q = at(u + s, v), r = at(u, v + s); f.tri(p, q, r).tri(q, p, r); if (j < rows - i - 1) { const w = at(u + s, v + s); f.tri(q, w, r).tri(w, q, r); } }
    f.use(0x6b4a2e, 'planks').beam([0, y0, z + long * 0.56], [0, y0 + tall * 1.08, z - long * 0.4], 1.9, 1.1, 6);
}
function junkSail(f, z, y0, y1, w, team = 0.5) { const n = 6; for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, W = t => w * (0.8 + 0.35 * sin(t * PI * 0.8)), y = t => y0 + (y1 - y0) * t, lift = t => t * 9; f.use(i % 2 ? 0xa8442e : 0xb9553a, 'cloth', { team }).quad([-W(t0), y(t0), z], [W(t0), y(t0) + lift(t0), z], [W(t1), y(t1) + lift(t1), z], [-W(t1), y(t1), z], true); f.use(0x5a3a26, 'planks').beam([-W(t1) - 2, y(t1), z + 0.8], [W(t1) + 2, y(t1) + lift(t1), z + 0.8], 0.9, 0.9, 5); } }

const SHIPS = {
    kingdom: { hull: 0x8f6a42, prow: 0.45, stern: 0.6, beam: 1.15 }, emirate: { hull: 0xa87a48, prow: 1.2, stern: 0.55, beam: 0.92 }, 'iron-host': { hull: 0x6d4b30, prow: 0.5, stern: 0.9, beam: 1.2 },
    'night-court': { hull: 0x332d38, prow: 0.8, stern: 0.9, beam: 0.95 }, 'warlike-clan': { hull: 0x7a5638, prow: 1.7, stern: 1.5, beam: 0.86 }
};
const LENGTHS = { fishingBoat: 70, transportSmall: 88, transportLarge: 134, warship: 156 };

function ship(people, type) {
    const look = SHIPS[people], L = LENGTHS[type], big = L > 100, B = L * 0.27 * look.beam, H = big ? 21 : 13, rig = new Rig(), f = new Form(97 + type.length + people.length), war = type === 'warship', deck = H * 0.62;
    rig.bone('base', null, 0, 0, 0); rig.bone('hull', 'base', 0, 0, 0); rig.bone('sail', 'hull', 0, deck, 0); rig.bone('oarsR', 'hull', -B * 0.5, H, 0); rig.bone('oarsL', 'hull', B * 0.5, H, 0); rig.bone('net', 'hull', B * 0.3, deck + 16, L * 0.12);
    f.bone(rig.index.hull); const tub = (colour = look.hull) => f.at(0, -7, 0, () => boatHull(f, 0, 0, 0, L, B, H + 7, colour, { prow: look.prow * 0.7, stern: look.stern * 0.7 }), { ry: -PI / 2 }); tub();
    const end = L / 2, bow = H + (H + 7) * look.prow * 0.7, aft = H + (H + 7) * look.stern * 0.7, mast = (z, h, r = 2.2) => f.bone(rig.index.hull).use(0x6b4a2e, 'planks').cyl(0, deck - 2, z, r, h, { r2: r * 0.7, seg: 7 });
    const S = { c: [0xffffff, 1], l: [0xf0e8d2, 0] };
    let mastTop = 0, oars = people === 'warlike-clan' || (war && people !== 'kingdom') || type === 'transportSmall' ? Math.round(L / 19) : 0;
    if (people === 'kingdom') {
        if (big) { for (const [z, h, l] of [[end * 0.74, 12, 0.2], [-end * 0.72, 18, 0.28]]) { f.use(0x7a5836, 'planks').box(0, H, z, B * 0.82, h, L * l).use(0xffffff, 'planks', { team: 0.8 }).box(0, H + h - 5, z, B * 0.86, 5, L * l + 2).use(0x7a5836, 'planks').battlement(0, H + h, z, B * 0.86, L * l + 2, { size: 5, h: 7, gap: 4, thick: 2 }); } mastTop = L * 0.72; mast(2, mastTop); f.bone(rig.index.sail); squareSail(f, 4, deck + 20, deck + mastTop - 8, B * 0.72, B * 0.72, war ? [S.c, S.l, S.c, S.l, S.c] : [S.l, S.c, S.l], 13); f.bone(rig.index.hull).use(0x7a5836, 'planks').lathe(0, deck + mastTop - 2, 2, [[4, 0], [7, 8], [6, 8], [3, 1]], { seg: 10 }); }
        else if (type === 'fishingBoat') { mast(6, 44, 1.5); f.bone(rig.index.sail); squareSail(f, 7, deck + 14, deck + 40, 14, 13, [S.l, S.c, S.l], 7); }
    } else if (people === 'emirate') {
        f.use(0x8a5c34, 'planks').curve([[0, bow - 8, end * 0.96], [0, bow + 4, end * 1.08], [0, bow + 12, end * 1.06]], 2.8, 1.4, 6).use(GOLD, 'metal').ball(0, bow + 13, end * 1.06, 2.2, { seg: 7 });
        if (big) { f.use(0x9a6b3a, 'planks').box(0, H, -end * 0.66, B * 0.8, 15, L * 0.26).use(0xffffff, 'cloth', { team: 1 }).gable(0, H + 23, -end * 0.66, B * 0.8, 6, L * 0.26, { turn: true, over: 3, thick: 2 }); for (const x of [-1, 1]) for (const z of [-0.55, -0.77]) f.use(GOLD, 'metal').cyl(x * B * 0.36, H + 15, end * z, 1, 9, { seg: 5 }); mast(10, L * 0.5); mast(-end * 0.38, L * 0.4, 1.8); f.bone(rig.index.sail); lateen(f, 12, deck + 8, L * 0.6, L * 0.66, 0xffffff, 0.75); lateen(f, -end * 0.36, deck + 10, L * 0.42, L * 0.5, 0xf2e6cc, 0); }
        else if (type === 'fishingBoat') { mast(5, 40, 1.6); f.bone(rig.index.sail); lateen(f, 6, deck + 5, 46, 50, 0xf2e6cc, 0.35); }
        else f.use(0xffffff, 'cloth', { team: 1 }).gable(0, deck + 25, -12, B * 0.7, 5, 30, { turn: true, over: 2, thick: 2 });
    } else if (people === 'iron-host') {
        f.use(0xf4ecd8, 'plain'); for (const s of [-1, 1]) f.ball(s * B * 0.31, H * 0.8, end * 0.72, 3.4, { seg: 8 }).use(0x17120e, 'plain').ball(s * B * 0.36, H * 0.8, end * 0.74, 1.7, { seg: 6 }).use(0xf4ecd8, 'plain');
        if (war) {            // Turtle ship: spiked iron shell and a dragon's head
            f.at(0, H, 0, () => f.use(0x4d5a56, 'scale', { team: 0.22 }).ball(0, 0, 0, 1, { sx: B * 0.53, sy: 21, sz: L * 0.4, seg: 18, rings: 14, half: true })); for (let i = 0; i < 26; i++) { const z = (i % 9 - 4) * L * 0.078, a = [0.9, PI / 2, PI - 0.9][i / 9 | 0], k = Math.sqrt(max(0, 1 - (z / (L * 0.4)) ** 2)); f.at(cos(a) * B * 0.53 * k, H + sin(a) * 21 * k, z, () => f.use(METAL, 'metal').cone(0, 0, 0, 1.3, 8, { seg: 4 }), { rz: a - PI / 2 }); }
            f.use(0x3f6a5a, 'planks').curve([[0, H + 4, end * 0.76], [0, H + 14, end * 0.94], [0, H + 27, end * 0.98]], 6, 5, 8).beam([0, H + 28, end * 0.94], [0, H + 25, end * 1.16], 6, 3.4, 8).use(GOLD, 'metal').curve([[-3, H + 33, end * 0.95], [-6, H + 40, end * 0.9], [-5, H + 45, end * 0.86]], 1.4, 0.4, 5).curve([[3, H + 33, end * 0.95], [6, H + 40, end * 0.9], [5, H + 45, end * 0.86]], 1.4, 0.4, 5).use(0xe8502c, 'plain', { glow: 0.9 }).ball(-3.4, H + 30, end * 1.04, 1.4, { seg: 5 }).ball(3.4, H + 30, end * 1.04, 1.4, { seg: 5 }); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) f.use(0x17120e, 'plain').box(s * B * 0.5, H - 5, (i - 2) * L * 0.12, 2, 5, 6); mast(-6, L * 0.5); f.bone(rig.index.sail); junkSail(f, -6, H + 30, H + L * 0.48, B * 0.42, 0.7); mastTop = L * 0.5;
        } else if (big) { f.use(0x8d2f25, 'planks').box(0, H, -end * 0.62, B * 0.78, 17, L * 0.3).use(0x4a5a58, 'tile', { team: 0.4 }).swept(0, H + 18, -end * 0.62, B * 0.78, 10, L * 0.3, { over: 7, lift: 6, rows: 3, columns: 4 }); mast(16, L * 0.62); mast(-18, L * 0.5, 1.9); f.bone(rig.index.sail); junkSail(f, 17, deck + 12, deck + L * 0.58, B * 0.6, 0.6); junkSail(f, -17, deck + 24, deck + L * 0.46, B * 0.45, 0.6); }
        else if (type === 'fishingBoat') { for (let i = 0; i < 4; i++) f.use(0xb9965a, 'thatch').at(0, deck, -16 + i * 6, () => f.cyl(0, -3, 0, B * 0.4, 6.4, { seg: 12, arc: PI, cap: false }), { rx: PI / 2, rz: 0, ry: 0 }); mast(16, 36, 1.5); f.bone(rig.index.sail); junkSail(f, 17, deck + 10, deck + 34, 10, 0.5); }
    } else if (people === 'night-court') {
        f.use(0x565868, 'metal').beam([0, bow - 3, end * 0.9], [0, bow + 10, end * 1.22], 2, 0.8, 6).use(0xd8d2de, 'plain').ball(0, bow + 4, end * 0.99, 3, { seg: 7 }).lathe(0, bow - 10, end * 0.98, [[1, 0], [4, 5], [2.6, 12]], { seg: 7 }); for (const s of [-1, 1]) f.use(0xc79bff, 'plain', { glow: 1 }).ball(s * B * 0.3, aft + 6, -end * 0.84, 3, { seg: 7 }).use(0x565868, 'metal').cyl(s * B * 0.3, H, -end * 0.84, 0.9, aft - H + 4, { seg: 5 }).cone(s * B * 0.3, aft + 8, -end * 0.84, 2.6, 6, { seg: 5 });
        if (big) { f.use(0x3c3644, 'planks').box(0, H, -end * 0.66, B * 0.8, 21, L * 0.27).use(0x353746, 'slate', { team: 0.4 }).gable(0, H + 21, -end * 0.66, B * 0.8, 13, L * 0.27, { turn: true, over: 3, thick: 2 }); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) f.use(0xffc46a, 'plain', { glow: 0.9 }).box(s * B * 0.405, H + 6, -end * 0.66 + (i - 1) * 11, 1, 9, 4); mast(20, L * 0.6); mast(-20, L * 0.66); const dark = [0x2f2a3c, 0.35]; f.bone(rig.index.sail); squareSail(f, 22, deck + 18, deck + L * 0.36, B * 0.74, B * 0.66, [dark, S.c, dark], 12); squareSail(f, 21, deck + L * 0.39, deck + L * 0.56, B * 0.6, B * 0.44, [dark, dark, dark], 8); squareSail(f, -18, deck + 24, deck + L * 0.4, B * 0.78, B * 0.68, [dark, S.c, dark], 12); squareSail(f, -19, deck + L * 0.43, deck + L * 0.62, B * 0.62, B * 0.46, [dark, dark, dark], 8); }
        else if (type === 'fishingBoat') { f.use(0x565868, 'metal').curve([[0, deck, 10], [0, deck + 34, 12], [0, deck + 40, 20], [0, deck + 36, 26]], 1.4, 1, 5).use(0xffc46a, 'plain', { glow: 1 }).ball(0, deck + 31, 26, 4.4, { seg: 8 }); }
        else { f.use(0x2c2832, 'cloth', { team: 0.5 }).gable(0, deck + 22, -10, B * 0.7, 14, 34, { turn: true, over: 2, thick: 2 }); }
    } else {
        const head = (x, y, z, s) => f.at(x, y, z, () => { f.use(0x8a5c34, 'planks').curve([[0, -9, -3], [0, 4, 3], [0, 15, 0], [0, 22, 5]], 4, 3, 7).beam([0, 22, 3], [0, 18, 17], 4.2, 1.8, 7).beam([0, 18, 4], [0, 12, 14], 2.6, 1, 5).use(0xe8dec4, 'plain').cone(-2.2, 25, 2, 1.1, 8, { seg: 4 }).cone(2.2, 25, 2, 1.1, 8, { seg: 4 }).use(0xe8502c, 'plain', { glow: 0.5 }).ball(-2.6, 22.6, 8, 1.1, { seg: 5 }).ball(2.6, 22.6, 8, 1.1, { seg: 5 }); }, { s });
        head(0, bow - 2, end * 0.94, big ? 1.1 : 0.75); f.use(0x8a5c34, 'planks').curve([[0, aft - 6, -end * 0.95], [0, aft + 8, -end * 1.02], [0, aft + 16, -end * 0.94], [0, aft + 13, -end * 0.87]], 3, 1.2, 6); for (const s of [-1, 1]) for (let i = 0; i < Math.round(L / 15); i++) { const z = (i - (Math.round(L / 15) - 1) / 2) * 11.5, k = Math.pow(max(0, 1 - Math.pow(abs(z / end), 2.6)), 0.7); if (big) f.use([0xffffff, 0xd9a440, 0x3c2d23][i % 3], 'planks', { team: i % 3 ? 0 : 1 }).at(s * (B / 2 * k + 1), H + 1, z, () => f.cyl(0, -0.6, 0, 5.6, 1.6, { seg: 10 }), { rz: -s * PI / 2 }); }
        if (big) { mastTop = L * 0.62; mast(0, mastTop); f.bone(rig.index.sail); squareSail(f, 2, deck + 18, deck + mastTop - 6, B * 0.95, B * 0.95, [S.c, S.l, S.c, S.l, S.c, S.l, S.c], 15); if (type === 'transportLarge') { f.bone(rig.index.hull); crate(f, -6, deck, 26, 12); crate(f, 6, deck, 16, 11); barrel(f, 6, 32, 5, 12, deck); f.use(0x8f6238, 'fur').gable(0, deck + 8, -32, B * 0.6, 13, 28, { turn: true, over: 2, thick: 2 }); } }
        else if (type === 'fishingBoat') { mast(2, 38, 1.5); f.bone(rig.index.sail); squareSail(f, 3, deck + 14, deck + 35, 15, 15, [S.c, S.l, S.c], 8); }
    }
    f.bone(rig.index.hull);
    if (war && people !== 'iron-host') for (const s of [-1, 1]) for (let i = 0; i < 3; i++) f.use(BLACK, 'metal').beam([s * B * 0.3, H + 1, (i - 1) * L * 0.15], [s * B * 0.58, H + 3, (i - 1) * L * 0.15], 2.4, 2, 7);
    if (type === 'transportLarge' && people === 'kingdom') { crate(f, 0, deck, 24, 13); barrel(f, -8, 12, 5, 13, deck); barrel(f, 8, 10, 5, 13, deck); }
    for (const [name, s] of [['oarsR', -1], ['oarsL', 1]]) { f.bone(rig.index[name]); for (let i = 0; i < oars; i++) { const z = (i - (oars - 1) / 2) * L * 0.6 / max(1, oars - 1), x = s * B * 0.48; f.use(0xa98253, 'planks').beam([x, H + 1, z], [x + s * B * 0.72, -3, z], 0.8, 0.8, 5).box(x + s * B * 0.76, -6, z, 2.6, 8, 1); } }
    f.bone(rig.index.net); if (type === 'fishingBoat') { const x = B * 0.3, y = deck + 16, z = L * 0.12; f.use(0x7a5836, 'planks').beam([0, deck, z], [x + 16, y + 10, z], 1.4, 1, 5).use(0xc9b98a, 'cloth').beam([x + 16, y + 10, z], [x + 16, 3, z], 0.4, 0.4, 3).lathe(x + 16, -9, z, [[0, 0], [5, 3], [6, 9], [2, 13]], { seg: 8 }).use(0x9fb6c0, 'metal').ball(x + 16, -3, z, 3.4, { seg: 6 }).ball(x + 13, 0, z + 2, 2.4, { seg: 5 }); }
    // People on deck
    const spots = { fishingBoat: [[0, deck - 2, -L * 0.2, 0]], transportSmall: [[0, deck - 2, -L * 0.3, 0], [0, deck - 2, L * 0.14, 0]], transportLarge: [[0, deck, L * 0.3, 0.4], [-B * 0.2, deck, -8, 0]], warship: people === 'iron-host' ? [] : [[-B * 0.22, deck, 12, -1.2], [B * 0.22, deck, -14, 1.2], [0, deck, L * 0.27, 0]] }[type];
    const n = addCrew(rig, f, people, spots, war ? 'archer' : 'crew');
    const crew = (t, fn) => crewPose(rig, n, i => fn((t + i * 0.31) % 1)), bob = (t, k = 1) => ({ hull: [sin(t * TAU) * 0.022 * k, 0, sin(t * TAU + 1.2) * 0.035 * k, 0, sin(t * TAU + 0.5) * 1.1 * k, 0], sail: [0, sin(t * TAU) * 0.05, 0] }), row = t => { const a = t * TAU; return { oarsR: [0, sin(a) * 0.3, -max(0, cos(a)) * 0.3], oarsL: [0, -sin(a) * 0.3, max(0, cos(a)) * 0.3] }; }, hold = war ? 'bow' : 'arms';
    return { f, rig, vessel: true, height: (mastTop || L * 0.5) + 14, radius: L * 0.3, length: L, stride: 120, clips: {
        idle: { seconds: 4.4, pose: t => ({ ...bob(t), net: [0, 0, 0, 0, 12, 0], ...crew(t, u => personIdle(hold, u)) }) },
        walk: { seconds: 2, pose: t => ({ ...bob(t, 1.25), ...row(t), net: [0, 0, 0, 0, 12, 0], ...crew(t, u => personIdle(hold, u)) }) },
        work: { seconds: 3.2, pose: t => ({ ...bob(t), net: [0, sin(t * TAU) * 0.25, 0, 0, keys([[0, { v: [0] }], [0.45, { v: [-4] }], [0.6, { v: [12] }], [0.85, { v: [12] }], [1, { v: [0] }]], t).v[0], 0], ...crew(t, u => personWork('reap', u)) }) },
        attack: { seconds: 2.4, pose: t => ({ ...bob(t), hull: [sin(t * TAU) * 0.02, 0, sin(t * 22) * 0.1 * max(0, 1 - t * 3), 0, -sin(t * 14) * 1.6 * max(0, 1 - t * 3), 0], ...crew(t, u => personAttack('shoot', hold === 'bow' ? 'bow' : 'arms', u)) }) },
        die: { seconds: 2.6, loop: false, pose: t => ({ hull: [-0.34 * ramp(0, 1, t), 0, 0.95 * ramp(0.1, 1, t), 0, -26 * ramp(0.1, 1, t), 0], sail: [0.25 * t, 0, 0.3 * t], net: [0], ...crew(0, () => personFall(t)) }) } } };
}

// ------------------------------------------------------------------- library

const VESSELS = new Set(['transportSmall', 'transportLarge', 'warship', 'fishingBoat']);
const SIEGE = { kingdom: trebuchet, emirate: elephant, 'iron-host': walkingKeep, 'night-court': midnightBell, 'warlike-clan': hammerhead };
const library = new Map();

export function figureModel(type, people) {
    const key = people + type;
    if (!library.has(key)) {
        const made = VESSELS.has(type) ? ship(people, type) : type === 'cavalry' ? mounted(people) : type === 'vehicle' ? vehicles[people]() : type === 'catapult' ? SIEGE[people]() : type === 'ballista' ? boltThrower(people) : foot(people, type);
        const { f, rig, clips, ...rest } = made, { texture, rows } = rig.bake(clips);
        library.set(key, { ...rest, type, geometry: f.finish(), clips: texture, rows, triangles: f.triangles, wheeled: 'axleF' in rig.index });
    }
    return library.get(key);
}

// ---------------------------------------------------------------- performance

const STRIKES = { chop: 'wood', mine: 'stone', hammer: 'build', reap: 'food' };
const turnTo = (from, to, amount) => { let gap = (to - from) % TAU; if (gap > PI) gap -= TAU; if (gap < -PI) gap += TAU; return from + gap * min(1, amount); };

// Turns what the simulation says about a unit into a clip, a phase and a pose.
export class Performer {
    constructor(unit, people) {
        Object.assign(this, { unit, people, x: unit.x, z: unit.y, y: 0, heading: ((unit.id * 2.399) % TAU) || 0, tiltX: 0, tiltZ: 0, row: 0, before: 0, blend: 1, phase: (unit.id * 0.37) % 1 || 0, clip: 'idle', movedAt: -1e9, health: unit.health, hit: -1e9, hurt: false, trail: 0, speed: 0, visible: false, seen: 0, cargo: 0 });
    }

    play(name, figure, phase = null) {
        if (!figure.rows[name]) name = name === 'die' ? 'die' : 'idle';
        if (this.clip !== name) { this.before = this.row; this.blend = 0; this.clip = name; if (phase !== null) this.phase = phase; else if (name !== 'walk' && name !== 'carry') this.phase = 0; }
    }

    step(now, delta, x, z, effects) {
        const { unit } = this, figure = figureModel(unit.type, this.people), dx = x - this.x, dz = z - this.z, moved = Math.hypot(dx, dz), { state } = unit;
        if (moved > 0.12) { if (moved < 120) this.aim = Math.atan2(dx, dz); this.movedAt = now; }
        this.x = x; this.z = z;
        this.speed += (moved / max(delta, 0.004) - this.speed) * min(1, delta * 8);
        const moving = now - this.movedAt < 130;
        if (unit.health < this.health) this.hit = now;
        this.health = unit.health; this.hurt = now - this.hit < 3500;
        const target = state === 'attacking' ? unit.target || unit.targetPoint : state === 'gathering' || state === 'fishing' ? unit.targetResource : state === 'building' && unit.buildTargetId ? findBuildingById(unit.buildTargetId) : null;
        if (!moving && target) this.aim = Math.atan2(target.x + (target.width || 0) / 2 - x, target.y + (target.height || 0) / 2 - z);
        if (this.aim !== undefined) this.heading = turnTo(this.heading, this.aim, delta * (figure.vessel ? 3 : figure.wheeled ? 4.5 : figure.tilt ? 7 : 12));
        this.y = figure.vessel ? 0 : Terrain.elevation(x, z);
        if (!effects) { this.blend = 1; return; }
        if (figure.tilt) {
            const s = sin(this.heading), c = cos(this.heading), e = 16, rise = (px, pz) => (Terrain.elevation(x + px * e, z + pz * e) - Terrain.elevation(x - px * e, z - pz * e)) / (2 * e), k = min(1, delta * 9) ;
            this.tiltX += (-Math.atan(rise(s, c)) * figure.tilt - this.tiltX) * k; this.tiltZ += (Math.atan(rise(c, -s)) * figure.tilt * 0.7 - this.tiltZ) * k;
        }
        let rate = 1, impact = null; const last = this.phase;
        if (moving) {
            const laden = figure.rows.carry && (unit.gatheredAmount > 0 || state === 'returning'); this.play(laden ? 'carry' : 'walk', figure);
            rate = moved / (figure.stride * (figure.scale || 1)); this.phase += rate; this.travel(now, delta, figure, effects);
        } else if (state === 'attacking') {
            const { reloadMs } = getCivilizationModifiedUnit(unit.type, unit.player), reload = reloadMs || 1000, since = unit.lastAttack == null ? now - (this.began ??= now) : (gameState.gameTime ?? now) - unit.lastAttack;
            this.play('attack', figure); this.phase = since > reload * 1.6 ? 0.55 : (max(0, since) % reload) / reload; if (figure.stomp && this.phase < last - 0.5) impact = 'stomp';
        } else {
            const food = (unit.gatherType || target?.resourceType) === 'food', wood = (unit.gatherType || target?.resourceType) === 'wood', name = state === 'building' ? 'hammer' : state === 'gathering' ? (figure.vessel ? 'work' : wood ? 'chop' : food ? 'reap' : 'mine') : state === 'fishing' ? 'work' : 'idle';
            this.play(name, figure); this.phase += delta / figure.rows[this.clip][2]; if (this.phase >= 1 && STRIKES[this.clip]) impact = this.clip; if (this.clip === 'work' && last < 0.55 && this.phase >= 0.55) effects.ripple(x + cos(this.heading) * 26, z - sin(this.heading) * 26, 8, 26, 0.7);
        }
        if (state !== 'attacking') this.began = undefined;
        this.phase -= Math.floor(this.phase);
        const [start, frames] = figure.rows[this.clip]; this.row = start + this.phase * frames; this.blend = min(1, this.blend + delta / 0.16);
        if (impact) this.strike(impact, target, now, effects);
        const cargo = unit.cargo?.length || 0; if (cargo !== this.cargo) { this.cargo = cargo; effects.ripple(x, z, 30, 50); }
    }

    strike(kind, target, now, effects) {
        const px = this.x + sin(this.heading) * 21, pz = this.z + cos(this.heading) * 21, y = this.y;
        if (kind === 'stomp') { effects.dust(px, pz, { count: 8, size: 18, spread: 20 }); return; }
        if (kind === 'chop') { effects.debris(px, y + 17, pz, { count: 4, speed: 55, size: 2, stretch: 2.4, colour: 0xcaa06a, spread: 3 }); if (target) KingdomArt.strikeTree(target, now, this.heading); }
        if (kind === 'mine') { const gold = target?.resourceType === 'gold'; effects.sparks(px, y + 12, pz, { count: 4, speed: 60 }); effects.debris(px, y + 12, pz, { count: 3, speed: 48, size: 2, spread: 3, colour: gold ? 0xf0c040 : 0x9d988c }); }
        if (kind === 'hammer') { effects.sparks(px, y + 15, pz, { count: 2, speed: 40 }); if (Math.random() < 0.5) effects.dust(px, pz, { count: 1, size: 7, spread: 6 }); }
        if (kind === 'reap') effects.debris(px, y + 10, pz, { count: 2, speed: 34, size: 1.6, stretch: 2, colour: 0x86a848, spread: 5 });
    }

    // Dust behind hooves and wheels, a wake behind ships.
    travel(now, delta, figure, effects) {
        this.trail -= delta; if (this.trail > 0) return;
        const s = sin(this.heading), c = cos(this.heading);
        if (figure.vessel) {
            const half = figure.length / 2; this.trail = 0.15; effects.ripple(this.x - s * half * 0.8, this.z - c * half * 0.8, half * 0.3, half * 0.75, 0.34);
            for (const m of [-1, 1]) effects.sprite(0, this.x + s * half * 0.72 + c * m * half * 0.2, 2, this.z + c * half * 0.72 - s * m * half * 0.2, { vx: c * m * 20, vz: -s * m * 20, vy: 5, life: 0.8, size: half * 0.1, grow: half * 0.2, colour: 0xeef8f8, alpha: 0.5 });
        } else if (figure.dust || figure.wheeled) { if (Terrain.elevation(this.x, this.z) < 3) return; this.trail = 0.13; effects.dust(this.x - s * figure.radius * 0.7, this.z - c * figure.radius * 0.7, { count: 1, size: 9 * (figure.dust || 0.8), spread: 8, alpha: 0.26, lift: 9 }); }
        else this.trail = 0.5;
    }

    fall(age, effects) {
        const figure = figureModel(this.unit.type, this.people), [start, frames, seconds] = figure.rows.die;
        if (this.clip !== 'die') {
            this.play('die', figure);
            if (figure.vessel) { effects.splash(this.x, this.z, 2); for (let i = 0; i < 8; i++) effects.smoke(this.x, 12, this.z, { size: 24, dark: 0.2 }); effects.debris(this.x, 14, this.z, { count: 16, size: 5, stretch: 3, colour: 0x7a5836, speed: 90, spread: 26 }); }
            else if (figure.wheeled) { effects.debris(this.x, this.y + 24, this.z, { count: 20, size: 5, stretch: 3, colour: 0x7a5836, speed: 100, spread: 20 }); effects.dust(this.x, this.z, { count: 14, size: 24, spread: 30, alpha: 0.6 }); }
            else effects.dust(this.x, this.z, { count: figure.tilt ? 8 : 3, size: figure.tilt ? 16 : 8 });
        }
        this.row = start + min(0.9999, age / seconds) * frames; this.blend = min(1, age / 0.12);
        if (figure.vessel) { this.y = -max(0, age - 1.6) * 13; if (age < 4 && Math.random() < 0.16) effects.ripple(this.x, this.z, 30, 70, 0.5); }
    }
}
