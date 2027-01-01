import * as THREE from '../../vendor/three/three.module.min.js';
import { workshop, sculptures } from './workshop.mjs';
import { Rig, TAU, BEASTS, RIDE, ramp, keys, personBones, personIdle, personWalk, personStride, personAttack, personWork, personClimb, personDescend, personFall, beastBones, beastGait, beastStride, beastIdle, beastAttack, beastFall } from './rig.mjs';
import { describeGame, isGame } from './wild.mjs';
import { BOWS, gearBones, gearOf, seatedHips } from './moves.mjs';
import { FACE, CLIMB_STEP, DESCEND_SLOPE, DESCEND_STEP } from './climbs.mjs';

const { sin, cos, PI, abs, max, min } = Math;
const METAL = 0xaeb4bb, GOLD = 0xe6a032, IRON = 0x6f757d, BLACK = 0x2a2a31, STEEL = 0xb6bcc4;
const person = (...a) => workshop.person(...a), weapon = (...a) => workshop.weapon(...a), shield = (...a) => workshop.shield(...a), beast = (...a) => workshop.beast(...a);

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
        warrior: { armour: 'lamellar', armourColour: 0x63686e, sleeves: 0x8d2f25, skirt: 11, skirtColour: 0x8d2f25, skirtTeam: 0.6, hat: 'lamellar', hatColour: 0x5c6268, pauldron: 0x8d2f25, pauldronSurface: 'plates', pauldronTeam: 0.5, arms: ['dao', 'tower'], hold: 'shield', attack: 'swing', hair: 0x1b1715 },
        axeman: { armour: 'lamellar', armourColour: 0x474b51, skirt: 12, skirtColour: 0x474b51, skirtTeam: 0.3, hat: 'horned', hatColour: 0x3d4046, pauldron: 0xffffff, pauldronSurface: 'plates', pauldronTeam: 0.8, arms: ['glaive'], hold: 'two', attack: 'slam', wide: 1.1 },
        archer: { shirt: 0x4f5c66, shirtTeam: 0.55, skirt: 11, skirtColour: 0x3c4448, skirtTeam: 0.2, hat: 'topknot', hair: 0x1b1715, quiver: true, pauldron: 0x8d2f25, pauldronSurface: 'plates', arms: ['hornbow'], hold: 'bow', attack: 'shoot' },
        crossbowman: { armour: 'lamellar', armourColour: 0x6b6258, sleeves: 0x3c4448, skirt: 9, skirtColour: 0xffffff, skirtTeam: 0.7, hat: 'lamellar', hatColour: 0x5c6268, arms: ['repeater'], hold: 'crossbow', attack: 'crank' },
        elite: { armour: 'lamellar', armourColour: 0x8d949c, skirt: 13, skirtColour: 0xffffff, skirtTeam: 0.8, hat: 'horned', hatColour: 0x8d949c, cape: 0x8d2f25, capeLength: 24, pauldron: 0xd9a440, pauldronSurface: 'plates', arms: ['mace', 'tower'], hold: 'shield', attack: 'swing', wide: 1.18 },
        rider: { armour: 'lamellar', armourColour: 0x63686e, hat: 'horned', hatColour: 0x3d4046, skirt: 8, skirtColour: 0x8d2f25, skirtTeam: 0.5, pauldron: 0xffffff, pauldronSurface: 'plates', pauldronTeam: 0.8, arms: ['glaive'], hold: 'two', attack: 'swing', wide: 1.08 },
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
// Priests of the five faiths (js/faith.js). Each leans on a staff that carries its sign.
const PRIESTS = {
    kingdom: { shirt: 0xf1e6cc, shirtTeam: 0.1, robe: true, skirt: 16, skirtColour: 0xf1e6cc, legs: 0xf1e6cc, sash: true, hat: 'hood', hatColour: 0xe0a545, cape: 0xd99a3a, capeTeam: 0.08, capeLength: 25, hair: 0xe0a545 },
    emirate: { shirt: 0x2f6f74, robe: true, skirt: 16, skirtColour: 0xf2e8d0, legs: 0xf2e8d0, sash: true, sleeves: 0xf2e8d0, hat: 'turban', hatColour: 0xf5eedc, plume: true, cape: 0x245a60, capeTeam: 0.35, capeLength: 25, hair: 0xe8e2d6, beard: 1 },
    'iron-host': { shirt: 0x9d3b2c, robe: true, skirt: 16, skirtColour: 0x9d3b2c, legs: 0x9d3b2c, sleeves: 0xc98a3a, sash: true, hat: 'cone', hatColour: 0xb98f4c, cape: 0xc98a3a, capeTeam: 0.08, capeLength: 19, hair: 0xd0a074 },
    'night-court': { shirt: 0xc9c3d8, robe: true, skirt: 16, skirtColour: 0xc9c3d8, legs: 0xc9c3d8, sleeves: 0x5a5070, sash: true, hat: 'veil', hatColour: 0xe4dff0, cape: 0x463c60, capeTeam: 0.4, capeLength: 27, hair: 0xe4dff0, boots: 0x1f1d24, wide: 0.95 },
    'warlike-clan': { shirt: 0x7d6a4c, robe: true, skirt: 15, skirtColour: 0x6f5a3c, legs: 0x6f5a3c, collar: 0xb09a78, hat: 'antlers', cape: 0x5c4a38, capeSurface: 'fur', capeLength: 26, sash: true, hair: 0xcfc6b4, beard: 1.4 }
};
for (const people in PRIESTS) WARDROBE[people].priest = { ...PRIESTS[people], vestments: true, run: 0.06, arms: ['staff'], hold: 'spear' };
const ROLE_FALLBACK = { ballista: 'crew', catapult: 'crew' };

function dress(f, b, people, role, only = null) {
    const o = { people, skin: SKINS[people], ...WARDROBE[people][role] };
    person(f, b, o);
    for (const [i, kind] of (only || o.arms || []).entries()) SHIELDS.has(kind) ? shield(f, b, kind, o) : weapon(f, b, kind, { side: i && o.hold === 'pair' ? 'L' : BOWS[kind] ? 'L' : 'R', wide: o.wide, people });
    return o;
}

const prefixed = (pose, k) => k ? Object.fromEntries(Object.entries(pose).map(([name, v]) => [k + name, v])) : pose;
const namesWith = (rig, k) => Object.fromEntries(Object.entries(rig.index).filter(([name]) => name.startsWith(k)).map(([name, i]) => [name.slice(k.length), i]));
const seated = (pose, k = '') => { const { hips, ...rest } = pose; return prefixed({ ...rest, ...RIDE, hips: seatedHips(hips) }, k); };
const gearFor = (o, i = 0) => gearOf(o.arms?.[i] || '', o.wide);

// ------------------------------------------------------------------- on foot

const TOOLS = { chop: 'toolAxe', mine: 'toolPick', hammer: 'toolHammer', reap: 'toolSickle', carry: 'toolSack' };

