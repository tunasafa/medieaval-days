import { BEASTS } from './rig.mjs';

// Meshes for people, their clothes and arms, and for animals. Each part is
// tagged with the bone that moves it. Figures face +z; their right is -x.

const METAL = 0xaeb4bb, DARK = 0x3a3a40, WOOD = 0x7d5834, GOLD = 0xd9a83e;

export function person(f, b, o = {}) {
    const { skin = 0xc99a73, shirt = 0xb7a27c, shirtTeam = 0, legs = 0x5b4a3a, boots = 0x3b2d22, skirt = 0, skirtColour = shirt, skirtTeam = shirtTeam, armour = null, armourColour = METAL, sleeves = shirt, gloves = null,
        hair = 0x4a3222, beard = 0, belt = 0x3f2c1d, wide = 1, robe = false, sleeveTeam = shirtTeam } = o;
    const plate = { mail: 'scale', plate: 'metal', lamellar: 'scale', leather: 'cloth', fur: 'fur' }[armour];
    f.bone(b.hips);
    f.use(armour === 'plate' ? armourColour : skirtColour, armour === 'plate' ? 'metal' : 'cloth', { team: armour === 'plate' ? 0 : skirtTeam });
    f.at(0, 0, 0, () => f.lathe(0, 0, 0, [[0, 18.6], [4.9 * wide, 19.4], [5.4 * wide, 22], [5.1 * wide, 25]], { seg: 10 }), { sz: 0.74 });
    if (skirt) f.use(skirtColour, 'cloth', { team: skirtTeam }).at(0, 0, 0, () => f.lathe(0, 0, 0, [[(robe ? 6.2 : 7) * wide + skirt * 0.1, 22 - skirt], [6 * wide, 22 - skirt * 0.45], [5.2 * wide, 23.5]], { seg: 12 }).lathe(0, 0, 0, [[5 * wide, 23], [5.8 * wide, 22 - skirt * 0.45], [(robe ? 6 : 6.8) * wide + skirt * 0.1, 22 - skirt]], { seg: 12 }), { sz: 0.82 });
    f.use(belt, 'cloth').at(0, 0, 0, () => f.cyl(0, 22.6, 0, 5.7 * wide, 2, { seg: 10, cap: false }), { sz: 0.8 }).use(GOLD, 'metal').box(0, 22.5, 4.7 * wide, 2.2, 2.2, 0.7);
    for (const [side, m] of [['R', -1], ['L', 1]]) {
        f.bone(b['leg' + side]).use(armour === 'plate' ? armourColour : legs, armour === 'plate' ? 'metal' : 'cloth').beam([m * 3 * wide, 21, 0], [m * 3.4, 11, 0], 3.2 * wide, 2.5, 7);
        f.bone(b['shin' + side]).beam([m * 3.4, 11.8, 0], [m * 3.5, 5, -0.2], 2.5, 1.9, 7).use(boots, armour === 'plate' ? 'metal' : 'cloth').cyl(m * 3.5, 0.8, -0.3, 2.3, 6.4, { r2: 2.5, seg: 7 }).box(m * 3.6, 0, 1.4, 3.7, 2.6, 7.2, { taper: 0.86 });
        if (armour === 'plate' || armour === 'lamellar') f.use(armourColour, 'metal').ball(m * 3.4, 11.6, 1.2, 2.4, { seg: 6, rings: 4 });
    }
    f.bone(b.chest).use(armour ? armourColour : shirt, plate || 'cloth', { team: armour ? (armour === 'leather' ? shirtTeam : 0) : shirtTeam });
    f.at(0, 0, 0, () => f.lathe(0, 0, 0, [[5 * wide, 23.5], [5.5 * wide, 26], [6.6 * wide, 30.5], [6 * wide, 33.6], [2.6, 35.4], [2, 36.4]], { seg: 11 }), { sz: 0.7 });
    if (o.tabard) { f.use(0xffffff, 'cloth', { team: 1 }); for (const z of [1, -1]) f.quad([-3.6 * wide * z, 15, 4.5 * z], [3.6 * wide * z, 15, 4.5 * z], [4.4 * wide * z, 33, 4.2 * z], [-4.4 * wide * z, 33, 4.2 * z], true); }
    if (o.sash) f.use(0xffffff, 'cloth', { team: 1 }).bar([-5 * wide, 33, 3.6], [4.4 * wide, 23.5, 4.2], 2.6, 1.2).bar([-5 * wide, 33, -3.6], [4.4 * wide, 23.5, -4.2], 2.6, 1.2);
    if (o.collar) f.use(o.collar, 'fur').at(0, 0, 0, () => f.lathe(0, 0, 0, [[7.6 * wide, 32], [7.2 * wide, 35], [3.4, 37]], { seg: 10 }), { sz: 0.78 });
    for (const [side, m] of [['R', -1], ['L', 1]]) {
        const shoulder = m * 6.6 * wide;
        f.bone(b['arm' + side]).use(armour && armour !== 'leather' && armour !== 'fur' ? armourColour : sleeves, armour && armour !== 'leather' && armour !== 'fur' ? plate : 'cloth', { team: armour ? 0 : sleeveTeam });
        f.beam([shoulder, 32.5, 0], [m * 7.4 * wide, 25.2, 0], 2.5 * wide, 2, 7).ball(shoulder, 32.6, 0, 2.8 * wide, { seg: 7, rings: 5 });
        if (o.pauldron) f.use(o.pauldron, o.pauldronSurface || 'metal', { team: o.pauldronTeam || 0 }).ball(shoulder + m * 0.8, 33, 0, 3.9 * wide, { sy: 0.8, seg: 8, rings: 5 });
        f.bone(b['hand' + side]).use(o.bare ? skin : armour === 'plate' ? armourColour : sleeves, armour === 'plate' ? 'metal' : 'cloth', { team: o.bare || armour === 'plate' ? 0 : sleeveTeam }).beam([m * 7.4 * wide, 25.6, 0], [m * 7.6 * wide, 19.6, 0], 2, 1.6, 7);
        f.use(gloves || skin, 'cloth').ball(m * 7.6 * wide, 18.4, 0.2, 1.95, { seg: 6, rings: 4 });
    }
    f.bone(b.head).use(skin, 'plain', { jitter: 0.02 }).ball(0, 40, 0.3, 4.2, { sy: 1.1, seg: 10, rings: 7 }).ball(0, 39.4, 4.5, 0.9, { seg: 5, rings: 3 }).cyl(0, 34.5, 0, 2, 2.6, { seg: 7, cap: false });
    f.use(0x241a15, 'plain').ball(-1.6, 40.6, 4, 0.55, { seg: 4, rings: 3 }).ball(1.6, 40.6, 4, 0.55, { seg: 4, rings: 3 });
    if (hair) f.use(hair, 'fur').ball(0, 41.2, -0.7, 4.6, { sy: 1.02, seg: 9, rings: 6, half: true }).ball(0, 39.4, -1.7, 3.9, { seg: 8, rings: 5 });
    if (beard) f.use(hair || 0x4a3222, 'fur').ball(0, 37.2, 2.6, 3 , { sy: 0.5 + beard * 0.5, sz: 0.7, seg: 7, rings: 5 });
    if (o.cape) { const c = o.cape === true ? 0xffffff : o.cape, l = o.capeLength || 26; f.bone(b.cape).use(c, o.capeSurface || 'cloth', { team: o.cape === true ? 1 : o.capeTeam || 0 }); for (let i = 0; i < 3; i++) { const u0 = -1 + i * 2 / 3, u1 = u0 + 2 / 3, x = (u, t) => u * (5.6 + t * 3.4) * wide, z = (u, t) => -3.6 - (1 - u * u) * (1.4 + t) - t * 2; f.quad([x(u0, 1), 34 - l, z(u0, 1)], [x(u1, 1), 34 - l, z(u1, 1)], [x(u1, 0), 34.4, z(u1, 0)], [x(u0, 0), 34.4, z(u0, 0)], true); } }
    hat(f, b, o.hat, o);
    if (o.quiver) f.bone(b.chest).at(-2.4, 23, -5.6, () => { f.use(0x6d4527, 'cloth').cyl(0, 0, 0, 1.9, 12.5, { r2: 2.3, seg: 7 }).use(0xf0e6cc, 'plain'); for (let i = 0; i < 5; i++) f.box(Math.cos(i * 1.26) * 1.2, 11, Math.sin(i * 1.26) * 1.2, 0.5, 5.6, 0.9); }, { rz: -0.35 });
    if (o.pack) f.bone(b.chest).use(o.pack, 'cloth').ball(0, 29, -6.4, 4.6, { sy: 1.1, sz: 0.7, seg: 8 });
}

