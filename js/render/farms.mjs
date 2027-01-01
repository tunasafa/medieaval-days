import * as THREE from '../../vendor/three/three.module.min.js';
import { build, peoples } from './architecture.mjs';
import { farmCrop } from './nature.mjs';
import { pennant } from './props.mjs';
import { raven } from './ornament.mjs';
import { DETAIL } from './surfaces.mjs';

// How a field looks (its rules are in js/farms.js). It is laid out in tiles, each tilted to the
// ground under it, so a field runs over a slope instead of cutting a step into it.

export const TILE_W = 40, TILE_D = 30;
const SOIL = { desert: 0x9a7248, canyon: 0x8a4e34, volcanic: 0x3e3632, mediterranean: 0x8a6444, ruins: 0x74583e };
const soilOf = climate => SOIL[climate] || 0x80634a;

// Ploughed earth: two ridges to a tile. Fallow earth lies flat until it is sown.
export const soilModel = (climate, ploughed, tool = 0) => build(`farm:soil:${climate}:${ploughed}:${tool}`, f => {
    f.use(soilOf(climate), 'dirt', { jitter: 0 }).box(0, -20, 0, TILE_W + 0.6, ploughed ? 20 : 21.5, TILE_D + 0.6);
    if (!ploughed) return;
    // Dug by hand it lies in small heaps, a light plough leaves low ridges, and a deep one throws up steep, dark ones.
    if (!tool) for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) f.use(soilOf(climate), 'dirt', { jitter: 0.12 }).ball(-15 + i * 10 + j * 3, 0.4, -7.5 + j * 15, 6.2, { sy: 0.62 + (i * 7 + j * 3) % 4 * 0.08, sz: 0.95, seg: 7, rings: 4, half: true, lump: 0.12 });
    else if (tool === 1) for (const z of [-7.5, 7.5]) f.use(soilOf(climate), 'dirt', { jitter: 0 }).box(0, -1, z, TILE_W + 0.6, 5.4, 12.5, { taper: 1, taperZ: 0.42 });
    else for (const z of [-10, 0, 10]) f.use(new THREE.Color(soilOf(climate)).multiplyScalar(0.78).getHex(), 'dirt', { jitter: 0 }).box(0, -1, z, TILE_W + 0.6, 7.6, 9.6, { taper: 1, taperZ: 0.3, dz: 1.4 });
});

// The corner of a fence, and a figure to keep the birds off, in the owner's colours
export const cornerModel = people => build(`farm:corner:${people}`, f => {
    const p = peoples[people].palette;
    for (const [x, z] of [[0, 0], [34, 0], [0, 34]]) {
        const r = x || z ? 2.5 : 3.4, h = x || z ? 20 : 28;
        f.use(p.timber, 'logs', { jitter: 0.12 }).cyl(x, -14, z, r, h + 14, { seg: 7 });
        f.use(0xb78d59, 'planks').cyl(x, h, z, r, 3.6, { r2: r * 0.38, seg: 7 });
        for (const y of [8, 18]) {
            if (x || z) f.use(p.timber, 'logs').beam([0, y, 0], [x * 1.16, y - 1.5, z * 1.16], 1.7, 1.3, 5);
            f.use(0xba9357, 'cloth').cyl(x, y - (x || z ? 2.7 : 1.6), z, r + 0.4, 2.8, { seg: 7 });
        }
    }
    pennant(f, 0, 26, 0, p, 16, 0.79);
    f.use(0xc6913d, 'bronze').cyl(0, 41, 0, 1.6, 3.3, { r2: 0.4, seg: 6 });
});

