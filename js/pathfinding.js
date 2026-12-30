// Advanced Pathfinding System using A* Algorithm

// No route asks for more room than this, in cells. Capping clearances lets a new
// building redo only its own surroundings (see _updateAreas).
const CLEARANCE_CAP = 40;

class PathfindingGrid {
    constructor(worldWidth, worldHeight, cellSize = 16) {
        this.cellSize = cellSize;
        this.width = Math.ceil(worldWidth / cellSize);
        this.height = Math.ceil(worldHeight / cellSize);
        this.grid = [];
        this.worldWidth = worldWidth;
        this.worldHeight = worldHeight;
        this._dirty = true; // grid needs rebuild on first use
        this.version = 0;
        this.initializeGrid();
    }

    initializeGrid() {
        this.grid = [];
        for (let y = 0; y < this.height; y++) {
            this.grid[y] = [];
            for (let x = 0; x < this.width; x++) {
                this.grid[y][x] = {
                    x: x,
                    y: y,
                    walkable: true,
                    cost: 1,
                    isWater: false,
                    isBridge: false,
                    blocksUnits: false,
                    solidDistanceSq: Infinity,
                    cliffSq: Infinity,          // to ground too steep to walk on
                    sheerSq: Infinity,          // to a wall too high to climb
                    builtSq: Infinity,          // to the nearest building
                    objectGap: Infinity,        // to the nearest trunk, boulder or bush
                    clearance: Infinity,
                    shoreClearance: Infinity,
                    waterClearance: Infinity
                };
            }
        }
    }

    worldToGrid(worldX, worldY) {
        return {
            x: Math.floor(worldX / this.cellSize),
            y: Math.floor(worldY / this.cellSize)
        };
    }

    gridToWorld(gridX, gridY) {
        return {
            x: gridX * this.cellSize + this.cellSize / 2,
            y: gridY * this.cellSize + this.cellSize / 2
        };
    }

    isValidCell(x, y) {
        return x >= 0 && x < this.width && y >= 0 && y < this.height;
    }

    _pointInRect(x, y, rect, margin = 0) {
        return x >= rect.x - margin && x <= rect.x + rect.width + margin &&
            y >= rect.y - margin && y <= rect.y + rect.height + margin;
    }

    _pointInRoundedRect(x, y, rect, margin = 0) {
        const cornerRadius = Math.min(32, Math.min(rect.width, rect.height) * 0.4);
        const left = rect.x - margin;
        const right = rect.x + rect.width + margin;
        const top = rect.y - margin;
        const bottom = rect.y + rect.height + margin;

        if (x >= left + cornerRadius && x <= right - cornerRadius && y >= top && y <= bottom) return true;
        if (y >= top + cornerRadius && y <= bottom - cornerRadius && x >= left && x <= right) return true;

        const corners = [
            { x: left + cornerRadius, y: top + cornerRadius },
            { x: right - cornerRadius, y: top + cornerRadius },
            { x: left + cornerRadius, y: bottom - cornerRadius },
            { x: right - cornerRadius, y: bottom - cornerRadius }
        ];
        return corners.some(c => {
            const dx = x - c.x;
            const dy = y - c.y;
            return dx * dx + dy * dy <= cornerRadius * cornerRadius;
        });
    }

    _markCellsInBounds(rect, predicate, apply) {
        const startX = Math.max(0, Math.floor(rect.x / this.cellSize) - 1);
        const startY = Math.max(0, Math.floor(rect.y / this.cellSize) - 1);
        const endX = Math.min(this.width - 1, Math.ceil((rect.x + rect.width) / this.cellSize) + 1);
        const endY = Math.min(this.height - 1, Math.ceil((rect.y + rect.height) / this.cellSize) + 1);

        for (let y = startY; y <= endY; y++) {
            for (let x = startX; x <= endX; x++) {
                const pos = this.gridToWorld(x, y);
                if (!predicate(pos.x, pos.y)) continue;
                apply(this.grid[y][x], pos.x, pos.y);
            }
        }
    }