function hat(f, b, kind, o) {
    if (!kind) return;
    const c = o.hatColour ?? METAL, team = o.hatTeam || 0;
    f.bone(b.head);
    const shell = (h = 0.95, r = 5) => f.use(c, 'metal').ball(0, 40.8, 0, r, { sy: h, seg: 11, rings: 7, half: true }).cyl(0, 39.2, 0, r, 1.8, { seg: 11, cap: false });
    switch (kind) {
        case 'straw': f.use(0xd8b761, 'thatch').lathe(0, 41.6, 0, [[8.2, -0.6], [4.4, 0.8], [4, 4], [0, 4.8]], { seg: 12 }).use(0xffffff, 'cloth', { team: 1 }).cyl(0, 42.3, 0, 4.5, 1.2, { seg: 11, cap: false }); break;
        case 'cap': f.use(c, 'cloth', { team }).ball(0, 41.2, -0.2, 4.9, { sy: 0.9, seg: 9, rings: 6, half: true }).cyl(0, 40.4, 0, 5.1, 1.5, { seg: 10, cap: false }); break;
        case 'hood': f.use(c, 'cloth', { team }).ball(0, 40.4, -0.9, 5.4, { sy: 1.1, seg: 10, rings: 7, half: true }).ball(0, 39.2, -2, 4.9, { seg: 9 }).lathe(0, 32.6, -0.4, [[6.8, 0], [4.8, 3.6], [4.6, 6]], { seg: 10 }).cone(0, 43, -2.6, 2.6, 5, { seg: 6 }); break;
        case 'kettle': shell(0.9, 4.7); f.use(c, 'metal').lathe(0, 40.6, 0, [[7.2, -0.8], [4.7, 0.9]], { seg: 14 }).lathe(0, 40.4, 0, [[4.7, 0.9], [7.2, -0.8]], { seg: 14 }); break;
        case 'nasal': shell(1.15, 4.9); f.use(c, 'metal').box(0, 37.6, 4.7, 1.2, 4.6, 0.8).use(GOLD, 'metal').cyl(0, 40.4, 0, 5.1, 0.9, { seg: 11, cap: false }); break;
        case 'great': f.use(c, 'metal').cyl(0, 35.4, 0.2, 4.9, 8.6, { r2: 4.7, seg: 12 }).ball(0, 43.8, 0.2, 4.7, { sy: 0.35, seg: 12, rings: 5, half: true }).use(0x17171a, 'plain').box(0, 40.4, 4.5, 6.6, 0.9, 1).use(GOLD, 'metal').box(0, 36, 4.8, 0.9, 8, 0.6).box(0, 41.4, 4.8, 6.6, 0.6, 0.6); if (o.plume) f.use(0xffffff, 'cloth', { team: 1 }).curve([[0, 45, 0], [0, 50, -2], [0, 50.6, -7], [0, 46, -11]], 1.9, 1, 6); break;
        case 'turban': f.use(c, 'cloth', { team }); for (let i = 0; i < 3; i++) f.at(0, 41.4 + i * 1.7, -0.4, () => f.lathe(0, -1.4, 0, [[4.3 - i * 0.8, 0], [5.8 - i * 0.9, 0.9], [5.8 - i * 0.9, 1.9], [4 - i, 2.8], [0, 2.9]], { seg: 11 }), { rz: i % 2 ? 0.12 : -0.1 }); if (o.plume) f.use(GOLD, 'metal').ball(0, 43, 5, 1.2, { seg: 6 }).use(0xf2ead4, 'cloth').beam([0, 43.6, 4.6], [0, 51, 3], 0.9, 0.3, 4); break;
        case 'spike': shell(1.1, 4.8); f.use(GOLD, 'metal').cyl(0, 39.6, 0, 5, 1.2, { seg: 11, cap: false }).cone(0, 45.6, 0, 1.1, 6.4, { seg: 6 }).use(0x8a8f96, 'scale').lathe(0, 33.8, -0.4, [[6.6, 0], [5, 3], [4.8, 6.6]], { seg: 11 }); break;
        case 'veil': f.use(c, 'cloth', { team }).ball(0, 40.6, -0.5, 5, { seg: 10, rings: 6, half: true }).lathe(0, 34, -0.5, [[5.8, -2], [4.9, 3], [4.9, 7]], { seg: 10 }).use(c, 'cloth', { team }).box(0, 36, 3.6, 7, 3.4, 1.8); break;
        case 'cone': f.use(c, 'cloth', { team }).lathe(0, 40.6, 0, [[7.6, 0], [4.6, 2.6], [2, 5], [0, 6.8]], { seg: 12 }).lathe(0, 40.4, 0, [[4.5, 2.5], [7.6, 0]], { seg: 12 }); break;
        case 'lamellar': shell(1, 4.9); f.use(c, 'scale').lathe(0, 34, -0.8, [[7.4, 0], [5.4, 4], [5, 7]], { seg: 11 }).use(GOLD, 'metal').cyl(0, 44.6, 0, 1.1, 4, { seg: 6 }).use(0xc8402c, 'fur', { team: 0.8 }).ball(0, 49, 0, 2, { sy: 1.2, seg: 6 }); break;
        case 'horned': shell(1.05, 5); f.use(c, 'scale').lathe(0, 34.4, -0.6, [[7.8, 0], [5.4, 3.6], [5, 6]], { seg: 11 }).use(GOLD, 'metal'); for (const m of [-1, 1]) f.curve([[m * 2, 43.6, 3.6], [m * 6.4, 48, 3.8], [m * 5.6, 54, 3]], 1.1, 0.3, 5); f.use(0xb5302a, 'metal').box(0, 36, 4.2, 6.2, 3.6, 1.6); break;
        case 'mask': f.use(0x22202c, 'cloth', { team: 0.25 }).ball(0, 40.5, -0.9, 5.5, { sy: 1.1, seg: 10, rings: 7, half: true }).ball(0, 39.2, -1.9, 5, { seg: 9 }).lathe(0, 32.4, -0.4, [[7.2, 0], [5, 3.6], [4.7, 6]], { seg: 10 }).use(0xeae4da, 'plain').ball(0, 39.8, 2.2, 3.5, { sy: 1.2, sz: 0.8, seg: 9 }).use(0x15131a, 'plain').ball(-1.5, 40.6, 4.8, 0.8, { sy: 0.6, seg: 5 }).ball(1.5, 40.6, 4.8, 0.8, { sy: 0.6, seg: 5 }); break;
        case 'beak': f.use(0x25222a, 'cloth').ball(0, 41, -0.6, 5.1, { sy: 1, seg: 10, rings: 6, half: true }).lathe(0, 42, 0, [[8.6, -0.5], [4.6, 0.6], [4.2, 5], [0, 5.4]], { seg: 12 }).use(0xd8ccb0, 'cloth').beam([0, 39.4, 3], [0, 36, 11], 2.2, 0.4, 7).use(0x8fe0c0, 'plain', { glow: 0.6 }).ball(-1.7, 41, 4, 1, { seg: 6 }).ball(1.7, 41, 4, 1, { seg: 6 }); break;
        case 'crown': shell(1, 4.9); f.at(0, 41.5, 0, () => f.ringOf(7, 4.8, () => f.use(0x2c2c36, 'metal').cone(0, 0, 0, 1, 7.5, { seg: 4 }))).use(0x17171a, 'plain').box(0, 39.4, 4.4, 5.6, 1, 1.2); break;
        case 'wolfhat': f.use(c, 'fur').ball(0, 41.6, -0.4, 5.6, { sy: 0.95, seg: 9, rings: 6, half: true }).beam([0, 43.2, 2], [0, 42.4, 9.6], 3.1, 1.5, 7).cone(-3.2, 45, 0, 1.5, 4.4, { seg: 4 }).cone(3.2, 45, 0, 1.5, 4.4, { seg: 4 }).lathe(0, 32, -1.6, [[8, 0], [6, 5], [5, 9]], { seg: 9 }).use(0xf0e8d4, 'plain').cone(-1.2, 40.4, 8, 0.5, -1.8, { seg: 4 }).cone(1.2, 40.4, 8, 0.5, -1.8, { seg: 4 }); break;
        case 'horns': shell(1, 5); f.use(0x8a6a3a, 'metal').cyl(0, 39.8, 0, 5.2, 1.4, { seg: 11, cap: false }).box(0, 37.4, 4.6, 1.5, 4.8, 0.9).use(0xe8dec4, 'plain'); for (const m of [-1, 1]) f.curve([[m * 4.4, 42.4, 0], [m * 9, 44, 0], [m * 10.4, 50, 1]], 1.7, 0.3, 6); break;
        case 'antlers': f.use(0x6a4c30, 'fur').ball(0, 41.6, -0.4, 5.5, { sy: 0.95, seg: 9, rings: 6, half: true }).lathe(0, 33, -1.4, [[7.4, 0], [5.6, 5], [5, 8]], { seg: 9 }).use(0xd8c8a4, 'plain'); for (const m of [-1, 1]) f.curve([[m * 2.6, 45, 0], [m * 7, 50, -1], [m * 8, 57, 0]], 1, 0.4, 5).beam([m * 6, 49, -1], [m * 11, 52, 1], 0.8, 0.3, 4).beam([m * 7.6, 54, -0.5], [m * 12, 58, 1], 0.7, 0.2, 4); break;
        case 'topknot': f.use(o.hair || 0x4a3222, 'fur').ball(0, 46, -1.6, 2.2, { seg: 6 }).curve([[0, 46, -2], [0, 45, -6], [0, 39, -7]], 1.6, 0.8, 5); break;
    }
}