function scarecrow(f, people) {
    const p = peoples[people].palette, straw = 0xd8b364, coat = 0x97633e;
    f.use(p.timber, 'logs').cyl(0, -14, 0, 1.9, 62, { seg: 6 }).beam([-21, 34, 0], [22, 40, 0], 1.6, 1.3, 5);
    f.use(coat, 'cloth').lathe(0, 17, 0, [[7.6, 0], [5.1, 10], [6.2, 19], [4, 22]], { seg: 11 });
    // Tufts of straw poke out of a frayed hem and the tied sleeves.
    for (let i = 0; i < 13; i++) {
        const a = i * 2 * Math.PI / 13, x = Math.cos(a), z = Math.sin(a);
        f.use(straw, 'thatch').beam([6.1 * x, 12 + i % 4, 6.1 * z], [4.6 * x, 20, 4.6 * z], 1.2, 1.6, 5);
    }
    for (const s of [-1, 1]) {
        const y = 37 + 2.1 * s;
        f.use(coat, 'cloth').beam([15 * s, y, 0], [0, 36.5, 0], 2.8, 3.9, 8);
        f.use(0x563325, 'leather').beam([13 * s, y, 0], [14.5 * s, y, 0], 3.1, 3, 8);
        for (let i = -1; i <= 1; i++) f.use(straw, 'thatch').beam([14.5 * s, y, i], [(19 - i) * s, y - 1.8 + i, 2 * i], 1.3, 0.7, 5);
    }
    f.use(0x543324, 'leather').cyl(0, 25.6, 0, 5.7, 2.8, { seg: 11 });
    f.use(0xe4b15a, 'bronze').box(0, 26, 5.6, 2.9, 2.3, 0.8);
    f.at(-3, 21, 6.2, () => {
        f.use(0x495961, 'cloth').box(0, -2, 0, 3.7, 4, 0.5);
        for (const s of [-1, 1]) f.use(straw, 'cloth').bar([s, -1.6, 0.35], [s, -0.75, 0.35], 0.35);
    }, { ry: -0.5, rx: -0.25, rz: 0.28 });
    // A long scarf blows out to one side, clear of the smock.
    f.use(0xffffff, 'damask', { team: 1 }).cyl(0, 38, 0, 5.5, 3.6, { r2: 4, seg: 10 });
    const tail = (u, v) => [1 + 12 * u + 3.8 * v, 40 - 14 * u + 2 * v - Math.sin(Math.PI * u) * 2, 4 + Math.sin(5 * u) + 1.8 * u];
    f.drape(DETAIL.pennant, 1, 42, 16, 16, () => {
        for (let i = 0; i < 9; i++) {
            if (i === 7) f.use(0xf6d589, 'cloth');
            if (i === 8) f.use(0xffffff, 'damask', { team: 1 });
            const a = i / 9, b = (i + 1) / 9;
            f.quad(tail(a, 0), tail(b, 0), tail(b, 1), tail(a, 1), true);
        }
    });
    f.use(0xd1ae75, 'cloth').ball(0, 45, 0, 5.4, { seg: 10, rings: 6 });
    for (const s of [-1, 1]) {
        f.use(0x33231f, 'leather').ball(s * 2, 45, 4.9, 0.84, { seg: 6, rings: 4 });
        f.bar([0, 42.2, 4.6], [s * 2.5, 43, 4.1], 0.42);
    }
    f.use(0xce6a27, 'dirt').beam([0, 44, 4.7], [0.5, 44, 8.5], 1, 0.1, 5);
    f.at(0, 48, 0, () => {
        f.use(straw, 'thatch').lathe(0, 0, 0, [[9, 0.4], [8.8, 1.3], [5.6, 1.7], [4.1, 5.6], [0, 6.4]], { seg: 13 });
        f.use(0x64412a, 'leather').cyl(0, 1.6, 0, 5.8, 1.8, { r2: 5.15, seg: 13 });
    }, { rz: -0.14, rx: -0.13 });
    raven(f, 18, 40.3, 0, -1.1, 0.86);
}

export const scarecrowModel = people => build(`farm:scarecrow:${people}`, f => scarecrow(f, people));