function foot(people, type) {
    const rig = new Rig(), f = workshop.form(type.length * 13 + people.length), o = WARDROBE[people][type] || WARDROBE[people].militia, hold = o.hold || 'arms', run = o.run ?? 0.3;
    personBones(rig); gearBones(rig, o.arms);
    const b = rig.index, worker = type === 'villager', gear = gearFor(o), tool = kind => gearOf(kind === 'chop' ? people === 'warlike-clan' ? 'greataxe' : 'woodaxe' : kind, o.wide);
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
        idle: { seconds: 3.2, pose: t => shown(personIdle(hold, t, gear)) },
        walk: { seconds: 0.9, pose: t => shown(personWalk(hold, t, { run, gear })) },
        attack: { seconds: 1.1, fps: 44, pose: t => shown(personAttack(o.attack || 'swing', t, gear), 'toolHammer') },
        climb: { seconds: 1.5, pose: t => shown(personClimb(t)) },
        descend: { seconds: 1.2, pose: t => shown(personDescend(t)) },
        die: { seconds: 1, loop: false, pose: t => shown(personFall(t, hold, gear)) }
    };
    if (worker) {
        for (const kind of ['chop', 'mine', 'hammer', 'reap']) clips[kind] = { seconds: { chop: 1, mine: 1.15, hammer: 0.75, reap: 1.5 }[kind], fps: 32, pose: t => shown(personWork(kind, t, tool(kind)), TOOLS[kind]) };
        // Hunting with the axe, kneeling over the kill, and a haunch of meat on the shoulder
        clips.hunt = { seconds: 1.1, fps: 44, pose: t => shown(personAttack('swing', t, tool('chop')), 'toolAxe') };
        clips.butcher = { seconds: 1.6, pose: t => shown(personWork('butcher', t, tool('reap')), 'toolSickle') };
        clips.haul = { seconds: 0.95, pose: t => shown({ ...personWalk('arms', t, { run: 0.1, lean: 0.2 }), armR: [-2.2, 0, 0.25], handR: [-1.75] }) };
        // The first tools of a field and a shore, held but drawn apart (js/render/crafts.mjs), and both hands on a plough
        for (const [kind, seconds] of [['dig', 1.5], ['scatter', 1.4], ['spear', 3.4], ['cast', 5.2]]) clips[kind] = { seconds, pose: t => shown(personWork(kind, t, gearOf('', o.wide))) };
        clips.drive = { seconds: 0.95, pose: t => shown(personWalk('stilts', t, { run: 0.1, lean: 0.2, gear: gearOf('', o.wide) })) };
        // Between the shafts of a cart, both hands behind
        clips.pull = { seconds: 0.95, pose: t => shown({ ...personWalk('arms', t, { run: 0.1, lean: 0.2 }), armR: [0.62, 0, 0.16], armL: [0.62, 0, -0.16], handR: [-0.12], handL: [-0.12] }) };
        const up = people === 'emirate' ? { armR: [-2.7, 0, 0.1], handR: [-0.5] } : people === 'warlike-clan' ? { armR: [-2.1, 0, 0.3], handR: [-1.5], armL: [-2.1, 0, 0.3], handL: [-1.5] } : {};
        clips.carry = { seconds: 0.95, pose: t => { const p = personWalk('arms', t, { run: 0.1, lean: people === 'emirate' ? 0.02 : 0.24 }); return shown({ ...p, ...up }, 'toolSack'); } };
    }
    if (type === 'priest') {
        clips.pray = { seconds: 4.6, pose: t => personWork('pray', t, gear) };
        clips.heal = { seconds: 2.4, pose: t => personWork('heal', t, gear) };
    }
    return { f, rig, clips, grip: b.gripR, height: 47 * (o.wide > 1.1 ? 1.04 : 1), radius: 15, stride: personStride(run), carryStride: personStride(0.1), scale: o.wide > 1.12 ? 1.1 : 1 };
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
    const { kind, seat, z, look, s = 1 } = MOUNTS[people], rig = new Rig(), f = workshop.form(kind.length * 17), o = WARDROBE[people].rider;
    beastBones(rig, kind); const mountBones = { ...rig.index };
    personBones(rig, 'body', 0, seat, z, 'r.'); const gear = gearFor(o), march = people === 'kingdom' || people === 'emirate' ? 'couch' : o.hold;
    beast(f, mountBones, kind, look);
    f.at(0, seat, z, () => dress(f, namesWith(rig, 'r.'), people, 'rider'));
    return { f, rig, scale: s, height: seat + 48, radius: BEASTS[kind].l + 8, stride: beastStride(kind, 0.85), tilt: 0.8, clips: {
        idle: { seconds: 3.4, pose: t => ({ ...beastIdle(kind, t), ...seated(personIdle(o.hold, t, gear), 'r.') }) },
        walk: { seconds: 0.8, pose: t => ({ ...beastGait(kind, t, 0.85), ...seated({ ...personIdle(march, 0.1, gear), chest: [0.17 + cos(t * TAU - 1.6) * 0.06, 0, 0], head: [-0.08 - cos(t * TAU - 1.6) * 0.04, 0, 0], cape: [0.95 + sin(t * TAU + 0.6) * 0.14] }, 'r.') }) },
        attack: { seconds: 1.1, fps: 44, pose: t => ({ ...beastAttack(kind, t), ...prefixed(personAttack(o.attack, t, gear, true), 'r.') }) },
        die: { seconds: 1.15, loop: false, pose: t => ({ ...beastFall(kind, t), ...seated({ ...personIdle(o.hold, 0, gear), chest: [0.5 * t, 0, -0.3 * t], armR: [-1 * t, 0, 1.2 * t], armL: [-0.7 * t, 0, 1.1 * t] }, 'r.') }) } } };
}

function elephant() {
    const rig = new Rig(), f = workshop.form(71); beastBones(rig, 'elephant'); const b = { ...rig.index };
    personBones(rig, 'neck', 0, 46, 22, 'm.'); personBones(rig, 'body', 0, 60, -9, 'a.'); gearBones(rig, WARDROBE.emirate.archer.arms, 'a.', 0, 60, -9); personBones(rig, 'body', 0, 60, -2, 'c.');
    beast(f, b, 'elephant', { cloth: 24, plates: 0xcaa45a, tusks: true, bells: true });
    workshop.engine(f, rig, 'howdah'); const bow = gearFor(WARDROBE.emirate.archer), spear = gearOf('longspear');
    f.at(0, 46, 22, () => dress(f, namesWith(rig, 'm.'), 'emirate', 'crew')); f.at(0, 60, -9, () => dress(f, namesWith(rig, 'a.'), 'emirate', 'archer')); f.at(0, 60, -2, () => dress(f, namesWith(rig, 'c.'), 'emirate', 'militia', ['longspear']));
    const crew = t => ({ ...seated(personIdle('arms', t), 'm.'), ...prefixed(personIdle('bow', t), 'a.'), ...prefixed(personIdle('spear', t, spear), 'c.') });
    return { f, rig, height: 128, radius: 40, stride: beastStride('elephant', 0.1), tilt: 0.8, stomp: true, scale: 1.08, clips: {
        idle: { seconds: 4, pose: t => ({ ...beastIdle('elephant', t), ...crew(t) }) }, walk: { seconds: 1.5, pose: t => ({ ...beastGait('elephant', t, 0.14), ...crew(t) }) },
        attack: { seconds: 1.5, fps: 36, pose: t => ({ ...beastAttack('elephant', t), ...seated(personIdle('arms', t), 'm.'), ...prefixed(personAttack('shoot', t, bow), 'a.'), ...prefixed(personAttack('thrust', t, spear), 'c.') }) },
        die: { seconds: 1.8, loop: false, pose: t => ({ ...beastFall('elephant', t), ...crew(0) }) } } };
}

// ------------------------------------------------------------------- engines

// Bones every wheeled engine shares. The bodies themselves: scripts/figures/engines.mjs.
function chassis(rig, { r = 12, front = 30, back = -30 }) { rig.bone('base', null, 0, 0, 0); rig.bone('axleF', 'base', 0, r, front); rig.bone('axleB', 'base', 0, r, back); }
const mixed = (a, b, t) => a + (b - a) * t;
const rolling = t => ({ axleF: [t * TAU], axleB: [t * TAU], base: [0, 0, sin(t * TAU * 2) * 0.008, 0, abs(sin(t * TAU)) * 0.7, 0] });
const wreck = t => ({ base: [0.05 * ramp(0, 0.6, t), 0, 0.24 * ramp(0, 0.7, t), 0, -9 * ramp(0, 0.8, t), 0], axleF: [0, 0, 0, 0, -4 * t, 6 * t], axleB: [0, 0, 0.2 * t, 0, -4 * t, 0] });

