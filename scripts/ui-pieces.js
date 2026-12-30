// Every picture of the interface. Sizes are in interface pixels; see ui-relief.js for the tools.
const PIECES = {};
const CARVED = { solid: false, lift: -3, bevel: 1.4 };

// ---- Tiles: walls, boards and the moulding along the top of the console
PIECES.stone = () => new Relief(720, 216, 1.5).add(box(0, 0, 720, 216), { mat: 'stone', lift: 0 }).add(joints(720, 4, 54, 6, 3), CARVED).render({ wrapX: true, wrapY: true });
PIECES.oak = () => {
    const r = new Relief(480, 240, 1.5).add(box(0, 0, 480, 240), { mat: 'oak', lift: 0 });
    for (let j = 0; j < 4; j++) r.add(line(2, [-9, j * 60], [489, j * 60]), { ...CARVED, lift: -2.5 });
    return r.render({ wrapX: true, wrapY: true });
};
PIECES.cornice = () => {
    const r = new Relief(84, 20).add(box(-20, 0, 124, 20), { mat: 'stone', lift: 0 }).add(box(-20, 0, 124, 6), { lift: 6, bevel: 3 }).add(box(-20, 7, 124, 8), { lift: -3, bevel: 4, profile: 'hollow' });
    return r.add(dots(Array.from({ length: 9 }, (_, i) => [i * 10.5, 11]), 3.6), { mat: 'gold', lift: 4.5, bevel: 3.6 }).render({ wrapX: true });
};

// ---- Frames, cut into nine by CSS
PIECES.well = () => {
    const r = new Relief(96, 96).add(rim(0, 0, 96, 96, 11, 5), { mat: 'iron', lift: 5, bevel: 4 }).add(rim(9, 9, 78, 78, 3, 2), { mat: 'gold', lift: 2, bevel: 1.5, flat: 1 });
    for (const [a, b, t] of [[15, 15, 0], [81, 15, 1], [81, 81, 2], [15, 81, 3]]) {
        r.add(moved(x => { leaf(0, 0, 0, 9)(x); x.beginPath(); leaf(0, 0, Math.PI / 2, 9)(x); }, a, b, t * Math.PI / 2), { mat: 'gold', lift: 4, bevel: 3 });
        r.add(disc(a - 6 + (t % 3 ? 12 : 0), b - 6 + (t > 1 ? 12 : 0), 8), { mat: 'bronze', lift: 5, bevel: 6, flat: 5 });
    }
    return r.render({ shadow: 0.7 });
};
PIECES.frame = () => {
    const r = new Relief(260, 260).add(rim(0, 0, 260, 260, 40, 6), { mat: 'stone', lift: 9, bevel: 8 }).add(rim(12, 12, 236, 236, 12, 3), { ...CARVED, lift: -5, bevel: 5, profile: 'hollow' });
    r.add(rim(30, 30, 200, 200, 5, 2), { mat: 'gold', lift: 4, bevel: 2.5, flat: 5 }).add(rim(35, 35, 190, 190, 5, 1), { mat: 'iron', lift: 2, bevel: 3, flat: 1 });
    for (const [a, b, t] of [[34, 34, 0], [226, 34, 1], [226, 226, 2], [34, 226, 3]]) {
        r.add(moved(box(-34, -34, 56, 56, 5), a, b, t * Math.PI / 2), { mat: 'stone', lift: 8, bevel: 5, flat: 6 });
        r.add(moved(box(-27, -27, 42, 42, 3), a, b, t * Math.PI / 2), { ...CARVED, lift: -4, bevel: 3 });
        r.add(moved(flower(-6, -6, 19, TAU / 8), a, b, t * Math.PI / 2), { mat: 'gold', lift: 6, bevel: 6 }).add(moved(disc(-6, -6, 5), a, b, t * Math.PI / 2), { mat: 'crimson', lift: 5, bevel: 5 });
    }
    return r.render();
};
const slot = (metal, back, lift) => () => {
    const r = new Relief(80, 80).add(box(0, 0, 80, 80, 6), { mat: metal, lift: 5, bevel: 4 }).add(box(6, 6, 68, 68, 3), { mat: back, lift, bevel: 3, profile: 'chamfer', flat: 5 });
    return r.add(dots([[5.5, 5.5], [74.5, 5.5], [5.5, 74.5], [74.5, 74.5]], 3.4), { mat: 'gold', lift: 3, bevel: 3 }).render({ shadow: 0.8, ambient: 0.5 });
};
PIECES.slot = slot('iron', 'leather', -5); PIECES['slot-on'] = slot('gold', 'crimson', -4);
const plaque = (metal, face) => () => {
    const r = new Relief(150, 64).add(box(0, 0, 150, 64, 6), { mat: metal, lift: 5, bevel: 4 }).add(box(6, 6, 138, 52, 3), { mat: face, lift: -3, bevel: 3, profile: 'chamfer', flat: 5 }).add(box(9, 9, 132, 46, 2), { lift: 3.5, bevel: 6 });
    return r.add(dots([[7, 7], [143, 7], [7, 57], [143, 57]], 4.6), { mat: 'gold', lift: 4, bevel: 4 }).render({ shadow: 0.8 });
};
PIECES.button = plaque('iron', 'oak'); PIECES['button-on'] = plaque('gold', 'oak'); PIECES['button-go'] = plaque('gold', 'crimson');

