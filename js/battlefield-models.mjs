import * as THREE from '../vendor/three/three.module.min.js';

const themes = {
    kingdom: { cloth: 0x347c79, light: 0x769c84, trim: 0xd8bd79, pale: 0xdac6a0,
        stone: 0xa59a81, shade: 0x676758, roof: 0x3e7477, dark: 0x35484b, skin: 0xc98e62 },
    desert: { cloth: 0xd69b45, light: 0xefe1ae, trim: 0x6bb2a0, pale: 0xe9ce99,
        stone: 0xc9a473, shade: 0x947450, roof: 0x83a89b, dark: 0x51483b, skin: 0xae7450 },
    gothic: { cloth: 0x804d8d, light: 0xba89b1, trim: 0xd6a2a3, pale: 0xb5a6ab,
        stone: 0x757580, shade: 0x52515d, roof: 0x514960, dark: 0x312c3b, skin: 0xd6beb5 },
    host: { cloth: 0xa75140, light: 0xc98361, trim: 0xd5a774, pale: 0xcfb091,
        stone: 0x8e8880, shade: 0x67615c, roof: 0x794837, dark: 0x423934, skin: 0xbe855e },
    clan: { cloth: 0x50898a, light: 0x97aba3, trim: 0xdbac63, pale: 0xc3ac84,
        stone: 0x84806d, shade: 0x605e50, roof: 0x5c6551, dark: 0x383c31, skin: 0xa87855 }
};

const wood = 0x694633;
const timber = 0x46362f;
const leather = 0x604636;
const steel = 0xa4aeb1;
const iron = 0x535f62;
const canvas = 0xd9c899;
const up = new THREE.Vector3(0, 1, 0);

class Model {
    pieces = [];

    add(geometry, color, x, y, z) {
        geometry.translate(x, y, z);
        this.pieces.push({ geometry, color });
    }

    box(x, y, z, width, height, depth, color) {
        this.add(new THREE.BoxGeometry(width, height, depth), color, x, y, z);
    }

    round(x, y, z, width, height, depth, color, segments = 10) {
        const dome = new THREE.SphereGeometry(1, segments, 6);
        dome.scale(width, height, depth);
        this.add(dome, color, x, y, z);
    }

    column(x, y, z, top, bottom, height, color, segments = 9) {
        this.add(new THREE.CylinderGeometry(top, bottom, height, segments), color, x, y, z);
    }

    beam(from, to, startRadius, endRadius, color, segments = 7) {
        const a = new THREE.Vector3(...from);
        const b = new THREE.Vector3(...to);
        const delta = b.clone().sub(a);
        if (delta.lengthSq() < 0.0001) return;
        const mesh = new THREE.CylinderGeometry(endRadius, startRadius, delta.length(), segments);
        mesh.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, delta.normalize()));
        const center = a.lerp(b, 0.5);
        this.add(mesh, color, center.x, center.y, center.z);
    }

    prism(x, y, z, across, points, color) {
        const profile = new THREE.Shape(points.map(([depth, height]) => new THREE.Vector2(-depth, height)));
        const mesh = new THREE.ExtrudeGeometry(profile, { depth: across, bevelEnabled: false });
        mesh.rotateY(Math.PI / 2);
        this.add(mesh, color, x - across / 2, y, z);
    }

    quad(left, right, near, far, yNear, yFar, color) {
        const mesh = new THREE.BufferGeometry();
        mesh.setAttribute('position', new THREE.Float32BufferAttribute([
            left, yNear, near, left, yFar, far, right, yFar, far,
            left, yNear, near, right, yFar, far, right, yNear, near
        ], 3));
        mesh.computeVertexNormals();
        this.add(mesh, color, 0, 0, 0);
    }

    geometry() {
        const positions = [], normals = [], colors = [];
        for (const { geometry, color } of this.pieces) {
            const mesh = geometry.index ? geometry.toNonIndexed() : geometry;
            const position = mesh.attributes.position;
            const normal = mesh.attributes.normal;
            const paint = new THREE.Color(color);
            for (let i = 0; i < position.count; i++) {
                positions.push(position.getX(i), position.getY(i), position.getZ(i));
                normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
                colors.push(paint.r, paint.g, paint.b);
            }
            mesh.dispose();
            if (mesh !== geometry) geometry.dispose();
        }
        const out = new THREE.BufferGeometry();
        out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
        out.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        out.computeBoundingSphere();
        return out;
    }
}

