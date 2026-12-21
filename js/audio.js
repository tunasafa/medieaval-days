// Music: a menu theme, a playlist for each map and battle music that takes over
// while a fight is in view. Tracks stream from assets/music (credits in its README).
const Music = (() => {
    const dir = 'assets/music/';
    const track = (file, title, artist) => ({ url: dir + file + '.mp3', title, artist });
    const T = {
        forTheKing: track('menu-for-the-king', 'For the King', 'Alexandr Zhelanov'),
        arcana: track('menu-fall-of-arcana', 'The Fall of Arcana', 'Matthew Pablo'),
        exploration: track('valley-exploration', 'Exploration', 'RandomMind'),
        festival: track('valley-enchanted-festival', 'Enchanted Festival', 'Matthew Pablo'),
        adventure: track('valley-orchestral-adventure', 'Orchestral Adventure', 'CodeManu'),
        riseOfSpirit: track('valley-rise-of-spirit', 'Rise of Spirit', 'Alexandr Zhelanov'),
        peaceful: track('valley-peaceful-place', 'Peaceful Place', 'Alexandr Zhelanov'),
        castle: track('valley-castle', 'Castle', 'Gumichan01'),
        treasure: track('canyon-treasure-hunter', 'Treasure Hunter', 'TAD'),
        steeps: track('canyon-steeps-of-destiny', 'Steeps of Destiny', 'Alexandr Zhelanov'),
        heroes: track('canyon-heroes-theme', 'Heroes Theme', 'Alexandr Zhelanov'),
        minority: track('canyon-heroic-minority', 'Heroic Minority', 'Alexandr Zhelanov'),
        ashes: track('frost-when-snow-become-ashes', 'When Snow Become Ashes', 'Alexandr Zhelanov'),
        iceCave: track('frost-ice-cave', 'Ice Cave', 'TAD'),
        risingMoon: track('frost-rising-moon', 'Rising Moon', 'RandomMind'),
        icyRealm: track('frost-icy-realm', 'Icy Realm', 'cynicmusic'),
        ireland: track('isles-irelands-coast', "Ireland's Coast", 'Matthew Pablo'),
        dryad: track('isles-dryads-feast', "Dryad's Feast", 'TAD & Hitctrl'),
        ocean: track('isles-brave-new-ocean', 'Brave New Ocean', 'Wolfgang_'),
        eastRocks: track('dunes-east-rocks', 'Journey to the East Rocks', 'Alexandr Zhelanov'),
        caravan: track('dunes-caravan', 'Desert Theme', 'yd'),
        mystic: track('dunes-desert-mystic', 'Desert Mystic', 'PolygonDan'),
        dreams: track('dunes-desert-of-dreams', 'Caryil, the Desert of Dreams', 'Insydnis'),
        princess: track('dunes-arabian-princess', 'Arabian Princess', 'Clement Panchout'),
        souls: track('moor-forest-of-abandoned-souls', 'Forest of Abandoned Souls', 'Alexandr Zhelanov'),
        mystery: track('moor-mystery-forest', 'Mystery Forest', 'Alexandr Zhelanov'),
        spirit: track('moor-spiritwatcher', 'Spiritwatcher', 'Matthew Pablo'),
        lament: track('moor-lament', "Lament for a Warrior's Soul", 'RandomMind'),
        darkForest: track('moor-dark-forest', 'Dark Forest', 'cynicmusic'),
        anotherPath: track('moor-death-is-just-another-path', 'Death Is Just Another Path', 'Otto Halmén'),
        frontier: track('falls-settlement-of-the-frontier', 'Settlement of the Frontier', 'TAD'),
        lakeLand: track('falls-path-to-lake-land', 'Path to Lake Land', 'Alexandr Zhelanov'),
        feast: track('falls-kings-feast', "King's Feast", 'RandomMind'),
        thunderchild: track('falls-thunderchild', 'Airship Thunderchild', 'Otto Halmén'),
        pilgrimage: track('falls-the-pilgrimage', 'The Pilgrimage', 'Viktor Kraus'),
        lava: track('volcano-lava-area', 'Lava Area', 'Wolfgang_'),
        descent: track('volcano-dark-descent', 'Dark Descent', 'Matthew Pablo'),
        towerOfLava: track('volcano-tower-of-lava', 'Tower of Lava', 'Mega Pixel Music Lab'),
        anotherVolcano: track('volcano-another-volcano', 'Another Volcano', 'Mega Pixel Music Lab'),
        entering: track('volcano-entering-the-volcano', 'Entering the Volcano', 'Umplix'),
        ruins: track('ruins-ancient-ruins', 'Ancient Ruins', 'Wolfgang_'),
        temple: track('ruins-ancient-temple', 'Ancient Temple', 'Alexandr Zhelanov'),
        agrual: track('ruins-theme-of-agrual', 'Theme of Agrual', 'Matthew Pablo'),
        waterTemple: track('ruins-water-temple', 'Water Temple', 'el-corleo'),
        harvest: track('autumn-harvest-season', 'Harvest Season', 'RandomMind'),
        amber: track('autumn-amber-forest', 'Amber Forest', 'TAD'),
        woodland: track('autumn-woodland-fantasy', 'Woodland Fantasy', 'Matthew Pablo'),
        rejoicing: track('autumn-rejoicing', 'Rejoicing', 'RandomMind'),
        lostAutumn: track('autumn-lost-autumn', 'Memories of a Lost Autumn', 'Jonathan Shaw'),
        vikingMarch: track('fjords-viking-march', 'Viking March', 'nightm4re'),
        shore: track('fjords-vikings-at-shore', 'Vikings at Shore', 'Eldritch Grim'),
        varyag: track('fjords-varyag-war-drum', 'Varyag War Drum', 'Tausdei'),
        poseidon: track('med-walking-with-poseidon', 'Walking with Poseidon', 'mvrasseli'),
        breeze: track('med-mediterranean-breeze', 'Mediterranean Breeze', 'Eric Matyas & Santiago Sánchez'),
        marketSea: track('med-market-on-the-sea', 'Market on the Sea', 'Jonathan Shaw'),
        greekAirs: track('med-greek-instruments', 'Greek Instruments', 'Spring Spring'),
        battle: track('battle-medieval', 'Battle', 'RandomMind'),
        wolfgang: track('battle-wolfgang', 'Battle Theme', 'Wolfgang_'),
        steel: track('battle-ringing-of-steel', 'Ringing of Steel', 'Alexandr Zhelanov'),
        chaos: track('battle-invasion-of-chaos', 'Invasion of Chaos', 'Alexandr Zhelanov'),
        armies: track('battle-fantasy-armies', 'Fantasy Armies', 'Alexandr Zhelanov'),
        demise: track('battle-heroic-demise', 'Heroic Demise', 'Matthew Pablo'),
        darkness: track('battle-darkness-march', 'Darkness March', 'Alexandr Zhelanov'),
        fearless: track('battle-land-of-fearless', 'Land of Fearless', 'Alexandr Zhelanov'),
        dreamRaid: track('battle-dream-raid', 'Dream Raid', 'Matthew Pablo'),
        warTheme: track('battle-war-theme', 'War Theme', 'Spring Spring'),
        blackmoor: track('battle-blackmoor-tides', 'Blackmoor Tides', 'Matthew Pablo'),
        winterBattle: track('battle-in-the-winter', 'Battle in the Winter', 'jobromedia'),
        storm: track('battle-sons-of-the-storm', 'Sons of the Storm', 'Patrick Maney'),
        commodus: track('battle-defying-commodus', 'Defying Commodus', 'Matthew Pablo'),
        greekBoss: track('battle-greek-boss', 'Greek Boss Battle', 'Spring Spring'),
        victory: track('end-victory', 'Victory', 'RandomMind'),
        defeat: track('end-defeat', 'Defeat', 'RandomMind')
    };
    const menu = [T.forTheKing, T.arcana];
    const maps = {
        'river-valley': [T.festival, T.riseOfSpirit, T.castle, T.adventure, T.exploration, T.peaceful],
        'red-canyon': [T.steeps, T.minority, T.heroes, T.treasure],
        'frost-peaks': [T.ashes, T.icyRealm, T.iceCave, T.risingMoon],
        'emerald-isles': [T.ireland, T.ocean, T.dryad],
        'dune-sea': [T.princess, T.dreams, T.eastRocks, T.mystic, T.caravan],
        'blackwood-moor': [T.souls, T.anotherPath, T.darkForest, T.mystery, T.spirit, T.lament],
        'great-waterfall': [T.thunderchild, T.pilgrimage, T.lakeLand, T.frontier, T.feast],
        volcano: [T.towerOfLava, T.anotherVolcano, T.lava, T.descent, T.entering],
        'sunken-ruins': [T.temple, T.waterTemple, T.agrual, T.ruins],
        'autumn-forest': [T.lostAutumn, T.woodland, T.amber, T.harvest, T.rejoicing],
        fjords: [T.vikingMarch, T.varyag, T.shore],
        mediterranean: [T.poseidon, T.breeze, T.marketSea, T.greekAirs]
    };
    const fights = [T.dreamRaid, T.warTheme, T.steel, T.chaos, T.armies, T.demise, T.battle, T.wolfgang];
    const mapFights = {
        fjords: [T.fearless, T.varyag, T.steel, T.armies],
        mediterranean: [T.storm, T.commodus, T.greekBoss, T.blackmoor],
        'emerald-isles': [T.blackmoor, T.steel, T.dreamRaid],
        'frost-peaks': [T.winterBattle, T.armies, T.chaos],
        volcano: [T.darkness, T.towerOfLava, T.chaos, T.demise],
        'blackwood-moor': [T.darkness, T.wolfgang, T.steel],
        'dune-sea': [T.warTheme, T.chaos, T.dreamRaid]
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
            const last = audio.dataset.track, list = listFor(kind);
            // A map opens with its own theme, the first in its list; after that, any order.
            queues[kind] = kind === 'calm' && scene === 'game' && !list.some(item => item.url === last) ? [list[0], ...shuffle(list.slice(1))] : shuffle(list);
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