// ---- Stonework
const lancet = (a, foot, half, spring, rise) => x => { x.moveTo(a - half, foot); x.lineTo(a - half, spring); x.bezierCurveTo(a - half, spring - rise * 0.5, a - half * 0.45, spring - rise * 0.82, a, spring - rise); x.bezierCurveTo(a + half * 0.45, spring - rise * 0.82, a + half, spring - rise * 0.5, a + half, spring); x.lineTo(a + half, foot); x.closePath(); x.fill(); };
PIECES.niche = () => {
    const r = new Relief(140, 168).add(box(0, 0, 140, 168, 3), { mat: 'stone', lift: 6, bevel: 5 });
    for (const a of [14, 126]) r.add(moved(path('M0-9A9 9 0 1 0 .01-9M-3-3H3V3H-3Z'), a, 16, 0, 0.9), { ...CARVED, lift: -3 });
    r.add(lancet(70, 162, 62, 84, 78), { mat: 'stone', lift: 5, bevel: 5 }).add(lancet(70, 160, 55, 84, 70), { mat: 'gold', lift: 2, bevel: 2, flat: 5 });
    return r.add(lancet(70, 158, 51, 84, 65), { mat: 'leather', lift: -8, bevel: 5, flat: 5 }).render({ ambient: 0.5 });
};
// The gate of the main menu, 720 by 1080: orders of carved arches around a pair of oak doors.
const shield = (a, b, k) => moved(path('M-50-58H50V-4C50 34 24 56 0 70-24 56-50 34-50-4Z'), a, b, 0, k);
PIECES.gate = () => {
    const r = new Relief(720, 1080, 1.5).add(box(0, -10, 720, 1100), { mat: 'stone', lift: 0 }).add(joints(720, 18, 60, 5, 8), { ...CARVED, lift: -4, bevel: 2 });
    // Shafts at both sides, with capitals and bases
    for (const a of [44, 676]) {
        r.add(box(a - 34, -10, 68, 1100), { mat: 'stone', lift: 14, bevel: 26, flat: 2 });
        for (const [b, h, w] of [[0, 20, 50], [20, 12, 42], [332, 10, 42], [342, 26, 48], [1030, 60, 50]]) r.add(box(a - w, b, w * 2, h, 4), { mat: 'stone', lift: 9, bevel: 7, flat: 11 });
        for (const b of [180, 560, 800]) r.add(flower(a, b, 24, TAU / 8), { mat: 'stone', lift: 8, bevel: 8 }).add(disc(a, b, 7), { mat: 'gold', lift: 6, bevel: 6 });
    }
    // The title tablet, with a vine carved round it
    r.add(box(96, 40, 528, 268, 6), { mat: 'stone', lift: 10, bevel: 9, flat: 4 }).add(rim(108, 52, 504, 244, 26, 4), { ...CARVED, lift: -5, bevel: 4 });
    const along = vine(440, 10, 40, 4), down = vine(180, 10, 36, 6);
    for (const [v, a, b, t] of [[along, 140, 65, 0], [along, 140, 283, 0], [down, 121, 84, Math.PI / 2], [down, 599, 84, Math.PI / 2]]) r.add(moved(v.stems, a, b, t), { mat: 'gold', lift: 4, bevel: 1.5 }).add(moved(v.leaves, a, b, t), { mat: 'gold', lift: 5, bevel: 3 });
    r.add(box(138, 82, 444, 184, 3), { mat: 'iron', lift: 4, bevel: 3, flat: 8 }).add(box(145, 89, 430, 170, 2), { mat: 'leather', lift: -8, bevel: 5, flat: 12, profile: 'chamfer' });
    // Three orders of arches
    r.add(lancet(360, 1100, 262, 640, 290), { mat: 'stone', lift: 11, bevel: 10, flat: 3 }).add(lancet(360, 1100, 240, 640, 262), { mat: 'stone', lift: -7, bevel: 8, flat: 14, profile: 'hollow' });
    for (let i = 0; i < 27; i++) {
        const t = i / 26 * 2 - 1, s = Math.sign(t), u = Math.abs(t), h = 227, rise = 247;
        // Along the jambs, then along the curve of the arch
        const [a, b] = u > 0.5 ? [s * h, 640 + (u - 0.5) * 2 * 410] : (() => { const q = 1 - u * 2, p = 1 - q; return [s * (h * p ** 3 + 3 * h * p * p * q + 3 * h * 0.45 * p * q * q), 640 - rise * (3 * 0.5 * p * p * q + 3 * 0.82 * p * q * q + q ** 3)]; })();
        r.add(flower(360 + a, b, 12, TAU / 8), { mat: i % 2 ? 'gold' : 'stone', lift: 6, bevel: 5 });
    }
    r.add(lancet(360, 1100, 214, 640, 232), { mat: 'stone', lift: 9, bevel: 7, flat: 6 }).add(lancet(360, 1100, 202, 640, 218), { mat: 'gold', lift: 2, bevel: 2, flat: 14 }).add(lancet(360, 1100, 198, 640, 213), { mat: 'oak', lift: -14, bevel: 6, flat: 12, profile: 'chamfer' });
    for (const b of [1060]) r.add(box(162, b, 396, 34), { mat: 'stone', lift: 12, bevel: 8, flat: 0 });
    // Arms over the door
    for (const s of [-1, 1]) {
        r.add(moved(poly([-5, 64], [-5, -70], [0, -88], [5, -70], [5, 64]), 360, 552, s * 0.82), { mat: 'steel', lift: 6, bevel: 4, flat: 4 });
        r.add(moved(x => { box(-19, 64, 38, 7, 3)(x); x.beginPath(); box(-3.5, 70, 7, 22, 2)(x); x.beginPath(); disc(0, 97, 6)(x); }, 360, 552, s * 0.82), { mat: 'gold', lift: 7, bevel: 4, flat: 5 });
    }
    r.add(shield(360, 552, 0.98), { mat: 'gold', lift: 8, bevel: 5, flat: 6 }).add(shield(360, 552, 0.84), { mat: 'crimson', lift: -2, bevel: 4, flat: 12 });
    return r.add(path('M328 570V530L343 547 360 520 377 547 392 530V570ZM328 576H392V584H328Z'), { mat: 'gold', lift: 6, bevel: 4 }).add(dots([[328, 527], [360, 516], [392, 527]], 4.5), { mat: 'gold', lift: 6, bevel: 4 }).render({ ambient: 0.36 });
};
PIECES.title = () => new Relief(420, 160).add(words('Medieval', 210, 74, '700 96px Almendra'), { mat: 'gold', lift: 6, bevel: 4.5 }).add(words('Days', 210, 146, '700 88px Almendra'), { mat: 'gold', lift: 6, bevel: 4.5 }).render({ ambient: 0.6, shadow: 0.4, wear: 0.6 });