function addCrew(rig, f, people, spots, role = 'crew', size = 1) { spots.forEach(([x, y, z, ry = 0], i) => { const k = `c${i}.`; rig.bone(k + 'at', 'base', x, y, z); personBones(rig, k + 'at', x, y, z, k); gearBones(rig, WARDROBE[people][role].arms, k, x, y, z); f.at(x, y, z, () => dress(f, namesWith(rig, k), people, role)); rig.turn = { ...rig.turn, [k + 'at']: [0, ry, 0, 0, 0, 0, size] }; }); return spots.length; }
const crewPose = (rig, n, pose) => Object.assign({ ...rig.turn }, ...Array.from({ length: n }, (_, i) => prefixed(pose(i), `c${i}.`)));

function engineClips(rig, crew, attackPose, { seconds = 2.5, idle = {}, work = 'winch', march = 'arms' } = {}) {
    return { idle: { seconds: 3, pose: t => ({ ...idle, ...crewPose(rig, crew, i => personIdle('arms', (t + i * 0.37) % 1)) }) }, walk: { seconds: 1.5, pose: t => ({ ...idle, ...rolling(t), ...crewPose(rig, crew, i => personWalk(march, (t * 2 + i * 0.4) % 1, { run: 0.05, lean: 0.3 })) }) },
        attack: { seconds, pose: t => ({ ...idle, ...attackPose(t), ...crewPose(rig, crew, i => personWork(work, (t * 3 + i * 0.5) % 1)) }) },
        die: { seconds: 1.2, loop: false, pose: t => ({ ...idle, ...wreck(t), ...crewPose(rig, crew, () => personFall(t)) }) } };
}
// Throwing arm: free swing, rebound, then the crew winds it down.
const throwArm = (t, low, high) => t < 0.05 ? high * 0.86 + (high - high * 0.86) * ramp(0, 0.05, t) : t < 0.2 ? high + sin((t - 0.05) * 50) * 0.16 * (1 - (t - 0.05) / 0.15) : t < 0.9 ? high + (low - high) * ramp(0.26, 0.9, t) : t < 0.975 ? low : low + (high * 0.86 - low) * ((t - 0.975) / 0.025) ** 2;

function trebuchet(manned = true) {
    const rig = new Rig(), f = workshop.form(81), wheels = { r: 11, w: 26, front: 34, back: -36, width: 4.6, colour: 0x7a5836, spokes: 8 }; chassis(rig, wheels);
    rig.bone('arm', 'base', 0, 78, 6); rig.bone('weight', 'arm', 0, 78, 26); rig.bone('sling', 'arm', 0, 78, -72); workshop.engine(f, rig, 'trebuchet', { wheels });
    const n = manned && addCrew(rig, f, 'kingdom', [[-32, 0, -34, 1.2], [32, 0, -28, -1.2]]), pose = a => ({ arm: [a], weight: [-a], sling: [a > 0.2 ? 1.2 - a * 0.4 : 0, 0, 0, 0, 0, 0, a > 0.4 ? 0.01 : 1] });
    return { f, rig, height: 112, radius: 40, stride: 70, tilt: 1, clips: engineClips(rig, n, t => pose(throwArm(t, -0.62, 1.62)), { seconds: 3, idle: pose(1.5) }) };
}

function hammerhead(manned = true) {
    const rig = new Rig(), f = workshop.form(83), wheels = { r: 13, w: 25, front: 27, back: -27, colour: 0x5a4331, width: 6.4, solid: true, studs: true }; chassis(rig, wheels);
    rig.bone('arm', 'base', 0, 27, -6); rig.bone('load', 'arm', 0, 27, -58); workshop.engine(f, rig, 'hammerhead', { wheels });
    const n = manned && addCrew(rig, f, 'warlike-clan', [[-34, 0, -22, 1.3], [34, 0, -14, -1.3]]), pose = a => ({ arm: [a], load: [0, 0, 0, 0, 0, 0, a > 0.5 ? 0.01 : 1] });
    return { f, rig, height: 92, radius: 36, stride: 80, tilt: 1, clips: engineClips(rig, n, t => pose(throwArm(t, 0.02, 1.42)), { seconds: 2.5, idle: pose(0.02) }) };
}

function midnightBell(manned = true) {
    const rig = new Rig(), f = workshop.form(85), wheels = { r: 14, w: 24, front: 28, back: -28, colour: 0x4a4250, spokes: 10, width: 3.8, iron: 0x77798a }; chassis(rig, wheels);
    rig.bone('bell', 'base', 0, 92, 8); rig.bone('arm', 'base', 0, 34, -10); rig.bone('load', 'arm', 0, 34, -62); workshop.engine(f, rig, 'midnightBell', { wheels });
    const n = manned && addCrew(rig, f, 'night-court', [[-32, 0, -30, 1.2], [32, 0, 14, -1.4]]), pose = (a, bell = 0) => ({ arm: [a], bell: [bell], load: [0, 0, 0, 0, 0, 0, a > 0.5 ? 0.01 : 1] });
    const clips = engineClips(rig, n, t => pose(throwArm(t, -0.08, 1.2), sin(t * TAU * 2) * 0.6 * (1 - t * 0.8)), { seconds: 2.6, idle: pose(-0.08) }); clips.walk = { ...clips.walk, pose: (inner => t => ({ ...inner(t), bell: [sin(t * TAU) * 0.12] }))(clips.walk.pose) };
    return { f, rig, height: 158, radius: 36, stride: 88, tilt: 1, clips };
}

function walkingKeep(manned = true) {
    const rig = new Rig(), f = workshop.form(87), wheels = { r: 10, w: 31, front: 36, back: -36, colour: 0x6d4b30, width: 5, solid: true }; chassis(rig, wheels); rig.bone('ram', 'base', 0, 26, 0); workshop.engine(f, rig, 'walkingKeep', { wheels });
    const blow = t => ({ ram: [0, 0, 0, 0, 0, keys([[0, { v: [24] }], [0.1, { v: [20] }], [0.45, { v: [0] }], [0.86, { v: [-22] }], [1, { v: [24] }]], t).v[0]], base: [0, 0, 0, 0, 0, t < 0.2 ? -sin(t * 5 * PI) * 2.4 : 0] });
    return { f, rig, height: 108, radius: 44, stride: 62, tilt: 1, clips: engineClips(rig, 0, blow, { seconds: 1.5 }) };
}

// A bolt thrower with each people's own silhouette.
function boltThrower(people) {
    const rig = new Rig(), f = workshop.form(89 + people.length), wheels = { r: 13, w: 18.6, front: 8, back: -24, width: 3.6, spokes: people === 'night-court' ? 10 : 8, solid: people === 'warlike-clan', iron: people === 'night-court' ? 0x77798a : 0x46484e, colour: { kingdom: 0x7a5836, emirate: 0x9a6b3a, 'iron-host': 0x8d3226, 'night-court': 0x4a4250, 'warlike-clan': 0x5a4331 }[people] };
    chassis(rig, wheels); rig.bone('bowR', 'base', -8, 36, 20); rig.bone('bowL', 'base', 8, 36, 20); rig.bone('slide', 'base', 0, 38, 18); workshop.engine(f, rig, 'boltThrower', { people, wheels });
    const n = addCrew(rig, f, people, [[0, 0, -48, 0]]), pose = (draw, bolt = 1) => ({ bowR: [0, -0.45 * draw, 0], bowL: [0, 0.45 * draw, 0], slide: [0, 0, 0, 0, 0, -12 * draw, bolt] });
    return { f, rig, height: 62, radius: 30, stride: 82, tilt: 1, clips: engineClips(rig, n, t => pose(t < 0.06 ? 1 - ramp(0, 0.05, t) * 1.15 : t < 0.2 ? -0.15 : ramp(0.25, 0.85, t), t > 0.6 ? 1 : 0.01), { seconds: 1.6, idle: pose(1) }) };
}

