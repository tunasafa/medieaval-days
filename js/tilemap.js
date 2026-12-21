// The water mask at terrain.tileSize resolution: the single source of truth for gameplay.
// Pathfinding, unit movement, building placement and bridges all read it. The battlefield
// draws its water from the same WaterField, so the coastline on screen is this border.

// Tile Types Configuration (flat ground + water only)
const TILE_TYPES = {
    FLAT_GROUND: 0,
    WATER: 2
};

// Tilemap Class
class Tilemap {
    constructor(width, height, tileSize) {
        const terrain = (typeof GAME_CONFIG !== 'undefined' && GAME_CONFIG.terrain) || {};
        this.width = width;
        this.height = height;
        this.tileSize = tileSize || terrain.tileSize || 32;
        this.tiles = this.generateEmptyMap();
        this.waterKinds = this.generateEmptyKindMap(); // 'river' | 'lake' | null
        this.isLoaded = true;
        this.waterField = null;   // WaterField providing the authoritative SDF
        this.hasWater = false;
        this.version = 0;
    }

    generateEmptyMap() {
        const map = [];
        for (let y = 0; y < this.height; y++) {
            const row = new Uint8Array(this.width);
            map.push(row);
        }
        return map;
    }

    generateEmptyKindMap() {
        const kinds = [];
        for (let y = 0; y < this.height; y++) {
            const row = [];
            for (let x = 0; x < this.width; x++) row.push(null);
            kinds.push(row);
        }
        return kinds;
    }

    // ===== MASK ACCESSORS =====

    // Get the tile value at a specific mask cell
    getTile(x, y) {
        if (x >= 0 && x < this.width && y >= 0 && y < this.height) {
            return this.tiles[y][x];
        }
        return TILE_TYPES.FLAT_GROUND; // out of bounds is land
    }

    // Set the tile value at a specific mask cell
    setTile(x, y, tileType) {
        if (x >= 0 && x < this.width && y >= 0 && y < this.height) {
            this.tiles[y][x] = tileType;
        }
    }

    // Convert world coordinates to mask cell coordinates
    worldToTile(x, y) {
        return { tileX: Math.floor(x / this.tileSize), tileY: Math.floor(y / this.tileSize) };
    }

    // Convert mask cell coordinates to world coordinates
    tileToWorld(tileX, tileY) {
        return { x: tileX * this.tileSize, y: tileY * this.tileSize };
    }

    /**
     * Authoritative water test. Every gameplay rule funnels through here so the
     * drawn coastline and the movement border cannot diverge.
     */
    isWater(x, y) {
        const { tileX, tileY } = this.worldToTile(x, y);
        return this.getTile(tileX, tileY) === TILE_TYPES.WATER;
    }

    isPassableForLandUnits(x, y) {
        return !this.isWater(x, y);
    }

    isPassableForWaterUnits(x, y) { return this.isWater(x, y); }

    /**
     * Water kind ('river' | 'lake' | null) at a world position. Used by bridge
     * placement, which is only allowed over rivers.
     */
    waterKindAt(x, y) {
        const { tileX, tileY } = this.worldToTile(x, y);
        if (tileX < 0 || tileY < 0 || tileX >= this.width || tileY >= this.height) return null;
        return this.waterKinds[tileY][tileX];
    }

    // ===== MASK CONSTRUCTION =====