    updateObstacles() {
        if (typeof forgetSolids === 'function') forgetSolids();
        if (this._areas && !this._wholeMap && this._bare) return this._updateAreas();
        this._areas = null;
        this._wholeMap = false;
        this.useGroundPlans = typeof onAuthoredMap === 'function' && onAuthoredMap();
        this.gateCells = new Map();
        // Reset grid
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                this.grid[y][x].walkable = true;
                this.grid[y][x].cost = 1;
                this.grid[y][x].isWater = false; // Reset water flag
                this.grid[y][x].isBridge = false;
                this.grid[y][x].blocksUnits = false;
                this.grid[y][x].solidDistanceSq = this.grid[y][x].cliffSq = this.grid[y][x].sheerSq = this.grid[y][x].builtSq = Infinity;
                this.grid[y][x].clearance = Infinity; // distance in cells to nearest obstacle
                this.grid[y][x].shoreClearance = Infinity; // distance in cells to nearest water
                this.grid[y][x].waterClearance = Infinity; // distance in cells to nearest land/blocked cell
            }
        }

        // Mark water tiles — use tilemap as authoritative source when available
        if (tilemap && tilemap.isLoaded) {
            const ratio = tilemap.tileSize / this.cellSize;
            for (let ty = 0; ty < tilemap.height; ty++) {
                for (let tx = 0; tx < tilemap.width; tx++) {
                    if (tilemap.getTile(tx, ty) === TILE_TYPES.WATER) {
                        const gx0 = Math.floor(tx * ratio);
                        const gy0 = Math.floor(ty * ratio);
                        const gx1 = Math.ceil((tx + 1) * ratio);
                        const gy1 = Math.ceil((ty + 1) * ratio);
                        for (let y = gy0; y < gy1; y++) {
                            for (let x = gx0; x < gx1; x++) {
                                if (this.isValidCell(x, y)) {
                                    this.grid[y][x].isWater = true;
                                    this.grid[y][x].walkable = false;
                                }
                            }
                        }
                    }
                }
            }
        } else {
            // Fallback: scan worldObjects rectangles
            gameState.worldObjects.forEach(obj => {
                if (obj.type === 'water') {
                    const startX = Math.floor(obj.x / this.cellSize);
                    const startY = Math.floor(obj.y / this.cellSize);
                    const endX = Math.ceil((obj.x + obj.width) / this.cellSize);
                    const endY = Math.ceil((obj.y + obj.height) / this.cellSize);

                    for (let y = startY; y < endY; y++) {
                        for (let x = startX; x < endX; x++) {
                            if (this.isValidCell(x, y)) {
                                this.grid[y][x].isWater = true;
                                this.grid[y][x].walkable = false;
                            }
                        }
                    }
                }
            });
        }

        // Gap-fill pass: any non-water cell surrounded by 3+ cardinal water neighbors → mark water
        for (let y = 1; y < this.height - 1; y++) {
            for (let x = 1; x < this.width - 1; x++) {
                if (this.grid[y][x].isWater) continue;
                let waterNeighbors = 0;
                if (this.grid[y - 1][x].isWater) waterNeighbors++;
                if (this.grid[y + 1][x].isWater) waterNeighbors++;
                if (this.grid[y][x - 1].isWater) waterNeighbors++;
                if (this.grid[y][x + 1].isWater) waterNeighbors++;
                if (waterNeighbors >= 3) {
                    this.grid[y][x].isWater = true;
                    this.grid[y][x].walkable = false;
                }
            }
        }

        // Bridges convert their footprint into walkable land for land units
        gameState.worldObjects.forEach(obj => {
            if (obj.type === 'bridge') {
                const startX = Math.floor(obj.x / this.cellSize);
                const startY = Math.floor(obj.y / this.cellSize);
                const endX = Math.ceil((obj.x + obj.width) / this.cellSize);
                const endY = Math.ceil((obj.y + obj.height) / this.cellSize);
                for (let y = startY; y < endY; y++) {
                    for (let x = startX; x < endX; x++) {
                        if (this.isValidCell(x, y)) {
                            this.grid[y][x].walkable = true;
                            this.grid[y][x].isWater = false; // treat as land for grid logic
                            this.grid[y][x].isBridge = true;
                            this.grid[y][x].blocksUnits = false;
                            this.grid[y][x].cost = Math.max(1, this.grid[y][x].cost); // ensure reasonable cost
                        }
                    }
                }
            }
        });

        // Ground too steep to climb.
        if (typeof Terrain !== 'undefined' && Terrain.active()) {
            const distances = Terrain.cliffDistances(), sheer = Terrain.cliffDistances('sheer'), slopes = Terrain.data?.slopes, pace = Terrain.data?.pace;
            for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) {
                const distanceSq = distances[y * this.width + x];
                const cell = this.grid[y][x];
                // Going uphill takes longer, so a level way round is worth a few more steps.
                if (slopes && !cell.isBridge) cell.cost += Math.min(0.7, slopes[y * this.width + x]) * 0.9;
                // Paving is quicker, a stream slower: the same rule the walkers follow (climbing.js).
                if (pace) cell.cost /= pace[y * this.width + x];
                if (distanceSq === Infinity || cell.isBridge) continue;
                cell.solidDistanceSq = cell.cliffSq = distanceSq;
                cell.sheerSq = sheer[y * this.width + x];
                if (distanceSq === 0) {
                    cell.walkable = false;
                    cell.blocksUnits = !cell.isWater;
                }
            }
        }

        this._rememberBareGround();
        this._stampBuilt(null);
        this._computeClearance('clearance', cell => !cell.walkable, CLEARANCE_CAP);
        this._computeClearance('shoreClearance', cell => cell.isWater);
        this._computeClearance('waterClearance', cell => !cell.isWater || cell.blocksUnits, CLEARANCE_CAP);
        this._weighCorridors(0, 0, this.width - 1, this.height - 1);
        if (this.useGroundPlans) this._stampObjects(0, 0, this.width - 1, this.height - 1);
        // Finished lifts join the foot of a height to its top.
        this.links = typeof Lifts !== 'undefined' ? Lifts.links(this) : new Map();
        this._dirty = false;
        this.version++;
    }

    // The ground before any building, kept so one building can be redone on its own.
    _rememberBareGround() {
        const cells = this.width * this.height, bare = this._bare?.cost.length === cells ? this._bare
            : { walkable: new Uint8Array(cells), blocks: new Uint8Array(cells), cost: new Float64Array(cells), solid: new Float64Array(cells) };
        for (let y = 0, i = 0; y < this.height; y++) for (let x = 0; x < this.width; x++, i++) {
            const cell = this.grid[y][x];
            bare.walkable[i] = cell.walkable ? 1 : 0;
            bare.blocks[i] = cell.blocksUnits ? 1 : 0;
            bare.cost[i] = cell.cost;
            bare.solid[i] = cell.solidDistanceSq;
        }
        this._bare = bare;
    }

    // Buildings and no-go zones. With a window ({ x0, y0, x1, y1 } in cells) only what
    // reaches into it is stamped, and gate passages only inside it.
    _stampBuilt(window) {
        const size = this.cellSize, reach = size * 8;
        const touches = rect => !window || (rect.x + rect.width + reach >= window.x0 * size && rect.x - reach <= (window.x1 + 1) * size &&
            rect.y + rect.height + reach >= window.y0 * size && rect.y - reach <= (window.y1 + 1) * size);
        // Mark large buildings as obstacle seeds. Clearance expands these seeds
        // by unit radius, which keeps corridors usable when units actually fit.
        for (const building of [...(gameState.buildings || []), ...(gameState.enemyBuildings || [])]) {
            if (building.type === 'farm' || !touches(building)) continue;
            const parts = this.useGroundPlans && getBuildingGroundParts(building);
            if (parts) {
                for (const part of parts) this._stampSolidPart(part);
                if (building.wallFootprint && !building.gateLocked && getWallOpening(building)) {
                    this._stampGatePassage(building, window);
                }
                continue;
            }
            this._markCellsInBounds(
                building,
                (x, y) => this._pointInRoundedRect(x, y, building, 0),
                cell => {
                    cell.walkable = false;
                    cell.blocksUnits = true;
                    cell.clearance = 0;
                }
            );
        }

        // Mark no-go zones (obstacles, no-go, noZone) as unwalkable so A* avoids them
        // This must match validateTerrainMovement() which blocks these same types
        for (const obj of gameState.worldObjects) {
            if (obj.type !== 'obstacle' && obj.type !== 'no-go' && obj.type !== 'noZone' || !touches(obj)) continue;
            if (this.useGroundPlans) {
                this._stampSolidPart(obj);
                continue;
            }
            this._markCellsInBounds(
                obj,
                (x, y) => this._pointInRect(x, y, obj, 0),
                cell => {
                    cell.walkable = false;
                    cell.blocksUnits = true;
                    cell.clearance = 0;
                }
            );
        }
    }

    // Increase cost near obstacles to prefer the middle of corridors.
    _weighCorridors(x0, y0, x1, y1) {
        const influenceRadius = 4; // cells
        const proximityWeight = 1.4; // keep some preference for open lanes without rejecting good shortcuts
        for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
                const cell = this.grid[y][x];
                if (!cell.walkable) continue;
                const d = Math.min(cell.clearance, influenceRadius);
                const proximity = 1 - (d / influenceRadius); // 0 far from walls, 1 at the wall
                const extra = proximity > 0 ? proximity * proximityWeight : 0;
                cell.cost = Math.max(1, cell.cost + extra);
            }
        }
    }

    // A building went up, came down or opened its gate: redo only the ground around it.
    // Clearances stop at CLEARANCE_CAP, so nothing beyond that distance can change.
    _updateAreas() {
        const size = this.cellSize, pad = CLEARANCE_CAP + 4;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const area of this._areas) {
            x0 = Math.min(x0, Math.floor(area.x / size));
            y0 = Math.min(y0, Math.floor(area.y / size));
            x1 = Math.max(x1, Math.ceil((area.x + area.width) / size));
            y1 = Math.max(y1, Math.ceil((area.y + area.height) / size));
        }
        this._areas = null;
        const window = { x0: Math.max(0, x0 - pad), y0: Math.max(0, y0 - pad), x1: Math.min(this.width - 1, x1 + pad), y1: Math.min(this.height - 1, y1 + pad) };
        const bare = this._bare;
        for (let y = window.y0; y <= window.y1; y++) for (let x = window.x0; x <= window.x1; x++) {
            const cell = this.grid[y][x], i = y * this.width + x;
            cell.walkable = bare.walkable[i] === 1;
            cell.blocksUnits = bare.blocks[i] === 1;
            cell.cost = bare.cost[i];
            cell.solidDistanceSq = bare.solid[i];
            cell.builtSq = Infinity;
            this.gateCells.delete(i);
        }
        this._stampBuilt(window);
        this._computeClearance('clearance', cell => !cell.walkable, CLEARANCE_CAP, window);
        this._computeClearance('waterClearance', cell => !cell.isWater || cell.blocksUnits, CLEARANCE_CAP, window);
        this._weighCorridors(window.x0, window.y0, window.x1, window.y1);
        this.links = typeof Lifts !== 'undefined' ? Lifts.links(this) : new Map();
        this._dirty = false;
        this.version++;
    }

    // Distances to trees, boulders and bushes for a block of cells.
    _stampObjects(x0, y0, x1, y1) {
        const reach = this.cellSize * 2, size = this.cellSize;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.grid[y][x].objectGap = Infinity;
        for (const object of [...gameState.worldObjects, ...Terrain.thorns()]) {
            const radius = solidRadius(object);
            if (!radius) continue;
            const cx = object.x + object.width / 2, cy = object.y + object.height / 2, far = radius + reach;
            for (let y = Math.max(y0, Math.floor((cy - far) / size)); y <= Math.min(y1, Math.floor((cy + far) / size)); y++) {
                for (let x = Math.max(x0, Math.floor((cx - far) / size)); x <= Math.min(x1, Math.floor((cx + far) / size)); x++) {
                    const cell = this.grid[y][x], gap = Math.hypot((x + 0.5) * size - cx, (y + 0.5) * size - cy) - radius;
                    if (gap < reach && gap < cell.objectGap) cell.objectGap = gap;
                }
            }
        }
    }

    _stampSolidPart(part) {
        const margin = this.cellSize * 2;
        const range = { x: part.x - margin, y: part.y - margin,
            width: part.width + margin * 2, height: part.height + margin * 2 };
        this._markCellsInBounds(range, (x, y) => this._pointInRect(x, y, range), (cell, x, y) => {
            const distanceSq = distanceSquaredToGroundPart(x, y, part);
            cell.solidDistanceSq = Math.min(cell.solidDistanceSq, distanceSq);
            cell.builtSq = Math.min(cell.builtSq, distanceSq);
            if (distanceSq === 0) {
                cell.walkable = false;
                cell.blocksUnits = true;
            }
        });
    }

    _stampGatePassage(gate, window = null) {
        const part = gate.wallFootprint;
        const margin = getTerrainClearanceRadius('warship');
        const bounds = { x: part.x - margin, y: part.y - margin,
            width: part.width + margin * 2, height: part.height + margin * 2 };
        this._markCellsInBounds(bounds, (x, y) => distanceSquaredToGroundPart(x, y, part) <= margin ** 2, cell => {
            if (window && (cell.x < window.x0 || cell.x > window.x1 || cell.y < window.y0 || cell.y > window.y1)) return;
            const index = cell.y * this.width + cell.x;
            const gates = this.gateCells.get(index) || [];
            gates.push(gate);
            this.gateCells.set(index, gates);
        });
    }

    // Cells to the nearest blocked cell, at most `cap`. A window ({ x0, y0, x1, y1 }) redoes
    // only its own cells and takes the stored values around it as they are.
    _computeClearance(propertyName, isBlocked, cap = Infinity, window = null) {
        const { x0, y0, x1, y1 } = window || { x0: 0, y0: 0, x1: this.width - 1, y1: this.height - 1 };
        // All eight neighbor steps have the same clearance cost. Two sweeps
        // produce the distance to the nearest blocked cell without a grid-sized queue.
        for (let y = y0; y <= y1; y++) {
            const row = this.grid[y];
            const above = this.grid[y - 1];
            for (let x = x0; x <= x1; x++) {
                const cell = row[x];
                cell[propertyName] = isBlocked(cell) ? 0 : Math.min(cap, 1 + Math.min(
                    row[x - 1]?.[propertyName] ?? Infinity,
                    above?.[x - 1]?.[propertyName] ?? Infinity,
                    above?.[x]?.[propertyName] ?? Infinity,
                    above?.[x + 1]?.[propertyName] ?? Infinity
                ));
            }
        }
        for (let y = y1; y >= y0; y--) {
            const row = this.grid[y];
            const below = this.grid[y + 1];
            for (let x = x1; x >= x0; x--) {
                const cell = row[x];
                cell[propertyName] = Math.min(cell[propertyName], 1 + Math.min(
                    row[x + 1]?.[propertyName] ?? Infinity,
                    below?.[x - 1]?.[propertyName] ?? Infinity,
                    below?.[x]?.[propertyName] ?? Infinity,
                    below?.[x + 1]?.[propertyName] ?? Infinity
                ));
            }
        }
    }

    // Without an area the whole map is redone.
    markDirty(area = null) {
        this._dirty = true;
        if (!area) this._wholeMap = true;
        else (this._areas ||= []).push(...[].concat(area));
    }
}

// Binary min-heap keyed by fScore for O(log n) A* open list operations
class BinaryMinHeap {
    constructor(stride = 65536) {
        this.stride = stride;
        this.data = [];       // [{key, x, y}]
        this.posMap = new Map(); // numeric cell ID -> index in data
    }

    get size() { return this.data.length; }

    _swap(i, j) {
        const tmp = this.data[i];
        this.data[i] = this.data[j];
        this.data[j] = tmp;
        this.posMap.set(this.data[i].y * this.stride + this.data[i].x, i);
        this.posMap.set(this.data[j].y * this.stride + this.data[j].x, j);
    }

    _bubbleUp(i) {
        while (i > 0) {
            const parent = (i - 1) >> 1;
            if (this.data[i].key < this.data[parent].key) {
                this._swap(i, parent);
                i = parent;
            } else break;
        }
    }

    _sinkDown(i) {
        const n = this.data.length;
        while (true) {
            let smallest = i;
            const l = 2 * i + 1, r = 2 * i + 2;
            if (l < n && this.data[l].key < this.data[smallest].key) smallest = l;
            if (r < n && this.data[r].key < this.data[smallest].key) smallest = r;
            if (smallest === i) break;
            this._swap(i, smallest);
            i = smallest;
        }
    }