function workshopDetails(model, x, z, w, d, h, style, tall) {
    const front = z + d / 2;
    const back = z - d / 2;
    const trim = Math.max(2.5, Math.min(7, w * 0.025));
    const frame = tall ? style.shade : timber;
    if (tall) stoneCourses(model, x, z, w, d, h, style);
    model.box(x, h * 0.07, z, w, h * 0.14, d, style.shade);
    for (const end of [front, back]) {
        const sign = end === front ? 1 : -1;
        model.box(x, h * 0.24, end + sign * 0.7, w, trim, 2, frame);
        model.box(x, h * 0.8, end + sign * 0.7, w, trim, 2, frame);
        if (end === front) {
            model.box(x, h * 0.25, end + 1.2, w * 0.18, h * 0.46, 2.8, wood);
            model.box(x, h * 0.49, end + 2.1, w * 0.22, trim, 3.2, style.trim);
            model.box(x + w * 0.043, h * 0.24, end + 3, 3, 3, 1.5, style.trim);
        }
        for (const s of [-1, 1]) {
            const wx = x + s * w * 0.30;
            model.box(wx, h * 0.54, end + sign * 1.1, w * 0.105, h * 0.31, 2, style.shade);
            model.box(wx, h * 0.56, end + sign * 2.1, w * 0.065, h * 0.22, 2, 0x252a32);
            model.box(wx, h * 0.47, end + sign * 2.6, w * 0.079, 4, 3, style.trim);
            model.box(x + s * (w / 2 - trim), h * 0.5, end + sign * 1, trim, h, 3, frame);
        }
    }
    for (const side of [-1, 1]) {
        const sx = x + side * (w / 2 + 0.8);
        model.box(sx, h * 0.31, z, 2, trim, d, frame);
        for (const dz of [-0.29, 0.29]) {
            model.box(sx, h * 0.53, z + d * dz, 2, h * 0.29, d * 0.115, style.shade);
            model.box(sx + side, h * 0.55, z + d * dz, 2, h * 0.20, d * 0.07, 0x282e33);
        }
    }
}

function stoneCourses(model, x, z, w, d, height, style) {
    const stones = [style.stone, style.pale, style.shade].map((color, i) =>
        new THREE.Color(style.stone).lerp(new THREE.Color(color), [0, 0.43, 0.37][i]).getHex());
    const rows = Math.max(3, Math.min(8, Math.floor(height / 13)));
    const rowHeight = height / rows;
    for (const sign of [-1, 1]) {
        for (const side of [false, true]) {
            const span = side ? d : w;
            const columns = Math.max(3, Math.min(15, Math.floor(span / 13)));
            const unit = span / columns;
            for (let row = 0; row < rows; row++) {
                for (let column = 0; column < columns; column++) {
                    const along = ((column + 0.5) * unit - span / 2);
                    const color = stones[(row * 17 + column * 13 + Number(side) + (sign > 0 ? 1 : 0)) % stones.length];
                    const y = (row + 0.5) * rowHeight;
                    if (side) model.box(x + sign * (w / 2 + 0.1), y, z + along, 1.65, rowHeight * 0.9, unit * 0.94, color);
                    else model.box(x + along, y, z + sign * (d / 2 + 0.1), unit * 0.94, rowHeight * 0.9, 1.65, color);
                }
            }
        }
    }
}