// ------------------------------------------------------------------ vehicles

function drawn(people, { kind, count = 2, gap = 24, at = 74, s = 1, look = {}, wheels, crew = [], role = 'crew', pose = 'idle', height, radius, seconds = 1.2, walkSpeed = 0.4, extra = null, rigExtra = null }) {
    const rig = new Rig(), f = workshop.form(91 + people.length); chassis(rig, wheels); rigExtra?.(rig);
    const teams = Array.from({ length: count }, (_, i) => `b${i}.`);
    teams.forEach((k, i) => { const x = count === 1 ? 0 : (i - (count - 1) / 2) * gap; rig.bone(k + 'at', null, x, 0, at); beastBones(rig, kind, k + 'at', x, 0, at, s, k); f.at(x, 0, at, () => beast(f, namesWith(rig, k), kind, look), { s }); });
    f.bone(rig.index.base); const hitch = BEASTS[kind].h * s, ahead = at + BEASTS[kind].l * s * 0.6; f.use(0x6b4a2e, 'planks'); for (const x of count === 1 ? [-gap / 2, gap / 2] : [0]) f.rod([[x, wheels.r + 4, wheels.front - 6], [x, mixed(wheels.r + 4, hitch, 0.35), (wheels.front + at) / 2], [x, hitch, ahead]], [2.1, 1.8, 1.4], 7); if (count > 1) f.rod([[-gap * 0.72, hitch + 1, ahead - 2], [-gap * 0.36, hitch + 3.4, ahead], [0, hitch + 1.4, ahead + 1], [gap * 0.36, hitch + 3.4, ahead], [gap * 0.72, hitch + 1, ahead - 2]], 1.6, 7);
    workshop.engine(f, rig, `wagon-${people}`, { people, wheels }); f.bone(rig.index.base);
    const n = addCrew(rig, f, people, crew, role), o = WARDROBE[people][role], gear = gearFor(o), mix = fn => Object.assign({}, ...teams.map((k, i) => fn(k, i))), sit = (i, p) => crew[i][4] ? seated(p) : p;
    return { f, rig, height, radius, stride: beastStride(kind, walkSpeed) * s, tilt: 0.9, clips: {
        idle: { seconds: 3.4, pose: t => ({ ...mix((k, i) => beastIdle(kind, (t + i * 0.3) % 1, k)), ...crewPose(rig, n, i => sit(i, personIdle(o.hold || 'arms', t, gear))), ...extra?.(t, 0) }) },
        walk: { seconds: 0.95, pose: t => ({ ...rolling(t), ...mix((k, i) => beastGait(kind, t, walkSpeed, k, i * 0.22, s)), ...crewPose(rig, n, i => sit(i, personIdle(o.hold || 'arms', t, gear))), ...extra?.(t, 1) }) },
        attack: { seconds, fps: 36, pose: t => ({ ...mix((k, i) => beastIdle(kind, (t + i * 0.3) % 1, k)), ...crewPose(rig, n, i => sit(i, crew[i][4] ? personIdle('arms', t) : personAttack(o.attack || 'shoot', t, gear))), ...extra?.(t, 2) }) },
        die: { seconds: 1.3, loop: false, pose: t => ({ ...wreck(t), ...mix(k => beastFall(kind, t, k, s)), ...crewPose(rig, n, () => personFall(t, o.hold, gear)), ...extra?.(0, 0) }) } } };
}

const vehicles = {
    kingdom: () => drawn('kingdom', { kind: 'horse', at: 76, gap: 25, look: { saddle: 0x6d3c22, reins: true, cloth: 4 }, wheels: { r: 12, w: 27, front: 27, back: -27, width: 5, colour: 0x7a5836, spokes: 8 }, crew: [[-11, 78, 8, 0.3], [11, 78, -6, -0.3], [0, 78, -16, 0]], role: 'archer', height: 128, radius: 50 }),
    emirate: () => drawn('emirate', { kind: 'camel', at: 66, gap: 25, look: { cloth: 4, reins: true, bells: true }, wheels: { r: 15, w: 22, front: -6, back: -7, colour: 0xa5713f, spokes: 10, width: 3.2, iron: 0xb98a3a }, crew: [[-7, 20, 3, 0.2], [8, 20, -11, -0.2]], role: 'archer', walkSpeed: 0.75, height: 100, radius: 46, seconds: 0.9 }),
    'iron-host': () => drawn('iron-host', { kind: 'boar', s: 1.15, at: 70, gap: 30, look: { plates: 0x63686e, reins: true }, wheels: { r: 12, w: 28, front: 24, back: -24, colour: 0x6d4b30, width: 5.4, solid: true }, crew: [[-10, 19, 10, 0.3], [10, 19, -12, -0.3]], role: 'crossbowman', walkSpeed: 0.3, height: 78, radius: 46, seconds: 1.3 }),
    'night-court': () => drawn('night-court', { kind: 'horse', at: 70, gap: 25, look: { coat: 0x2d2b36, dark: 0x1c1a22, plates: 0x4a4b5a, reins: true }, wheels: { r: 15, w: 22, front: 25, back: -27, colour: 0x4a4250, spokes: 12, width: 3, iron: 0x77798a }, crew: [[0, 27, 29, 0, true], [0, 22, -41, 0]], role: 'crossbowman', walkSpeed: 0.5, height: 116, radius: 46, rigExtra: rig => rig.bone('mirror', 'base', 0, 92, -4), extra: (t, mode) => ({ mirror: [0, t * TAU * (mode === 2 ? 2 : 1), 0] }) }),
    'warlike-clan': () => drawn('warlike-clan', { kind: 'bear', count: 1, s: 1.12, gap: 26, at: 72, look: { reins: true, bells: true, saddle: 0x7a5a3a }, wheels: { r: 14, w: 27, front: 25, back: -25, colour: 0x6b4d33, width: 6.4, solid: true }, crew: [[-10, 20, 17, 0.2], [12, 20, -4, -0.2]], role: 'crewThrow', walkSpeed: 0.35, height: 104, radius: 46, seconds: 1.3, rigExtra: rig => rig.bone('hook', 'base', 0, 92, 6), extra: t => ({ hook: [sin(t * TAU) * 0.12, 0, cos(t * TAU) * 0.08] }) })
};
WARDROBE['warlike-clan'].crewThrow = { ...WARDROBE['warlike-clan'].crew, arms: ['javelin'], hold: 'spear', attack: 'throw', hat: 'horns', hatColour: 0x8d9196 };

// --------------------------------------------------------------------- ships

