// The computer the game runs on: whether it can draw the battlefield at all, and how well.
//
// The game draws in 3D on the graphics card (WebGL 2) or not at all. A browser drawing on the
// processor instead (SwiftShader, llvmpipe and the like) manages a few pictures a second, so it
// counts as unable. Auto starts at the level the machine suggests from its graphics card, processor
// cores and memory. The battlefield then steps down if the pictures come too slowly.

const GRAPHICS_SETTING_KEY = 'medieval-days-graphics';
const GRAPHICS_CHOICES = ['auto', 'ultra', 'high', 'normal'];
// Ultra, High and Normal, as js/battlefield-3d.mjs numbers them.
const GRAPHICS_LEVELS = { ultra: 0, high: 1, normal: 2 };

function readGraphicsSetting() {
    try {
        const saved = JSON.parse(localStorage.getItem(GRAPHICS_SETTING_KEY) || '{}') || {};
        // Settings from before the flat map was retired fall back to Auto.
        if (!GRAPHICS_CHOICES.includes(saved.choice)) saved.choice = 'auto';
        return saved;
    } catch { return { choice: 'auto' }; }
}
function saveGraphicsSetting(change) {
    try { localStorage.setItem(GRAPHICS_SETTING_KEY, JSON.stringify({ ...readGraphicsSetting(), ...change })); } catch {}
}
function graphicsCardName(gl) {
    const info = gl?.getExtension?.('WEBGL_debug_renderer_info');
    return String((info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) || gl?.getParameter?.(gl.RENDERER) || '');
}
function softwareGraphics(card) {
    return /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i.test(card);
}

// How strong a graphics card is, from its name: 3 strong, 2 middling, 1 weak. Browsers report names
// like "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)"; Safari only says
// "Apple GPU". A name not recognised counts as middling: the battlefield steps down if it must.
const CARD_CLASSES = [
    [3, /rtx|radeon rx ?(5[6-9]|[6-9]\d)\d\d|rx ?7\d00|gtx ?10[78]0|titan|arc a7|apple m\d+ (pro|max|ultra)|radeon pro w/],
    [2, /gtx|radeon rx|radeon pro|apple m\d|apple gpu|iris xe|\barc\b|[678][89]0m|radeon graphics|quadro/],
    [1, /intel.*(hd|uhd)|iris|mali|adreno|powervr|videocore|vivante|geforce mx|geforce \d{3}m|radeon r[2-9]|radeon hd|vega [3-8]\b|apple a\d/]
];
function graphicsCardClass(card) {
    const name = card.toLowerCase().replace(/\((r|tm)\)/g, '').replace(/\s+/g, ' ');
    return CARD_CLASSES.find(([, pattern]) => pattern.test(name))?.[0] || 2;
}

// The machine's own suggestion: a level from GRAPHICS_LEVELS, with the reasons. A big screen needs
// no rule of its own: each level caps the pixels it draws and scales the picture up.
function suggestedGraphicsLevel(card) {
    const cores = navigator.hardwareConcurrency || 4, memory = navigator.deviceMemory || 8;
    // Browsers round these and sometimes understate them, so only a very small machine counts.
    let score = graphicsCardClass(card);
    if (cores <= 2 || memory <= 2) score = 1;
    return { level: score >= 3 ? GRAPHICS_LEVELS.ultra : score === 2 ? GRAPHICS_LEVELS.high : GRAPHICS_LEVELS.normal, cores, memory, card };
}

// Can this browser play at all? Asked once, on a throwaway canvas.
let __graphicsSupport = null;
function graphicsSupport() {
    if (__graphicsSupport) return __graphicsSupport;
    if (location.protocol === 'file:') return __graphicsSupport = { ok: false, file: true, why: 'A page opened from a file cannot draw 3D. Start the game with "Start LAN.cmd" (Windows) or "Start LAN.command" (macOS).' };
    const probe = document.createElement('canvas').getContext?.('webgl2', { powerPreference: 'high-performance' });
    if (!probe) return __graphicsSupport = { ok: false, why: 'This browser cannot draw the 3D battlefield. Use a recent Chrome, Edge, Firefox or Safari.' };
    const card = graphicsCardName(probe);
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    if (softwareGraphics(card)) return __graphicsSupport = { ok: false, card, why: 'This browser is drawing without the graphics card. Turn on hardware acceleration in its settings and restart it.' };
    return __graphicsSupport = { ok: true, card };
}