function domedRoof(model, x, y, z, w, d, rise, style) {
    const rim = new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    rim.scale(w / 2, rise, d / 2);
    model.add(rim, style.roof, x, y, z);
    model.box(x, y - 2, z, w, 5, d, style.shade);
    model.column(x, y + rise + 4, z, 2, 5, 9, style.trim);
}

function pitchedRoof(model, x, y, z, w, d, rise, style) {
    const half = d * 0.52;
    model.prism(x, y, z, w * 1.035, [[-half, 0], [half, 0], [0, rise]], style.roof);
    const roofTones = [style.roof, style.light, style.dark, style.pale].map((shade, i) =>
        new THREE.Color(style.roof).lerp(new THREE.Color(shade), [0, 0.23, 0.31, 0.17][i]).getHex());
    const rows = Math.max(5, Math.min(15, Math.floor(half / 9)));
    const columns = Math.max(6, Math.min(29, Math.floor(w / 13)));
    const tileWidth = w / columns;
    for (const s of [-1, 1]) {
        model.box(x, y, z + s * half, w * 1.05, 5, 5, style.dark);
        for (let row = 0; row < rows; row++) {
            const za = z + s * (row / rows) * half;
            const zb = z + s * ((row + 0.91) / rows) * half;
            const ya = y + rise * (1 - row / rows) + 1.5;
            const yb = y + rise * (1 - (row + 0.91) / rows) + 1.5;
            for (let column = 0; column <= columns; column++) {
                const left = Math.max(x - w / 2, x - w / 2 + (column - (row % 2) * 0.5) * tileWidth);
                const right = Math.min(x + w / 2, x - w / 2 + (column + 0.94 - (row % 2) * 0.5) * tileWidth);
                if (right <= left) continue;
                const color = roofTones[(row * 7 + column * 13 + (row * column % 7) + (s === 1 ? 2 : 0)) % roofTones.length];
                if (za < zb) model.quad(left, right, za, zb, ya, yb, color);
                else model.quad(left, right, zb, za, yb, ya, color);
            }
        }
    }
    model.box(x, y + rise, z, w * 1.05, 4, 3, style.dark);
}

function gateway(model, width, x, z, depth, style) {
    const half = width * 0.50;
    const opening = width * 0.405;
    const spring = width * 0.23;
    const rise = width * 0.31;
    const height = spring + rise + width * 0.17;
    const arc = Array.from({ length: 13 }, (_, i) => {
        const angle = Math.PI * (1 - i / 12);
        return new THREE.Vector2(Math.cos(angle) * opening, spring + Math.sin(angle) * rise);
    });
    const outline = new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(-opening, 0),
        ...arc, new THREE.Vector2(opening, 0), new THREE.Vector2(half, 0), new THREE.Vector2(half, height),
        new THREE.Vector2(-half, height)]);
    model.add(new THREE.ExtrudeGeometry(outline, { depth, bevelEnabled: false }), style.stone, x, 0, z - depth / 2);
    for (const sign of [-1, 1]) {
        for (let i = 1; i < arc.length; i++) {
            const point = arc[i];
            const previous = arc[i - 1];
            model.beam([x + previous.x, previous.y + 3, z + sign * depth * 0.51],
                [x + point.x, point.y + 3, z + sign * depth * 0.51], width * 0.022, width * 0.022, style.pale, 5);
        }
    }
    model.box(x, height + 4, z, width, 8, depth + 5, style.pale);
    flag(model, x, height + 8, z, width * 0.13, style);
}

function flag(model, x, y, z, size, style) {
    model.beam([x, y, z], [x, y + size, z], Math.max(1.3, size * 0.027), 1.1, timber, 5);
    model.box(x + size * 0.245, y + size * 0.73, z, size * 0.47, size * 0.35, 1.8, style.cloth);
    model.box(x + size * 0.21, y + size * 0.73, z, size * 0.045, size * 0.25, 2.8, style.trim);
}