    push(x, y, key) {
        const node = { key, x, y };
        const idx = this.data.length;
        this.data.push(node);
        this.posMap.set(y * this.stride + x, idx);
        this._bubbleUp(idx);
    }

    pop() {
        if (this.data.length === 0) return null;
        const top = this.data[0];
        this.posMap.delete(top.y * this.stride + top.x);
        const last = this.data.pop();
        if (this.data.length > 0) {
            this.data[0] = last;
            this.posMap.set(last.y * this.stride + last.x, 0);
            this._sinkDown(0);
        }
        return top;
    }

    contains(x, y) {
        return this.posMap.has(y * this.stride + x);
    }

    decreaseKey(x, y, newKey) {
        const idx = this.posMap.get(y * this.stride + x);
        if (idx === undefined) return;
        if (newKey < this.data[idx].key) {
            this.data[idx].key = newKey;
            this._bubbleUp(idx);
        }
    }
}

// Cardinals first so an escape walk prefers straight-out over diagonal.
const NO_LINKS = [];
const ESCAPE_DIRS = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [-1, 1], [1, -1], [-1, -1]
];

const SEARCH_PAUSED = Symbol('search paused');

class AStarPathfinder {
    constructor(grid) {
        this.grid = grid;
        this.lastPathUsedEscape = false;
        this._allowUnsafeShoreline = false;
        this.cellsSearched = 0;             // ever: the measure of work for PathTurns
        this.slice = 0;                     // cells one search may cover before it is put aside; 0 for no limit
    }

    getClearanceCellsForUnit(unitType) {
        const radius = (typeof getTerrainClearanceRadius === 'function')
            ? getTerrainClearanceRadius(unitType)
            : 16;
        return Math.max(1, Math.ceil((radius + this.grid.cellSize * 0.5) / this.grid.cellSize));
    }

    getHardShoreClearanceCells(isShip, clearanceCells) {
        if (isShip) return Math.max(0, clearanceCells || 0);
        const configured = GAME_CONFIG.pathfinding?.shorelineHardClearanceCells ?? 3;
        return Math.max(clearanceCells || 0, configured);
    }

    getPreferredShoreClearanceCells(isShip) {
        return isShip
            ? (GAME_CONFIG.pathfinding?.shipShorelinePreferredClearanceCells ?? 4)
            : (GAME_CONFIG.pathfinding?.shorelinePreferredClearanceCells ?? 7);
    }

    getShorelineCost(cell, isShip = false) {
        if (!cell || cell.isBridge) return 0;
        const clearance = isShip ? cell.waterClearance : cell.shoreClearance;
        if (!Number.isFinite(clearance)) return 0;
        const preferred = this.getPreferredShoreClearanceCells(isShip);
        if (clearance >= preferred) return 0;
        const pressure = (preferred - clearance) / Math.max(1, preferred);
        const weight = isShip
            ? (GAME_CONFIG.pathfinding?.shipShorelineCostWeight ?? 3)
            : (GAME_CONFIG.pathfinding?.shorelineCostWeight ?? 14);
        return pressure * pressure * weight;
    }

    isComfortableWalkable(x, y, isShip = false, clearanceCells = 0) {
        if (!this.isWalkable(x, y, isShip, clearanceCells)) return false;
        const cell = this.grid.grid[y][x];
        if (cell.isBridge) return true;
        const clearance = isShip ? cell.waterClearance : cell.shoreClearance;
        return !Number.isFinite(clearance) || clearance >= this.getPreferredShoreClearanceCells(isShip);
    }

    // A unit standing where validateTerrainMovement() allows it but the grid does
    // not (the band around every building/shore that is legal to occupy yet too
    // tight for A* clearance) has no walkable start cell, so a plain A* returns
    // null and the order is dropped. Walk such a unit back out to open ground
    // first and treat that walk as the head of the path.
    findEscapeRoute(startX, startY, unitType, isShip, clearanceCells, maxCells = 600) {
        const startCell = this.grid.worldToGrid(startX, startY);
        if (!this.grid.isValidCell(startCell.x, startCell.y)) return null;

        const probe = this.pathUnit || { type: unitType };
        const canOccupy = (cx, cy) => {
            if (!this.grid.isValidCell(cx, cy)) return false;
            if (typeof validateTerrainMovement !== 'function') return true;
            const w = this.grid.gridToWorld(cx, cy);
            return validateTerrainMovement(probe, w.x, w.y);
        };

        const keyOf = c => `${c.x},${c.y}`;
        const cameFrom = new Map();
        const visited = new Set([keyOf(startCell)]);
        const queue = [startCell];
        let head = 0;
        let goal = null;
        let firstWalkableGoal = null;

        while (head < queue.length && head < maxCells) {
            const cur = queue[head++];
            const isStart = cur.x === startCell.x && cur.y === startCell.y;
            if (!isStart && this.isWalkable(cur.x, cur.y, isShip, clearanceCells)) {
                if (!firstWalkableGoal) firstWalkableGoal = cur;
                if (this.isComfortableWalkable(cur.x, cur.y, isShip, clearanceCells)) {
                    goal = cur;
                    break;
                }
            }
            for (const [dx, dy] of ESCAPE_DIRS) {
                const nx = cur.x + dx;
                const ny = cur.y + dy;
                const nk = `${nx},${ny}`;
                if (visited.has(nk) || !this.grid.isValidCell(nx, ny)) continue;
                // Step only through cells the unit could legally stand on, or the
                // properly-clear cell we are trying to reach.
                if (!canOccupy(nx, ny) && !this.isWalkable(nx, ny, isShip, clearanceCells)) continue;
                if (this.grid.useGroundPlans) {
                    const here = isStart ? { x: startX, y: startY } : this.grid.gridToWorld(cur.x, cur.y);
                    const there = this.grid.gridToWorld(nx, ny);
                    if (!this.hasTerrainFootprintLineOfSight(here.x, here.y, there.x, there.y, unitType)) continue;
                }
                visited.add(nk);
                cameFrom.set(nk, cur);
                queue.push({ x: nx, y: ny });
            }
        }
        if (!goal) goal = firstWalkableGoal;
        if (!goal) return null;

        const cells = [];
        for (let cur = goal; cur; cur = cameFrom.get(keyOf(cur))) {
            cells.unshift(cur);
        }
        // Index 0 is the unit's real position so callers can strip it exactly
        // like the first element of an ordinary path.
        const points = [{ x: startX, y: startY }];
        for (let i = 1; i < cells.length; i++) {
            points.push(this.grid.gridToWorld(cells[i].x, cells[i].y));
        }
        if (points.length < 2) return null;

        for (let i = 1; i < points.length; i++) {
            const prev = points[i - 1];
            const prevCell = this.grid.worldToGrid(prev.x, prev.y);
            const prevIsClear = this.isWalkable(prevCell.x, prevCell.y, isShip, clearanceCells);
            // While still inside the pocket only the hard terrain rule applies —
            // demanding full clearance there is what trapped the unit to begin
            // with. Once out, hold the segment to the normal standard.
            const ok = prevIsClear
                ? this.hasTerrainFootprintLineOfSight(prev.x, prev.y, points[i].x, points[i].y, unitType, false)
                : this.hasTerrainTypeLineOfSight(prev.x, prev.y, points[i].x, points[i].y, unitType);
            if (!ok) return null;
        }
        return { points, cell: goal };
    }