    /**
     * Rasterize a WaterField into the logical mask.
     *
     * Each cell is supersampled 2x2 and treated as water when the majority of its
     * samples are inside the field. Supersampling matters because it decides
     * borderline cells consistently with where the drawn contour will fall.
     *
     * Cells overlapping existing buildings or units are forced to land so water
     * generation can never strand an entity inside impassable terrain.
     *
     * @param {WaterField} field - The shape source
     */
    applyWaterField(field) {
        this.waterField = field;
        this.hasWater = false;

        for (let y = 0; y < this.height; y++) {
            this.tiles[y].fill(TILE_TYPES.FLAT_GROUND);
            for (let x = 0; x < this.width; x++) this.waterKinds[y][x] = null;
        }

        if (!field || !field.bodies.length && !field.sea) {
            this._applyBridgeTerrainOverrides();
            this._refreshWaterState();
                    this.version++;
            return;
        }

        const ts = this.tileSize;
        const b = field.bounds();
        const tx0 = Math.max(0, Math.floor(b.x0 / ts));
        const ty0 = Math.max(0, Math.floor(b.y0 / ts));
        const tx1 = Math.min(this.width - 1, Math.ceil(b.x1 / ts));
        const ty1 = Math.min(this.height - 1, Math.ceil(b.y1 / ts));

        // Blockers are gathered once; the per-cell test below is a cheap AABB check.
        const gap = 4;
        const blockers = [...(gameState.buildings || []), ...(gameState.enemyBuildings || [])]
            .map(bd => ({
                x1: bd.x - gap, y1: bd.y - gap,
                x2: bd.x + bd.width + gap, y2: bd.y + bd.height + gap
            }));
        const unitPts = [...(gameState.units || []), ...(gameState.enemyUnits || [])]
            .filter(u => u.state !== 'embarked')
            .map(u => ({ x: u.x, y: u.y }));

        const q = ts * 0.25, q3 = ts * 0.75;

        for (let ty = ty0; ty <= ty1; ty++) {
            const wy = ty * ts;
            for (let tx = tx0; tx <= tx1; tx++) {
                const wx = tx * ts;

                // 2x2 supersample of the field across the cell
                let inside = 0;
                if (field.sdf(wx + q,  wy + q)  < 0) inside++;
                if (field.sdf(wx + q3, wy + q)  < 0) inside++;
                if (field.sdf(wx + q,  wy + q3) < 0) inside++;
                if (field.sdf(wx + q3, wy + q3) < 0) inside++;
                if (inside < 2) continue; // majority rule

                const hitsBuilding = blockers.some(r =>
                    wx + ts > r.x1 && wx < r.x2 && wy + ts > r.y1 && wy < r.y2);
                if (hitsBuilding) continue;

                const hitsUnit = unitPts.some(p =>
                    p.x >= wx && p.x < wx + ts && p.y >= wy && p.y < wy + ts);
                if (hitsUnit) continue;

                this.tiles[ty][tx] = TILE_TYPES.WATER;
                this.waterKinds[ty][tx] = field.kindAt(wx + ts / 2, wy + ts / 2);
                this.hasWater = true;
            }
        }

        this._applyBridgeTerrainOverrides();
        this._refreshWaterState();
        this.version++;
    }

    /**
     * Legacy entry point. Kept so callers that pass world objects still work; it
     * builds a field from any water rectangles present. New code should call
     * applyWaterField() with a WaterField instead.
     */
    markWaterAreas(worldObjects) {
        if (this.waterField) {
            // A field was already installed; just re-rasterize it so late-spawned
            // buildings and units carve themselves out of the water.
            this.applyWaterField(this.waterField);
            return;
        }
        const rects = (worldObjects || []).filter(o => o.type === 'water' || o.type === 'lake');
        if (rects.length === 0) {
            this.applyWaterField(null);
            return;
        }
        if (typeof WaterField === 'undefined') {
            this.waterField = null;
            this.hasWater = false;
            for (let y = 0; y < this.height; y++) {
                this.tiles[y].fill(TILE_TYPES.FLAT_GROUND);
                for (let x = 0; x < this.width; x++) this.waterKinds[y][x] = null;
            }

            for (const obj of rects) {
                const start = this.worldToTile(obj.x, obj.y);
                const end = this.worldToTile(obj.x + obj.width, obj.y + obj.height);
                const ratio = Math.max(obj.width, obj.height) / Math.max(1, Math.min(obj.width, obj.height));
                const kind = obj.type === 'lake' || ratio < 2 ? 'lake' : 'river';
                for (let ty = start.tileY; ty <= end.tileY; ty++) {
                    for (let tx = start.tileX; tx <= end.tileX; tx++) {
                        if (tx < 0 || ty < 0 || tx >= this.width || ty >= this.height) continue;
                        this.tiles[ty][tx] = TILE_TYPES.WATER;
                        this.waterKinds[ty][tx] = kind;
                        this.hasWater = true;
                    }
                }
            }
            this._applyBridgeTerrainOverrides();
            this._refreshWaterState();
                    this.version++;
            return;
        }
        // Approximate legacy rectangles with lake primitives so behaviour degrades
        // gracefully rather than losing the water entirely.
        const field = new WaterField({
            seed: 1234,
            worldWidth: GAME_CONFIG.world.width,
            worldHeight: GAME_CONFIG.world.height
        });
        for (const r of rects) {
            field.addLake({
                x: r.x + r.width / 2,
                y: r.y + r.height / 2,
                rx: Math.max(24, r.width / 2),
                ry: Math.max(24, r.height / 2)
            });
        }
        this.applyWaterField(field);
    }