export function factionStyle(folder) {
    if (folder === 'desert') return 'desert';
    if (folder === 'gothic_vampiric') return 'gothic';
    if (folder === 'enemy') return 'host';
    if (folder === 'jagged_warlike') return 'clan';
    return 'kingdom';
}

export function wallModel(length, depth, opening, doorDown, styleName, teamColor) {
    const style = themes[styleName];
    const model = new Model();
    const desert = styleName === 'desert';
    const masonry = (x, width, height) => {
        model.box(x, height / 2, 0, width, height, depth, style.stone);
        model.box(x, 6, 0, width, 12, depth, style.shade);
        model.box(x, height - 4, 0, width, 8, depth, style.pale);
        const count = Math.max(1, Math.round(width / 24));
        const spacing = width / count;
        for (let i = 0; i < count; i++) {
            const center = x - width / 2 + (i + 0.5) * spacing;
            const across = spacing * (desert ? 0.48 : 0.67);
            for (const side of [-1, 1]) {
                model.box(center, height + 5, side * depth * 0.3, across, 10, depth * 0.27, style.stone);
                model.box(center, height + 11, side * depth * 0.3, across * (desert ? 0.6 : 1), 3, depth * 0.28, style.pale);
                model.box(center, height * (i % 2 ? 0.4 : 0.58), side * depth / 2, across, 3, 1, style.shade);
            }
        }
    };
    if (opening) {
        const width = (length - opening) / 2;
        const tower = (length + opening) / 4;
        for (const side of [-1, 1]) {
            masonry(side * tower, width, 65);
            model.box(side * tower, 44, -depth / 2 - 0.7, width * 0.52, 23, 1.4, teamColor || style.cloth);
        }
        model.box(0, 61, 0, opening, 10, depth * 0.95, style.stone);
        model.box(0, 67, 0, opening, 4, depth, style.pale);
        model.box(0, 54, 0, opening, 4, depth * 0.73, style.shade);
        if (doorDown) {
            const boards = Math.ceil(opening / 10);
            for (let i = 0; i < boards; i++) {
                model.box(opening * ((i + 0.5) / boards - 0.5), 27, 0,
                    opening / boards - 0.6, 54, 7, i % 2 ? timber : wood);
            }
            model.box(0, 21, 0, opening, 5, 8, iron);
            model.box(0, 40, 0, opening, 5, 8, iron);
        }
    } else {
        masonry(0, length, 45);
        for (const side of [-1, 1]) model.box(0, 30, side * depth / 2, 13, 17, 1.5, teamColor || style.cloth);
    }
    return model.geometry();
}