// Beam, and how far bow and stern rise. The hulls themselves: scripts/figures/ships.mjs.
const SHIPS = {
    kingdom: { prow: 0.45, stern: 0.6, beam: 1.15 }, emirate: { prow: 0.9, stern: 0.55, beam: 0.92 }, 'iron-host': { prow: 0.5, stern: 0.9, beam: 1.2 },
    'night-court': { prow: 0.7, stern: 0.9, beam: 0.95 }, 'warlike-clan': { prow: 1.25, stern: 1.15, beam: 0.86 }
};
const LENGTHS = { fishingBoat: 70, transportSmall: 88, transportLarge: 134, warship: 156 }, SAILORS = 0.74;
// On the water a ship is drawn so much larger that her crew are as tall as anyone ashore.
// js/sailing.js has the hulls at that size.
const AFLOAT = 1 / SAILORS;

function ship(people, type) {
    const look = SHIPS[people], L = LENGTHS[type], big = L > 100, B = L * 0.27 * look.beam, H = big ? 21 : 13, rig = new Rig(), f = workshop.form(97 + type.length + people.length), war = type === 'warship', deck = H * 0.62;
    const mastTop = !big ? 0 : people === 'kingdom' ? L * 0.72 : people === 'warlike-clan' ? L * 0.62 : people === 'iron-host' && war ? L * 0.5 : 0, oars = people === 'warlike-clan' || (war && people !== 'kingdom' && people !== 'night-court') || type === 'transportSmall' ? Math.round(L / 19) : 0;
    rig.bone('base', null, 0, 0, 0); rig.bone('hull', 'base', 0, 0, 0); rig.bone('sail', 'hull', 0, deck, 0); rig.bone('oarsR', 'hull', -B * 0.5, H, 0); rig.bone('oarsL', 'hull', B * 0.5, H, 0); rig.bone('net', 'hull', B * 0.3, deck + 16, L * 0.12);
    workshop.ship(f, rig, people, type, { L, B, H, deck, oars, mastTop, ...look });
    // People on deck
    const spots = { fishingBoat: [[0, deck - 2, -L * 0.2, 0]], transportSmall: [[0, deck - 2, -L * 0.3, 0], [0, deck - 2, L * 0.14, 0]], transportLarge: [[0, deck, L * 0.3, 0.4], [-B * 0.2, deck, -8, 0]], warship: people === 'iron-host' ? [] : [[-B * 0.22, deck, 12, -1.2], [B * 0.22, deck, -14, 1.2], [0, deck, L * 0.27, 0]] }[type];
    const n = addCrew(rig, f, people, spots, war ? 'archer' : 'crew', SAILORS);
    const crew = (t, fn) => crewPose(rig, n, i => fn((t + i * 0.31) % 1)), bob = (t, k = 1) => ({ hull: [sin(t * TAU) * 0.022 * k, 0, sin(t * TAU + 1.2) * 0.035 * k, 0, sin(t * TAU + 0.5) * 1.1 * k, 0], sail: [0, sin(t * TAU) * 0.05, 0] }), row = t => { const a = t * TAU; return { oarsR: [0, sin(a) * 0.3, -max(0, cos(a)) * 0.3], oarsL: [0, -sin(a) * 0.3, max(0, cos(a)) * 0.3] }; }, hold = war ? 'bow' : 'arms', gear = gearFor(WARDROBE[people].archer);
    return { f, rig, vessel: true, scale: AFLOAT, height: (mastTop || L * 0.5) + 14, radius: L * 0.3, length: L, beam: B * 0.5, stride: 120, clips: {
        idle: { seconds: 4.4, pose: t => ({ ...bob(t), net: [0, 0, 0, 0, 12, 0], ...crew(t, u => personIdle(hold, u)) }) },
        walk: { seconds: 2, pose: t => ({ ...bob(t, 1.25), ...row(t), net: [0, 0, 0, 0, 12, 0], ...crew(t, u => personIdle(hold, u)) }) },
        work: { seconds: 3.2, pose: t => ({ ...bob(t), net: [0, sin(t * TAU) * 0.25, 0, 0, keys([[0, { v: [0] }], [0.45, { v: [-4] }], [0.6, { v: [12] }], [0.85, { v: [12] }], [1, { v: [0] }]], t).v[0], 0], ...crew(t, u => personWork('reap', u)) }) },
        attack: { seconds: 2.4, fps: 32, pose: t => ({ ...bob(t), hull: [sin(t * TAU) * 0.02, 0, sin(t * 22) * 0.1 * max(0, 1 - t * 3), 0, -sin(t * 14) * 1.6 * max(0, 1 - t * 3), 0], ...crew(t, u => personAttack('shoot', u, gear)) }) },
        die: { seconds: 2.6, loop: false, pose: t => ({ hull: [-0.34 * ramp(0, 1, t), 0, 0.95 * ramp(0.1, 1, t), 0, -26 * ramp(0.1, 1, t), 0], sail: [0.25 * t, 0, 0.3 * t], net: [0], ...crew(0, () => personFall(t)) }) } } };
}

// ------------------------------------------------------------------- library

const VESSELS = new Set(['transportSmall', 'transportLarge', 'warship', 'fishingBoat']);
const SIEGE = { kingdom: trebuchet, emirate: elephant, 'iron-host': walkingKeep, 'night-court': midnightBell, 'warlike-clan': hammerhead };
const library = new Map();

// Riderless animals, engines without a crew and the rest of a yard: scripts/figures/yard.mjs.
// They only ever stand about, so one clip is enough.
export const YARD = { kingdom: ['mount', 'engine', 'dummy', 'hen'], emirate: ['mount', 'tusker', 'dummy'], 'iron-host': ['mount', 'engine', 'dummy'], 'night-court': ['mount', 'dummy'], 'warlike-clan': ['mount', 'engine', 'dummy', 'sheep'] };
const still = clips => ({ idle: clips.idle });
function grazing(kind, look, s = 1) {
    const rig = new Rig(), f = workshop.form(kind.length * 17 + 5); beastBones(rig, kind); beast(f, { ...rig.index }, kind, look); const low = { horse: 1.05, camel: 0.9, bear: 0.5, boar: 0.35, wolf: 0.3, elephant: 0.2 }[kind];
    // Head down to the ground, a look round, down again
    const dip = t => ramp(0.08, 0.2, t) - ramp(0.46, 0.58, t);
    return { f, rig, scale: s, height: BEASTS[kind].h + 14, radius: BEASTS[kind].l, stride: beastStride(kind, 0.3), clips: { walk: { seconds: 0.9, pose: t => beastGait(kind, t, 0.3) }, idle: { seconds: 9, pose: t => { const p = beastIdle(kind, t * 3 % 1), d = dip(t), [a = 0, b = 0, c = 0] = p.neck || [], [x = 0, y = 0, z = 0] = p.skull || []; return { ...p, neck: [a + low * d, b * (1 - d) + sin(t * TAU) * 0.22 * (1 - d), c], skull: [x - low * 0.28 * d + (d > 0.9 ? sin(t * TAU * 12) * 0.04 : 0), y, z] }; } } } };
}
function yardThing(name, people) {
    if (name === 'tusker') return grazing('elephant', { cloth: 24, plates: 0xcaa45a, tusks: true }, 1);
    if (name === 'mount') {
        const { kind, s = 1 } = MOUNTS[people], mount = grazing(kind, { loose: true }, s);
        return { ...mount, kind, body: mount.rig.index.body };
    }
    if (name === 'engine') { const made = SIEGE[people](false); return { ...made, clips: still(made.clips) }; }
    const rig = new Rig(), f = workshop.form(7 + name.length), small = name === 'hen' ? 1 : 0; rig.bone('body', null, 0, 0, 0); if (name !== 'dummy') rig.bone('head', 'body', 0, small ? 5 : 15.6, small ? 2 : 8); workshop.yard(f, { ...rig.index }, name, people);
    const pose = t => name === 'dummy' ? {} : { head: [small ? (abs(sin(t * TAU * 2)) > 0.8 ? 1.1 : 0) * (t < 0.5 ? 1 : 0) : (ramp(0.1, 0.2, t) - ramp(0.6, 0.7, t)) * 0.75, sin(t * TAU) * 0.3, 0] };
    return { f, rig, height: name === 'dummy' ? 50 : 20, radius: 12, stride: 40, clips: { idle: { seconds: small ? 3 : 7, pose } } };
}

