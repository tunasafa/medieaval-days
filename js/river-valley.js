const RiverValley = (() => {
    const layout = 'river-valley';
    const seed = 937621;
    const openingZoom = 0.58;
    const chunkSize = 768;
    const chunkPixels = 192;
    const ridgeHeight = 96;
    const terraceHeight = 128;
    const hills = [
        { x: 13056, y: 8050, w: 920, h: 610, ramp: 523, width: 240 },
        { x: 11700, y: 6320, w: 1090, h: 630, ramp: 310, width: 270 },
        { x: 9500, y: 4600, w: 930, h: 700, ramp: 480, width: 250 },
        { x: 5120, y: 9040, w: 1340, h: 755, ramp: 632, width: 280 },
        { x: 3160, y: 5960, w: 920, h: 660, ramp: 280, width: 265 },
        { x: 8440, y: 10470, w: 1170, h: 735, ramp: 490, width: 290 }
    ];
    const meadows = [
        [14370, 8000, 1100, 630, 0.06], [12370, 8000, 1060, 540, -0.07],
        [11030, 7070, 1660, 590, -0.29], [8900, 5940, 1400, 800, -0.15],
        [7200, 7330, 1090, 410, 0.24], [5450, 7560, 1400, 590, 0.12],
        [3260, 7650, 1240, 510, -0.24], [7180, 10470, 1640, 780, 0.32],
        [11450, 10520, 1180, 710, 0.2], [10150, 12600, 1150, 810, -0.1]
    ];
    const moor = [
        [13040, 9450, 1440, 850, -0.23], [12040, 5160, 1140, 730, 0.18],
        [9340, 8450, 1620, 680, -0.18], [7610, 3540, 1390, 450, -0.34],
        [4320, 4690, 1480, 590, 0.33], [3980, 10900, 1250, 860, -0.2],
        [6180, 11750, 1210, 750, 0.23], [2590, 9000, 930, 640, -0.38]
    ];
    const groves = [
        [14650, 8850, 580, 280], [13960, 7460, 450, 180], [13510, 8270, 300, 180], [12720, 7610, 420, 290],
        [11930, 6900, 670, 400], [11220, 9700, 870, 340], [9910, 4910, 290, 210], [9300, 8490, 870, 360],
        [7750, 6500, 490, 530], [6350, 10730, 640, 380], [5400, 9240, 310, 260], [4180, 7400, 650, 310],
        [3750, 6430, 450, 300], [5210, 5060, 810, 440], [9370, 11140, 510, 270], [10560, 12900, 800, 390]
    ];
    const roads = [
        [[14800, 8050], [14800, 8460], [14302, 8460], [14302, 7970], [14260, 7440], [14060, 7230], [13510, 7230], [13120, 7520],
            [12910, 7860], [12420, 8260],
            [11500, 8550], [10550, 8350], [9650, 8050], [8200, 8010], [7000, 8460], [5590, 8330], [3830, 7810], [2430, 8100]],
        [[9580, 8040], [9150, 7300], [8900, 6530], [9180, 5990], [9440, 5510]],
        [[11480, 8550], [11040, 9100], [10720, 9890], [10480, 11100], [10200, 12400]],
        [[5590, 8330], [5030, 8070], [4620, 7320], [3970, 7060], [3060, 6800]]
    ];

    function cliffRects(hill) {
        const { x, y, w, h, ramp, width } = hill;
        const lip = 56;
        return [
            [x - lip, y - lip, w + 2 * lip, lip],
            [x - lip, y, lip, h], [x + w, y, lip, h],
            [x - lip, y + h, ramp + lip, ridgeHeight],
            [x + ramp + width, y + h, w - ramp - width + lip, ridgeHeight]
        ];
    }

    const cliffs = hills.flatMap(cliffRects);

    function elevation(x, y) {
        for (const hill of hills) {
            if (x < hill.x || x > hill.x + hill.w || y < hill.y) continue;
            const edge = hill.y + hill.h;
            if (y <= edge) return terraceHeight;
            if (y <= edge + ridgeHeight + 64 && x >= hill.x + hill.ramp && x <= hill.x + hill.ramp + hill.width) {
                return terraceHeight * (1 - (y - edge) / (ridgeHeight + 64));
            }
        }
        return 0;
    }

    function flatGround(rect) {
        if (intersectsCliff(rect.x, rect.y, rect.width, rect.height)) return false;
        const height = elevation(rect.x, rect.y);
        return elevation(rect.x + rect.width, rect.y) === height &&
            elevation(rect.x, rect.y + rect.height) === height &&
            elevation(rect.x + rect.width, rect.y + rect.height) === height;
    }

    function active() {
        return gameState.waterLayout === layout;
    }

    function intersectsCliff(x, y, width, height) {
        return cliffs.some(([cx, cy, cw, ch]) =>
            x < cx + cw && x + width > cx && y < cy + ch && y + height > cy);
    }

    function addCliffs() {
        for (const [x, y, width, height] of cliffs) {
            gameState.worldObjects.push({ id: generateId(), type: 'obstacle', variant: 'valley-cliff', x, y, width, height });
        }
    }

    function decorationPosition(width, height) {
        if (Math.random() < 0.24) {
            return { x: Math.random() * (GAME_CONFIG.world.width - width),
                y: Math.random() * (GAME_CONFIG.world.height - height) };
        }
        const [cx, cy, rx, ry] = groves[Math.floor(Math.random() * groves.length)];
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.sqrt(Math.random());
        return { x: cx + Math.cos(angle) * radius * rx - width / 2,
            y: cy + Math.sin(angle) * radius * ry - height / 2 };
    }

    function addWater(field, w, h) {
        const river = [
            [0.43, 0.073, 210], [0.42, 0.21, 290], [0.46, 0.31, 320], [0.53, 0.395, 365],
            [0.49, 0.51, 330], [0.44, 0.61, 390], [0.43, 0.72, 350], [0.49, 0.81, 390], [0.57, 0.925, 270]
        ];
        const eastFork = [
            [0.53, 0.395, 315], [0.63, 0.434, 290], [0.72, 0.461, 240],
            [0.80, 0.431, 265], [0.87, 0.411, 245], [0.928, 0.431, 285]
        ];
        for (const branch of [river, eastFork]) {
            field.addRiver(branch.map(([x, y, r]) => ({ x: x * w, y: y * h, r: r * h / 16000 })));
        }
        field.addLake({ x: w * 0.334, y: h * 0.654, rx: w * 0.057, ry: h * 0.040, angle: -0.22 });
        field.addLake({ x: w * 0.857, y: h * 0.486, rx: w * 0.029, ry: h * 0.028, angle: 0.12 });
        field.addLandCut({ x: w * 0.49, y: h * 0.51, rx: w * 0.065, ry: h * 0.015 });
        field.addLandCut({ x: w * 0.43, y: h * 0.715, rx: w * 0.048, ry: h * 0.014 });
        field.addLandCut({ x: w * 0.72, y: h * 0.461, rx: w * 0.012, ry: h * 0.033 });
        field.flowAngle = 0.28;
        field.warpAmplitude = 18;
        field.detailAmplitude = 12;
        field.detailScale = 230;
    }

    function patternSet(image) {
        return Array.from({ length: 7 }, (_, index) => {
            const tile = document.createElement('canvas');
            tile.width = tile.height = 64;
            tile.getContext('2d').drawImage(image, index * 64, 0, 64, 64, 0, 0, 64, 64);
            return tile;
        });
    }

    function paintChunk(tiles, x, y, flat = false) {
        const chunk = document.createElement('canvas');
        chunk.width = chunk.height = chunkPixels;
        const ctx = chunk.getContext('2d', { alpha: false });
        const patterns = tiles.map(tile => ctx.createPattern(tile, 'repeat'));
        const pixelScale = chunkPixels / chunkSize;
        const endX = x + chunkSize;
        const endY = y + chunkSize;

        const drawPatch = (index, shape, opacity) => {
            const [px, py, rx, ry, angle] = shape;
            const spread = Math.max(rx, ry);
            if (px + spread < x || px - spread > endX || py + spread < y || py - spread > endY) return;
            ctx.globalAlpha = opacity;
            ctx.fillStyle = patterns[index];
            ctx.beginPath();
            ctx.ellipse((px - x) * pixelScale, (py - y) * pixelScale, rx * pixelScale, ry * pixelScale, angle, 0, Math.PI * 2);
            ctx.fill();
        };

        ctx.fillStyle = patterns[0];
        ctx.fillRect(0, 0, chunkPixels, chunkPixels);
        for (const patch of moor) drawPatch(1, patch, 0.55);
        for (const patch of meadows) drawPatch(4, patch, 0.38);
        ctx.globalAlpha = 1;

        ctx.lineJoin = ctx.lineCap = 'round';
        for (const road of roads) {
            ctx.beginPath();
            road.forEach(([px, py], index) => {
                const sx = (px - x) * pixelScale;
                const sy = (py - y) * pixelScale;
                if (index === 0) ctx.moveTo(sx, sy);
                else ctx.lineTo(sx, sy);
            });
            ctx.globalAlpha = 0.46;
            ctx.lineWidth = 28;
            ctx.strokeStyle = patterns[1];
            ctx.stroke();
            ctx.globalAlpha = 1;
            ctx.lineWidth = 17;
            ctx.strokeStyle = patterns[2];
            ctx.stroke();
            ctx.globalAlpha = 0.75;
            ctx.lineWidth = 9;
            ctx.strokeStyle = patterns[6];
            ctx.stroke();
        }
        ctx.globalAlpha = 1;

        const rect = (fill, rx, ry, width, height) => {
            ctx.fillStyle = fill;
            ctx.fillRect(Math.round((rx - x) * pixelScale), Math.round((ry - y) * pixelScale),
                Math.round(width * pixelScale), Math.round(height * pixelScale));
        };
        if (flat) return chunk;
        for (const hill of hills) {
            if (hill.x + hill.w + 100 < x || hill.x - 100 > endX ||
                hill.y + hill.h + 180 < y || hill.y - 100 > endY) continue;
            const { x: hx, y: hy, w, h, ramp, width } = hill;
            for (const [cx, cy, cw, ch] of cliffRects(hill)) {
                rect('#4e5140', cx + 18, cy + 20, cw, ch + 14);
                rect(patterns[3], cx, cy, cw, ch);
                rect('#b9ad8e', cx, cy, cw, 13);
                rect('#676555', cx, cy + ch - 17, cw, 17);
                if (ch === ridgeHeight) {
                    for (let dx = 13; dx < cw - 11; dx += 41) {
                        rect(dx % 3 === 0 ? '#aaa085' : '#746d5c', cx + dx, cy + 19, 9 + dx % 13, ch - 35 - dx % 18);
                    }
                }
            }
            rect(patterns[4], hx, hy, w, h);
            rect('#a6a86a', hx, hy + h - 9, w, 9);
            rect(patterns[6], hx + ramp, hy + h - 48, width, ridgeHeight + 112);
            for (let dy = 0; dy < 104; dy += 20) {
                rect('#c2ac7a', hx + ramp + 12, hy + h - 26 + dy, width - 24, 5);
            }
        }
        return chunk;
    }

    function drawTerrain(ctx, camera, view, map, image, finishChunk) {
        map.valleyTiles ||= patternSet(image);
        map.valleyChunks ||= new Map();
        const chunks = map.valleyChunks;
        if (map.valleyChunkVersion !== map.version) {
            chunks.clear();
            map.valleyChunkVersion = map.version;
        }
        const startX = Math.floor(camera.x / chunkSize) * chunkSize;
        const startY = Math.floor(camera.y / chunkSize) * chunkSize;
        ctx.imageSmoothingEnabled = false;
        for (let y = startY; y < camera.y + view.height; y += chunkSize) {
            for (let x = startX; x < camera.x + view.width; x += chunkSize) {
                const key = `${x},${y}`;
                let chunk = chunks.get(key);
                if (!chunk) {
                    chunk = paintChunk(map.valleyTiles, x, y);
                    const chunkContext = chunk.getContext('2d');
                    const scale = chunkPixels / chunkSize;
                    chunkContext.setTransform(scale, 0, 0, scale, 0, 0);
                    finishChunk(chunkContext, { x, y }, { width: chunkSize, height: chunkSize }, scale);
                }
                chunks.delete(key);
                chunks.set(key, chunk);
                ctx.drawImage(chunk, x - camera.x, y - camera.y, chunkSize, chunkSize);
            }
        }
        while (chunks.size > 48) chunks.delete(chunks.keys().next().value);
    }

    function groundTexture(parts, x, y) {
        return paintChunk(parts, x, y, true);
    }

    return { layout, seed, openingZoom, active, addWater, addCliffs, intersectsCliff, decorationPosition, drawTerrain,
        elevation, flatGround, hills, cliffRects, terraceHeight, rampLength: ridgeHeight + 64, patternSet, groundTexture, chunkSize };
})();
