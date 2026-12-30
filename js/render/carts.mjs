// The carts workers bring goods home with (js/carts.js): body, wheels and load are separate models, so
// that the wheels roll and the load grows. Forward is +z. The first is pulled by hand, the second by a beast.
import { build, peoples } from './architecture.mjs';
import { wagonWheel } from './props.mjs';

const SIDES = [-1, 1], IRON = 0x515661, BRASS = 0xd4a155;
export const WHEEL = [0, 11, 14], BED = [0, 13, 17];                            // radius of the wheels, height of the floor
export const SHAFT = [13, BED[2] + 6, 85];
export const cartBody = (people, level) => build(`cart:${people}:${level}`, f => {
    const { palette: p } = peoples[people], big = level === 2, w = big ? 15 : 10.5, l = big ? 27 : 17, y = BED[level], wall = big ? 9 : 6;
    f.use(p.timber, 'planks', { jitter: 0.1 }); for (let i = -2; i < 3; i++) f.box(i * w * 0.41, y - 2.4, -2, w * 0.38, 2.4, l * 2, { bottom: true });
    for (const s of SIDES) {
        f.use(p.timber, 'logs').box(s * w, y - 4, -2, 2.6, 3.4, l * 2 + 4).use(p.deck, 'boards', { jitter: 0.12 });
        for (let j = 0; j < (big ? 2 : 1); j++) f.box(s * (w + 0.6 + j * 0.7), y + j * 5.4, -2, 1.6, big ? 4.6 : wall, l * 2);
        for (const z of [-l - 1, l - 4]) {
            const x = s * (w + 1);
            f.use(p.timber, 'logs').box(x, y - 3, z, 2.6, wall + 6, 2.6);
            f.use(IRON, 'iron').box(x, y + wall - 2, z, 3.2, 4, 3.2);
            f.use(BRASS, 'bronze').beam([x, y + wall, z], [x + 1.95 * s, y + wall, z], 0.95, 0.8, 6);
        }
        f.use(0xbb864e, 'boards').box(s * (w + 1), y + wall - 0.1, -2, 2.4, 1.7, l * 2 + 1);
        // Shafts: to the hands of the one who pulls, or along the flanks of the beast
        const x = s * (big ? SHAFT[0] : w - 2), end = big ? SHAFT[2] : l + 18, up = big ? SHAFT[1] : y + 9;
        f.use(p.deck, 'logs').beam([x, y - 3, l - 2], [x, up, end], big ? 1.9 : 1.6, 1.35, 6);
        f.use(0x643b28, 'leather').beam([x, up - (big ? 1.5 : 4.8), end - (big ? 10 : 8)], [x, up, end], 1.9, 1.7, 6);
        f.use(BRASS, 'bronze').beam([x, up - (big ? 0.4 : 1.6), end - 2.6], [x, up, end], 1.95, 1.95, 6);
        f.use(IRON, 'iron').box(s * w * 0.7, y - 2, -l - 3, 2.3, wall + 2, 1.3);
    }
    f.use(p.deck, 'boards').box(0, y, -l - 2, w * 2, wall, 1.8).box(0, y, l - 3, w * 2, wall * 0.7, 1.8);
    f.use(0xffffff, 'damask', { team: 0.85 }).box(0, y + 0.6, -l - 3.2, w, wall, 1);
    f.use(BRASS, 'bronze').at(0, y + wall * 0.55, -l - 3.9, () => f.box(0, -wall * 0.23, 0, wall * 0.46, wall * 0.46, 0.6), { rz: Math.PI / 4 });
    if (!big) f.use(0x75472e, 'leather').beam([-8.5, y + 9, l + 17], [8.5, y + 9, l + 17], 1.4, 1.4, 6);
});
export const cartWheels = (people, level) => build(`cart:wheels:${people}:${level}`, f => {
    const { palette: p } = peoples[people], w = level === 2 ? 19.5 : 14.5, r = WHEEL[level];
    f.use(0x3a3633, 'metal').beam([-w, 0, 0], [w, 0, 0], 1.3, 1.3, 6);
    wagonWheel(f, w, r, 3.2, 8, p);
});
// A full load, standing on the floor of the cart. `kind` is what is brought home; meat travels in baskets.
export const cartLoad = (kind, level) => build(`cart:load:${kind}:${level}`, f => {
    const big = level === 2, w = big ? 13 : 9, l = big ? 24 : 14.5, n = big ? 9 : 5;
    if (kind === 'wood') {
        const r = w / 3.1;
        for (let j = 0; j < 3; j++) for (let i = 0; i < 3 - j; i++) {
            const x = (i * 2 - 2 + j) * r, y = (1 + j * 1.7) * r, z = l - i % 2 * 3;
            f.use([0x95653b, 0xb77e48, 0x734a36][(i + j) % 3], 'bark').beam([x, y, -z - 3], [x, y, z], r, r * 0.96, 8);
            f.use(0xe4b977, 'logs').beam([x, y, -z - 3.15], [x, y, z + 0.15], r * 0.85, r * 0.82, 8);
        }
        for (const z of [-l * 0.55, l * 0.45]) {
            f.use(0xf0d293, 'cloth').beam([-r * 0.6, r * 5.45, z], [r * 0.6, r * 5.45, z], 0.85);
            for (const s of SIDES) f.beam([s * r * 0.55, r * 5.45, z], [s * w, r, z], 0.85);
        }
    } else if (kind === 'stone' || kind === 'gold') {
        for (let i = 0; i < n * 2; i++) { const a = i * 2.4, q = Math.sqrt((i + 0.5) / n / 2); f.use(i % 3 ? 0x9b978c : 0x86837a, 'rock').ball(Math.cos(a) * q * w * 0.8, 4 + (1 - q) * 9, Math.sin(a) * q * l * 0.85, big ? 6.4 : 5, { seg: 6, rings: 4, flat: true, lump: 0.18 }); }
        if (kind === 'gold') for (let i = 0; i < n; i++) { const a = i * 2.4 + 1, q = Math.sqrt((i + 0.5) / n) * 0.8; f.use(0xe9b93c, 'metal').ball(Math.cos(a) * q * w * 0.8, 9 + (1 - q) * 9, Math.sin(a) * q * l * 0.8, big ? 4 : 3.2, { seg: 6, rings: 4, flat: true, lump: 0.2 }); }
    } else {
        const r = w * 0.5;
        for (let i = 0; i < n - 1; i++) {
            const x = (i % 2 ? 1 : -1) * r, z = -l * 0.75 + (i >> 1) * l * (big ? 0.48 : 1.2), h = r * (i % 3 ? 2 : 2.4);
            f.use(i % 3 ? 0xd6b782 : 0xb2885b, 'cloth').lathe(x, 0, z, [[r * 0.72, 0], [r, r], [r * 0.83, h], [r * 0.28, h + 2]], { seg: 7 });
            f.use(0x78462a, 'leather').cyl(x, h + 1.6, z, r * 0.42, 1.3, { seg: 7 });
            f.use(0xf1d6a0, 'cloth').cyl(x, h + 2.9, z, r * 0.3, 2, { r2: r * 0.57, seg: 7 });
        }
    }
});