// ---- Goods and tools
const icon = (draw, light = 0.58) => () => { const r = new Relief(64, 64, 1.75); draw(r); return r.render({ ambient: light, shadow: 0.8 }); };
PIECES.food = icon(r => r.add(path('M32 20C14 8 4 24 9 40 13 58 24 62 32 57 40 62 51 58 55 40 60 24 50 8 32 20Z'), { mat: 'crimson', lift: 13, bevel: 22 }).add(path('M32 20Q32 10 37 5', 4), { mat: 'oak', lift: 4, bevel: 2 }).add(path('M35 14Q44 2 57 8 48 19 35 14Z'), { mat: 'leaf', lift: 4, bevel: 4 }), 0.8);
PIECES.wood = icon(r => { for (const [a, b] of [[2, 32], [12, 11]]) r.add(box(a, b, 50, 21, 10), { mat: 'timber', lift: 9, bevel: 10 }).add(x => { x.ellipse(a + 45, b + 10.5, 7.5, 10.5, 0, 0, TAU); x.fill(); }, { mat: 'parchment', lift: 1, bevel: 2 }).add(x => { x.lineWidth = 1.6; x.ellipse(a + 45, b + 10.5, 3.6, 5.6, 0, 0, TAU); x.stroke(); }, { mat: 'oak', lift: -1, bevel: 1 }); }, 0.75);
PIECES.rock = icon(r => { for (const [a, b, w, h] of [[2, 36, 29, 23], [33, 36, 29, 23], [16, 10, 32, 24]]) r.add(box(a, b, w, h, 4), { mat: 'stone', lift: 9, bevel: 7 }); }, 0.75);
PIECES.gold = icon(r => { for (const [a, b, k] of [[31, 21, 0], [20, 42, 4], [43, 40, 8]]) r.add(disc(a, b, 18), { mat: 'gold', lift: 5, bevel: 3, flat: k }).add(hoop(a, b, 14, 12), { lift: -2, bevel: 1 }).add(x => { x.rect(a - 2, b - 8, 4, 16); x.rect(a - 8, b - 2, 16, 4); x.fill(); }, { lift: 3, bevel: 2 }); });
PIECES.people = icon(r => r.add(path('M12 58V28C12-2 52-2 52 28V58L38 62H26Z'), { mat: 'steel', lift: 12, bevel: 14 }).add(path('M16 27H48V32H34V57H30V32H16Z'), { mat: 'iron', lift: -7, bevel: 2 }));
const tool = draw => icon(r => r.add(draw, { mat: 'gold', lift: 7, bevel: 5 }));
PIECES["menu-bars"] = tool(x => { for (const b of [14, 28, 42]) box(8, b, 48, 8, 4)(x), x.beginPath(); });
PIECES.tree = tool(x => { box(20, 4, 24, 17, 3)(x); for (const a of [4, 40]) { x.beginPath(); box(a, 42, 20, 17, 3)(x); } x.beginPath(); line(6, [32, 20], [32, 32])(x); x.beginPath(); line(6, [14, 43], [14, 32], [50, 32], [50, 43])(x); });
PIECES.settings = tool(x => { for (let i = 0; i < 8; i++) { x.beginPath(); moved(box(-5.5, -29, 11, 14, 2), 32, 32, i * TAU / 8)(x); } x.beginPath(); hoop(32, 32, 21, 9)(x); });
PIECES.music = tool(x => { path('M24 48V12L54 6V42', 6)(x); x.beginPath(); x.ellipse(16.5, 49, 10, 7.5, -0.3, 0, TAU); x.fill(); x.beginPath(); x.ellipse(46.5, 43, 10, 7.5, -0.3, 0, TAU); x.fill(); });
PIECES.full = tool(x => { for (let i = 0; i < 4; i++) { x.beginPath(); moved(path('M-24-8V-24H-8', 7), 32, 32, i * TAU / 4)(x); } });
PIECES.left = tool(x => { path('M16 40A20 20 0 1 0 18 20', 7)(x); x.beginPath(); poly([6, 22], [28, 8], [28, 32])(x); });
PIECES.right = tool(moved(x => { path('M16 40A20 20 0 1 0 18 20', 7)(x); x.beginPath(); poly([6, 22], [28, 8], [28, 32])(x); }, 64, 0, 0, -1, 1));
PIECES.close = tool(x => { for (const t of [1, -1]) { x.beginPath(); moved(box(-27, -5, 54, 10, 3), 32, 32, t * Math.PI / 4)(x); } });
PIECES.compass = tool(x => { path('M32 2L39 25 62 32 39 39 32 62 25 39 2 32 25 25Z')(x); });