export function buildingModel(building, parts, styleName, teamColor) {
    const style = teamColor ? { ...themes[styleName], cloth: teamColor } : themes[styleName];
    const model = new Model();
    for (const part of parts) {
        const w = part.width;
        const d = part.height;
        const x = part.x + w / 2 - building.x - building.width / 2;
        const z = part.y + d / 2 - building.y - building.height / 2;
        const tall = part.name === 'keep' || building.type === 'university';
        const large = building.type === 'town-center';
        if (part.name === 'wall' || part.name === 'tower') {
            const tower = part.name === 'tower';
            const h = tower ? Math.min(w, d) * 0.87 : Math.min(w, d) * 1.08;
            model.box(x, h / 2, z, w, h, d, style.stone);
            stoneCourses(model, x, z, w, d, h, style);
            model.box(x, h * 0.17, z, w, 5, d, style.shade);
            model.box(x, h - 3, z, w, 7, d, style.pale);
            if (tower && styleName === 'desert') {
                domedRoof(model, x, h, z, w, d, w * 0.40, style);
            } else if (tower && styleName === 'gothic') {
                pitchedRoof(model, x, h, z, w, d, w * 0.62, style);
            } else {
                const count = Math.max(2, Math.floor(Math.max(w, d) / (large ? 42 : 18)));
                for (let i = 0; i < count; i++) {
                    const t = (i + 0.5) / count - 0.5;
                    if (tower) {
                        for (const side of [-1, 1]) {
                            model.box(x + t * w, h + 8, z + side * d * 0.44, w / count * 0.56, 16, d * 0.14, style.stone);
                            model.box(x + side * w * 0.44, h + 8, z + t * d, w * 0.14, 16, d / count * 0.56, style.stone);
                        }
                    } else {
                        model.box(x + (w >= d ? t * w : 0), h + 5.5, z + (w < d ? t * d : 0),
                            w >= d ? w / count * 0.52 : w * 0.6, 11, w < d ? d / count * 0.52 : d * 0.6, style.stone);
                    }
                }
            }
            if (tower) {
                model.box(x, h * 0.51, z + d / 2 + 1, w * 0.15, h * 0.25, 2, style.dark);
                flag(model, x - w * 0.21, h + 7, z, Math.min(42, w * 0.36), style);
            }
        } else if (part.name === 'hall' || part.name === 'keep' || part.name === 'dome') {
            const h = Math.min(w, d) * (tall ? 0.67 : 0.57);
            model.box(x, h / 2, z, w, h, d, tall ? style.stone : style.pale);
            workshopDetails(model, x, z, w, d, h, style, tall);
            if (styleName === 'desert' || part.name === 'dome') {
                domedRoof(model, x, h, z, w, d, h * 0.49, style);
            } else {
                pitchedRoof(model, x, h, z, w, d, d * (styleName === 'gothic' ? 0.51 : 0.29), style);
            }
            if (large || building.type === 'barracks') {
                flag(model, x, h + d * 0.23, z, d * (large ? 0.24 : 0.22), style);
            }
            if (building.type === 'blacksmith' || building.type === 'house') {
                model.box(x + w * 0.25, h + d * 0.18, z - d * 0.2, w * 0.11, h * 0.8, d * 0.10, style.shade);
                model.box(x + w * 0.25, h + d * 0.18 + h * 0.4, z - d * 0.2, w * 0.13, 5, d * 0.12, style.stone);
            }
        } else if (part.name === 'targets') {
            for (let i = -1; i <= 1; i++) {
                const px = x + i * w * 0.28;
                model.box(px, 21, z, 6, 42, d, wood);
                model.round(px, 37, z, 15, 15, d * 0.48, canvas, 12);
                model.round(px, 37, z + d * 0.37, 6, 6, 2, 0xa85548, 10);
            }
        } else {
            model.box(x, 6, z, w, 12, d, part.name === 'forge' ? style.shade : wood);
            for (let i = 0; i < 8; i++) {
                model.box(x + (i / 7 - 0.5) * w * 0.94, 12, z, 3, 2, d, timber);
            }
            if (part.name === 'forge') model.box(x, 21, z, w * 0.65, 20, d * 0.63, 0xc87543);
            if (part.name === 'porch') {
                for (const sign of [-1, 1]) model.box(x + sign * w * 0.46, 24, z + d * 0.43, 6, 48, 6, wood);
                model.box(x, 47, z, w, 6, d, style.cloth);
            }
        }
    }
    if (building.type === 'town-center') gateway(model, building.width * 0.321, 0, building.height * 0.2275, building.height * 0.055, style);
    return model.geometry();
}

