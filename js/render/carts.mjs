// The carts workers bring goods home with (js/carts.js): body, wheels and load are separate models, so
// that the wheels roll and the load grows. Forward is +z. The first is pulled by hand, the second by a beast.
import { build, peoples } from './architecture.mjs';
import { wheel } from './props.mjs';

const SIDES = [-1, 1], { PI } = Math;
export const WHEEL = [0, 11, 14], BED = [0, 13, 17];                            // radius of the wheels, height of the floor
export const cartBody = (people, level) => build(`cart:${people}:${level}`, f => {
    const { palette: p } = peoples[people], big = level === 2, w = big ? 15 : 10.5, l = big ? 27 : 17, y = BED[level], wall = big ? 9 : 6;
    f.use(p.timber, 'planks', { jitter: 0.1 }); for (let i = -2; i < 3; i++) f.box(i * w * 0.41, y - 2.4, -2, w * 0.38, 2.4, l * 2, { bottom: true });
    for (const s of SIDES) {
        f.use(p.timber, 'logs').box(s * w, y - 4, -2, 2.6, 3.4, l * 2 + 4).use(p.timber, 'planks', { jitter: 0.12 });
        for (let j = 0; j < (big ? 2 : 1); j++) f.box(s * (w + 0.6 + j * 0.7), y + j * 5.4, -2, 1.6, big ? 4.6 : wall, l * 2);
        f.use(p.timber, 'logs'); for (const z of [-l - 1, l - 4]) f.box(s * (w + 1), y - 3, z, 2.6, wall + 6, 2.6);
        // Shafts: to the hands of the one who pulls, or along the flanks of the beast
        if (big) f.beam([s * (w - 2), y - 3, l - 2], [s * 13, y + 6, l + 58], 1.9, 1.5, 6); else f.beam([s * (w - 2), y - 3, l - 2], [s * 8.5, y + 9, l + 18], 1.6, 1.3, 6);
    }
    f.use(p.timber, 'planks').box(0, y, -l - 2, w * 2, wall, 1.8).box(0, y, l - 3, w * 2, wall * 0.7, 1.8);
    if (big) f.use(p.timber, 'logs').beam([-13, y + 6, l + 57], [13, y + 6, l + 57], 1.5, 1.5, 6).use(0xffffff, 'cloth', { team: 1 }).box(0, y + 1, -l - 3.4, w * 1.5, 7, 0.8);
    else f.use(p.timber, 'logs').beam([-8.5, y + 9, l + 17], [8.5, y + 9, l + 17], 1.3, 1.3, 6);
});
export const cartWheels = (people, level) => build(`cart:wheels:${people}:${level}`, f => {
    const { palette: p } = peoples[people], w = level === 2 ? 19.5 : 14.5, r = WHEEL[level];
    f.use(0x3a3633, 'metal').beam([-w, 0, 0], [w, 0, 0], 1.3, 1.3, 6);
    for (const s of SIDES) f.at(s * w, 0, 0, () => wheel(f, 0, 0, 0, r, p.timber, 3.2, 8), { ry: PI / 2 });
});
// A full load, standing on the floor of the cart. `kind` is what is brought home; meat travels in baskets.
export const cartLoad = (kind, level) => build(`cart:load:${kind}:${level}`, f => {
    const big = level === 2, w = big ? 13 : 9, l = big ? 24 : 14.5, n = big ? 9 : 5;
    if (kind === 'wood') for (let j = 0; j < 3; j++) for (let i = 0; i < 3 - j; i++) { const r = w / 3.1, x = (i - (2 - j) / 2) * r * 2; f.use([0xb08a5c, 0xc09a68, 0x9c784e][(i + j) % 3], 'logs', { jitter: 0.1 }).beam([x, r + j * r * 1.7, -l - 3 + i % 2 * 3], [x, r + j * r * 1.7, l - i % 2 * 3], r, r * 0.92, 8); }
    else if (kind === 'stone' || kind === 'gold') {
        for (let i = 0; i < n * 2; i++) { const a = i * 2.4, q = Math.sqrt((i + 0.5) / n / 2); f.use(i % 3 ? 0x9b978c : 0x86837a, 'rock').ball(Math.cos(a) * q * w * 0.8, 4 + (1 - q) * 9, Math.sin(a) * q * l * 0.85, big ? 6.4 : 5, { seg: 6, rings: 4, flat: true, lump: 0.18 }); }
        if (kind === 'gold') for (let i = 0; i < n; i++) { const a = i * 2.4 + 1, q = Math.sqrt((i + 0.5) / n) * 0.8; f.use(0xe9b93c, 'metal').ball(Math.cos(a) * q * w * 0.8, 9 + (1 - q) * 9, Math.sin(a) * q * l * 0.8, big ? 4 : 3.2, { seg: 6, rings: 4, flat: true, lump: 0.2 }); }
    } else {
        for (let i = 0; i < n - 1; i++) { const x = (i % 2 ? 1 : -1) * w * 0.48, z = -l * 0.7 + (i >> 1) * l * (big ? 0.48 : 0.95); f.use(i % 3 ? 0xd9b659 : 0xb59a68, i % 3 ? 'thatch' : 'cloth').ball(x, 6, z, big ? 7.4 : 5.6, { sy: 1.1, seg: 9, lump: 0.08 }).use(0x6b4a2e, 'cloth').cyl(x, big ? 11 : 9, z, big ? 3 : 2.4, 1.6, { seg: 8 }); }
        f.use(0xd9b659, 'thatch').ball(0, 7, 0, w * 0.8, { sy: 0.9, sz: l / w * 0.75, seg: 10, half: true, lump: 0.1 });
    }
});