// ---- Research
PIECES.sword = icon(r => r.add(moved(poly([-5, 12], [-5, -26], [0, -34], [5, -26], [5, 12]), 32, 34, 0.78), { mat: 'steel', lift: 6, bevel: 4 }).add(moved(x => { box(-13, 12, 26, 6, 3)(x); x.beginPath(); box(-3, 16, 6, 12, 2)(x); x.beginPath(); disc(0, 30, 5)(x); }, 32, 34, 0.78), { mat: 'gold', lift: 6, bevel: 3 }));
PIECES.arrow = icon(r => r.add(line(4, [12, 52], [48, 16]), { mat: 'timber', lift: 4, bevel: 2 }).add(poly([60, 4], [52, 28], [36, 12]), { mat: 'steel', lift: 6, bevel: 5 }).add(poly([4, 48], [18, 34], [24, 40], [16, 48], [24, 48], [16, 60]), { mat: 'crimson', lift: 4, bevel: 3 }));
PIECES.tower = icon(r => r.add(path('M10 6H20V14H27V6H37V14H44V6H54V26L48 32V60H16V32L10 26Z'), { mat: 'stone', lift: 9, bevel: 6 }).add(lancet(32, 60, 8, 48, 10), { mat: 'leather', lift: -6, bevel: 2 }), 0.75);
PIECES.rope = icon(r => r.add(path('M32 8C18 2 8 8 14 16 22 26 8 30 6 24', 5), { mat: 'parchment', lift: 5, bevel: 2.5 }).add(path('M32 14V56M10 36C10 52 20 57 32 57 44 57 54 52 54 36', 6), { mat: 'steel', lift: 6, bevel: 3 }).add(poly([2, 42], [10, 26], [18, 42]), { mat: 'steel', lift: 6, bevel: 4 }).add(poly([46, 42], [54, 26], [62, 42]), { mat: 'steel', lift: 6, bevel: 4 }).add(hoop(32, 10, 8, 4), { mat: 'steel', lift: 6, bevel: 2 }), 0.75);
PIECES.hammer = icon(r => r.add(line(8, [14, 56], [38, 26]), { mat: 'timber', lift: 6, bevel: 4 }).add(moved(box(-20, -10, 40, 20, 3), 42, 20, 0.67), { mat: 'steel', lift: 8, bevel: 6 }));
PIECES.flask = icon(r => r.add(path('M25 6H39V24L54 50C57 57 53 60 48 60H16C11 60 7 57 10 50L25 24Z'), { mat: 'steel', lift: 8, bevel: 8 }).add(path('M18 44H46L50 52C51 55 49 56 47 56H17C15 56 13 55 14 52Z'), { mat: 'crimson', lift: 3, bevel: 4 }).add(box(21, 3, 22, 7, 3), { mat: 'timber', lift: 5, bevel: 3 }), 0.75);
PIECES.scroll = icon(r => { r.add(box(14, 10, 36, 44, 2), { mat: 'parchment', lift: 5, bevel: 5 }); for (const b of [5, 49]) r.add(box(8, b, 48, 10, 5), { mat: 'parchment', lift: 8, bevel: 5 }); for (const b of [22, 30, 38]) r.add(line(2.5, [20, b], [44, b]), { mat: 'leather', lift: -1, bevel: 1 }); r.add(disc(42, 42, 6), { mat: 'crimson', lift: 5, bevel: 4 }); }, 0.75);
PIECES.lift = icon(r => r.add(line(4, [2, 10], [62, 22]), { mat: 'steel', lift: 4, bevel: 2 }).add(path('M32 16V30M18 30H46', 4), { mat: 'iron', lift: 4, bevel: 2 }).add(disc(32, 16, 7), { mat: 'gold', lift: 6, bevel: 4 }).add(path('M14 32H50L46 58H18Z'), { mat: 'timber', lift: 8, bevel: 5 }).add(line(2.5, [16, 44], [48, 44]), CARVED), 0.75);
PIECES.shield = icon(r => r.add(shield(32, 30, 0.48), { mat: 'gold', lift: 6, bevel: 4 }).add(shield(32, 30, 0.38), { mat: 'crimson', lift: 3, bevel: 6 }).add(x => { x.rect(29, 8, 6, 44); x.rect(14, 22, 36, 6); x.fill(); }, { mat: 'gold', lift: 4, bevel: 3 }));
PIECES.faith = icon(r => r.add(hoop(32, 32, 30, 24), { mat: 'gold', lift: 6, bevel: 4 }).add(path('M33 9C37 20 49 25 47 39 46 49 39 54 32 54 24 54 17 49 17 39 17 31 23 28 24 20 28 23 30 26 30 30 34 25 35 17 33 9Z'), { mat: 'crimson', lift: 8, bevel: 7 }).add(path('M33 32C35 38 40 40 39 45 38 50 35 51 32 51 28 51 25 49 25 44 25 40 31 38 33 32Z'), { mat: 'gold', lift: 6, bevel: 5 }), 0.75);
PIECES.herbs = icon(r => { r.add(path('M32 62V14', 4), { mat: 'leaf', lift: 4, bevel: 2 }); for (const [b, size] of [[52, 18], [38, 16], [24, 13]]) r.add(x => { leaf(32, b, -0.5, size)(x); x.beginPath(); leaf(32, b, Math.PI + 0.5, size)(x); }, { mat: 'leaf', lift: 6, bevel: 5 }); r.add(leaf(32, 18, -Math.PI / 2, 10), { mat: 'leaf', lift: 6, bevel: 4 }); }, 0.8);
PIECES.horn = icon(r => r.add(path('M4 22C14 50 44 56 60 18L46 12C42 32 24 34 14 16Z'), { mat: 'parchment', lift: 9, bevel: 9 }).add(path('M60 18L46 12 48 6 63 13ZM4 22L14 16 11 11 1 17Z'), { mat: 'gold', lift: 8, bevel: 4 }), 0.75);