// Arms. Weapon length points +z out of the grip, so a bent elbow raises it.
export function weapon(f, b, kind, { side = 'R', colour = METAL, hilt = GOLD, wide = 1 } = {}) {
    const x = (side === 'R' ? -7.6 : 7.6) * wide, y = 18.4;
    f.bone(b['grip' + side]);
    const shaft = (back, front, r = 0.75) => f.use(WOOD, 'planks').beam([x, y, -back], [x, y, front], r, r, 6);
    const blade = (from, to, w, t = 0.7, curve = 0) => { f.use(colour, 'metal'); const n = curve ? 4 : 1; for (let i = 0; i < n; i++) { const a = i / n, c = (i + 1) / n, h = u => y + curve * u * u, W = u => w * (u > 0.8 ? 0.8 : 1); f.bar([x, h(a), from + (to - from) * a], [x, h(c), from + (to - from) * c], t, W(c)); } f.at(x, y + curve, to, () => f.cone(0, 0, 0, w * 0.55, w * 1.6, { seg: 4 }), { rx: Math.PI / 2 }); };
    switch (kind) {
        case 'sword': shaft(2.6, 1.4, 0.8); f.use(hilt, 'metal').box(x, y - 3.6, 1.6, 1.2, 7.2, 1.2).ball(x, y, -3, 1.2, { seg: 6 }); blade(2, 23, 2.1); break;
        case 'greatsword': shaft(4, 3, 0.9); f.use(hilt, 'metal').box(x, y - 5, 3.2, 1.4, 10, 1.4).ball(x, y, -4.6, 1.5, { seg: 6 }); blade(3.6, 35, 3); break;
        case 'scimitar': shaft(2.4, 1.2, 0.8); f.use(hilt, 'metal').box(x, y - 2.6, 1.4, 1.4, 5.2, 1.2); blade(1.8, 21, 2.7, 0.7, 6); break;
        case 'rapier': shaft(2.4, 1.2, 0.7); f.use(hilt, 'metal').ball(x, y, 1.8, 2, { sz: 0.5, seg: 7 }); blade(2, 25, 1); break;
        case 'dagger': shaft(1.8, 1, 0.8); blade(1.4, 13, 1.8, 0.7, -2.5); break;
        case 'dao': shaft(3, 1.6, 0.8); f.use(hilt, 'metal').cyl(x, y, 1.6, 2, 0.8, { seg: 7 }); blade(2, 22, 3.4, 0.8, 3); break;
        case 'mace': shaft(3, 15, 0.8); f.use(colour, 'metal').ball(x, y, 17, 2.8, { seg: 8 }); for (let i = 0; i < 6; i++) f.at(x, y, 17, () => f.box(0, 1.6, 0, 0.9, 2.2, 3.6), { rz: i * 1.047 }); break;
        case 'axe': shaft(4, 18, 0.85); axehead(f, x, y, 15.5, 1.15, 1, colour); break;
        case 'greataxe': shaft(9, 24, 0.95); axehead(f, x, y, 21, 1.6, 1, colour); axehead(f, x, y, 21, 1.6, -1, colour); f.use(colour, 'metal').at(x, y, 24, () => f.cone(0, 0, 0, 1, 4, { seg: 5 }), { rx: Math.PI / 2 }); break;
        case 'woodaxe': shaft(4, 18, 0.8); axehead(f, x, y, 16, 1, 1, colour); break;
        case 'hammer': shaft(4, 13, 0.8); f.use(colour, 'metal').box(x, y - 3.4, 13, 2.8, 6.8, 2.8); break;
        case 'warhammer': shaft(9, 23, 1); f.use(0x6d7176, 'metal').box(x, y - 5.6, 22, 5.6, 11.2, 6).use(GOLD, 'metal').box(x, y - 6, 22, 6.2, 1.6, 6.6).box(x, y + 4.4, 22, 6.2, 1.6, 6.6); break;
        case 'club': f.use(WOOD, 'logs').beam([x, y, -3], [x, y, 19], 0.9, 2.5, 7); for (let i = 0; i < 6; i++) f.use(0xe8dec4, 'plain').beam([x, y, 12 + i], [x + Math.cos(i * 2) * 4, y + Math.sin(i * 2) * 4, 13 + i], 0.6, 0.1, 4); break;
        case 'pick': shaft(4, 18, 0.8); f.use(colour, 'metal').curve([[x, y - 9, 13], [x, y - 4, 17], [x, y + 4, 17], [x, y + 9, 13]], 1.1, 0.6, 5); break;
        case 'sickle': shaft(2, 2, 0.8); f.use(colour, 'metal').curve([[x, y, 2], [x, y + 5, 5], [x, y + 7, 11], [x, y + 3, 15]], 0.9, 0.3, 5); break;
        case 'spear': shaft(19, 30, 0.75); f.use(colour, 'metal').at(x, y, 29, () => f.cyl(0, 0, 0, 1, 2, { r2: 1.9, seg: 4 }).cone(0, 2, 0, 1.9, 6.4, { seg: 4 }), { rx: Math.PI / 2 }); break;
        case 'lance': f.use(0xffffff, 'planks', { team: 0.7 }).beam([x, y, -12], [x, y, 46], 1.5, 0.8, 7).use(colour, 'metal').at(x, y, 46, () => f.cone(0, 0, 0, 1.5, 7, { seg: 5 }), { rx: Math.PI / 2 }).at(x, y, 3, () => f.cyl(0, 0, 0, 3.4, 3, { r2: 1.4, seg: 8 }), { rx: Math.PI / 2 }); pennon(f, x, y, 36); break;
        case 'longspear': shaft(16, 46, 0.8); f.use(colour, 'metal').at(x, y, 45, () => f.cone(0, 0, 0, 1.9, 8, { seg: 4 }), { rx: Math.PI / 2 }); pennon(f, x, y, 33); break;
        case 'halberd': shaft(17, 31, 0.8); axehead(f, x, y, 27, 1.25, 1, colour); f.use(colour, 'metal').at(x, y, 30, () => f.cone(0, 0, 0, 1.3, 9, { seg: 4 }), { rx: Math.PI / 2 }).bar([x, y - 1, 27], [x, y - 6, 26], 1, 1.4); break;
        case 'glaive': shaft(18, 25, 0.8); blade(25, 40, 3, 0.8, 5); f.use(0xc8402c, 'fur', { team: 0.7 }).ball(x, y, 25, 1.9, { seg: 6 }); break;
        case 'scythe': shaft(18, 26, 0.8); f.use(colour, 'metal').curve([[x, y, 26], [x, y - 8, 28], [x, y - 16, 25], [x, y - 21, 19]], 1.5, 0.3, 5); break;
        case 'javelin': shaft(17, 19, 0.65); f.use(colour, 'metal').at(x, y, 19, () => f.cone(0, 0, 0, 1.4, 6, { seg: 4 }), { rx: Math.PI / 2 }); break;
        case 'bow': case 'longbow': case 'recurve': case 'hornbow': {
            const r = { bow: 15, longbow: 22, recurve: 14, hornbow: 16 }[kind], tips = kind === 'recurve' || kind === 'hornbow';
            f.use({ bow: WOOD, longbow: 0xa8743a, recurve: 0x6d3c22, hornbow: 0xd8c8a4 }[kind], 'planks').curve([[x, y + (tips ? -1 : 4), -r], [x, y + 1.5, -r * 0.82], [x, y - 2.6, -r * 0.42], [x, y - 1, 0], [x, y - 2.6, r * 0.42], [x, y + 1.5, r * 0.82], [x, y + (tips ? -1 : 4), r]], 0.8, 0.8, 5);
            f.use(0xeee6d2, 'plain').beam([x, y + 3, -r * 0.9], [x, y + 3, r * 0.9], 0.22, 0.22, 3); break;
        }
        case 'crossbow': case 'repeater': {
            f.use(0x6d4527, 'planks').bar([x, y, -8], [x, y, 14], 2.2, 2.6).use(kind === 'repeater' ? 0x8d2f25 : METAL, 'metal').curve([[x - 10, y, 7], [x - 5, y, 12], [x, y, 13], [x + 5, y, 12], [x + 10, y, 7]], 0.9, 0.9, 5).use(0xeee6d2, 'plain').beam([x - 10, y, 7], [x, y + 1, 1], 0.25, 0.25, 3).beam([x + 10, y, 7], [x, y + 1, 1], 0.25, 0.25, 3);
            if (kind === 'repeater') f.use(0x6d4527, 'planks').box(x, y + 1.6, 4, 2.6, 5, 9); break;
        }
    }
    function axehead(g, ax, ay, az, size, way, tone = colour) { g.use(tone, 'metal'); const o = [[-1, 1.4], [-2.6, 6], [0, 7], [2.8, 5.6], [1.2, 1.4]].map(([u, v]) => [az + u * size, ay + way * v * size]); for (const d of [0.55, -0.55]) for (let i = 1; i < o.length - 1; i++) { const p = k => [ax + d * (k === 0 || k === 4 ? 1 : 0.2), o[k][1], o[k][0]]; g.tri(p(0), p(i), p(i + 1)).tri(p(0), p(i + 1), p(i)); } }
}