function personModel(type, styleName, pose, style) {
    const model = new Model();
    const worker = type === 'villager';
    const bow = type === 'archer';
    const crossbow = type === 'crossbowman';
    const heavy = type === 'warrior' || type === 'axeman';
    const stride = pose === 1 ? 8 : pose === 2 ? -8 : 0;
    const action = pose === 3 ? 9 : pose === 4 ? -5 : 0;
    const sleeve = worker ? style.light : style.cloth;
    for (const side of [-1, 1]) {
        const x = side * 6;
        const z = stride * side;
        model.beam([x, 7, z], [x, 23, z * 0.4], 3.7, 4.7, leather);
        model.round(x, 4, z + 2.5, 4.6, 3.7, 7, timber, 8);
    }
    const robe = styleName === 'desert';
    const vest = heavy ? iron : sleeve;
    model.column(0, 24, 0, 8.5, robe ? 12 : 9.5, robe ? 24 : 12, sleeve);
    model.column(0, 32, 0, heavy ? 13 : 10.5, 8.5, 19, vest);
    model.column(0, 25.5, 0, 9.5, 9.5, 3.4, leather);
    model.box(0, 26, 9, 4, 3.5, 2, style.trim);
    const workZ = 4 + action;
    model.beam([-11, 38, 0], [-13, 24, -stride * 0.5 + 2], 4.5, 3.5, sleeve);
    model.beam([11, 38, 0], [13, 25 + action * 0.45, workZ], 4.6, 3.2, sleeve);
    model.round(13, 25 + action * 0.45, workZ, 3.1, 3.6, 3.1, style.skin, 7);
    model.round(-13, 24, -stride * 0.5 + 2, 3.2, 3.6, 3.1, style.skin, 7);
    model.round(0, 48, 1.1, 6.7, 8, 6.6, style.skin, 10);
    model.box(-2.2, 49.5, 7, 1.5, 1.1, 0.7, style.dark);
    model.box(2.2, 49.5, 7, 1.5, 1.1, 0.7, style.dark);
    if (robe) {
        model.round(0, 54, 0, 8.4, 6.4, 8.2, style.pale, 11);
        model.column(0, 52.3, 0, 8.9, 8.6, 2.5, style.trim, 11);
        model.beam([-6, 51, -3], [-9, 39, -7], 2.9, 2.2, style.pale);
    } else if (styleName === 'gothic') {
        model.round(0, 53.1, -1.6, 7.7, 7.1, 7.7, style.dark, 10);
        model.column(0, 58.8, -2, 0.6, 6, 9, style.dark, 7);
        model.prism(0, 2, -8, 21, [[-3.8, 0], [2, 0], [5, 36], [1, 42]], style.cloth);
        model.box(0, 38, 5.4, 12, 4, 6, style.light);
    } else if (worker) {
        model.column(0, 54, 0, 9, 11, 2.2, style.trim, 12);
        model.column(0, 57, 0, 5.5, 7.4, 6, style.light, 10);
    } else {
        model.round(0, 53.4, -0.5, 7.7, 6.6, 7.8, heavy ? steel : iron, 9);
        model.box(0, 49.3, 7.2, 1.8, 5, 2.1, steel);
        if (heavy) {
            model.round(-10, 39, 0, 6.6, 4.1, 6.2, steel, 8);
            model.round(10, 39, 0, 6.6, 4.1, 6.2, steel, 8);
        }
    }
    if (worker) {
        model.box(0, 31, -8, 12, 15, 8, wood);
        model.box(0, 37, -11, 13, 2.5, 6, style.trim);
        model.beam([12, 6, workZ], [14, 41 + action, workZ], 1.7, 1.6, wood);
        model.box(14, 40 + action, workZ, 11, 4, 4, steel);
    } else if (bow || crossbow) {
        if (bow) {
            const points = [[13, 9, workZ], [15, 16, workZ + 6], [16, 25, workZ + 10],
                [15, 36, workZ + 6], [13, 44, workZ]];
            for (let i = 1; i < points.length; i++) model.beam(points[i - 1], points[i], 1.5, 1.45, style.trim);
            model.beam(points[0], points.at(-1), 0.64, 0.64, canvas, 4);
            model.beam([-4, 22, -9], [5, 46, -8], 4.5, 4.2, wood);
            for (const x of [3, 6, 8]) model.beam([x - 3, 37, -9], [x, 50, -9], 0.85, 0.85, style.trim, 4);
        } else {
            model.box(6, 31, workZ + 8, 5, 4, 27, wood);
            model.beam([-8, 33, workZ + 13], [19, 33, workZ + 13], 1.8, 1.8, iron);
            model.box(6, 34, workZ + 13, 1.7, 1.7, 21, style.trim);
        }
    } else {
        const hand = [13, 25 + action * 0.45, workZ];
        model.beam([13, hand[1] - 6, workZ - 3], [14, hand[1] + 20, workZ + 6], 1.4, 1.2, wood);
        if (type === 'axeman') {
            model.box(16, hand[1] + 18, workZ + 5, 11, 10, 3.4, steel);
            model.box(21, hand[1] + 18, workZ + 5, 2, 11, 3.7, 0xd3dad4);
        } else {
            model.beam([14, hand[1] + 2, workZ], [14, hand[1] + 26, workZ + 7], 2.5, 0.6, steel, 5);
            model.box(-14, 25, 9, 13, heavy ? 23 : 17, 3.1, style.cloth);
            model.box(-14, 27, 11, 3, 12, 2, style.trim);
            model.box(-14, 29, 11, 9, 3, 2, style.trim);
        }
    }
    return model.geometry();
}