// Worker upgrades. Set each piece at its own depth so rims, spokes and bindings
// keep a clean silhouette over the layers behind them at action-button size.
const craftIcon = draw => icon(r => {
    const add = (shape, mat, flat, lift = 3, bevel = 2) => r.add(shape, { mat, flat, lift, bevel });
    const wheel = (x, y, radius, depth = 3, spokes = 8) => {
        const part = (shape, mat, z, lift, bevel) => add(moved(shape, x, y, 0, radius / 16), mat, depth + z, lift, bevel * radius / 16);
        for (let i = 0; i < spokes / 2; i++) part(moved(box(-1.5, -14, 3, 28, 1), 0, 0, i * TAU / spokes), 'timber', 0, 2.8, 1.6);
        part(hoop(0, 0, 16, 11), 'iron', 0, 3.5, 1.6);
        part(hoop(0, 0, 14.6, 11.4), 'bronze', 2, 2.4, 1.4);
        part(disc(0, 0, 5.2), 'iron', 2, 3.2, 2.2);
        part(disc(0, 0, 3.4), 'gold', 4, 3, 2);
    };
    draw(add, wheel);
}, 0.74);

PIECES.wheel = craftIcon((add, wheel) => {
    wheel(32, 32, 29);
    for (let i = 0; i < 8; i++) add(disc(32 + 23.6 * Math.cos(i * TAU / 8), 32 + 23.6 * Math.sin(i * TAU / 8), 1.7), 'gold', 7, 1.5, 1.2);
    add(disc(32, 32, 3.6), 'steel', 10, 2.5);
});
PIECES.cart = craftIcon((add, wheel) => {
    add(line(4.5, [24, 40], [59, 26]), 'timber', 0);
    add(path('M8 32L9 16Q12 8 21 9L34 11L30 35Z'), 'timber', 0, 6, 5);
    add(path('M12 12L11 29M23 10L21 30', 3), 'steel', 4, 2, 1.2);
    add(path('M21 31Q19 19 29 14L27 8L39 6L37 13Q49 17 45 32Z'), 'parchment', 3, 5, 5);
    add(line(3, [29, 14], [37, 12]), 'crimson', 6, 2);
    add(path('M3 22L48 25L43 44L9 42Z'), 'oak', 5);
    for (const y of [26, 33, 40]) add(line(6, [5 + (y - 26) / 4, y], [46 - (y - 26) / 4, y + 2]), 'timber', 6, 4, 2);
    add(path('M9 22L13 42M43 24L39 45', 4), 'iron', 8);
    for (const [x, y] of [[10, 26], [42, 28], [13, 39], [40, 42]]) add(disc(x, y, 1.65), 'gold', 10, 2, 1.3);
    add(line(5, [40, 41], [59, 34]), 'timber', 7);
    add(line(5, [54, 36], [59, 34]), 'crimson', 9);
    wheel(26, 46, 15, 10);
});
const plough = deep => craftIcon((add, wheel) => {
    add(path('M17 8L23 10Q32 18 32 39', 5), 'bronze', 0);
    add(line(6, [14, 7], [21, 9]), 'crimson', 1);
    add(line(5, [17, 26], [29, 20]), 'timber', 1);
    add(path('M25 47L26 27Q37 22 58 16', 6.5), 'timber', 2, 4, 3);
    add(line(4.5, [30, 43], [41, 22]), 'bronze', 2);
    add(line(4.5, [52, 14], [55, 21]), 'gold', 4);
    add(path('M6 17Q18 19 24 42L30 48', 6), 'timber', 3, 4, 3);
    add(line(6.6, [5, 16], [12, 19]), 'crimson', 4);
    add(line(3, [16, 18], [12, 23]), 'gold', 6, 2);
    add(disc(25, 30, 4), 'iron', 5);
    add(disc(25, 30, 2.3), 'gold', 7);
    if (deep) {
        add(line(5, [44, 22], [48, 37]), 'iron', 4);
        wheel(48, 37, 13.7, 6, 6);
    }
    add(path(deep ? 'M8 37Q22 45 35 33Q34 48 52 54Q19 67 8 37Z' : 'M11 40Q26 45 38 34Q39 46 56 52Q26 63 11 40Z'), 'steel', 7, 6, 5);
    add(path(deep ? 'M11 41Q26 54 37 48L52 54Q23 64 11 41Z' : 'M13 42Q28 52 42 46L56 52Q27 60 13 42Z'), 'steel', 9, 3, 2);
    add(line(2.4, [19, 42], [29, 41]), deep ? 'gold' : 'bronze', 11, 2, 1);
});
PIECES.plough = plough(false);
PIECES.plough2 = plough(true);

