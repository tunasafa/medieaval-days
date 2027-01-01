const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const rules = require('../js/lan-rules');

const unit = (type,player='player') => ({type,player,health:25,state:'idle'});
const flush = () => new Promise(resolve=>setImmediate(resolve));

async function player(army='kingdom',owner='player') {
    const heard = [], notices = [], requests = [];
    let now = 0;
    class Context {
        state = 'running';
        currentTime = 0;
        createGain() { return { gain:{setTargetAtTime(){}},connect(){},disconnect(){} }; }
        decodeAudioData(data) { return data; }
        createStereoPanner() { return { pan:{value:0},connect(){},disconnect(){} }; }
        createBufferSource() {
            return {
                playbackRate:{value:1},
                connect(){},disconnect(){},stop(){this.stopped=true;},
                start(time,offset,duration) {
                    const {name,cues} = this.buffer;
                    const entry = Object.entries(cues).find(([,range])=>range[0]===offset && range[1]===duration);
                    assert.ok(entry,'Audio range exists in '+name);
                    heard.push({ name, key:entry[0], source:this });
                }
            };
        }
    }
    const game = { selectedUnits:[], units:[], civilizations:{ [owner]:army }, camera:{x:0,y:0}, zoomLevel:1 };
    const sandbox = vm.createContext({
        gameState:game, LAN_RULES:rules, getLocalPlayerId:()=>owner,
        Multiplayer:{isHost:owner==='player'}, window:{AudioContext:Context}, setTimeout:fn=>fn(),
        GAME_CONFIG:{ canvas:{width:2000,height:1000}, battlefieldView:{heading:45,elevation:42}, wildlife:{boar:{}} },
        console, performance:{now:()=>now}, showNotification:message=>notices.push(message),
        fetch:async path=>{
            requests.push(path);
            const name = path.split('/').pop().split('.')[0];
            const cues = JSON.parse(fs.readFileSync('assets/audio/'+name+'.json'));
            return {ok:true, json:()=>cues, arrayBuffer:()=>({name,cues})};
        }
    });
    vm.runInContext(fs.readFileSync('js/sfx.js','utf8'),sandbox);
    const audio = sandbox.window.SFX;
    await audio.prepare();
    return { audio, heard, notices, requests, game, context:sandbox,
        tick:ms=>{now+=ms;},
        end:async()=>{heard.at(-1).source.onended();await flush();} };
}

test('all five armies load only their local speech and common cues and answer as one group',async()=>{
    for (const army in rules.civilizations) {
        const {audio,heard,requests,game,end,tick} = await player(army);
        game.selectedUnits = [unit('villager'),unit('archer'),unit('militia')];
        audio.unitSelected();
        await flush();
        assert.equal(heard[0].name,army);
        assert.equal(heard[0].key,'ranged.select.0');
        for(let i=0;i<60;i++) audio.speak('move');
        audio.speak('wood');
        await end();
        assert.deepEqual(heard.map(c=>c.key),['ranged.select.0','worker.wood.0']);
        await end();
        tick(1800);
        audio.unitSelected();
        await flush();
        assert.equal(heard.at(-1).key,'ranged.select.1');
        // Shared cues, this army's voices and calls, and the four banks of recorded sounds.
        assert.equal(requests.length,14);
        assert.ok(requests.every(path=>fs.existsSync(path)));
        assert.ok(!requests.some(path=>Object.keys(rules.civilizations).some(other=>other!==army && (path.includes('/'+other+'.') || path.includes('/'+other+'-calls')))));
    }
});

test('voice previews cycle through the cast without changing the player’s civilization',async()=>{
    const {audio,heard,requests,end} = await player('iron-host');
    for (const key of ['infantry.attack.0','worker.select.0','ranged.move.1','crew.select']) {
        audio.preview('voices','night-court');
        await flush();
        assert.equal(heard.at(-1).name,'night-court');
        assert.equal(heard.at(-1).key,key);
        await end();
    }
    audio.speak('move',[unit('archer')]);
    await flush();
    assert.equal(heard.at(-1).name,'iron-host');
    assert.equal(requests.length,16);
});