    // Water/bridge legality only — no building or clearance buffer. Used while a
    // unit is escaping a pocket, where the buffer is the very thing being left.
    hasTerrainTypeLineOfSight(x0, y0, x1, y1, unitType) {
        if (typeof isTerrainPointAllowedForUnit !== 'function') return true;
        const dx = x1 - x0;
        const dy = y1 - y0;
        const dist = Math.hypot(dx, dy);
        if (dist === 0) return true;
        const steps = Math.max(2, Math.ceil(dist / 8));
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            if (!isTerrainPointAllowedForUnit(unitType, x0 + dx * t, y0 + dy * t)) return false;
        }
        return true;
    }

    findPath(startX, startY, endX, endY, unitType = 'villager', options = {}) {
        const previousShorelineMode = this._allowUnsafeShoreline;
        const previousUnit = this.pathUnit;
        this.lastPathUsedEscape = false;
        this.lastPathStopsShort = false;
        this.lastPathOnlyOut = false;
        this._goNear = !!options.goNear;
        this._allowUnsafeShoreline = !!options.allowUnsafeShoreline;
        this.pathUnit = options.unit;
        this._trustOpenGround = !!this.grid.useGroundPlans;
        this.climber = !!this.grid.useGroundPlans && typeof canClimb === 'function' && canClimb(unitType);
        try {
            return this._findPathInternal(startX, startY, endX, endY, unitType);
        } finally {
            this._trustOpenGround = false;
            this.climber = false;
            this._allowUnsafeShoreline = previousShorelineMode;
            this.pathUnit = previousUnit;
        }
    }

    _findPathInternal(startX, startY, endX, endY, unitType = 'villager') {
        const start = this.grid.worldToGrid(startX, startY);
        const end = this.grid.worldToGrid(endX, endY);

        if (!this.grid.isValidCell(start.x, start.y) || !this.grid.isValidCell(end.x, end.y)) {
            return null;
        }

        const isShip = GAME_CONFIG.units[unitType]?.vessel;
        const clearanceCells = this.getClearanceCellsForUnit(unitType);
        const exact = this.grid.useGroundPlans;
        if (exact && this.hasLineOfSight(startX, startY, endX, endY, isShip, clearanceCells) &&
            this.hasTerrainFootprintLineOfSight(startX, startY, endX, endY, unitType)) {
            return [{ x: startX, y: startY }, { x: endX, y: endY }];
        }

        const shared = exact && this._joinRoute(startX, startY, endX, endY, unitType, isShip, clearanceCells);
        if (shared) return shared;

        // If end position is not walkable, find nearest walkable position
        if (!this.isWalkable(end.x, end.y, isShip, clearanceCells)) {
            const nearestWalkable = this.findNearestWalkableCell(end.x, end.y, isShip, clearanceCells);
            if (nearestWalkable) {
                end.x = nearestWalkable.x;
                end.y = nearestWalkable.y;
            } else {
                return null; // No walkable path exists
            }
        }

        // If the unit itself is parked in a sub-clearance pocket, prepend the walk
        // out of it and run A* from open ground instead of failing outright.
        let escapePoints = null;
        const onlyOut = () => {
            this.lastPathOnlyOut = !!escapePoints;
            return escapePoints;
        };
        if (!this.isWalkable(start.x, start.y, isShip, clearanceCells)) {
            const escape = this.findEscapeRoute(startX, startY, unitType, isShip, clearanceCells);
            if (!escape) return null;
            escapePoints = escape.points;
            start.x = escape.cell.x;
            start.y = escape.cell.y;
            this.lastPathUsedEscape = true;
            if (start.x === end.x && start.y === end.y) {
                return escapePoints;
            }
        }

        if (exact && !isShip) {
            const known = this._goNear && this._nearestKnown(start, end, clearanceCells);
            if (known && !this._allowUnsafeShoreline) return onlyOut();
            const outside = known || this._outsidePocket(start, end, clearanceCells);
            if (!outside) return onlyOut();
            this.lastPathStopsShort = outside !== end;
            end.x = outside.x;
            end.y = outside.y;
        }

        if (exact) {
            const path = this._searchCells(start, end, isShip, clearanceCells, unitType);
            if (!path) return onlyOut();
            if (!escapePoints) path.unshift({ x: startX, y: startY });
            const targetCell = this.grid.worldToGrid(endX, endY);
            const tip = path[path.length - 1];
            if (targetCell.x === end.x && targetCell.y === end.y && !tip.climb &&
                this.hasTerrainFootprintLineOfSight(tip.x, tip.y, endX, endY, unitType)) {
                path.push({ x: endX, y: endY });
            }
            const safe = this._joinLegs(path, isShip, clearanceCells, unitType);
            if (safe?.length > 2 && !this.lastPathStopsShort) this._rememberRoute(safe, endX, endY, unitType);
            return safe && escapePoints ? escapePoints.concat(safe.slice(1)) : (safe || onlyOut());
        }

        const stride = this.grid.width;
        const openHeap = new BinaryMinHeap(stride);
        const closedList = new Set();
        const cameFrom = new Map();
        const gScore = new Map();

        const startKey = start.y * stride + start.x;
        const endKey = end.y * stride + end.x;
        const maxSearchCells = GAME_CONFIG.pathfinding?.maxSearchCells || 60000;
        let expandedCells = 0;

        const startF = this.heuristic(start, end);
        gScore.set(startKey, 0);
        openHeap.push(start.x, start.y, startF);

        while (openHeap.size > 0) {
            expandedCells++;
            if (expandedCells > maxSearchCells) {
                return null;
            }

            const current = openHeap.pop();
            const currentKey = current.y * stride + current.x;

            if (currentKey === endKey) {
                // Reconstruct path
                const path = [];
                let temp = current;
                while (temp) {
                    const worldPos = this.grid.gridToWorld(temp.x, temp.y);
                    path.push(worldPos);
                    temp = cameFrom.get(temp.y * stride + temp.x);
                }
                path.reverse();
                // Post-process for smoother paths
                const simplified = this.simplifyPathLOS(path, isShip, clearanceCells);
                const rounded = this.roundCorners(simplified, isShip, clearanceCells);
                const curved = this.splineSmooth(rounded, isShip, clearanceCells);
                for (const candidate of [curved, rounded, simplified, path]) {
                    const safePath = this.validatePath(candidate, isShip, clearanceCells, unitType);
                    if (safePath && safePath.length > 1) {
                        // Escape prefix ends on the A* start cell, so drop that
                        // duplicate joint before splicing.
                        return escapePoints ? escapePoints.concat(safePath.slice(1)) : safePath;
                    }
                }
                // The unit still gets to leave the pocket even if the onward leg
                // is unusable — better than standing frozen next to its barracks.
                return escapePoints || null;
            }

            closedList.add(currentKey);

            // Check neighbors
            const neighbors = this.getNeighbors(current.x, current.y);
            for (const neighbor of neighbors) {
                const neighborKey = neighbor.y * stride + neighbor.x;
                // Prevent diagonal corner-cutting through tight gaps
                const isDiag = (neighbor.x !== current.x) && (neighbor.y !== current.y);
                if (isDiag) {
                    const nx = neighbor.x, ny = neighbor.y;
                    const b1 = this.isWalkable(current.x, ny, isShip, clearanceCells);
                    const b2 = this.isWalkable(nx, current.y, isShip, clearanceCells);
                    if (!b1 || !b2) {
                        continue; // skip diagonals that pass between two blocked orthogonals
                    }
                }
                if (closedList.has(neighborKey) || !this.isWalkable(neighbor.x, neighbor.y, isShip, clearanceCells)) {
                    continue;
                }
                const moveCost = this.getMoveCost(current, neighbor, isShip);
                const parent = cameFrom.get(currentKey) || null;
                const turnCost = this.getTurnPenalty(parent, current, neighbor, isShip);
                const tentativeGScore = gScore.get(currentKey) + moveCost + turnCost;

                if (!gScore.has(neighborKey) || tentativeGScore < gScore.get(neighborKey)) {
                    cameFrom.set(neighborKey, current);
                    gScore.set(neighborKey, tentativeGScore);
                    const f = tentativeGScore + this.heuristic(neighbor, end);

                    if (openHeap.contains(neighbor.x, neighbor.y)) {
                        openHeap.decreaseKey(neighbor.x, neighbor.y, f);
                    } else {
                        openHeap.push(neighbor.x, neighbor.y, f);
                    }
                }
            }
        }

        // Exhausted the open set. If we at least computed a way out of a pocket,
        // hand that back so the unit is not left permanently immobile.
        return escapePoints || null;
    }

    // Straighten the walks and keep the climbs and lifts between them as single legs. A leg is
    // a point that carries where it starts; see js/climbing.js for how a unit crosses one.
    _joinLegs(path, isShip, clearanceCells, unitType) {
        const result = [path[0]];
        let walk = [path[0]];
        const finishWalk = () => {
            if (walk.length < 2) return true;
            const straight = this.simplifyPathLOS(walk, isShip, clearanceCells, unitType);
            const safe = this.validatePath(straight, isShip, clearanceCells, unitType) || this.validatePath(walk, isShip, clearanceCells, unitType);
            if (safe) result.push(...safe.slice(1));
            return !!safe;
        };
        for (let i = 1; i < path.length; i++) {
            const point = path[i];
            if (!point.climb && !point.lift) { walk.push(point); continue; }
            if (!finishWalk()) return result.length > 1 ? result : null;
            const from = result[result.length - 1], start = { x: from.x, y: from.y };
            if (point.lift) {
                result.push({ x: point.x, y: point.y, leg: { kind: 'lift', lift: point.lift, up: point.up, ...start } });
            } else {
                let last = i;
                while (path[last]?.climb) last++;
                if (!path[last] || path[last].lift) return result.length > 1 ? result : null;
                // Up in one line where the rock allows it, or else along the holds the search found.
                if (this.climbIsClear(from.x, from.y, path[last].x, path[last].y, unitType)) {
                    result.push({ x: path[last].x, y: path[last].y, leg: { kind: 'climb', ...start } });
                } else {
                    let hold = start;
                    for (let n = i; n <= last; n++) {
                        result.push({ x: path[n].x, y: path[n].y, leg: { kind: 'climb', ...hold } });
                        hold = { x: path[n].x, y: path[n].y };
                    }
                }
                i = last;
            }
            const end = result[result.length - 1];
            walk = [{ x: end.x, y: end.y }];
        }
        return finishWalk() || result.length > 1 ? result : null;
    }

    climbIsClear(x0, y0, x1, y1, unitType) {
        const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8));
        for (let i = 1; i <= steps; i++) if (!climbAllowed(this.pathUnit || { type: unitType }, x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps)) return false;
        return true;
    }

    // Rock a climber may cross: steep, but nowhere near a wall that is too high.
    isClimbCell(x, y, clearanceCells) {
        if (!this.climber || !this.grid.isValidCell(x, y)) return false;
        const cell = this.grid.grid[y][x];
        if (cell.cliffSq === Infinity || cell.isWater || this.grid._dirty) return false;
        const { climb } = this._fieldFor(false, clearanceCells), index = y * this.grid.width + x;
        if (!climb[index]) {
            const radius = getTerrainClearanceRadius('villager'), p = this.grid.gridToWorld(x, y);
            climb[index] = cell.cliffSq <= radius * radius && cell.sheerSq > radius * radius && cell.builtSq > radius * radius && cell.objectGap > SOLID_BODY &&
                (cell.shoreClearance ?? Infinity) >= this.getHardShoreClearanceCells(false, clearanceCells) &&
                edgeDistance(p.x, p.y) >= radius ? 1 : 2;
        }
        return climb[index] === 1;
    }

    _canCross(x, y, isShip, clearanceCells) {
        return this.isWalkable(x, y, isShip, clearanceCells) || (this.climber && this.isClimbCell(x, y, clearanceCells));
    }

    // Lifts that start in this cell and carry this traveller.
    _liftsFrom(key) {
        const links = this.grid.links?.get(key);
        return links ? links.filter(link => Lifts.carries(link.lift, this.pathUnit)) : NO_LINKS;
    }

    // Troops sent out together would each search the same stretch of map. The first one
    // remembers its route and the others join it, as long as they can walk straight to it.
    _rememberRoute(path, endX, endY, unitType) {
        if (this._routes?.version !== this.grid.version) this._routes = { version: this.grid.version, list: [] };
        const { list } = this._routes;
        list.push({ path, endX, endY, unitType, owner: this.pathUnit ? getFactionId(this.pathUnit) : '', shore: this._allowUnsafeShoreline });
        if (list.length > 40) list.shift();
    }

    _joinRoute(startX, startY, endX, endY, unitType, isShip, clearanceCells) {
        if (this._routes?.version !== this.grid.version) return null;
        const owner = this.pathUnit ? getFactionId(this.pathUnit) : '';
        const clear = (a, b) => this.hasLineOfSight(a.x, a.y, b.x, b.y, isShip, clearanceCells) &&
            this.hasTerrainFootprintLineOfSight(a.x, a.y, b.x, b.y, unitType);
        for (let i = this._routes.list.length - 1; i >= 0; i--) {
            const route = this._routes.list[i], { path } = route;
            if (route.unitType !== unitType || route.owner !== owner || route.shore !== this._allowUnsafeShoreline ||
                path[1]?.leg || path[path.length - 1].leg || Math.hypot(path[0].x - startX, path[0].y - startY) > 320 || Math.hypot(route.endX - endX, route.endY - endY) > 320) continue;
            const start = { x: startX, y: startY }, end = { x: endX, y: endY }, middle = path.slice(1, -1);
            if (!middle.length || !clear(start, middle[0]) || !clear(middle[middle.length - 1], end)) continue;
            return [start, ...middle.map(point => ({ ...point })), end];
        }
        return null;
    }

    // A* over flat arrays. Steps beside walls and cliffs are checked against the unit's real
    // footprint once, then remembered for everyone who may pass the same gates.
    // Some ground is closed in by cliffs. Searching the whole map for a way there costs a
    // third of a second, so look outwards from the goal first. Returns the goal itself when
    // it is open, the nearest ground outside for a march (`goNear`), or null.
    _outsidePocket(start, end, clearanceCells, limit = 1500) {
        const { width } = this.grid, startKey = start.y * width + start.x;
        const enclosed = new Set(), closedIn = from => {
            const seen = new Set([from.y * width + from.x]), queue = [from];
            for (let head = 0; head < queue.length; head++) {
                const { x, y } = queue[head];
                for (let i = 0; i < 4; i++) {                  // the search never slips diagonally between blocked cells
                    const nx = x + ESCAPE_DIRS[i][0], ny = y + ESCAPE_DIRS[i][1], key = ny * width + nx;
                    if (seen.has(key) || !this.grid.isValidCell(nx, ny) || !this._canCross(nx, ny, false, clearanceCells)) continue;
                    if (key === startKey || queue.length >= limit) return false;
                    seen.add(key);
                    queue.push({ x: nx, y: ny });
                }
                if (this._liftsFrom(y * width + x).length) return false;
            }
            if (seen.has(startKey)) return false;
            for (const key of seen) enclosed.add(key);
            return true;
        };
        if (!closedIn(end)) return end;
        if (!this._goNear || !this._allowUnsafeShoreline) return null;
        for (let radius = 1; radius <= 60; radius++) {
            let best = null, bestDistance = Infinity;
            for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx += Math.abs(dy) === radius ? 1 : 2 * radius) {
                const x = end.x + dx, y = end.y + dy, distance = dx * dx + dy * dy;
                if (distance >= bestDistance || enclosed.has(y * width + x) || !this.grid.isValidCell(x, y) ||
                    !this.isWalkable(x, y, false, clearanceCells) || closedIn({ x, y })) continue;
                best = { x, y };
                bestDistance = distance;
            }
            if (best) return best;
        }
        return null;
    }

    // The ground a failed search covered is everywhere its traveller can get to, so whoever stands
    // on it cannot reach any goal beyond it either. Good until the ground changes.
    _rememberSealed(links, traveller, { closed, run }) {
        const ground = new Uint8Array(closed.length);
        for (let i = 0; i < closed.length; i++) if (closed[i] === run) ground[i] = 1;
        links.sealed ||= new Map();
        const list = links.sealed.get(traveller) || [];
        list.push({ ground, nearest: new Map() });
        if (list.length > 6) list.shift();
        links.sealed.set(traveller, list);
        return list[list.length - 1];
    }

    // Somewhere a march may end: open ground, not so near the water that the walk there is refused.
    _mayStop(x, y, isShip, clearanceCells) {
        const cell = this.grid.grid[y][x];
        return this.isWalkable(x, y, isShip, clearanceCells) &&
            (isShip || cell.isBridge || (cell.shoreClearance ?? Infinity) >= this.getHardShoreClearanceCells(false, clearanceCells));
    }

    // The place on that ground nearest to a goal beyond it.
    _nearestOnGround({ ground, nearest }, end, isShip, clearanceCells) {
        const { width } = this.grid, goal = end.y * width + end.x;
        if (nearest.has(goal)) return nearest.get(goal);
        let best = -1, bestLeft = Infinity;
        for (let key = 0; key < ground.length; key++) {
            if (!ground[key]) continue;
            const x = key % width, y = (key - x) / width, left = (x - end.x) ** 2 + (y - end.y) ** 2;
            if (left >= bestLeft || !this._mayStop(x, y, isShip, clearanceCells)) continue;
            best = key;
            bestLeft = left;
        }
        nearest.set(goal, best);
        return best;
    }

    // Goals that could not be reached, and how near a march came. Good until the ground changes,
    // and only for troops that set out from about the same place.
    _nearestKnown(start, end, clearanceCells) {
        if (this._short?.version !== this.grid.version) this._short = { version: this.grid.version, goals: new Map() };
        const seen = this._short.goals.get(this._goalKey(end, clearanceCells));
        return seen && Math.hypot(seen.start.x - start.x, seen.start.y - start.y) < 40 ? seen.cell : null;
    }

    // Riders, engines and people on foot get to different places, and so do two kingdoms with lifts.
    _travellerKey() {
        return `${this.climber ? 1 : 0}|${this.grid.links?.size && this.pathUnit ? `${getFactionId(this.pathUnit)}|${Lifts.travelClass(this.pathUnit)}` : ''}`;
    }

    _goalKey(end, clearanceCells) {
        return `${clearanceCells}|${this._travellerKey()}|${end.x}|${end.y}`;
    }

    _searchCells(start, end, isShip, clearanceCells, unitType) {
        const { width, height, gateCells } = this.grid, grid = this.grid.grid, cells = width * height;
        // A long search may have been put aside half way (see PathTurns): take it up again.
        const errand = this.slice ? `${start.x},${start.y}|${end.x},${end.y}|${this._goalKey(end, clearanceCells)}|${this._allowUnsafeShoreline}|${this._goNear}|${this.grid.version}` : '';
        const halfway = errand && this._halfway?.errand === errand ? this._halfway : null;
        if (halfway) this._halfway = null;
        else if (this._scratch?.g.length !== cells) {
            this._scratch = { g: new Float64Array(cells), from: new Int32Array(cells), seen: new Int32Array(cells), closed: new Int32Array(cells), run: 0 };
        }
        const scratch = halfway?.scratch || this._scratch, { g, from, seen, closed } = scratch, run = halfway ? scratch.run : ++scratch.run;
        const { cost, edges } = this._fieldFor(isShip, clearanceCells);
        const pass = gateCells?.size ? `${this.pathUnit ? getFactionId(this.pathUnit) : ''}|${GAME_CONFIG.units[unitType]?.requiresLargeGate ? 1 : 0}` : '';
        if (!edges.has(pass)) edges.set(pass, { known: new Uint8Array(cells), open: new Uint8Array(cells) });
        const links = edges.get(pass), { known, open } = links;
        const traveller = this._travellerKey(), startKey = start.y * width + start.x;
        const sealed = links.sealed?.get(traveller)?.find(({ ground }) => ground[startKey] && !ground[end.y * width + end.x]);
        if (sealed) {
            if (!this._goNear || isShip || !this._allowUnsafeShoreline) return null;
            const near = this._nearestOnGround(sealed, end, isShip, clearanceCells);
            if (near < 0 || near === startKey) return null;
            end.x = near % width;
            end.y = Math.floor(near / width);
            this.lastPathStopsShort = true;
        }
        const maxSearchCells = GAME_CONFIG.pathfinding?.maxSearchCells || 60000;
        const estimate = (x, y) => {
            const dx = Math.abs(x - end.x), dy = Math.abs(y - end.y);
            // A little eager for the goal: far fewer cells to look at, and the
            // straightening afterwards removes the small detours this may cost.
            return (Math.max(dx, dy) + 0.414 * Math.min(dx, dy)) * 1.4;
        };
        const keys = halfway?.keys || [], nodes = halfway?.nodes || [];
        const push = (key, node) => {
            let i = keys.length;
            while (i > 0) {
                const parent = (i - 1) >> 1;
                if (keys[parent] <= key) break;
                keys[i] = keys[parent];
                nodes[i] = nodes[parent];
                i = parent;
            }
            keys[i] = key;
            nodes[i] = node;
        };
        const pop = () => {
            const top = nodes[0], key = keys.pop(), node = nodes.pop(), n = keys.length;
            if (n) {
                let i = 0;
                for (let child = 1; child < n; child = 2 * i + 1) {
                    if (child + 1 < n && keys[child + 1] < keys[child]) child++;
                    if (keys[child] >= key) break;
                    keys[i] = keys[child];
                    nodes[i] = nodes[child];
                    i = child;
                }
                keys[i] = key;
                nodes[i] = node;
            }
            return top;
        };

        const endKey = end.y * width + end.x;
        if (!halfway) {
            g[startKey] = 0;
            from[startKey] = -1;
            seen[startKey] = run;
            push(estimate(start.x, start.y), startKey);
        }
        const trace = last => {
            const path = [];
            for (let at = last; at >= 0; at = from[at]) {
                const x = at % width, y = Math.floor(at / width), point = this.grid.gridToWorld(x, y), before = from[at];
                if (before >= 0 && Math.max(Math.abs(before % width - x), Math.abs(Math.floor(before / width) - y)) > 1) {
                    const link = this._liftsFrom(before).find(other => other.to === at);
                    path.push({ x: link.x, y: link.y, lift: link.lift, up: link.up });
                    // Lifts are boarded from a fixed spot in front of the station.
                    path.push({ x: link.fromX, y: link.fromY });
                    at = before;
                    continue;
                }
                if (this.climber && !this.isWalkable(x, y, isShip, clearanceCells)) point.climb = true;
                path.push(point);
            }
            return path.reverse();
        };
        let nearest = halfway?.nearest ?? startKey, nearestLeft = halfway?.nearestLeft ?? Infinity;
        const before = halfway?.expanded || 0;
        for (let expanded = before; nodes.length && expanded < maxSearchCells;) {
            if (errand && expanded - before >= this.slice) {
                // Other searches in the meantime get arrays of their own.
                this._halfway = { errand, scratch, keys, nodes, nearest, nearestLeft, expanded };
                if (this._scratch === scratch) this._scratch = null;
                throw SEARCH_PAUSED;
            }
            const key = pop();
            if (closed[key] === run) continue;
            closed[key] = run;
            expanded++;
            this.cellsSearched++;
            if (key === endKey) return trace(key);
            const x = key % width, y = (key - x) / width, left = (x - end.x) ** 2 + (y - end.y) ** 2;
            const onRock = this.climber && !this.isWalkable(x, y, isShip, clearanceCells);
            if (left < nearestLeft && !onRock) {
                nearestLeft = left;
                nearest = key;
            }
            const tight = grid[y][x].solidDistanceSq !== Infinity || grid[y][x].objectGap !== Infinity;
            for (let i = 0; i < 8; i++) {
                const dx = ESCAPE_DIRS[i][0], dy = ESCAPE_DIRS[i][1], nx = x + dx, ny = y + dy;
                const next = ny * width + nx;
                if (nx < 0 || ny < 0 || nx >= width || ny >= height || closed[next] === run) continue;
                const steep = !this.isWalkable(nx, ny, isShip, clearanceCells);
                if (steep && !(this.climber && this.isClimbCell(nx, ny, clearanceCells))) continue;
                // Keep diagonals from slipping between two blocked cells.
                if (i > 3 && (!this._canCross(x, ny, isShip, clearanceCells) || !this._canCross(nx, y, isShip, clearanceCells))) continue;
                if (tight || grid[ny][nx].solidDistanceSq !== Infinity || grid[ny][nx].objectGap !== Infinity) {
                    const bit = 1 << i;
                    if (!(known[key] & bit)) {
                        known[key] |= bit;
                        const a = this.grid.gridToWorld(x, y), b = this.grid.gridToWorld(nx, ny);
                        // Trunks and boulders are discs, so a step past them can be measured exactly.
                        const walled = grid[y][x].solidDistanceSq !== Infinity || grid[ny][nx].solidDistanceSq !== Infinity;
                        if (!isShip && stepMeetsSolid(a.x, a.y, b.x, b.y)) continue;
                        if (steep || onRock ? this.climbIsClear(a.x, a.y, b.x, b.y, unitType) : !walled || this.hasTerrainFootprintLineOfSight(a.x, a.y, b.x, b.y, unitType)) open[key] |= bit;
                    }
                    if (!(open[key] & bit)) continue;
                }
                const step = steep ? grid[ny][nx].cliffSq === 0 ? CLIMB_COST : CLIMB_EDGE_COST : cost[next] ||= this.getMoveCost({ x: nx, y: ny }, { x: nx, y: ny }, isShip);
                const total = g[key] + (i > 3 ? step * 1.414 : step);
                if (seen[next] === run && total >= g[next]) continue;
                seen[next] = run;
                g[next] = total;
                from[next] = key;
                push(total + estimate(nx, ny), next);
            }
            if (!isShip && this.grid.links?.size) for (const link of this._liftsFrom(key)) {
                const total = g[key] + link.cost;
                if (closed[link.to] === run || (seen[link.to] === run && total >= g[link.to])) continue;
                seen[link.to] = run;
                g[link.to] = total;
                from[link.to] = key;
                push(total + estimate(link.to % width, Math.floor(link.to / width)), link.to);
            }
        }
        if (!nodes.length) {
            const ground = this._rememberSealed(links, traveller, scratch), stop = this._goNear && this._allowUnsafeShoreline ? this._nearestOnGround(ground, end, isShip, clearanceCells) : -1;
            if (stop >= 0) nearest = stop;
        }
        if (!this._goNear || isShip || !this._allowUnsafeShoreline || nearest === startKey) return null;
        const cell = { x: nearest % width, y: Math.floor(nearest / width) };
        this._nearestKnown(start, end, clearanceCells);
        this._short.goals.set(this._goalKey(end, clearanceCells), { start: { ...start }, cell });
        this.lastPathStopsShort = true;
        end.x = cell.x;
        end.y = cell.y;
        return trace(nearest);
    }

    // Check line of sight between two world points using grid walkability
    hasLineOfSight(x0, y0, x1, y1, isShip = false, clearanceCells = 0) {
        const dx = x1 - x0;
        const dy = y1 - y0;
        const dist = Math.hypot(dx, dy);
        if (dist === 0) return true;
        // Slightly denser sampling to avoid corner clipping
        const steps = Math.max(3, Math.ceil(dist / (this.grid.cellSize * 0.4)));
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const sx = x0 + dx * t;
            const sy = y0 + dy * t;
            const cell = this.grid.worldToGrid(sx, sy);
            if (!this.grid.isValidCell(cell.x, cell.y)) return false;
            if (!this.isWalkable(cell.x, cell.y, isShip, clearanceCells)) return false;
        }
        return true;
    }

    // Simplify path by removing unnecessary waypoints using LOS
    simplifyPathLOS(path, isShip = false, clearanceCells = 0, unitType) {
        if (!path || path.length <= 2) return path || [];
        const result = [];
        let i = 0;
        result.push(path[0]);
        while (i < path.length - 1) {
            let j = path.length - 1;
            // Find farthest j visible from i
            for (; j > i + 1; j--) {
                if (this.hasLineOfSight(path[i].x, path[i].y, path[j].x, path[j].y, isShip, clearanceCells) &&
                    (!unitType || this.hasTerrainFootprintLineOfSight(path[i].x, path[i].y, path[j].x, path[j].y, unitType))) {
                    break;
                }
            }
            result.push(path[j]);
            i = j;
        }
        return result;
    }

    // Round corners by inserting short in/out points at turns
    roundCorners(path, isShip = false, clearanceCells = 0) {
        if (!path || path.length <= 2) return path || [];
        // Adaptive rounding: bigger arcs near bridges and narrow corridors
        const baseRadius = Math.max(8, this.grid.cellSize * 1.1);
        const out = [path[0]];
        for (let i = 1; i < path.length - 1; i++) {
            const p0 = path[i - 1];
            const p1 = path[i];
            const p2 = path[i + 1];
            const v1x = p1.x - p0.x, v1y = p1.y - p0.y;
            const v2x = p2.x - p1.x, v2y = p2.y - p1.y;
            const len1 = Math.hypot(v1x, v1y) || 1;
            const len2 = Math.hypot(v2x, v2y) || 1;
            const n1x = v1x / len1, n1y = v1y / len1;
            const n2x = v2x / len2, n2y = v2y / len2;
            // Determine local environment to scale rounding
            const gridP1 = this.grid.worldToGrid(p1.x, p1.y);
            let localRadius = baseRadius;
            if (this.grid.isValidCell(gridP1.x, gridP1.y)) {
                const cell = this.grid.grid[gridP1.y][gridP1.x];
                // If close to obstacles (low clearance), increase rounding to avoid hugging corners
                if (Number.isFinite(cell.clearance)) {
                    const nearWall = Math.max(0, (4 - Math.min(4, cell.clearance)));
                    localRadius += nearWall * (this.grid.cellSize * 0.5);
                }
                if (!isShip && Number.isFinite(cell.shoreClearance)) {
                    const preferredShore = this.getPreferredShoreClearanceCells(false);
                    const nearShore = Math.max(0, preferredShore - Math.min(preferredShore, cell.shoreClearance));
                    localRadius += nearShore * (this.grid.cellSize * 0.35);
                }
            }
            // If the corner lies on a bridge footprint, prefer an even larger arc for smooth transition
            const onBridge = (typeof isPointOnBridge === 'function') && isPointOnBridge(p1.x, p1.y);
            if (!isShip && onBridge) {
                localRadius = Math.max(localRadius, this.grid.cellSize * 2.0);
            }
            const r = Math.min(localRadius, len1 * 0.45, len2 * 0.45);
            const inPt = { x: p1.x - n1x * r, y: p1.y - n1y * r };
            const outPt = { x: p1.x + n2x * r, y: p1.y + n2y * r };
            // Validate both rounded points are on walkable cells before using them
            const inCell = this.grid.worldToGrid(inPt.x, inPt.y);
            const outCell = this.grid.worldToGrid(outPt.x, outPt.y);
            const inWalkable = this.isWalkable(inCell.x, inCell.y, isShip, clearanceCells);
            const outWalkable = this.isWalkable(outCell.x, outCell.y, isShip, clearanceCells);
            if (inWalkable && outWalkable && this.hasLineOfSight(inPt.x, inPt.y, outPt.x, outPt.y, isShip, clearanceCells)) {
                out.push(inPt);
                out.push(outPt);
            } else {
                out.push(p1);
            }
        }
        out.push(path[path.length - 1]);
        return out;
    }

    // Additional smoothing using a Catmull-Rom-like spline with LOS checks
    splineSmooth(path, isShip = false, clearanceCells = 0) {
        if (!path || path.length < 3) return path || [];
        const pts = path;
        const result = [pts[0]];
        const step = 0.25; // sampling resolution
        for (let i = 0; i < pts.length - 1; i++) {
            const p0 = pts[Math.max(0, i - 1)];
            const p1 = pts[i];
            const p2 = pts[i + 1];
            const p3 = pts[Math.min(pts.length - 1, i + 2)];
            for (let t = step; t < 1 + 1e-6; t += step) {
                const t2 = t * t;
                const t3 = t2 * t;
                const x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
                const y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
                const prev = result[result.length - 1];
                const dist = Math.hypot(x - prev.x, y - prev.y);
                // Validate spline point is on a walkable cell
                const spCell = this.grid.worldToGrid(x, y);
                const spWalkable = this.grid.isValidCell(spCell.x, spCell.y) && this.isWalkable(spCell.x, spCell.y, isShip, clearanceCells);
                if (spWalkable && dist >= this.grid.cellSize * 0.5 && this.hasLineOfSight(prev.x, prev.y, x, y, isShip, clearanceCells)) {
                    result.push({ x, y });
                }
            }
        }
        // Ensure exact final point
        const last = pts[pts.length - 1];
        const prev = result[result.length - 1];
        if (!prev || this.hasLineOfSight(prev.x, prev.y, last.x, last.y, isShip, clearanceCells)) {
            result.push(last);
        }
        return result;
    }

    // Far from every wall, cliff, shore and the rim, so the full footprint test cannot fail.
    _isOpenGround(x, y, unit) {
        const { cellSize, grid } = this.grid, cell = grid[Math.floor(y / cellSize)]?.[Math.floor(x / cellSize)];
        if (!cell || cell.solidDistanceSq !== Infinity || cell.objectGap !== Infinity || cell.isBridge) return false;
        if (GAME_CONFIG.units[unit.type]?.vessel ? !(cell.waterClearance > 2) : !(cell.shoreClearance > 2)) return false;
        return edgeDistance(x, y) > cellSize;
    }

    hasTerrainFootprintLineOfSight(x0, y0, x1, y1, unitOrType, skipStart = false) {
        if (typeof validateTerrainMovement !== 'function') return true;
        const dx = x1 - x0;
        const dy = y1 - y0;
        const dist = Math.hypot(dx, dy);
        const unit = typeof unitOrType === 'string' ? this.pathUnit || { type: unitOrType } : unitOrType;
        if (dist === 0) return validateTerrainMovement(unit, x0, y0);
        const steps = Math.max(2, Math.ceil(dist / Math.max(4, this.grid.cellSize * 0.25)));
        for (let i = skipStart ? 1 : 0; i <= steps; i++) {
            const t = i / steps;
            const sx = x0 + dx * t;
            const sy = y0 + dy * t;
            if (this._trustOpenGround && this._isOpenGround(sx, sy, unit)) continue;
            if (!validateTerrainMovement(unit, sx, sy)) return false;
        }
        return true;
    }

    // Final sweep: every waypoint and every segment must keep unit clearance.
    validatePath(path, isShip = false, clearanceCells = 0, unitType = 'villager') {
        if (!path || path.length <= 1) return path || [];
        const result = [];
        for (let i = 0; i < path.length; i++) {
            const point = path[i];
            if (i === 0) {
                result.push(point);
                continue;
            }

            const cell = this.grid.worldToGrid(point.x, point.y);
            if (!this.grid.isValidCell(cell.x, cell.y) || !this.isWalkable(cell.x, cell.y, isShip, clearanceCells)) {
                return null;
            }
            if (typeof validateTerrainMovement === 'function' &&
                !validateTerrainMovement(this.pathUnit || { type: unitType }, point.x, point.y)) {
                return null;
            }

            const prev = result[result.length - 1];
            const gridSafe = i === 1 || this.hasLineOfSight(prev.x, prev.y, point.x, point.y, isShip, clearanceCells);
            const footprintSafe = this.hasTerrainFootprintLineOfSight(prev.x, prev.y, point.x, point.y, unitType, i === 1);
            if (gridSafe && footprintSafe) {
                result.push(point);
            } else {
                return null;
            }
        }
        return result.length > 1 ? result : null;
    }

    // Forget what was remembered about a block of cells whose ground has opened.
    reopen(x0, y0, x1, y1) {
        const { width } = this.grid;
        for (const { walk, climb, edges } of this._fields?.values() || []) for (let y = y0; y <= y1; y++) {
            walk.fill(0, y * width + x0, y * width + x1 + 1);
            climb.fill(0, y * width + x0, y * width + x1 + 1);
            for (const { known, open } of edges.values()) {
                known.fill(0, y * width + x0, y * width + x1 + 1);
                open.fill(0, y * width + x0, y * width + x1 + 1);
            }
        }
        // What was closed in may be open now.
        this._short = null;
        for (const { edges } of this._fields?.values() || []) for (const links of edges.values()) links.sealed = null;
    }

    // What the grid allows one kind of traveller, remembered until the grid is rebuilt.
    _fieldFor(isShip, clearanceCells) {
        const grid = this.grid, shore = this._allowUnsafeShoreline;
        let field = this._field;
        if (field && field.version === grid.version && field.isShip === isShip && field.clearance === clearanceCells && field.shore === shore) return field;
        if (this._fieldVersion !== grid.version) {
            this._fields = new Map();
            this._fieldVersion = grid.version;
        }
        const key = `${isShip ? 1 : 0}|${clearanceCells}|${shore ? 1 : 0}`;
        field = this._fields.get(key);
        if (!field) {
            const cells = grid.width * grid.height;
            field = { version: grid.version, isShip, clearance: clearanceCells, shore, walk: new Uint8Array(cells), climb: new Uint8Array(cells), cost: new Float32Array(cells), edges: new Map() };
            this._fields.set(key, field);
        }
        return this._field = field;
    }

    isWalkable(x, y, isShip = false, clearanceCells = 0, unit = this.pathUnit) {
        if (!this.grid.isValidCell(x, y)) return false;
        const index = y * this.grid.width + x;
        if (this.grid.gateCells?.size) {
            const gates = this.grid.gateCells.get(index);
            if (gates?.some(gate => !unitMayUseGate(unit, gate))) return false;
        }
        if (this.grid._dirty) return this._computeWalkable(x, y, isShip, clearanceCells);
        const { walk } = this._fieldFor(isShip, clearanceCells);
        return (walk[index] ||= this._computeWalkable(x, y, isShip, clearanceCells) ? 1 : 2) === 1;
    }

    _computeWalkable(x, y, isShip, clearanceCells) {
        const cell = this.grid.grid[y][x];
        const requiredClearance = Math.max(0, clearanceCells || 0);
        if (this.grid.useGroundPlans) {
            const p = this.grid.gridToWorld(x, y);
            const radius = requiredClearance ? getTerrainClearanceRadius(isShip ? 'warship' : 'villager') : 0;
            if (cell.solidDistanceSq <= radius * radius || (!isShip && cell.objectGap <= SOLID_BODY) ||
                edgeDistance(p.x, p.y) < radius) {
                return false;
            }
        }

        if (isShip) {
            // Ships can only move in water and need clearance from shore/bridges.
            if (cell.isWater !== true || cell.blocksUnits) return false;
            return (cell.waterClearance || 0) >= requiredClearance;
        } else {
            // Land units can only use cells with enough clearance from water/no-go/buildings.
            if (cell.isWater || !cell.walkable) return false;
            if (!this.grid.useGroundPlans && (cell.clearance || 0) < requiredClearance) return false;
            if (!cell.isBridge && !this._allowUnsafeShoreline) {
                const shoreClearance = cell.shoreClearance ?? cell.clearance;
                if ((shoreClearance || 0) < this.getHardShoreClearanceCells(isShip, requiredClearance)) {
                    return false;
                }
            }
            return true;
        }
    }

    getMoveCost(from, to, isShip = false) {
        const cell = this.grid.grid[to.y][to.x];
        let cost = cell.cost;
        const clearance = isShip ? cell.waterClearance : cell.clearance;
        if (Number.isFinite(clearance)) {
            const edgePressure = Math.max(0, 4 - Math.min(4, clearance));
            cost += edgePressure * 0.25;
        }
        cost += this.getShorelineCost(cell, isShip);

        // Diagonal movement costs more
        if (from.x !== to.x && from.y !== to.y) {
            cost *= 1.414; // sqrt(2)
        }

        return cost;
    }

    // Penalize sharp turns to encourage smoother paths during search
    getTurnPenalty(parent, current, next, isShip = false) {
        if (!parent) return 0;
        const v1x = current.x - parent.x;
        const v1y = current.y - parent.y;
        const v2x = next.x - current.x;
        const v2y = next.y - current.y;
        const len1 = Math.hypot(v1x, v1y);
        const len2 = Math.hypot(v2x, v2y);
        if (len1 === 0 || len2 === 0) return 0;
        const dot = (v1x * v2x + v1y * v2y) / (len1 * len2);
        const clamped = Math.max(-1, Math.min(1, dot));
        const angle = Math.acos(clamped); // 0..pi
        // Favor gentle curves: scale by normalized angle squared
        const baseWeight = isShip ? 0.4 : 0.65;
        return baseWeight * (angle / Math.PI) ** 2 * 1.4; // light preference for smooth paths
    }

    heuristic(a, b) {
        // Manhattan distance with diagonal movement
        const dx = Math.abs(a.x - b.x);
        const dy = Math.abs(a.y - b.y);
        return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
    }

    getNeighbors(x, y) {
        const neighbors = [];

        // 8-directional movement
        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                if (dx === 0 && dy === 0) continue;

                const nx = x + dx;
                const ny = y + dy;

                if (this.grid.isValidCell(nx, ny)) {
                    neighbors.push({ x: nx, y: ny });
                }
            }
        }

        return neighbors;
    }

    findNearestWalkableCell(x, y, isShip = false, clearanceCells = 0, maxRadius = 16) {
        let best = null;
        let bestScore = Infinity;
        const preferred = this.getPreferredShoreClearanceCells(isShip);
        for (let radius = 1; radius <= maxRadius; radius++) {
            for (let dx = -radius; dx <= radius; dx++) {
                for (let dy = -radius; dy <= radius; dy++) {
                    if (Math.abs(dx) === radius || Math.abs(dy) === radius) {
                        const nx = x + dx;
                        const ny = y + dy;
                        if (this.isWalkable(nx, ny, isShip, clearanceCells)) {
                            const cell = this.grid.grid[ny][nx];
                            const clearance = isShip ? cell.waterClearance : cell.shoreClearance;
                            const shoreDeficit = cell.isBridge || !Number.isFinite(clearance)
                                ? 0
                                : Math.max(0, preferred - clearance);
                            const distance = Math.hypot(dx, dy);
                            const score = distance + shoreDeficit * shoreDeficit * 2.5 - (cell.isBridge ? 4 : 0);
                            if (score < bestScore) {
                                bestScore = score;
                                best = { x: nx, y: ny };
                            }
                        }
                    }
                }
            }
        }
        return best;
    }
}

