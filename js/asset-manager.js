class AssetManager {
    constructor() {
        this.assets = new Map();
        this.loadPromises = new Map();
        this.basePath = 'assets/';
    }

    async loadAsset(category, name) {
        const assetKey = `${category}/${name}`;

        if (this.assets.has(assetKey)) {
            return this.assets.get(assetKey);
        }

        if (this.loadPromises.has(assetKey)) {
            return this.loadPromises.get(assetKey);
        }

        const loadPromise = new Promise((resolve) => {
            const tryLoad = (exts) => {
                if (!exts || exts.length === 0) {
                    console.warn(`Failed to load asset: ${assetKey} (tried multiple extensions)`);
                    const fallback = this.createFallbackAsset();
                    this.assets.set(assetKey, fallback);
                    this.loadPromises.delete(assetKey);
                    resolve(fallback);
                    return;
                }

                const ext = exts[0];
                const img = new Image();

                img.onload = () => {
                    this.assets.set(assetKey, img);
                    this.loadPromises.delete(assetKey);
                    resolve(img);
                };

                img.onerror = () => {
                    tryLoad(exts.slice(1));
                };

                img.src = `${this.basePath}${category}/${name}.${ext}`;
            };
            const extsToTry = category === 'units' ? ['gif'] :
                category === 'art' && name.startsWith('field/') && name!=='field/grove'
                    ? ['webp'] : ['png'];
            tryLoad(extsToTry);
        });
        this.loadPromises.set(assetKey, loadPromise);
        return loadPromise;
    }

    createFallbackAsset() {
        if (this.fallbackAsset) return this.fallbackAsset;
        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 32;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#FF00FF';
        ctx.fillRect(0, 0, 32, 32);
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, 30, 30);

        // Add "?" text
        ctx.fillStyle = '#000000';
        ctx.font = '20px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('?', 16, 22);

        this.fallbackAsset = canvas;
        return canvas;
    }

    async loadAssets(assetList) {
        const promises = assetList.map(asset =>
            this.loadAsset(asset.category, asset.name)
        );
        return Promise.all(promises);
    }

    getAsset(category, name) {
        const assetKey = `${category}/${name}`;
        return this.assets.get(assetKey) || this.createFallbackAsset();
    }

    isLoaded(category, name) {
        const assetKey = `${category}/${name}`;
        return this.assets.has(assetKey);
    }

    isGifAsset(category, name) {
        const assetKey = `${category}/${name}`;
        const img = this.assets.get(assetKey);
        const result = !!img && img.src && (
            img.src.toLowerCase().includes('.gif') ||
            img.src.toLowerCase().endsWith('.gif')
        );
        return result;
    }

    // The painted troops and buildings only serve the flat view; with 3D they would just fill memory.
    async preloadGameAssets() {
        await (expects3D() ? this.loadAsset('art', 'field/grove') : this.loadFlatArt());         // the grove holds the resource icons
    }

    async loadFlatArt() {
        const owners = gameState.civilizations ? Object.keys(gameState.civilizations) : [];
        if (!owners.length) {
            owners.push('player',...GAME_CONFIG.enemyFactions.slice(0,GAME_CONFIG.world.enemyCount).map(f=>f.id));
            if (typeof Multiplayer !== 'undefined' && Multiplayer.isMultiplayer) owners.push('player2');
        }
        const styles = new Set(owners.map(KingdomArt.styleFor));
        const names = ['field/grove','field/wild'];
        for (const style of styles) names.push('field/'+style,'field/'+style+'-buildings');
        await Promise.all(names.map(name=>this.loadAsset('art',name)));
    }

    cleanup() {
        const container = document.getElementById('unit-gif-container');
        if (container && container.parentNode) {
            container.parentNode.removeChild(container);
        }
    }
}