// The build button uses the same scarecrow amid ears of grain and green shoots.
export const farmPortrait = (people, climate = 'temperate') => build(`farm:portrait:${people}:${climate}`, f => {
    f.use(soilOf(climate), 'dirt').box(0, -6, 0, 150, 7, 110);
    for (let row = 0; row < 7; row++) {
        const z = (row - 3) * 15;
        f.use(soilOf(climate), 'dirt').box(0, 0, z, 146, 5, 11, { taper: 1, taperZ: 0.5 });
        for (let i = 0; i < 17; i++) {
            const x = (i - 8) * 8.4 + (row % 2) * 3, h = (row < 4 ? 21 : 12) + f.random() * 6;
            if (Math.abs(x) < 10 && Math.abs(z) < 10) continue;
            f.use(row < 4 ? 0xada244 : 0x739336, 'plain').beam([x, 3, z], [x + 2, h, z], 1, 0.6, 4);
            for (const s of [-1, 1]) f.beam([x, 4, z], [x + s * 5, h * 0.8, z + s * 3], 2, 0.1, 4);
            if (row < 4) f.use(i % 2 ? 0xd8b050 : 0xe7be61, 'thatch').beam([x + 1, h - 4, z], [x + 4, h + 5, z], 2.9, 1.1, 5);
        }
    }
    f.at(0, 4, 0, () => scarecrow(f, people), { s: 1.35 });
});

export const CROP_OF = { kingdom: 'wheat', emirate: 'melon', 'iron-host': 'rice', 'night-court': 'mushroom', 'warlike-clan': 'cabbage' };
export const cropModel = farmCrop;

// Tiles never change place, so the lie of each is worked out once.
const layouts = new Map();
export function layoutOf(farm) {
    // Building beside a field may level some of its ground.
    const known = layouts.get(farm.id), ground = Terrain.data, reshaped = Terrain.changes.length;
    if (known && known.x === farm.x && known.y === farm.y && known.ground === ground && known.reshaped === reshaped) return known;
    const across = Math.round(farm.width / TILE_W), deep = Math.round(farm.height / TILE_D), tiles = [], h = (x, y) => Terrain.elevation(x, y);
    for (let j = 0; j < deep; j++) for (let i = 0; i < across; i++) {
        const x = farm.x + (i + 0.5) * TILE_W, z = farm.y + (j + 0.5) * TILE_D, a = TILE_W / 2, b = TILE_D / 2;
        const nw = h(x - a, z - b), ne = h(x + a, z - b), sw = h(x - a, z + b), se = h(x + a, z + b), dx = (ne + se - nw - sw) / 2 / TILE_W, dz = (sw + se - nw - ne) / 2 / TILE_D;
        const y = Math.max((nw + ne + sw + se) / 4, h(x, z)) + 1.6, chance = (Math.sin(i * 127.1 + j * 311.7 + farm.id % 997) * 43758.5453 % 1 + 1) % 1;
        // The furrows run along x; the field is sown and reaped row by row, there and back.
        tiles.push({ x, z, y, chance, turn: chance > 0.5, furrow: Farms.furrowTo(farm, x, z), order: (j * across + (j % 2 ? across - 1 - i : i) + 0.5) / (across * deep),
            matrix: new THREE.Matrix4().set(1, 0, 0, x, dx, 1, dz, y, 0, 0, 1, z, 0, 0, 0, 1) });
    }
    const layout = { x: farm.x, y: farm.y, ground, reshaped, tiles };
    if (layouts.size > 300) layouts.clear();
    layouts.set(farm.id, layout);
    return layout;
}

// What stands on a tile: which stage of the crop, and how tall. Null is bare earth.
export function cropOnTile(crop, tile) {
    if (!crop || crop.phase === 'sow') return null;
    if (crop.phase === 'ripe') return tile.order < 1 - crop.food / Farms.harvestOf(crop) ? null : { stage: 2, size: 0.94 + tile.chance * 0.12 };
    const grown = crop.growth * 1.06 - tile.chance * 0.06;
    if (grown < 0.04) return null;
    if (grown < 0.3) return { stage: 0, size: 0.55 + grown * 1.5 };
    return grown < 0.88 ? { stage: 1, size: 0.42 + (grown - 0.3) * 0.96 } : { stage: 2, size: 0.92 + tile.chance * 0.1 };
}