// The mesh as it stands in one frame, without bones
function frozen(geometry, { data, width }, row) {
    const shape = geometry.toNonIndexed(), { position: P, normal: N, skin: S } = shape.attributes, at = new Float32Array(P.count * 3), face = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
        const w = S.getZ(i) / 255, v = [P.getX(i), P.getY(i), P.getZ(i)], n = [N.getX(i), N.getY(i), N.getZ(i)];
        for (const [bone, k] of [[S.getX(i), w], [S.getY(i), 1 - w]]) { if (!k) continue; const o = (row * width + bone * 3) * 4; for (let r = 0; r < 3; r++) { const m = o + r * 4, turn = q => data[m] * q[0] + data[m + 1] * q[1] + data[m + 2] * q[2]; at[i * 3 + r] += (turn(v) + data[m + 3]) * k; face[i * 3 + r] += turn(n) * k; } }
    }
    shape.deleteAttribute('skin'); shape.setAttribute('position', new THREE.BufferAttribute(at, 3)); shape.setAttribute('normal', new THREE.BufferAttribute(face, 3)); shape.computeBoundingBox(); shape.computeBoundingSphere();
    return shape;
}

export function describeFigure(type, people) {
    return isGame(type) && people.startsWith('wild-') ? describeGame(type) : YARD[people]?.includes(type) ? yardThing(type, people) : VESSELS.has(type) ? ship(people, type) : type === 'cavalry' ? mounted(people) : type === 'vehicle' ? vehicles[people]() : type === 'catapult' ? SIEGE[people]() : type === 'ballista' ? boltThrower(people) : foot(people, type);
}

// The same points with other faces between them
function faces(shape, list) {
    const made = new THREE.BufferGeometry();
    for (const name in shape.attributes) made.setAttribute(name, shape.attributes[name]);
    made.boundingBox = shape.boundingBox; made.boundingSphere = shape.boundingSphere;
    return made.setIndex(new THREE.BufferAttribute(list, 1));
}
const outside = ({ index, attributes: { skin } }, inner) => { const kept = [], list = index.array; for (let i = 0; i < list.length; i += 3) if (!inner.has(skin.getX(list[i]))) kept.push(list[i], list[i + 1], list[i + 2]); return list.constructor.from(kept); };
// The fine faces, then the light ones: the picture draws the first, the shadow map the second.
function castLightly(shape, near, far) {
    const both = new near.constructor(near.length + far.length); both.set(near); both.set(far, near.length);
    const made = faces(shape, both); made.setDrawRange(0, near.length); made.userData.shadow = [near.length, far.length];
    return made;
}

// Rig, clips and measures at once. When its file has arrived: `geometry` and `distant`, all of it,
// fine and light, and `alive` and `aliveDistant`, what is drawn of a living one.
export function figureModel(type, people) {
    const key = people + type;
    if (!library.has(key)) {
        const { f, rig, clips, inner, ...rest } = describeFigure(type, people), { texture, rows } = rig.bake(clips), figure = { ...rest, type, geometry: null, distant: null, clips: texture, rows, wheeled: 'axleF' in rig.index };
        figure.posed = (light = false) => frozen(light ? figure.aliveDistant : figure.geometry, texture.image, rows.idle[0]);
        library.set(key, figure);
        figure.ready = sculptures(type === 'priest' ? 'priest-' + people : people).then(shapes => { const shape = shapes.get(type); figure.geometry = shape.near; figure.distant = shape.far;
            // What is drawn of the living: game without its insides, which only a carcass shows.
            const [near, far] = [shape.near, shape.far].map(part => inner ? outside(part, inner) : part.index.array);
            figure.alive = castLightly(shape.near, near, far);
            figure.aliveDistant = inner ? faces(shape.far, far) : shape.far; return figure; });
        figure.ready.catch(error => console.error(error));
    }
    return library.get(key);
}

// ---------------------------------------------------------------- performance

const STRIKES = { chop: 'wood', mine: 'stone', hammer: 'build', reap: 'food', butcher: 'food' }, STRIDES = new Set(['walk', 'carry', 'haul', 'pull', 'drive', 'climb', 'descend', 'run', 'f.walk', 'f.run']);
const turnTo = (from, to, amount) => { let gap = (to - from) % TAU; if (gap > PI) gap -= TAU; if (gap < -PI) gap += TAU; return from + gap * min(1, amount); };

// Turns what the simulation says about a unit into a clip, a phase and a pose.
export class Performer {
    constructor(unit, people) {
        Object.assign(this, { unit, people, x: unit.x, z: unit.y, y: 0, heading: ((unit.id * 2.399) % TAU) || 0, tiltX: 0, tiltZ: 0, row: 0, before: 0, blend: 1, phase: (unit.id * 0.37) % 1 || 0, clip: 'idle', walking: false, driftX: 0, driftZ: 0, health: unit.health, hit: -1e9, shown: -1e9, jolt: 0, load: 0, hurt: false, speed: 0, visible: false, seen: 0, cargo: 0 });
    }

    play(name, figure, phase = null) {
        if (!figure.rows[name]) name = name === 'die' ? 'die' : 'idle';
        if (this.clip !== name) { this.before = this.row; this.blend = 0; this.clip = name; if (phase !== null) this.phase = phase; else if (!STRIDES.has(name)) this.phase = 0; }
    }