// The graphics setting: { choice: auto|high|balanced|low|flat, auto: the level Auto
// settled on, card: the graphics card it settled on }. Shared with js/battlefield-3d.mjs.
const GRAPHICS_SETTING_KEY = 'medieval-days-graphics';
function readGraphicsSetting() {
    try { return JSON.parse(localStorage.getItem(GRAPHICS_SETTING_KEY)) || {}; } catch { return {}; }
}
function saveGraphicsSetting(change) {
    try { localStorage.setItem(GRAPHICS_SETTING_KEY, JSON.stringify({ ...readGraphicsSetting(), ...change })); } catch {}
}
function graphicsCardName(gl) {
    const info = gl?.getExtension?.('WEBGL_debug_renderer_info');
    return String((info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) || gl?.getParameter?.(gl.RENDERER) || '');
}
// A browser without its graphics card draws 3D on the processor: a few pictures a second.
function softwareGraphics(card) {
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(card);
}
// The flat map runs smoothly on any computer: chosen, or picked by Auto for this card.
function prefersFlatView(card) {
    const saved = readGraphicsSetting(), choice = saved.choice || 'auto';
    return choice === 'flat' || (choice === 'auto' && (softwareGraphics(card) || (saved.card === card && saved.auto >= 3)));
}

let __supports3D = null;
function expects3D() {
    if (typeof Battlefield3D !== 'undefined' && Battlefield3D.failed()) return false;
    if (__supports3D === null) {
        const probe = location.protocol === 'file:' ? null : document.createElement('canvas').getContext?.('webgl2');
        __supports3D = !!probe && !prefersFlatView(graphicsCardName(probe));
        probe?.getExtension?.('WEBGL_lose_context')?.loseContext();
    }
    return __supports3D;
}

const assetManager = new AssetManager();

async function ensureAssetLoaded(category, name) {
    if (!assetManager.isLoaded(category, name)) {
        await assetManager.loadAsset(category, name);
    }
    return assetManager.getAsset(category, name);
}

function drawAsset(ctx, category, name, x = 0, y = 0, scale = 1) {
    const asset = assetManager.getAsset(category, name);

    if (asset) {
        const width = asset.width * scale;
        const height = asset.height * scale;

        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(asset, x, y, width, height);
    } else {
        console.warn(`Asset not found: ${category}/${name}`);
    }
}

function drawAssetFitted(ctx, category, name, x, y, targetWidth, targetHeight) {
    const asset = assetManager.getAsset(category, name);

    if (asset) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(asset, x, y, targetWidth, targetHeight);
    } else {
        console.warn(`Asset not found: ${category}/${name} - drawing fallback`);
        ctx.fillStyle = '#FF00FF';
        ctx.fillRect(x, y, targetWidth, targetHeight);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '12px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('?', x + targetWidth/2, y + targetHeight/2);
    }
}


function drawAssetCentered(ctx, category, name, centerX, centerY, scale = 1) {
    const asset = assetManager.getAsset(category, name);

    if (asset) {
        const width = asset.width * scale;
        const height = asset.height * scale;
        const x = centerX - width / 2;
        const y = centerY - height / 2;

        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(asset, x, y, width, height);
    }
}
function drawAssetTinted(ctx, category, name, x, y, targetWidth, targetHeight, alpha = 0.7, tintColor = null) {
    const asset = assetManager.getAsset(category, name);

    if (asset) {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(asset, x, y, targetWidth, targetHeight);

        if (tintColor) {
            ctx.globalCompositeOperation = 'multiply';
            ctx.fillStyle = tintColor;
            ctx.fillRect(x, y, targetWidth, targetHeight);
        }

        ctx.restore();
    } else {
        console.warn(`Asset not found: ${category}/${name} - drawing fallback`);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#FF00FF';
        ctx.fillRect(x, y, targetWidth, targetHeight);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '12px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('?', x + targetWidth/2, y + targetHeight/2);
        ctx.restore();
    }
}

function drawAssetSprite(ctx, category, name, sx, sy, sWidth, sHeight, dx, dy, dWidth, dHeight) {
    const asset = assetManager.getAsset(category, name);
    if (!asset) {
        console.warn(`Asset not found: ${category}/${name}`);
        return;
    }
    ctx.imageSmoothingEnabled = false;
    try {
        ctx.drawImage(asset, sx, sy, sWidth, sHeight, dx, dy, dWidth, dHeight);
    } catch (e) {
        console.warn('drawAssetSprite failed with params:', { sx, sy, sWidth, sHeight, dx, dy, dWidth, dHeight }, e);
    }
}