test('each land role responds to orders, ships use a bell, and dead or foreign units stay silent',async()=>{
    const {audio,heard,end,tick} = await player();
    const cases = [
        ['villager','food','worker.food.0'],['villager','stone','worker.stone.0'],['villager','gold','worker.gold.0'],
        ['villager','build','worker.build.0'],['villager','hunt','worker.hunt'],['warrior','attack','infantry.attack.0'],
        ['crossbowman','move','ranged.move.0'],['catapult','move','crew.move'],['cavalry','attack','rider.attack.0'],
        ['archer','hunt','ranged.attack.0'],['ballista','select','crew.select'],['priest','select','priest.select.0'],['priest','pray','priest.pray'],['priest','attack','priest.attack'],['priest','wood','priest.move.0'],['warship','move','ship']
    ];
    for (const [type,action,expected] of cases) {
        tick(1000);
        audio.speak(action,[unit(type)]);
        await flush();
        assert.equal(heard.at(-1).key,expected);
        await end();
    }
    audio.speak('select',[unit('archer','player2'),{...unit('villager'),health:0}]);
    await flush();
    assert.equal(heard.length,cases.length);
});

test('attack warnings interrupt speech, distinguish buildings, and throttle sustained damage',async()=>{
    const {audio,heard,notices,tick,end} = await player();
    audio.speak('select',[unit('villager')]);
    await flush();
    for(let i=0;i<1000;i++) audio.underAttack(unit('warrior'));
    await flush();
    assert.equal(heard[0].source.stopped,true);
    assert.equal(heard.length,2);
    assert.equal(heard.at(-1).key,'attack');
    audio.underAttack({player:'player',width:80});
    await flush();
    assert.equal(heard.at(-1).key,'base');
    assert.equal(notices.length,2);
    await end();
    tick(2000);
    audio.underAttack(unit('warrior'));
    await flush();
    assert.equal(notices.length,2);
    tick(12000);
    audio.underAttack(unit('villager'));
    assert.equal(notices.length,3);
});

test('guest notices survive skipped snapshots and respect guest mute settings independently of host',async()=>{
    const host=await player(), guest=await player('night-court','player2');
    host.audio.setLevel('alerts',0);
    host.audio.underAttack(unit('archer','enemy-2'));
    host.audio.underAttack(unit('archer','player2'));
    host.audio.unitTrained(unit('warship','player2'));
    const snapshot=host.audio.guestSounds();
    assert.equal(snapshot.length,2);
    for(let i=0;i<40;i++) guest.audio.receive(snapshot);
    await flush();
    assert.equal(host.heard.length,0);
    assert.equal(guest.heard.length,1);
    await guest.end();
    assert.equal(guest.heard.at(-1).key,'warship');
    await guest.end();
    guest.audio.setLevel('alerts',0);
    host.audio.unitTrained(unit('catapult','player2'));
    guest.audio.receive(host.audio.guestSounds());
    await flush();
    assert.deepEqual(guest.heard.map(({key})=>key),['attack','herald.attack.0','warship']);     // nothing of the catapult
    host.tick(2000);
    assert.equal(host.audio.guestSounds(),undefined);
});

test('trained soldiers and workers introduce themselves; ships and siege engines sound a cue',async()=>{
    const {audio,heard,tick,end} = await player();
    for (const [type,cue] of Object.entries({warship:'warship',fishingBoat:'fishing',transportSmall:'transport',
        transportLarge:'transport',catapult:'catapult',ballista:'ballista',archer:'ranged.trained',militia:'infantry.trained',
        villager:'worker.trained',cavalry:'rider.trained',priest:'priest.trained'})) {
        tick(1300);
        audio.unitTrained(unit(type));
        await flush();
        assert.equal(heard.at(-1).key,cue);
        await end();
    }
});

test('with voices muted a trained unit still sounds its cue',async()=>{
    const {audio,heard} = await player();
    audio.setLevel('voices',0);
    audio.unitTrained(unit('archer'));
    await flush();
    assert.equal(heard.at(-1).key,'ranged');
});

test('every line the game asks for exists in every army\'s recording',()=>{
    const needed = ['worker.select.0','worker.select.3','worker.move.2','worker.attack.2','worker.annoyed.2','worker.trained',
        'worker.wood.1','worker.stone.1','worker.gold.1','worker.food.1','worker.build.1','worker.hunt','worker.done',
        'infantry.select.3','infantry.annoyed.2','infantry.trained','ranged.select.3','ranged.annoyed.2','ranged.trained',
        'crew.select','crew.move','crew.attack','rider.select.1','rider.move.1','rider.attack.1','rider.trained',
        'priest.select.2','priest.move.1','priest.attack','priest.pray','priest.trained',
        'chat.0.a','chat.0.b','chat.3.a','chat.3.b'];
    const told = ['attack','base','wave','loss','complete','research','age','victory','defeat','storm','drought','curse','blessing'];
    for (const name of told) if (!['complete','blessing'].includes(name)) needed.push('herald.'+name+(['attack','base','wave'].includes(name) ? '.1' : ''));
    for (const army in rules.civilizations) {
        const cues = JSON.parse(fs.readFileSync('assets/audio/'+army+'.json'));
        for (const key of needed) assert.ok(cues[key],army+' is missing '+key);
        for (const [key,[,length]] of Object.entries(cues)) assert.ok(length<5.2,army+' '+key+' runs too long');
        const calls = JSON.parse(fs.readFileSync('assets/audio/'+army+'-calls.json'));
        assert.deepEqual(Object.keys(calls).sort(),[...told].sort(),army+' has a call for everything');
    }
});

