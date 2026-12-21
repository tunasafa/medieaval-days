// Music: a menu theme, a playlist for each map and battle music that takes over
// while a fight is in view. Tracks stream from assets/music (credits in its README).
const Music = (() => {
    const dir = 'assets/music/';
    const track = (file, title, artist) => ({ url: dir + file + '.mp3', title, artist });
    const T = {
        forTheKing: track('menu-for-the-king', 'For the King', 'Alexandr Zhelanov'),
        arcana: track('menu-fall-of-arcana', 'The Fall of Arcana', 'Matthew Pablo'),
        exploration: track('valley-exploration', 'Exploration', 'RandomMind'),
        minstrel: track('valley-minstrel-dance', 'Minstrel Dance', 'RandomMind'),
        market: track('valley-market-day', 'Market Day', 'RandomMind'),
        peaceful: track('valley-peaceful-place', 'Peaceful Place', 'Alexandr Zhelanov'),
        castle: track('valley-castle', 'Castle', 'Gumichan01'),
        treasure: track('canyon-treasure-hunter', 'Treasure Hunter', 'TAD'),
        steeps: track('canyon-steeps-of-destiny', 'Steeps of Destiny', 'Alexandr Zhelanov'),
        heroes: track('canyon-heroes-theme', 'Heroes Theme', 'Alexandr Zhelanov'),
        ashes: track('frost-when-snow-become-ashes', 'When Snow Become Ashes', 'Alexandr Zhelanov'),
        iceCave: track('frost-ice-cave', 'Ice Cave', 'TAD'),
        risingMoon: track('frost-rising-moon', 'Rising Moon', 'RandomMind'),
        ireland: track('isles-irelands-coast', "Ireland's Coast", 'Matthew Pablo'),
        dryad: track('isles-dryads-feast', "Dryad's Feast", 'TAD & Hitctrl'),
        ocean: track('isles-brave-new-ocean', 'Brave New Ocean', 'Wolfgang_'),
        eastRocks: track('dunes-east-rocks', 'Journey to the East Rocks', 'Alexandr Zhelanov'),
        caravan: track('dunes-caravan', 'Desert Theme', 'yd'),
        mystic: track('dunes-desert-mystic', 'Desert Mystic', 'PolygonDan'),
        dreams: track('dunes-desert-of-dreams', 'Caryil, the Desert of Dreams', 'Insydnis'),
        souls: track('moor-forest-of-abandoned-souls', 'Forest of Abandoned Souls', 'Alexandr Zhelanov'),
        mystery: track('moor-mystery-forest', 'Mystery Forest', 'Alexandr Zhelanov'),
        spirit: track('moor-spiritwatcher', 'Spiritwatcher', 'Matthew Pablo'),
        lament: track('moor-lament', "Lament for a Warrior's Soul", 'RandomMind'),
        frontier: track('falls-settlement-of-the-frontier', 'Settlement of the Frontier', 'TAD'),
        lakeLand: track('falls-path-to-lake-land', 'Path to Lake Land', 'Alexandr Zhelanov'),
        feast: track('falls-kings-feast', "King's Feast", 'RandomMind'),
        lava: track('volcano-lava-area', 'Lava Area', 'Wolfgang_'),
        descent: track('volcano-dark-descent', 'Dark Descent', 'Matthew Pablo'),
        ruins: track('ruins-ancient-ruins', 'Ancient Ruins', 'Wolfgang_'),
        temple: track('ruins-ancient-temple', 'Ancient Temple', 'Alexandr Zhelanov'),
        agrual: track('ruins-theme-of-agrual', 'Theme of Agrual', 'Matthew Pablo'),
        harvest: track('autumn-harvest-season', 'Harvest Season', 'RandomMind'),
        amber: track('autumn-amber-forest', 'Amber Forest', 'TAD'),
        woodland: track('autumn-woodland-fantasy', 'Woodland Fantasy', 'Matthew Pablo'),
        rejoicing: track('autumn-rejoicing', 'Rejoicing', 'RandomMind'),
        vikingMarch: track('fjords-viking-march', 'Viking March', 'nightm4re'),
        shore: track('fjords-vikings-at-shore', 'Vikings at Shore', 'Eldritch Grim'),
        battle: track('battle-medieval', 'Battle', 'RandomMind'),
        wolfgang: track('battle-wolfgang', 'Battle Theme', 'Wolfgang_'),
        steel: track('battle-ringing-of-steel', 'Ringing of Steel', 'Alexandr Zhelanov'),
        chaos: track('battle-invasion-of-chaos', 'Invasion of Chaos', 'Alexandr Zhelanov'),
        armies: track('battle-fantasy-armies', 'Fantasy Armies', 'Alexandr Zhelanov'),
        demise: track('battle-heroic-demise', 'Heroic Demise', 'Matthew Pablo'),
        darkness: track('battle-darkness-march', 'Darkness March', 'Alexandr Zhelanov'),
        fearless: track('battle-land-of-fearless', 'Land of Fearless', 'Alexandr Zhelanov'),
        victory: track('end-victory', 'Victory', 'RandomMind'),
        defeat: track('end-defeat', 'Defeat', 'RandomMind')
    };
    const menu = [T.forTheKing, T.arcana];
    const maps = {
        'river-valley': [T.exploration, T.minstrel, T.market, T.peaceful, T.castle],
        'red-canyon': [T.treasure, T.steeps, T.heroes],
        'frost-peaks': [T.ashes, T.iceCave, T.risingMoon],
        'emerald-isles': [T.ireland, T.dryad, T.ocean],
        'dune-sea': [T.dreams, T.eastRocks, T.caravan, T.mystic],
        'blackwood-moor': [T.souls, T.mystery, T.spirit, T.lament],
        'great-waterfall': [T.frontier, T.lakeLand, T.feast],
        volcano: [T.lava, T.descent],
        'sunken-ruins': [T.ruins, T.temple, T.agrual],
        'autumn-forest': [T.harvest, T.amber, T.woodland, T.rejoicing],
        fjords: [T.vikingMarch, T.shore]
    };
    const fights = [T.battle, T.wolfgang, T.steel, T.chaos, T.armies, T.demise];
    const mapFights = {
        fjords: [T.fearless, T.steel, T.armies],
        volcano: [T.darkness, T.chaos, T.demise],
        'blackwood-moor': [T.darkness, T.wolfgang, T.steel]
    };

    const storageKey = 'medieval-days.music.v1';
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(storageKey)) || {}; } catch { /* Storage is optional. */ }
    let level = Number.isFinite(saved.level) ? saved.level : 45;
    let on = saved.on !== false;
    let started = false;

    // Two players: the calm one keeps its place while a battle track plays over it.
    const players = { calm: null, battle: null };
    const queues = { calm: [], battle: [] };
    const fade = { calm: 0, battle: 0 };
    const want = { calm: 0, battle: 0 };
    const current = { calm: null, battle: null };
    let scene = 'menu', map = null, ending = null, timer = null, switching = false;
    let heat = 0, lastFight = -1e9, lastHeat = 0;

    function shuffle(list) {
        const out = list.slice();
        for (let i = out.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [out[i], out[j]] = [out[j], out[i]];
        }
        return out;
    }

    function listFor(kind) {
        if (kind === 'battle') return mapFights[map] || fights;
        if (scene === 'menu') return menu;
        return maps[map] || menu;
    }

    function player(kind) {
        if (players[kind]) return players[kind];
        const audio = new Audio();
        audio.preload = 'auto';
        audio.volume = 0;
        audio.addEventListener('ended', () => next(kind));
        audio.addEventListener('error', () => {
            console.warn('Music failed to load:', audio.currentSrc);
            if (started && on) setTimeout(() => next(kind), 1500);
        });
        players[kind] = audio;
        return audio;
    }

    function next(kind) {
        const audio = player(kind);
        if (ending) return;
        if (!queues[kind].length) {
            const last = audio.dataset.track;
            queues[kind] = shuffle(listFor(kind));
            if (queues[kind].length > 1 && queues[kind][0].url === last) queues[kind].push(queues[kind].shift());
        }
        const item = queues[kind].shift();
        current[kind] = item;
        audio.dataset.track = item.url;
        audio.src = item.url;
        if (want[kind] > 0 && on && started) audio.play().catch(() => {});
        updateButton();
    }

    function volumeOf(kind) {
        const base = (level / 100) * 0.55;
        return base * fade[kind] * (kind === 'battle' ? 0.92 : 1);
    }

    // One small timer does every fade; it stops when nothing is moving.
    function tick() {
        let moving = false;
        for (const kind of ['calm', 'battle']) {
            const goal = on ? want[kind] : 0, step = goal > fade[kind] ? 0.045 : 0.03;
            if (Math.abs(goal - fade[kind]) > 0.001) {
                fade[kind] += Math.max(-step, Math.min(step, goal - fade[kind]));
                moving = true;
            } else fade[kind] = goal;
            const audio = players[kind];
            if (!audio) continue;
            audio.volume = Math.max(0, Math.min(1, volumeOf(kind)));
            if (fade[kind] === 0 && !audio.paused) audio.pause();
        }
        // A new map's playlist starts once the old track has faded out.
        if (switching && fade.calm === 0) {
            switching = false;
            next('calm');
            want.calm = 1; moving = true;
            if (on) players.calm.play().catch(() => {});
        }
        // Battle music lasts while blows land in view, then the calm track returns.
        if (scene === 'game' && !ending && want.battle > 0 && performance.now() - lastFight > 22000) {
            want.battle = 0; want.calm = 1; moving = true;
        }
        if (moving || want.battle > 0) timer = setTimeout(tick, 100);
        else timer = null;
    }

    function wake() {
        for (const kind of ['calm', 'battle']) {
            const audio = players[kind];
            if (on && want[kind] > 0 && audio && audio.paused && audio.src) audio.play().catch(() => {});
        }
        if (!timer) timer = setTimeout(tick, 50);
    }

    function start() {
        if (started) return;
        started = true;
        if (!players.calm?.src) next('calm');
        want.calm = 1;
        wake();
    }

    function setScene(name, mapId) {
        const changed = name !== scene || mapId !== map;
        scene = name; map = mapId || null; ending = null;
        heat = 0; lastFight = -1e9;
        if (!changed) return;
        queues.calm = []; queues.battle = [];
        want.battle = 0;
        if (players.battle) { players.battle.pause(); players.battle.removeAttribute('src'); fade.battle = 0; }
        if (!started || !players.calm?.src || fade.calm === 0) { next('calm'); want.calm = 1; }
        else { switching = true; want.calm = 0; }
        if (started) wake();
    }

    function updateButton(item) {
        const btn = document.getElementById('btn-music');
        if (!btn) return;
        btn.setAttribute('aria-pressed', String(on));
        btn.classList.toggle('off', !on);
        const now = item || (want.battle > 0 ? current.battle : current.calm);
        btn.title = on && now ? `Music: ${now.title} by ${now.artist}` : 'Play music';
    }

    function save() {
        try { localStorage.setItem(storageKey, JSON.stringify({ level, on })); } catch { /* optional */ }
    }

    return {
        // Called when a match starts and when it ends.
        game(mapId) { setScene('game', mapId); if (!started) start(); },
        menu() { setScene('menu', null); },
        // Each blow, volley or wall hit seen on screen adds heat; enough of it
        // within a few seconds brings in the battle music.
        combat(weight = 1) {
            if (scene !== 'game' || ending) return;
            const now = performance.now();
            heat = Math.min(16, Math.max(0, heat - (now - lastHeat) / 1000 * 0.9) + weight);
            lastHeat = now; lastFight = now;
            if (heat >= 7 && want.battle === 0) {
                want.battle = 1; want.calm = 0;
                if (!players.battle?.src) next('battle');
                wake();
            }
        },
        end(victory) {
            ending = victory ? 'victory' : 'defeat';
            want.battle = 0; want.calm = 1;
            const calm = player('calm'), item = victory ? T.victory : T.defeat;
            switching = false; current.calm = item;
            calm.src = item.url; calm.dataset.track = item.url;
            fade.calm = 1;
            if (on && started) calm.play().catch(() => {});
            updateButton(item);
            wake();
        },
        setLevel(value) {
            if (!Number.isFinite(value)) return;
            level = Math.max(0, Math.min(100, value));
            save(); wake(); tick();
        },
        level: () => level,
        toggle() {
            // Before anything has played, the button starts the music.
            if (!started && on) { start(); updateButton(); return; }
            on = !on; save();
            if (on && !started) start();
            wake(); updateButton();
        },
        isOn: () => on,
        state: () => ({ scene, map, on, started, ending, heat: +heat.toFixed(1), calm: current.calm?.title, battle: want.battle > 0 ? current.battle?.title : null,
            playing: Object.fromEntries(Object.entries(players).map(([kind, audio]) => [kind, audio && !audio.paused ? +audio.volume.toFixed(2) : 0])) }),
        start
    };
})();
if (typeof window !== 'undefined') window.Music = Music;

(function () {
    if (typeof document === 'undefined') return;
    document.addEventListener('DOMContentLoaded', () => {
        const btn = document.getElementById('btn-music');
        if (btn) btn.addEventListener('click', () => Music.toggle());
        const slider = document.getElementById('sound-music');
        if (slider) {
            slider.value = Music.level();
            slider.addEventListener('input', () => Music.setLevel(slider.valueAsNumber));
        }
        // Browsers only play sound after the first click or key press.
        const first = event => {
            if (event.target.closest?.('#btn-music')) return;
            if (Music.isOn()) Music.start();
            document.removeEventListener('pointerdown', first, true);
            document.removeEventListener('keydown', first, true);
        };
        document.addEventListener('pointerdown', first, true);
        document.addEventListener('keydown', first, true);
    });
})();