function vehicleModel(type, pose, style) {
    const model = new Model();
    if (type === 'catapult' || type === 'ballista') {
        model.box(0, 17, 0, 53, 10, 72, wood);
        model.box(0, 23, 0, 46, 3, 66, leather);
        for (const x of [-27, 27]) for (const z of [-24, 24]) {
            model.beam([x - 3, 12, z], [x + 3, 12, z], 12, 12, timber, 10);
            model.beam([x - 4, 12, z], [x + 4, 12, z], 5, 5, steel, 9);
        }
        if (type === 'catapult') {
            for (const x of [-18, 18]) model.beam([x, 23, -12], [x, 43, 8], 4.7, 4.7, timber, 5);
            const rise = pose === 3 ? 20 : 0;
            model.beam([0, 29, 29], [0, 45 + rise, -29], 4.4, 3.8, wood, 6);
            model.round(0, 45 + rise, -29, 9, 5, 9, steel, 9);
        } else {
            model.box(0, 31, 0, 9, 10, 66, wood);
            model.beam([-30, 38, 14], [30, 38, 14], 2.7, 2.7, style.trim, 6);
            model.beam([0, 38, -20 + (pose === 3 ? 18 : 0)], [0, 38, 46], 1.4, 1.4, steel, 5);
        }
        model.box(0, 26, -33, 18, 9, 3, style.cloth);
    } else {
        const sizes = { fishingBoat: [23, 61], transportSmall: [34, 79], transportLarge: [43, 116], warship: [48, 140] };
        const [w, d] = sizes[type] || sizes.fishingBoat;
        model.round(0, 3, 0, w / 2, 12, d / 2, wood, 14);
        model.round(0, 10, 0, w * 0.475, 5, d * 0.475, style.trim, 14);
        model.box(0, 12, 0, w * 0.69, 3, d * 0.69, leather);
        for (const z of [-0.25, 0, 0.25]) model.box(0, 14, z * d, w * 0.7, 3, 6, wood);
        if (type === 'warship' || type === 'transportLarge') {
            const sail = type === 'warship' ? style.cloth : canvas;
            model.beam([0, 12, -6], [0, 77, -6], 3.4, 2.1, timber);
            model.beam([-w * 0.38, 67, -4], [w * 0.38, 67, -4], 2, 2, wood);
            model.round(0, 48, -3, w * 0.375, 22, 5.2, sail, 14);
            model.box(0, 48, 2.6, 4, 26, 2, style.trim);
            model.box(0, 49, 2.6, w * 0.42, 4, 2, style.trim);
            flag(model, 0, 74, -6, 19, style);
        } else {
            for (const side of [-1, 1]) {
                model.beam([0, 16, 2], [side * w * 0.73, pose ? 1 + pose : 2, -5], 1.7, 1.7, wood, 5);
                model.box(side * w * 0.70, 2 + pose, -4, 7, 2, 5, canvas);
            }
            flag(model, 0, 13, d * 0.30, 21, style);
        }
    }
    return model.geometry();
}