function pennon(f, x, y, z) { f.use(0xffffff, 'cloth', { team: 1 }).tri([x, y - 0.4, z], [x, y - 0.4, z + 8], [x, y - 13, z + 3]).tri([x, y - 0.4, z + 8], [x, y - 0.4, z], [x, y - 13, z + 3]); }

// Shields sit on the left forearm. Its outer face looks along +x at rest.
export function shield(f, b, kind, { wide = 1, grip = 'L' } = {}) {
    const m = grip === 'L' ? 1 : -1, x = m * 10.2 * wide, y = 21;
    f.bone(b['hand' + grip]);
    const round = (r, colour, team, surface = 'planks') => f.at(x, y, 1, () => f.use(colour, surface, { team }).cyl(0, 0, 0, r, 1.3, { seg: 14, bottom: true }).use(METAL, 'metal').ball(0, 1.4, 0, r * 0.28, { sy: 0.7, seg: 8 }).lathe(0, 0, 0, [[r, -0.2], [r * 1.07, 0.6], [r, 1.6]], { seg: 14 }), { rz: -m * Math.PI / 2 });
    const plate = (outline, colour, team, surface = 'planks') => f.at(x, y, 1, () => { f.use(colour, surface, { team }).slab(outline, 0, 1.5); f.use(GOLD, 'metal').ball(0, 1, 1, 1.4, { seg: 6 }); }, { ry: m * Math.PI / 2, rx: 0, rz: Math.PI / 2 });
    if (kind === 'heater') plate([[-7.4, 8], [-7.4, 0], [-4.6, -7], [0, -11.6], [4.6, -7], [7.4, 0], [7.4, 8]].reverse(), 0xffffff, 1);
    if (kind === 'kite') plate([[-6.6, 6], [-5.6, 0], [0, -17], [5.6, 0], [6.6, 6], [3.6, 10], [-3.6, 10]].reverse(), 0xffffff, 0.9);
    if (kind === 'tower') { plate([[-8.6, -15], [8.6, -15], [8.6, 13], [5.4, 16], [-5.4, 16], [-8.6, 13]], 0x8d2f25, 0.75); }
    if (kind === 'bat') plate([[-9.6, 8], [-7, -1], [-3.4, -4], [0, -12], [3.4, -4], [7, -1], [9.6, 8], [0, 4.6]].reverse(), 0x2c2a38, 0.6, 'metal');
    if (kind === 'round') round(9.4, 0xffffff, 1); if (kind === 'buckler') round(7.6, 0xd9a83e, 0.35, 'metal'); if (kind === 'hide') round(9.6, 0x9a6b3a, 0.5, 'fur');
}