// On the menu, a machine that cannot play says so instead of offering a game it cannot show.
function showGraphicsRequirement() {
    const support = graphicsSupport();
    if (support.ok) return true;
    const menu = document.querySelector('.menu-content');
    if (menu && !document.getElementById('graphics-requirement')) {
        const note = document.createElement('p');
        note.id = 'graphics-requirement';
        note.className = 'graphics-requirement';
        note.textContent = support.why;
        menu.append(note);
        // From a file, LAN Multiplayer still opens: it explains the launcher.
        for (const id of support.file ? ['btn-menu-start', 'btn-menu-mp'] : ['btn-menu-start', 'btn-menu-mp', 'btn-menu-lan']) {
            const button = document.getElementById(id);
            if (button) button.disabled = true;
        }
    }
    return false;
}
globalThis.addEventListener?.('DOMContentLoaded', showGraphicsRequirement);

// The game is made for Chrome-based browsers. Desktop Safari gives a page far less room on the
// graphics card and plays it slowly or loses the 3D view, so it says so on the menu, without
// stopping anyone. (On an iPhone or iPad every browser is Safari underneath: no use naming others.)
function showBrowserAdvice() {
    const safari = navigator.vendor === 'Apple Computer, Inc.' && !/Mobile|CriOS|FxiOS|EdgiOS/.test(navigator.userAgent);
    const menu = document.querySelector('.menu-content');
    if (!safari || !menu || !graphicsSupport().ok || document.getElementById('browser-advice')) return;
    const note = document.createElement('div');
    note.id = 'browser-advice';
    note.className = 'browser-advice';
    // Most used first, from StatCounter's 2026 desktop figures; Yandex and Vivaldi are too small to
    // be counted there and come last.
    const browsers = ['Google Chrome', 'Microsoft Edge', 'Opera and Opera GX', 'Brave', 'Yandex Browser', 'Vivaldi'];
    note.innerHTML = `<p>Medieval Days plays best in a Chromium-based browser
        <button type="button" class="info" aria-expanded="false" aria-controls="browser-list" aria-label="Which browsers are Chromium-based?">i</button>.
        In Safari it can run slowly or lose its 3D view.</p>
        <div class="bubble" id="browser-list" role="dialog" aria-label="Chromium-based browsers" hidden>
            <p>Chromium-based browsers, most used first:</p>
            <ol>${browsers.map(name => `<li>${name}</li>`).join('')}</ol>
        </div>`;
    menu.append(note);
    const button = note.querySelector('.info'), bubble = note.querySelector('.bubble');
    const show = open => {
        bubble.hidden = !open;
        button.setAttribute('aria-expanded', String(open));
        // The bubble stands over the note, as near the (i) as fits, its point on the (i)
        // wherever the line wrapped.
        if (!open) return;
        const centre = button.offsetLeft + button.offsetWidth / 2, width = bubble.offsetWidth;
        const left = Math.max(0, Math.min(note.clientWidth - width, centre - width / 2));
        bubble.style.left = `${left}px`;
        bubble.style.setProperty('--point', `${centre - left}px`);
    };
    button.addEventListener('click', event => { event.stopPropagation(); show(bubble.hidden); });
    document.addEventListener('click', event => { if (!bubble.hidden && !bubble.contains(event.target)) show(false); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && !bubble.hidden) { show(false); button.focus(); } });
}
globalThis.addEventListener?.('DOMContentLoaded', showBrowserAdvice);

// A message over the battlefield, for when the graphics card cannot draw it. Empty text hides it.
function showBattlefieldNotice(text) {
    let notice = document.getElementById('battlefield-notice');
    if (!notice && text) {
        notice = document.createElement('div');
        notice.id = 'battlefield-notice';
        notice.className = 'battlefield-notice';
        notice.setAttribute('role', 'alert');
        document.getElementById('gameCanvas')?.parentElement?.append(notice);
    }
    if (!notice) return;
    notice.textContent = text;
    notice.hidden = !text;
}