// Global pathfinding system
let pathfindingGrid = null;
let pathfinder = null;
const __pathCache = new Map();

// An army that sets out together would search all its routes before the next picture, and the
// game would freeze for that long. Attackers take turns instead: once a step of the simulation
// has searched its share of cells, the rest wait in line for the next one, and a single search
// longer than that share is carried on from step to step.
const PathTurns = (() => {
    const waiting = new Map();              // unit -> the step in which it last asked
    let step = 0, from = 0, long = null;
    const share = () => GAME_CONFIG.pathfinding.cellsPerStep, spent = () => (pathfinder?.cellsSearched || 0) - from;
    return {
        begin() {
            step++;
            from = pathfinder?.cellsSearched || 0;
            // Whoever died, arrived or was sent elsewhere has left the line.
            for (const [unit, asked] of waiting) if (asked < step - 1) waiting.delete(unit);
            if (long && long.asked < step - 1) long = null;
        },
        // A route for this unit; null if there is none; undefined while it has to wait.
        // Someone whose long search is under way stands still until it is done.
        route(unit, x, y, goNear) {
            const mine = long?.unit === unit && long.target === unit.target;
            const first = waiting.keys().next();
            if (!mine && (long || spent() >= share() || !(first.done || first.value === unit))) {
                waiting.set(unit, step);
                return undefined;
            }
            waiting.delete(unit);
            const search = mine ? long : { unit, target: unit.target, fromX: unit.x, fromY: unit.y, x, y, goNear };
            long = null;
            if (!pathfinder) initializePathfinding();
            pathfinder.slice = Math.max(1, share() - spent());
            try {
                return findPath(search.fromX, search.fromY, search.x, search.y, unit, search.goNear);
            } catch (reason) {
                if (reason !== SEARCH_PAUSED) throw reason;
                long = search;
                long.asked = step;
                return undefined;
            } finally {
                pathfinder.slice = 0;
            }
        },
        searching: unit => long?.unit === unit
    };
})();