PIECES.scaffold = craftIcon(add => {
    add(path('M9 55L29 32L49 55M11 34L29 54L50 32M9 31L28 10L49 32', 4.5), 'bronze', 0);
    for (const x of [9, 30, 50]) add(line(5.5, [x, 6], [x, 57]), 'timber', 1);
    for (const y of [11, 33, 55]) {
        add(box(3, y - 3, 54, 6, 1), 'timber', 3, 4);
        for (const x of [9, 30, 50]) add(box(x - 3, y - 4, 6, 8, 1), 'parchment', 5, 2);
    }
    add(path('M14 9H26V25L20 21L14 25Z'), 'crimson', 5);
    add(line(2.5, [15, 11], [25, 11]), 'gold', 7, 2);
    for (let i = 0; i < 5; i++) add(line(3, [36 + i * 1.8, 29 + i * 7], [48 + i * 1.8, 29 + i * 7]), 'parchment', 6);
    add(path('M34 24L44 60M47 24L57 60', 4), 'bronze', 7);
});
PIECES.hoist = craftIcon((add, wheel) => {
    add(path('M5 22L21 11L56 16M54 16L54 40L42 49M54 40L60 49', 2.6), 'parchment', 0, 2, 1.2);
    add(path('M12 57L20 16L30 57M16 31L30 50M25 29L13 51', 5), 'timber', 1);
    add(line(6, [21, 6], [21, 30]), 'timber', 3);
    add(path('M23 3L39 6L23 12Z'), 'crimson', 4);
    add(line(6.5, [6, 25], [55, 16]), 'timber', 3);
    add(box(3, 23, 10, 11, 1), 'stone', 4);
    for (const [x, y] of [[21, 22], [54, 16]]) {
        add(disc(x, y, 5), 'iron', 5);
        add(disc(x, y, 3), 'gold', 7);
    }
    wheel(19, 44, 16, 5);
    add(box(41, 46, 19, 10, 2), 'stone', 3, 4);
    add(path('M44 46V57M57 46V57', 2.4), 'bronze', 6, 2, 1);
    add(line(4, [39, 57], [60, 57]), 'timber', 7);
    add(disc(54, 39, 3.5), 'gold', 2);
});