    step(now, delta, x, z, effects) {
        const aboard = this.board(delta);
        const { unit } = this, figure = figureModel(unit.type, this.people), dx = x - this.x, dz = z - this.z, moved = Math.hypot(dx, dz), { state } = unit;
        this.x = x; this.z = z;
        this.speed += (moved / max(delta, 0.004) - this.speed) * min(1, delta * 8);
        // Being jostled by neighbours is not walking: only a steady drift counts.
        const ease = min(1, delta * 9); this.driftX += (dx / max(delta, 0.004) - this.driftX) * ease; this.driftZ += (dz / max(delta, 0.004) - this.driftZ) * ease;
        const pull = Math.hypot(this.driftX, this.driftZ), moving = moved < 120 && pull > (this.walking ? 7 : 15) && !aboard; this.walking = moving;
        if (moving) this.aim = Math.atan2(this.driftX, this.driftZ);
        if (unit.health < this.health) {
            this.hit = now;
            // Fire and crowds wound many times a second: show a few of those blows, not all.
            if (effects && now - this.shown > 170) { this.shown = now; this.jolt = 1; effects.struck(x, (figure.vessel ? 10 : Terrain.elevation(x, z)) + (figure.vessel || figure.wheeled ? 22 : 27), z, !!(figure.vessel || figure.wheeled)); if (typeof SFX !== 'undefined') SFX.wound(unit, x, z, figure.wild ? 'wild' : figure.vessel || figure.wheeled ? 'wood' : 'body'); }
        }
        this.jolt = max(0, this.jolt - delta * 6);
        const load = unit.gatheredAmount || 0;
        if (effects && this.load > 0 && !load && this.delivering) effects.deliver(x, Terrain.elevation(x, z), z, this.goods);
        if (unit.type === 'villager') this.lookAround(now, x, z); else this.field = null;
        const fishing = this.fishing = state === 'gathering' || state === 'fishing' ? Fishing.viewOf(unit) : null;
        this.delivering = state === 'returning'; this.load = load; if (unit.gatherType) this.goods = unit.gatherType;
        this.health = unit.health; this.hurt = now - this.hit < 3500;
        const target = state === 'attacking' ? unit.target || unit.targetPoint : state === 'gathering' || state === 'fishing' ? unit.targetResource || (fishing?.x !== undefined ? fishing : null) : state === 'building' && unit.buildTargetId ? findBuildingById(unit.buildTargetId) : state === 'praying' || state === 'healing' ? unit.target : null;
        if (!moving && target) this.aim = Math.atan2(target.x + (target.width || 0) / 2 - x, target.y + (target.height || 0) / 2 - z);
        if ((figure.wild || figure.vessel) && unit.heading !== undefined) this.aim = PI / 2 - unit.heading;          // animals and ships know where they are facing
        const faced = this.heading;
        if (this.aim !== undefined) this.heading = turnTo(this.heading, this.aim, delta * (figure.vessel ? 3 : figure.wheeled ? 4.5 : figure.wild ? 16 : figure.tilt ? 7 : 12));
        this.turned = Math.abs(turnTo(0, this.heading - faced, 9));
        const height = figure.vessel ? 0 : this.line ? this.line.h : Terrain.elevation(x, z), rise = height - this.y; this.y = height;
        if (this.line) this.aim = this.line.heading;
        const climbing = (unit.way === 'climb' || unit.way === 'down' || unit.way === 'scramble') && figure.rows.climb;
        if (climbing) this.climb(delta, x, z, unit.way === 'scramble' && figure.rows.descend); else { this.facing = null; if (!figure.tilt && this.tiltX) this.tiltX *= max(0, 1 - delta * 9); }
        this.outX = this.outY = this.outZ = 0; if (climbing && this.lean) { this.outX = this.lean.x; this.outY = this.lean.y; this.outZ = this.lean.z; } else this.lean = null;
        if (!effects) { this.blend = 1; return; }
        if (figure.tilt) {
            const s = sin(this.heading), c = cos(this.heading), e = 16, rise = (px, pz) => (Terrain.elevation(x + px * e, z + pz * e) - Terrain.elevation(x - px * e, z - pz * e)) / (2 * e), k = min(1, delta * 9) ;
            this.tiltX += (-Math.atan(rise(s, c)) * figure.tilt - this.tiltX) * k; this.tiltZ += (Math.atan(rise(c, -s)) * figure.tilt * 0.7 - this.tiltZ) * k;
        }
        let impact = null; const last = this.phase;
        if (state === 'gathering' && unit.targetResource) this.meat = !!unit.targetResource.species;
        this.hauling = false;
        if (climbing) {
            // The holds stay put on the rock: the loop runs on as far as the body has gone along it, backwards on the way down.
            const along = Math.hypot(moved, rise), out = this.facing === 'out' && figure.rows.descend;
            this.play(out ? 'descend' : 'climb', figure); this.phase += out ? along / DESCEND_STEP : unit.way === 'climb' ? along / CLIMB_STEP : -along / CLIMB_STEP;
            if (effects && Math.floor(this.phase * 2) !== Math.floor(last * 2)) effects.debris(x + this.outX, height + 14, z + this.outZ, { count: 1, size: 1.8, speed: 16, spread: 6, colour: 0x9a8f7e, dusty: true });       // a hold crumbles
        } else if (figure.wild) this.roam(now, delta, figure, effects, (this.speed > (this.afoot ? 2 : 4) && moved < 120) || this.turned > delta * 0.25, moved);
        else if (moving) {
            const laden = figure.rows.carry && (unit.gatheredAmount > 0 || state === 'returning'); const cart = unit.type === 'villager' && !this.field ? Carts.inUse(unit) : 0, driving = this.steering();
            this.hauling = !!(laden && this.meat && !cart); this.play(driving ? 'drive' : cart === 1 ? 'pull' : cart ? 'walk' : this.hauling ? 'haul' : laden ? 'carry' : 'walk', figure);
            this.phase += moved / (((laden && cart !== 2 || cart === 1 || driving) && figure.carryStride || figure.stride) * (figure.scale || 1));
        } else if (state === 'attacking') {
            const { reloadMs } = getCivilizationModifiedUnit(unit.type, unit.player), reload = reloadMs || 1000, since = unit.lastAttack == null ? now - (this.began ??= now) : (gameState.gameTime ?? now) - unit.lastAttack;
            this.play(unit.target?.player === 'wild' && figure.rows.hunt ? 'hunt' : 'attack', figure); this.phase = since > reload * 1.6 ? 0.55 : (max(0, since) % reload) / reload; if (this.phase < last - 0.5) impact = figure.stomp ? 'stomp' : figure.vessel || figure.wheeled || (getEffectiveUnitConfig(unit).attackRange || 0) > 110 ? null : 'swing';
        } else {
            const food = (unit.gatherType || target?.resourceType) === 'food', wood = (unit.gatherType || target?.resourceType) === 'wood', name = state === 'building' ? 'hammer' : state === 'gathering' ? (figure.vessel ? 'work' : fishing ? (fishing.level ? 'cast' : 'spear') : this.field && this.field.crop?.phase !== 'ripe' ? (this.steering() ? 'drive' : this.field.crop?.phase === 'sow' && Farms.ploughOf(this.field) ? 'scatter' : 'dig') : wood ? 'chop' : target?.species ? 'butcher' : food ? 'reap' : 'mine') : state === 'fishing' ? 'work' : state === 'praying' ? 'pray' : state === 'healing' ? 'heal' : 'idle';
            if (state === 'healing' && target) effects.mend(target.x, Terrain.elevation(target.x, target.y), target.y, delta);
            this.play(name, figure); if (this.clip !== 'drive') this.phase += delta / figure.rows[this.clip][2]; if (this.phase >= 1 && STRIKES[this.clip]) impact = this.clip; if (this.clip === 'work' && last < 0.55 && this.phase >= 0.55) effects.ripple(x + cos(this.heading) * 26, z - sin(this.heading) * 26, 8, 26, 0.7);
        }
        if (state !== 'attacking') this.began = undefined;
        this.phase -= Math.floor(this.phase);
        const [start, frames] = figure.rows[this.clip]; this.row = start + this.phase * frames; this.blend = min(1, this.blend + delta / 0.16);
        if (impact) this.strike(impact, target, now, effects);
        const cargo = unit.cargo?.length || 0; if (cargo !== this.cargo) { this.cargo = cargo; effects.ripple(x, z, 30, 50); }
    }

    // Which field of one's own a worker stands in, looked up a few times a second
    lookAround(now, x, z) {
        if (now < this.looks) return;
        this.looks = now + 250;
        const farm = this.unit.state === 'gathering' && !this.unit.targetResource ? Farms.at(x, z) : null;
        this.field = farm && farm.player === this.unit.player ? farm : null;
    }
    // Is this the one behind the plough?
    steering() { const crop = this.field?.crop; return !!crop && crop.phase === 'sow' && crop.lead === this.unit.id && Farms.ploughOf(this.field) > 0; }

    // In a lift the height comes from the line it runs on, not from the ground below.
    board(delta) {
        const way = this.unit.way, lift = way?.lift && Lifts.liftOf(way.lift);
        if (!lift) { this.line = null; return false; }
        const course = Lifts.course(lift), before = this.line?.at ?? way.at, at = before + (way.at - before) * min(1, delta * 14), up = way.cabin ? way.cabin % 2 === 1 : way.at >= before - 0.01, { h } = Lifts.place(lift, at);
        this.line = { at, h, heading: Math.atan2(course.ux, course.uy) + (up ? 0 : PI) };
        return !!LIFT_KINDS[lift.people].seats && at > course.from - 2 && at < course.to + 2;
    }