function clonePath(path) {
    return path ? path.map(point => ({ ...point })) : null;
}

function getPathCacheKey(startX, startY, endX, endY, unitType, owner) {
    const cellSize = pathfindingGrid?.cellSize || 32;
    const toCell = (x, y) => pathfindingGrid
        ? pathfindingGrid.worldToGrid(x, y)
        : { x: Math.floor(x / cellSize), y: Math.floor(y / cellSize) };
    const start = toCell(startX, startY);
    const end = toCell(endX, endY);
    return [
        pathfindingGrid?.version || 0,
        unitType,
        owner,
        start.x,
        start.y,
        end.x,
        end.y,
        ...(pathfindingGrid?.useGroundPlans ? [startX, startY, endX, endY] : [])
    ].join('|');
}

function setCachedPath(key, path) {
    const maxEntries = GAME_CONFIG.pathfinding?.cacheMaxEntries || 300;
    if (__pathCache.size >= maxEntries) {
        const oldestKey = __pathCache.keys().next().value;
        __pathCache.delete(oldestKey);
    }
    __pathCache.set(key, clonePath(path));
}

function initializePathfinding() {
    const cellSize = GAME_CONFIG.pathfinding?.cellSize || 32;
    pathfindingGrid = new PathfindingGrid(GAME_CONFIG.world.width, GAME_CONFIG.world.height, cellSize);
    pathfinder = new AStarPathfinder(pathfindingGrid);
    __pathCache.clear();
    pathfindingGrid.updateObstacles();
}