test('clicking the same unit again and again gets a grumble, then it starts over',async()=>{
    const {audio,heard,tick,end} = await player();
    const archer = {...unit('archer'),id:7};
    for (let i=0;i<5;i++) {
        tick(700);
        audio.speak('select',[archer]);
        await flush();
        if (heard.length && !heard.at(-1).done) { heard.at(-1).done=true; await end(); }
    }
    assert.equal(heard.at(-1).key,'ranged.annoyed.0');
    tick(3000);
    audio.speak('select',[archer]);
    await flush();
    assert.match(heard.at(-1).key,/^ranged\.select\./);
});

test('sounds of the world are heard in view, fade past its edges and keep to a few at once',async()=>{
    const {audio,heard,tick} = await player();
    await flush(); await flush();
    const quiet = () => { for (const sound of heard) if (!sound.ended) { sound.ended = true; sound.source.onended?.(); } };
    // The view's middle is (1000, 500) at zoom 1.
    assert.equal(audio.at('chop',1000,500,.5),true);
    assert.match(heard.at(-1).key,/^chop\./);
    tick(200);
    assert.equal(audio.at('chop',90000,500,.5),false);
    let played = 0;
    for (let i=0;i<20;i++) { tick(50); if (audio.at('clash',1000,500,.5)) played++; }
    assert.equal(played,3);
    quiet();
    tick(200);
    audio.collapse(1000,500,2);
    assert.equal(heard.at(-1).key,'collapse.2');
    audio.unitDeath({type:'boar',x:1000,y:500});
    assert.match(heard.at(-1).key,/^boar\./);
    for (const name of ['clash','swing','flesh','bow','crossbow','arrowHit','launch','smash','death','hurt','sink','splash',
        'chop','treeFall','mine','gold','hammer','reap','butcher','deposit.wood','deposit.stone','deposit.gold','deposit.food',
        'foundation','collapse','bear','bison','bugle','stag','moose','reindeer','boar','goat','sheep','peafowl','junglefowl',
        'capercaillie','ostrich','tortoise','gazelle','wolf','coyote','raven','loon','woodpecker','rattle','geese','crane','fox','gull','thunder','horse','pheasant','donkey',
        'gather','tremor','panic','cough','snore','parch','gnaw','blunt','sleep']) {
        tick(1000);
        quiet();
        assert.ok(audio.at(name,1000,500,.4,{voices:9}),name+' has a recording');
    }
});