    // Climbing: lying along the rock, facing it, up or down. Down a slope that is not too steep
    // (js/climbing.js decides) one faces out instead and scrambles down.
    climb(delta, x, z, out) {
        const e = 9, gx = (Terrain.elevation(x + e, z) - Terrain.elevation(x - e, z)) / (2 * e), gz = (Terrain.elevation(x, z + e) - Terrain.elevation(x, z - e)) / (2 * e), g = Math.hypot(gx, gz);
        if (g < 0.05) return;
        const slope = Math.atan(g), k = min(1, delta * 7);
        this.facing = out ? 'out' : 'in';
        if (this.facing === 'out') {
            // The clip was worked out on one slope: lean with the difference. The feet stand on the rock.
            this.aim = Math.atan2(-gx, -gz); this.tiltX += (slope - DESCEND_SLOPE * PI / 180 - this.tiltX) * k;
            this.lean = this.lean ? { x: this.lean.x * (1 - k), y: this.lean.y * (1 - k), z: this.lean.z * (1 - k) } : { x: 0, y: 0, z: 0 };
            return;
        }
        // Lying along the rock with the rock FACE in front of the body: stand off along the rock's normal.
        this.aim = Math.atan2(gx, gz); this.tiltX += (PI / 2 - slope - this.tiltX) * k;
        const n = FACE / Math.hypot(gx, 1, gz), want = { x: -gx * n, y: n, z: -gz * n };
        const from = this.lean || { x: 0, y: 0, z: 0 };
        this.lean = { x: from.x + (want.x - from.x) * k, y: from.y + (want.y - from.y) * k, z: from.z + (want.z - from.z) * k };
    }

    // Game: grazes, looks about, walks and runs. The gait follows the speed over ground.
    roam(now, delta, figure, effects, moving, moved) {
        const { unit } = this, { state } = unit, hen = figure.females && unit.id % 3 !== 0, name = clip => hen && figure.rows['f.' + clip] ? 'f.' + clip : clip;
        this.afoot = moving;
        if (moving) {
            // Turning on the spot takes steps too.
            moved = max(moved, this.turned * figure.radius * 0.6);
            const size = figure.scale || 1, run = this.speed > (this.clip.endsWith('run') ? 74 : 92); this.play(name(run ? 'run' : 'walk'), figure);
            this.phase += moved / ((run ? figure.runStride : figure.stride) * size);
            return;
        }
        if (state === 'attacking') {
            const since = (gameState.gameTime ?? now) - (unit.lastAttack ?? -1e9), before = this.phase; this.play(name('attack'), figure);
            this.phase = since > 1500 * 1.6 ? 0.55 : (max(0, since) % 1500) / 1500;
            if (this.phase < before - 0.5 && typeof SFX !== 'undefined') SFX.call(unit.type, this.x, this.z, 0.5);
            return;
        }
        // A cock shows his train now and then.
        const show = figure.rows.display && !hen && (now / 1000 + unit.id * 7.3) % 46 < 8;
        this.play(show ? 'display' : name(state === 'graze' ? 'graze' : 'idle'), figure); this.phase += delta / figure.rows[this.clip][2];
    }

    strike(kind, target, now, effects) {
        const px = this.x + sin(this.heading) * 21, pz = this.z + cos(this.heading) * 21, y = this.y;
        if (kind === 'stomp') { effects.dust(px, pz, { count: 12, size: 20, spread: 24 }); effects.debris(px, y + 4, pz, { count: 6, speed: 90, size: 3.4, dusty: true, colour: effects.soil.getHex() }); return; }
        if (typeof SFX !== 'undefined') SFX.strike(kind, px, pz, target);
        if (kind === 'swing') return effects.swing(this.x, y + 24, this.z, this.heading);
        if (kind === 'chop') { effects.debris(px, y + 17, pz, { count: 9, speed: 72, size: 2.6, stretch: 2.4, colour: 0xcaa06a, spread: 3 }); if (target) { Felling.strikeTree(target, now, this.heading); effects.leaves(target.x + (target.width || 0) / 2, y + 62, target.y + (target.height || 0) / 2, { count: 5 }); } }
        if (kind === 'mine') { const gold = target?.resourceType === 'gold'; effects.sparks(px, y + 12, pz, { count: 7, speed: 85 }); effects.debris(px, y + 12, pz, { count: 8, speed: 68, size: 2.7, spread: 3, colour: gold ? 0xf0c040 : 0x9d988c }); effects.strikePuff(px, y + 10, pz, 0xb9b0a0, 8); }
        if (kind === 'hammer') { effects.sparks(px, y + 15, pz, { count: 5, speed: 62 }); effects.debris(px, y + 15, pz, { count: 3, speed: 52, size: 2.2, stretch: 2, colour: 0xb08a58, spread: 3 }); effects.dust(px, pz, { count: 2, size: 8, spread: 7 }); }
        if (kind === 'butcher') { effects.drops(px, y + 10, pz, { count: 5, speed: 34, up: 46, colour: 0x7a1712, size: 1.5, alpha: 0.8 }); effects.debris(px, y + 9, pz, { count: 2, speed: 34, size: 1.8, colour: 0x9c3a2e, spread: 4 }); }
        if (kind === 'reap') effects.debris(px, y + 10, pz, { count: 6, speed: 46, size: 2, stretch: 2, colour: 0x86a848, spread: 6 });
    }

    fall(age, effects) {
        const figure = figureModel(this.unit.type, this.people), [start, frames, seconds] = figure.rows.die;
        if (this.clip !== 'die') {
            this.play('die', figure);
            if (figure.vessel) { const k = figure.length * figure.scale / 150; effects.explosion(this.x, 14, this.z, 0.9 * k, { scorch: false, dirt: 0 }); effects.splash(this.x, this.z, 1.6 * k); effects.debris(this.x, 14, this.z, { count: 26 * k, size: 7, stretch: 2.8, colour: 0x7a5836, speed: 120, spread: 30 }); }
            else if (figure.wheeled) { effects.debris(this.x, this.y + 24, this.z, { count: 26, size: 6, stretch: 3, colour: 0x7a5836, speed: 110, spread: 22 }); effects.billow(this.x, this.z, 20, { count: 14, size: 18, speed: 80, alpha: 0.7 }); this.burnt = true; }
            else effects.felled(this.x, this.y, this.z, this.heading, figure.tilt ? 1.8 : 1);
        }
        this.row = start + min(0.9999, age / seconds) * frames; this.blend = min(1, age / 0.12);
        if (figure.vessel) { this.y = -max(0, age - 1.6) * 13; const now = effects.now; if (now - (this.bubbled || 0) > 0.4 && age < 6) { this.bubbled = now; effects.ripple(this.x + (Math.random() - 0.5) * 50, this.z + (Math.random() - 0.5) * 50, 26, 70, 0.6); effects.drops(this.x, 3, this.z, { count: 4, speed: 26, up: 60 }); } if (age < 4.5) for (const k of [-0.22, 0.12, 0.3]) effects.blaze(this.x + sin(this.heading) * figure.length * k, this.y + 13, this.z + cos(this.heading) * figure.length * k, 15 * min(1, (4.5 - age) / 2), this.unit.id + k * 9, 1 / 60, { glow: 0.8 }); }
        else if (this.burnt && age > 0.5 && age < 7) effects.blaze(this.x, this.y + 8, this.z, 16 * min(1, age, (7 - age) / 3), this.unit.id, 1 / 60, { glow: 0.8 });
    }
}