function updatePathfindingGrid() {
    if (pathfindingGrid) {
        pathfindingGrid.updateObstacles();
        __pathCache.clear();
    }
}

// Pass the building (or buildings) that changed to redo only the ground around them.
function markPathfindingDirty(area = null) {
    if (pathfindingGrid) {
        pathfindingGrid.markDirty(area);
        __pathCache.clear();
    }
}

// A tree was felled or a mine is spent: open its ground without rebuilding the whole grid.
function reopenPathfindingGround(left, top, right, bottom) {
    if (!pathfindingGrid || pathfindingGrid._dirty || !pathfindingGrid.useGroundPlans) return;
    const size = pathfindingGrid.cellSize, cell = (value, last) => Math.max(0, Math.min(last, Math.floor(value / size)));
    const area = [cell(left - size * 3, pathfindingGrid.width - 1), cell(top - size * 3, pathfindingGrid.height - 1),
        cell(right + size * 3, pathfindingGrid.width - 1), cell(bottom + size * 3, pathfindingGrid.height - 1)];
    pathfindingGrid._stampObjects(...area);
    pathfinder.reopen(...area);
    __pathCache.clear();
}

function findPath(startX, startY, endX, endY, unitOrType = 'villager', goNear = false) {
    const unit = typeof unitOrType === 'string' ? undefined : unitOrType;
    const unitType = unit?.type || unitOrType;
    if (!pathfinder) {
        initializePathfinding();
    }

    // Someone half way up a cliff or in a lift sets out from where that ends.
    if (unit?.leg) ({ x: startX, y: startY } = unit.leg);

    // Only rebuild the grid if it's been marked dirty
    if (pathfindingGrid._dirty) {
        updatePathfindingGrid();
    }
    const cacheKey = getPathCacheKey(startX, startY, endX, endY, unitType, unit && getFactionId(unit));
    if (__pathCache.has(cacheKey)) {
        return clonePath(__pathCache.get(cacheKey));
    }

    let path = pathfinder.findPath(startX, startY, endX, endY, unitType, { unit, goNear, allowUnsafeShoreline: false });
    if ((!path || pathfinder.lastPathOnlyOut) && !GAME_CONFIG.units[unitType]?.vessel &&
        GAME_CONFIG.pathfinding?.allowShorelineFallback !== false) {
        path = pathfinder.findPath(startX, startY, endX, endY, unitType, { unit, goNear, allowUnsafeShoreline: true }) || path;
    }
    // Never cache a failure or an escape route. Scope the cache to exact grid
    // cells so a nearby order cannot inherit another unit's endpoint.
    if (path && path.length > 1 && !pathfinder.lastPathUsedEscape && !pathfinder.lastPathStopsShort) {
        setCachedPath(cacheKey, path);
    }
    return clonePath(path);
}