// ------------------------------------------------------------------ animals

const COATS = { horse: 0x6f4830, camel: 0xc09a62, boar: 0x4a3a31, wolf: 0x4c505c, bear: 0x59402c, elephant: 0x8d8580 };

export function beast(f, b, kind, o = {}) {
    const g = BEASTS[kind], coat = o.coat || COATS[kind], { h, l, w } = g, dark = o.dark || { horse: 0x2a1f19, camel: 0x8f6d40, boar: 0x2b211c, wolf: 0x2e313a, bear: 0x3c2a1d, elephant: 0x746c68 }[kind];
    const paint = (c = coat) => f.use(c, kind === 'elephant' ? 'cloth' : 'fur', { jitter: 0.02 });
    const leg = (end, side, top, knee, foot, hoof) => { const m = side === 'R' ? -1 : 1, n = end === 'F' ? 1 : -1, x = m * w, z = n * l; f.bone(b['up' + end + side]); paint().beam([x * 0.82, h + top * 0.5, z], [x, h * 0.48, z + (end === 'B' ? -1.4 : 0)], top, knee, 8); f.bone(b['low' + end + side]); paint(dark).beam([x, h * 0.5, z + (end === 'B' ? -1.4 : 0)], [x, 2.4, z], knee, foot, 7).use(hoof, 'plain').cyl(x, 0, z + 0.5, foot * 1.45, 3, { r2: foot * 1.15, seg: 7 }); };
    const legs = (top, knee, foot, hoof = 0x2a211c) => { for (const end of ['F', 'B']) for (const side of ['R', 'L']) leg(end, side, top * (end === 'B' ? 1.15 : 1), knee, foot, hoof); };
    if (kind === 'horse') {
        legs(4.2, 2.3, 1.7); f.bone(b.body); paint().ball(0, h + 4.5, 0, 9, { sx: 0.88, sz: 2.05, seg: 12 }).ball(0, h + 4.5, -13, 8.4, { sx: 0.95, seg: 10 }).ball(0, h + 4, 13, 7.8, { sx: 0.86, seg: 10 });
        f.bone(b.neck); paint().beam([0, h + 4, 14], [0, 49, 23], 6.2, 3.7, 9).use(dark, 'fur').curve([[0, 43, 12], [0, 51, 17], [0, 54, 22]], 2.2, 1.6, 5);
        f.bone(b.skull); paint().beam([0, 49.5, 22], [0, 41.5, 33.5], 3.9, 2.4, 8).ball(0, 41.5, 33.5, 2.5, { seg: 7 }).cone(-2, 52, 21.5, 1.2, 4, { seg: 4 }).cone(2, 52, 21.5, 1.2, 4, { seg: 4 }).use(0x16110e, 'plain').ball(-3, 48, 26, 0.8, { seg: 5 }).ball(3, 48, 26, 0.8, { seg: 5 });
        f.bone(b.tail).use(dark, 'fur').curve([[0, 35, -18], [0, 31, -24], [0, 18, -25]], 2.4, 1.1, 6);
    } else if (kind === 'camel') {
        legs(3.8, 2.3, 1.8, 0x5a432c); f.bone(b.body); paint().ball(0, h + 3.4, 0, 9.4, { sx: 0.88, sz: 1.95, seg: 12 }).ball(0, h + 13, -2, 8, { sy: 1.15, sz: 1.1, seg: 9 });
        f.bone(b.neck); paint().curve([[0, h, 15], [0, h + 1, 24], [0, h + 11, 29], [0, 59, 31]], 5.4, 3.2, 9); f.use(dark, 'fur').ball(0, h - 3, 20, 4, { sy: 0.8, seg: 7 });
        f.bone(b.skull); paint().beam([0, 60, 30], [0, 56.5, 42.5], 3.9, 2.5, 8).ball(0, 56, 42.5, 2.7, { seg: 7 }).cone(-2.6, 62, 29, 1.1, 2.8, { seg: 4 }).cone(2.6, 62, 29, 1.1, 2.8, { seg: 4 }).use(0x16110e, 'plain').ball(-3, 60.4, 34, 0.8, { seg: 5 }).ball(3, 60.4, 34, 0.8, { seg: 5 });
        f.bone(b.tail).use(dark, 'fur').curve([[0, 42, -19], [0, 33, -23], [0, 26, -22]], 1.1, 1.3, 5);
    } else if (kind === 'boar') {
        legs(4.4, 2.6, 1.8); f.bone(b.body); paint().ball(0, h + 5, 0, 11, { sx: 0.86, sz: 1.72, seg: 12 }).ball(0, h + 8, 9, 10.4, { sx: 0.84, seg: 10 }).use(dark, 'fur'); for (let i = 0; i < 9; i++) f.cone(0, h + 14.6 - abs(i - 2) * 0.4, 14 - i * 3.6, 1.5, 5.4, { seg: 4 });
        f.bone(b.neck); paint().beam([0, 25, 12], [0, 23, 21], 8.4, 6.6, 9); f.bone(b.skull); paint().beam([0, 24, 20], [0, 18, 34], 6.6, 3, 9).use(0x8a6a5a, 'plain').at(0, 17.8, 34, () => f.cyl(0, 0, 0, 3.1, 1.4, { seg: 8 }), { rx: PI / 2 }); paint(dark).cone(-5, 27, 19, 2, 5.4, { seg: 4 }).cone(5, 27, 19, 2, 5.4, { seg: 4 }).use(0xf2ead4, 'plain'); for (const m of [-1, 1]) f.curve([[m * 2.6, 17, 31], [m * 5.6, 18, 34], [m * 5.6, 25, 34.6]], 1.2, 0.2, 5); f.use(0xe8502c, 'plain', { glow: 0.5 }).ball(-4, 24, 26, 0.8, { seg: 5 }).ball(4, 24, 26, 0.8, { seg: 5 });
        f.bone(b.tail); paint(dark).curve([[0, 27, -18], [0, 24, -22], [1, 20, -21]], 0.9, 0.5, 4);
    } else if (kind === 'wolf') {
        legs(3.8, 1.9, 1.5, 0x23252c); f.bone(b.body); paint().ball(0, h + 2.4, -2, 7, { sx: 0.84, sz: 2.2, seg: 12 }).ball(0, h + 3.8, 10, 8.4, { sx: 0.88, sz: 1.05, seg: 10 }).use(dark, 'fur').ball(0, h + 8.6, 4, 4.4, { sx: 0.8, sz: 2.8, sy: 0.7, seg: 8 }).use(0x8a8f9c, 'fur').ball(0, h - 2, 12, 5.6, { sx: 0.8, seg: 8 });
        f.bone(b.neck); paint().beam([0, h + 4, 12], [0, 34, 22], 7.4, 5, 9).use(dark, 'fur').cone(0, 36, 11, 5, 5, { seg: 6 });
        f.bone(b.skull); paint().ball(0, 35, 22.5, 5, { seg: 9 }).beam([0, 34, 25], [0, 32.4, 35], 3.1, 1.6, 7).use(0x15151a, 'plain').ball(0, 33.4, 35.4, 1.2, { seg: 5 }); paint(dark).cone(-3, 38, 21, 1.7, 6.6, { seg: 4 }).cone(3, 38, 21, 1.7, 6.6, { seg: 4 }).use(0x9be4ff, 'plain', { glow: 1 }).ball(-2.5, 36.2, 26.6, 0.8, { seg: 5 }).ball(2.5, 36.2, 26.6, 0.8, { seg: 5 }).use(0xf2ead4, 'plain').cone(-1.3, 31.6, 33.4, 0.5, -2.6, { seg: 4 }).cone(1.3, 31.6, 33.4, 0.5, -2.6, { seg: 4 });
        f.bone(b.tail); paint(dark).curve([[0, 28, -17], [0, 25, -26], [0, 17, -32]], 2.4, 1.2, 6).use(0x8a8f9c, 'fur').ball(0, 17, -32, 1.8, { seg: 5 });
    } else if (kind === 'bear') {
        legs(6.4, 4.2, 3.6, 0x1f1712); f.bone(b.body); paint().ball(0, h + 5, -2, 13, { sx: 0.88, sz: 1.62, seg: 13 }).ball(0, h + 9, 10, 11.6, { sx: 0.9, seg: 11 });
        f.bone(b.neck); paint().beam([0, 33, 13], [0, 33.5, 24], 10, 7.4, 10); f.bone(b.skull); paint().ball(0, 34, 25, 7.4, { seg: 10 }).beam([0, 32, 29], [0, 30.6, 38], 4.4, 2.8, 8).use(0x14100d, 'plain').ball(0, 32, 38.6, 1.8, { seg: 6 }).ball(-3.2, 35.6, 31, 0.9, { seg: 5 }).ball(3.2, 35.6, 31, 0.9, { seg: 5 }); paint(dark).ball(-5, 40.4, 23.6, 2.5, { seg: 6 }).ball(5, 40.4, 23.6, 2.5, { seg: 6 }); for (const m of [-1, 1]) { f.bone(b[m < 0 ? 'lowFR' : 'lowFL']).use(0xe8dec4, 'plain'); for (let i = -1; i <= 1; i++) f.beam([m * w + i * 1.9, 1.8, l + 4], [m * w + i * 1.9, 0.4, l + 8], 0.7, 0.2, 4); }
        f.bone(b.tail); paint().ball(0, 30, -22, 2.4, { seg: 6 });
    } else {
        for (const end of ['F', 'B']) for (const side of ['R', 'L']) { const m = side === 'R' ? -1 : 1, z = (end === 'F' ? 1 : -1) * l; f.bone(b['up' + end + side]); paint().beam([m * w * 0.85, h + 6, z], [m * w, h * 0.46, z], 8.6, 6.6, 10); f.bone(b['low' + end + side]); paint().cyl(m * w, 0, z, 6.8, h * 0.5, { r2: 6.4, seg: 10 }).use(0xe0d6c0, 'plain'); for (let i = -1; i <= 1; i++) f.ball(m * w + i * 3.6, 1.6, z + 6, 1.7, { seg: 5 }); }
        f.bone(b.body); paint().ball(0, 51, 0, 21, { sx: 0.92, sy: 0.94, sz: 1.46, seg: 16 }).ball(0, 47, 4, 18, { sx: 0.98, sz: 1.4, seg: 12 });
        f.bone(b.neck); paint().beam([0, 55, 22], [0, 57, 33], 14.6, 12, 12); f.bone(b.skull); paint().ball(0, 60, 36, 12.4, { sy: 1.06, seg: 13 }).ball(0, 69, 36, 7, { sx: 1.3, seg: 9 }); f.use(0x15110f, 'plain').ball(-8.2, 60, 44, 1.2, { seg: 5 }).ball(8.2, 60, 44, 1.2, { seg: 5 }).use(0xf4ecd8, 'plain'); for (const m of [-1, 1]) f.curve([[m * 5.4, 50, 43], [m * 7.6, 41, 52], [m * 7.4, 41, 62], [m * 6, 47, 69]], 2.4, 0.7, 7); if (o.tusks) { f.use(GOLD, 'metal'); for (const m of [-1, 1]) f.beam([m * 6.6, 42.5, 49.6], [m * 7.4, 40.8, 54], 2.9, 2.7, 7).at(m * 6, 47, 69, () => f.cone(0, 0, 0, 1.3, 7, { seg: 5 }), { rx: 0.8 }); }
        f.bone(b.trunk); paint().curve([[0, 55, 45], [0, 46, 50], [0, 34, 50]], 5.6, 4.2, 10); f.bone(b.trunk2); paint().curve([[0, 35, 50], [0, 20, 49], [0, 11, 54]], 4.2, 2.5, 9);
        for (const [name, m] of [['earR', -1], ['earL', 1]]) { f.bone(b[name]); paint(0x857c77).at(m * 11, 60, 33, () => { const o2 = [[0, 12], [m * 8, 13], [m * 15, 8], [m * 16, -3], [m * 10, -14], [m * 3, -12]]; f.slab(m > 0 ? o2.reverse() : o2, 0, 1.6); }, { ry: m * 0.5 }); }
        f.bone(b.tail); paint().beam([0, 54, -31], [0, 30, -35], 1.4, 0.9, 5).use(dark, 'fur').ball(0, 29, -35, 2, { seg: 5 });
    }
    tack(f, b, kind, o);
}