const fishingNet = ring => craftIcon(add => {
    const oval = (r, y, h) => moved(disc(0, 0, r), 32, y, 0, 1, h / r);
    const floats = (count, y, h, back) => {
        for (let i = 0; i < count; i++) {
            const a = i * TAU / count;
            if ((i > count / 2) !== back) continue;
            const x = 32 + Math.cos(a) * 26, top = y + Math.sin(a) * h;
            add(disc(x, top, ring ? 4 : 2.8), ring ? 'parchment' : 'iron', 6, 3);
            add(disc(x, top - 0.6, ring ? 2.85 : 1.65), ring ? (i % 2 ? 'crimson' : 'gold') : 'steel', 8, 2, 1.4);
        }
    };
    if (ring) {
        add(oval(27, 38, 17), 'water', 0, 3);
        add(moved(hoop(0, 0, 28, 24), 32, 38, 0, 1, 0.66), 'gold', 2);
        floats(12, 38, 17, true);
        // The forked tail and dorsal fin stand clear of the silver flank.
        add(path('M17 33L6 25L9 35L5 44L21 37ZM21 20L19 9L34 14Z'), 'bronze', 4);
        add(path('M14 36Q21 8 49 9Q53 25 36 32Q28 36 14 36Z'), 'steel', 5, 6, 6);
        add(path('M15 34Q22 9 49 9Q31 13 15 34Z'), 'water', 8, 2);
        add(path('M35 14Q32 24 42 27', 2), 'bronze', 10, 2, 1);
        add(disc(43, 16, 3.4), 'gold', 10);
        add(disc(43, 16, 1.9), 'iron', 12, 2, 1);
        add(path('M27 27L23 38L34 28Z'), 'gold', 10);
        add(path('M14 41Q20 36 27 41T44 41M27 47Q35 44 39 46', 2.2), 'parchment', 3, 1.5, 1);
        floats(12, 38, 17, false);
    } else {
        add(oval(27, 44, 11), 'water', 0);
        add(path('M6 44Q14 39 30 12H34Q47 36 58 44Q34 61 6 44Z'), 'water', 1);
        add(path('M6 44Q14 39 30 12M34 12Q47 36 58 44', 3.6), 'bronze', 2);
        // Tie each row to the two neighbouring knots in the row below.
        const knot = (i, row) => {
            const u = i * 2 / (row + 1) - 1;
            return [32 + u * (3 + 5.65 * row), 15 + row * (9.5 - u * u * 2)];
        };
        for (let j = 0; j < 4; j++) for (let i = 0; i <= j + 1; i++)
            add(line(2, knot(i, j + 1), knot(i, j), knot(i + 1, j + 1)), 'parchment', 3, 2, 1);
        add(path('M6 44Q32 66 58 44', 4), 'gold', 4);
        add(hoop(32, 9, 6.7, 3), 'gold', 4);
        add(box(25, 13, 14, 6, 2), 'crimson', 6);
        floats(10, 44, 11, false);
    }
});
PIECES.castnet = fishingNet(false);
PIECES.ringnet = fishingNet(true);