// May someone leave out the corner they are heading for?
function canAdvanceWaypoint(unit, path) {
    const next = path[1];
    if (next?.leg) return Math.hypot(unit.x - next.leg.x, unit.y - next.leg.y) < LEG_REACH;
    return !next || !pathfindingGrid?.useGroundPlans ||
        pathfinder.hasTerrainFootprintLineOfSight(unit.x, unit.y, next.x, next.y, unit);
}

// Function to set unit destination with pathfinding
// `found`: a route that was looked for beforehand (PathTurns), from where the unit stands.
function setUnitDestination(unit, targetX, targetY, found = null) {
    if (unit.state === 'garrisoned' || unit.state === 'embarked') return false;
    unit.garrisonTargetId = null;
    unit.__watch = unit.__plan = null;          // a fresh order: js/walking.js
    unit.__arrivedShort = false;
    const unitConfig = GAME_CONFIG.units[unit.type];
    const isVessel = !!unitConfig?.vessel;
    const targetInWater = isPointInWater(targetX, targetY);
    const targetOnBridge = isPointOnBridge(targetX, targetY);

    // STRICT TERRAIN VALIDATION for destination
    if (isVessel) {
        // Water units can only go to water destinations
        if (!targetInWater || targetOnBridge) {
            console.warn(`Water unit ${unit.type} cannot move to land destination`);
            return false; // Invalid destination
        }
    } else {
        // Land units cannot go to water destinations (except bridges)
        if (targetInWater && !targetOnBridge) {
            console.warn(`Land unit ${unit.type} cannot move to water destination`);
            return false; // Invalid destination
        }
    }

    // Keep short, terrain-legal orders exact instead of rerouting them to the
    // center of the nearest reachable grid cell.
    if (!pathfinder) initializePathfinding();
    if (pathfindingGrid?._dirty) updatePathfindingGrid();
    const startCell = pathfindingGrid.worldToGrid(unit.leg?.x ?? unit.x, unit.leg?.y ?? unit.y);
    const targetCell = pathfindingGrid.worldToGrid(targetX, targetY);
    if (!unit.leg && startCell.x === targetCell.x && startCell.y === targetCell.y &&
        validateTerrainMovement(unit, targetX, targetY) &&
        (!pathfindingGrid.useGroundPlans || pathfinder.hasTerrainFootprintLineOfSight(unit.x, unit.y, targetX, targetY, unit))) {
        unit.path = null;
        unit.state = 'moving';
        unit.requestedTargetX = targetX;
        unit.requestedTargetY = targetY;
        unit.targetX = targetX;
        unit.targetY = targetY;
        unit.pathfindingFailed = false;
                return true;
    }

    const path = found || findPath(unit.x, unit.y, targetX, targetY, unit, true);

    if (path && path.length > 1) {
        const safeEnd = path[path.length - 1];
        unit.path = path.slice(1); // Remove starting position
        unit.state = 'moving';
        unit.requestedTargetX = targetX;
        unit.requestedTargetY = targetY;
        unit.targetX = safeEnd.x;
        unit.targetY = safeEnd.y;
        unit.pathfindingFailed = false;
                return true;
    }

    // Pathfinding failed. Do NOT fall back to free-form direct movement — that is
    // what let units walk through water. But do keep the order alive: hold the
    // destination and stay in 'moving' so updateUnit()'s validated step-and-slide
    // can nudge the unit out and retry. Going straight to 'idle' here is what made
    // freshly trained units ignore Move clicks entirely while still accepting
    // gather/attack orders (those states carry their own retry loops).
    const reachable = findNearestReachablePoint(unit, targetX, targetY);
    if (reachable) {
        const retryPath = findPath(unit.x, unit.y, reachable.x, reachable.y, unit);
        if (retryPath && retryPath.length > 1) {
            const safeEnd = retryPath[retryPath.length - 1];
            unit.path = retryPath.slice(1);
            unit.state = 'moving';
            unit.requestedTargetX = targetX;
            unit.requestedTargetY = targetY;
            unit.targetX = safeEnd.x;
            unit.targetY = safeEnd.y;
            unit.pathfindingFailed = false;
                            return true;
        }
    }

    unit.path = null;
    unit.state = 'moving';
    unit.requestedTargetX = targetX;
    unit.requestedTargetY = targetY;
    unit.targetX = targetX;
    unit.targetY = targetY;
    unit.pathfindingFailed = true;
    return false;
}

// Walk outward from a blocked destination looking for somewhere the unit can
// actually stand and reach, so an order onto an unreachable tile becomes an
// order onto the closest sane tile rather than a dropped command.
function findNearestReachablePoint(unit, targetX, targetY, maxRadius = 256, step = 32) {
    if (!pathfindingGrid) return null;
    const isVessel = !!GAME_CONFIG.units[unit.type]?.vessel;
    for (let radius = step; radius <= maxRadius; radius += step) {
        const samples = Math.max(8, Math.round((radius / step) * 8));
        for (let i = 0; i < samples; i++) {
            const theta = (i / samples) * Math.PI * 2;
            const px = targetX + Math.cos(theta) * radius;
            const py = targetY + Math.sin(theta) * radius;
            if (px < 8 || py < 8 ||
                px > GAME_CONFIG.world.width - 8 || py > GAME_CONFIG.world.height - 8) continue;
            if (isVessel && !isPointInWater(px, py)) continue;
            if (!validateTerrainMovement(unit, px, py)) continue;
            return { x: px, y: py };
        }
    }
    return null;
}