// Saddles, cloths and armour, so every mount looks the part.
function tack(f, b, kind, o) {
    const g = BEASTS[kind], y = { horse: 44, camel: 50, boar: 33, wolf: 35, bear: 42, elephant: 70 }[kind];
    if (o.cloth) {                                                            // draped caparison
        f.bone(b.body).use(0xffffff, 'cloth', { team: 1 }); const r = { horse: 8.8, camel: 9.4, boar: 10.6, wolf: 7.6, bear: 12.8, elephant: 20.6 }[kind], c = g.h + { horse: 4.5, camel: 4, boar: 5, wolf: 2.6, bear: 5, elephant: 14 }[kind], long = { horse: 13, camel: 11, boar: 12, wolf: 9, bear: 13, elephant: 19 }[kind], drop = o.cloth;
        for (let i = 0; i < 8; i++) { const a0 = PI * (-0.08 + i * 1.16 / 8), a1 = PI * (-0.08 + (i + 1) * 1.16 / 8), p = (a, z) => [Math.cos(a) * r * 1.07, c + Math.sin(a) * r * 1.08 - (Math.sin(a) < 0.15 ? drop : 0), z]; f.use(0xffffff, 'cloth', { team: 1 }).quad(p(a0, -long), p(a1, -long), p(a1, long), p(a0, long), true); f.use(GOLD, 'cloth'); f.bar(p(a0, long), p(a1, long), 1.2, 1.2).bar(p(a0, -long), p(a1, -long), 1.2, 1.2); }
    }
    if (o.plates) { const c = o.plates, bump = { horse: 9, camel: 9.6, boar: 11, wolf: 7.6, bear: 13, elephant: 20 }[kind]; f.bone(b.body).use(c, 'scale').ball(0, g.h + 5, g.l * 0.72, bump * 0.97, { sx: 0.95, seg: 10, rings: 7 }); f.bone(b.skull).use(c, 'metal'); if (kind === 'horse') f.beam([0, 51.6, 23.6], [0, 43.6, 34.4], 3.5, 2, 7).cone(0, 51, 27, 0.8, 6, { seg: 4 }); if (kind === 'boar') f.beam([0, 27.6, 21], [0, 20.6, 33], 5.4, 2.5, 7).cone(0, 27, 24, 1.2, 5, { seg: 4 }); if (kind === 'elephant') f.ball(0, 63, 40, 11.4, { sy: 1, seg: 11, rings: 7, half: true }).use(GOLD, 'metal').cone(0, 72, 44, 2, 8, { seg: 5 }); if (kind === 'bear') f.ball(0, 36, 26, 7.4, { seg: 9, rings: 6, half: true }); if (kind === 'wolf') f.ball(0, 36, 23, 5, { seg: 9, rings: 6, half: true }); }
    if (o.saddle) f.bone(b.body).use(o.saddle, 'cloth').box(0, y - 3, -1, 11, 4, 13, { taper: 0.8 }).box(0, y, -7, 10, 5, 2.4).use(GOLD, 'metal').cyl(0, y, 5.4, 1.2, 4, { seg: 6 });
    if (o.reins) { f.bone(b.neck).use(0x3f2a1c, 'cloth'); const hy = { horse: 43, camel: 56, boar: 22, wolf: 33, bear: 31, elephant: 60 }[kind], hz = { horse: 31, camel: 40, boar: 30, wolf: 30, bear: 34, elephant: 44 }[kind]; for (const m of [-1, 1]) f.beam([m * 3, hy, hz], [m * 2.4, y + 5, 8], 0.4, 0.4, 3); }
    if (o.bells) { f.bone(b.neck).use(0xc83c2c, 'cloth', { team: 0.5 }); for (let i = 0; i < 5; i++) f.ball(-4 + i * 2, g.neck[1] - 2 - (2 - abs(i - 2)) * 1.4, g.neck[2] + 8, 1.5, { seg: 5 }); }
}

const { PI, abs } = Math;
export { METAL, DARK, WOOD, GOLD };