export function unitModel(type, styleName, pose, teamColor) {
    const style = teamColor ? {
        ...themes[styleName], cloth: teamColor,
        light: new THREE.Color(teamColor).lerp(new THREE.Color(0xffffff), 0.22).getHex()
    } : themes[styleName];
    const vehicle = ['catapult', 'ballista', 'warship', 'fishingBoat', 'transportSmall', 'transportLarge'].includes(type);
    return vehicle ? vehicleModel(type, pose, style) : personModel(type, styleName, pose, style);
}

export function bridgeModel(length, width) {
    const model = new Model();
    model.box(0, 7, 0, length, 11, width, wood);
    const planks = Math.max(4, Math.floor(length / 14));
    const spacing = length / planks;
    for (let i = 0; i < planks; i++) {
        model.box((i + 0.5) * spacing - length / 2, 13, 0, spacing - 1.5, 3, width - 4,
            [0xa6865e, 0xb59868, 0x9a784f][(i * 7) % 3]);
    }
    for (const sign of [-1, 1]) {
        const z = sign * (width / 2 - 5);
        model.box(0, 25, z, length, 5, 5, timber);
        const posts = Math.max(2, Math.ceil(length / 78));
        for (let i = 0; i < posts; i++) model.box(((i + 0.5) / posts - 0.5) * length, 19, z, 7, 22, 7, wood);
    }
    return model.geometry();
}

export function propModel(name) {
    const model = new Model();
    if (name.startsWith('tree') || name.startsWith('wood') || name === 'food3') {
        const pine = name.endsWith('2');
        const fall = name.endsWith('3') && name !== 'food3';
        model.column(0, 27, 0, 4, 6.5, 54, wood, 7);
        if (pine) {
            for (let i = 0; i < 3; i++) model.column(0, 44 + i * 19, 0, 2, 32 - i * 7, 38, [0x385741, 0x466749, 0x69835a][i], 9);
        } else {
            const colors = fall ? [0x917143, 0xa79554, 0xb9a460] : [0x50684a, 0x5e7950, 0x789354];
            for (const [x, y, z, radius, tint] of [[-12, 54, -3, 20, 0], [13, 57, 3, 22, 1], [1, 69, -8, 23, 2], [2, 52, 16, 20, 1]]) {
                model.round(x, y, z, radius, radius * 0.82, radius, colors[tint], 8);
            }
            if (name === 'food3') for (const x of [-13, -2, 12]) model.round(x, 51 + x * 0.3, 28, 4, 4, 4, 0xb65849, 6);
        }
    } else if (name.startsWith('stone') || name.startsWith('gold')) {
        for (const [x, z, size] of [[-17, -9, 17], [9, 8, 24], [21, -11, 12]]) {
            const rock = new THREE.IcosahedronGeometry(size, 0);
            rock.scale(1, 0.69, 0.82);
            model.add(rock, 0x8a8b7b, x, size * 0.31, z);
            if (name.startsWith('gold')) model.round(x + 2, size * 0.78, z + 3, size * 0.35, size * 0.23, size * 0.24, 0xd6ab5e, 6);
        }
    } else if (name === 'food2' || name === 'food4') {
        model.box(0, 1, 0, 64, 2, 55, 0x8d734d);
        for (const x of [-22, -9, 5, 19]) model.box(x, 4, 0, 8, 6, 48, name === 'food4' ? 0xbdad5d : 0x889853);
    } else {
        const berry = name === 'food1' || name === 'food5';
        for (const [x, z, size] of [[-14, -4, 15], [2, 7, 17], [17, -3, 12]]) {
            model.round(x, size * 0.38, z, size, size * 0.65, size, 0x637b50, 8);
            if (berry) model.round(x, size * 0.94, z + 3, 4.4, 3.6, 4.1, name === 'food5' ? 0xd7b67c : 0xad5848, 7);
        }
    }
    return model.geometry();
}