test('every map has music, battle music and ambience, and the files are there',()=>{
    const config = fs.readFileSync('js/config.js','utf8');
    const section = config.slice(config.indexOf('    maps: {'),config.indexOf('    wildlife: {'));
    const maps = [...section.matchAll(/^        '?([a-z-]+)'?: \{ name: '/gm)].map(m=>m[1]);
    assert.ok(maps.length>=11);
    const music = fs.readFileSync('js/audio.js','utf8'), sfx = fs.readFileSync('js/sfx.js','utf8');
    for (const map of maps) {
        assert.match(music,new RegExp("'?"+map+"'?: \\[T\\."),map+' has a playlist');
        assert.match(sfx,new RegExp("'?"+map+"'?: \\{ [a-z]+:"),map+' has ambience');
    }
    for (const [,file] of music.matchAll(/track\('([a-z-]+)'/g)) assert.ok(fs.existsSync('assets/music/'+file+'.mp3'),file);
    const loops = JSON.parse(fs.readFileSync('assets/audio/ambience/index.json'));
    for (const name of Object.keys(loops)) assert.ok(fs.existsSync('assets/audio/ambience/'+name+'.mp3'),name);
    const scenes = sfx.slice(sfx.indexOf('const scenes = {'),sfx.indexOf('const wilds'));
    const layers = [...scenes.matchAll(/[{,]\s+([a-z]+):(?:\.\d|\{ base)/g)].map(m=>m[1]).filter(name=>!['base','top'].includes(name));
    assert.ok(layers.length>=25);
    for (const name of layers) assert.ok(loops[name],'ambience '+name);
    // Each map sounds like itself: no two maps share the same set of layers.
    const table = new Function('return '+scenes.slice('const scenes = '.length,scenes.lastIndexOf('};')+1))();
    const beds = maps.map(map=>Object.keys(table[map]).sort().join('+'));
    assert.equal(new Set(beds).size,maps.length,beds.join(' / '));
    // and each has a recording at its heart that no other map leads with.
    const leads = maps.map(map=>Object.keys(table[map])[0]);
    assert.equal(new Set(leads).size,maps.length,leads.join(' / '));
});

test('every animal of every map has its own recorded voice',()=>{
    const config = fs.readFileSync('js/config.js','utf8'), sfx = fs.readFileSync('js/sfx.js','utf8');
    const wild = { ...JSON.parse(fs.readFileSync('assets/audio/wild.json')), ...JSON.parse(fs.readFileSync('assets/audio/omens.json')) };
    const families = new Set(Object.keys(wild).map(key=>key.replace(/\.\d+$/,'')));
    const species = new Set([...config.matchAll(/wildlife: \[([^\]]+)\]/g)].flatMap(m=>m[1].match(/[A-Za-z]+/g)));
    assert.ok(species.size>=22);
    const voices = sfx.slice(sfx.indexOf('const voiceOf = {'),sfx.indexOf('const cry ='));
    for (const kind of species) {
        const match = voices.match(new RegExp('\\b'+kind+":\\['([a-z]+)'"));
        assert.ok(match,kind+' has a voice');
        assert.ok(families.has(match[1]),kind+' sounds like '+match[1]+', which is recorded');
    }
    const calls = sfx.slice(sfx.indexOf('const wilds = {'),sfx.indexOf('let bed'));
    for (const [,name] of calls.matchAll(/'([a-z]+)'(?=[,\]])/g)) assert.ok(families.has(name),'call '+name);
});

test('each people hears its own call, and then its herald, unless voices are off',async()=>{
    for (const army in rules.civilizations) {
        const {audio,heard,end,tick} = await player(army);
        audio.underAttack({player:'player',width:80});
        await flush();
        assert.deepEqual([heard.at(-1).name,heard.at(-1).key],[army+'-calls','base']);
        await end();
        assert.deepEqual([heard.at(-1).name,heard.at(-1).key],[army,'herald.base.0']);
        await end();
        tick(20000);
        audio.signal('player','complete');
        await flush();
        await end();
        assert.equal(heard.at(-1).key,'complete');                    // the worker who built it speaks instead
        audio.setLevel('voices',0);
        tick(20000);
        audio.underAttack({player:'player',width:80});
        await flush();
        await end();
        assert.equal(heard.at(-1).key,'base');
    }
});

test('disasters are heard in those who suffer them',async()=>{
    const {audio,heard,tick,context} = await player();
    await flush(); await flush();
    const body = (player,more)=>({type:'militia',player,health:20,x:1000,y:500,...more});
    context.getNearbyUnits = ()=>[body('player')];
    context.gameState.wildlife = [{type:'boar',health:9,x:1100,y:500}];
    audio.thunder(1000,500);
    const keys = heard.map(sound=>sound.key.replace(/\.\d+$/,''));
    for (const name of ['thunder','panic','boar']) assert.ok(keys.includes(name),name);
    context.getNearbyUnits = ()=>[];
    context.gameState.wildlife = [];
    heard.length = 0;
    tick(5000);
    audio.thunder(1000,500);
    assert.ok(!heard.some(sound=>sound.key.startsWith('panic')));
    // Dry land makes everyone cough but the Shamsar; sleepers snore; worms gnaw in cursed walls.
    context.Droughts = { at:()=>1 };
    context.Witch = { isAsleep:unit=>unit.curse==='sleep', marks:building=>building.curse };
    context.getCivilizationId = owner=>owner==='player' ? 'kingdom' : 'emirate';
    context.gameState.droughts = [{}];
    const during = (units,buildings=[])=>{
        context.getAllUnits = ()=>units; context.getAllBuildings = ()=>buildings;
        heard.length = 0;
        for (let i=0;i<20;i++) { tick(1000); audio.suffer(i*1000+1e6*++during.turn); for (const sound of heard) sound.source.onended?.(); }
        return new Set(heard.map(sound=>sound.key.replace(/\.\d+$/,'')));
    };
    during.turn = 0;
    assert.ok(during([body('player')]).has('cough'));
    assert.ok(!during([body('enemy-1')]).has('cough'));
    context.gameState.droughts = [];
    assert.deepEqual([...during([body('player',{curse:'sleep'})],[{curse:'worm',health:9,x:900,y:450,width:90,height:90}])].sort(),['gnaw','snore']);
    assert.equal(during([body('player')]).size,0);
});