const road = paved => craftIcon(add => {
    // The stone courses follow the same bend and foreshortening as the verges.
    const lane = (u, t) => [35 + 6 * Math.cos(Math.PI * (1.12 * t + 0.1)) + u * (6 + 18 * t), 6 + 49 * t - u * (2 - 6 * t)];
    const outline = width => {
        const points = [];
        for (let i = 0; i <= 12; i++) points.push(lane(width, i / 12));
        for (let i = 12; i >= 0; i--) points.push(lane(-width, i / 12));
        return poly(...points);
    };
    add(outline(1.13), 'leaf', 0, 4, 3);
    add(outline(1), paved ? 'leather' : 'timber', 1, 2);
    if (paved) {
        const rows = [0, 0.07, 0.16, 0.27, 0.4, 0.56, 0.76, 1];
        for (let i = 1; i < rows.length; i++) {
            const a = rows[i - 1] + 0.008, b = rows[i] - 0.008;
            for (let j = -1; j < 3; j++) {
                const u = Math.max(-1, (j + (i % 2) / 2) * 2 / 3 - 1) + 0.02;
                const v = Math.min(1, (j + 1 + (i % 2) / 2) * 2 / 3 - 1) - 0.02;
                if (u < v) add(poly(lane(u, a), lane(v, a), lane(v, b), lane(u, b)), 'stone', 2, 2 + hash(i, j, 1) * 2, 0.9 + b);
            }
        }
    } else {
        for (let i = 0; i < 10; i++) for (let j = 0; j < 5; j++) {
            const t = (i + 0.2 + hash(i, j, 11) * 0.6) / 10, u = (j + hash(i, j, 12) * 0.8 - 2.4) * 0.38;
            const radius = (1 + t * 3.2) * (0.55 + hash(i, j, 7) * 0.75);
            add(moved(disc(0, 0, radius), ...lane(u, t), hash(i, j, 1) - 0.5, 1, 0.76), (i + j) % 4 ? 'stone' : 'parchment', 3, 2.6, radius);
        }
    }
    for (const [x, y, s] of [[11, 33, 1], [50, 42, 1.2], [48, 14, 0.75], [24, 16, 0.7]]) {
        add(moved(path('M0 5Q-4 3 -6 -5L-1 0L1 -8L3 0L7 -4L4 5Z'), x, y, 0, s), 'leaf', 4, 3);
    }
});
PIECES.gravelway = road(false);
PIECES.pavedway = road(true);