    applyBridgeTerrain(bridge) {
        if (!bridge) return;
        this._carveBridgeObject(bridge);
        this._refreshWaterState();
        this.version++;
    }

    _applyBridgeTerrainOverrides() {
        if (typeof gameState === 'undefined' || !gameState.worldObjects) return;
        for (const obj of gameState.worldObjects) {
            if (obj.type === 'bridge') this._carveBridgeObject(obj);
        }
    }

    _carveBridgeObject(bridge) {
        const ts = this.tileSize;
        const startX = Math.max(0, Math.floor(bridge.x / ts));
        const startY = Math.max(0, Math.floor(bridge.y / ts));
        const endX = Math.min(this.width - 1, Math.ceil((bridge.x + bridge.width) / ts) - 1);
        const endY = Math.min(this.height - 1, Math.ceil((bridge.y + bridge.height) / ts) - 1);

        for (let ty = startY; ty <= endY; ty++) {
            for (let tx = startX; tx <= endX; tx++) {
                const cellX = tx * ts;
                const cellY = ty * ts;
                const overlaps = cellX < bridge.x + bridge.width &&
                    cellX + ts > bridge.x &&
                    cellY < bridge.y + bridge.height &&
                    cellY + ts > bridge.y;
                if (!overlaps) continue;
                this.tiles[ty][tx] = TILE_TYPES.FLAT_GROUND;
                this.waterKinds[ty][tx] = null;
            }
        }
    }

    _refreshWaterState() {
        this.hasWater = false;
        for (let ty = 0; ty < this.height; ty++) {
            for (let tx = 0; tx < this.width; tx++) {
                if (this.tiles[ty][tx] === TILE_TYPES.WATER) {
                    this.hasWater = true;
                    return;
                }
            }
        }
    }
}

// Global tilemap instance
let tilemap = null;

/**
 * Create the tilemap at mask resolution and install the world's water field.
 * @returns {Promise<Tilemap>}
 */
async function initTilemap() {
    const ts = GAME_CONFIG.terrain.tileSize;
    const w = Math.ceil(GAME_CONFIG.world.width / ts);
    const h = Math.ceil(GAME_CONFIG.world.height / ts);
    tilemap = new Tilemap(w, h, ts);

    // Prefer a WaterField built during world generation; otherwise derive one.
    if (gameState && gameState.waterField) {
        tilemap.applyWaterField(gameState.waterField);
    } else if (gameState && gameState.worldObjects) {
        tilemap.markWaterAreas(gameState.worldObjects);
    }
    return tilemap;
}

// Check if point is in water (using tilemap)
function isPointInWaterTile(x, y) {
    if (!tilemap) return false;
    return tilemap.isWater(x, y);
}

// Check if point is on land (using tilemap)
function isPointOnLandTile(x, y) {
    if (!tilemap) return true;
    return !tilemap.isWater(x, y);
}
