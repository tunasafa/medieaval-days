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
        createBufferSource() {
            return {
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
    const game = { selectedUnits:[], civilizations:{ [owner]:army } };
    const sandbox = vm.createContext({
        gameState:game, LAN_RULES:rules, getLocalPlayerId:()=>owner,
        Multiplayer:{isHost:owner==='player'}, window:{AudioContext:Context},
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
    return { audio, heard, notices, requests, game,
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
        assert.deepEqual(heard.map(c=>c.key),['ranged.select.0','worker.wood']);
        await end();
        tick(1800);
        audio.unitSelected();
        await flush();
        assert.equal(heard.at(-1).key,'ranged.select.1');
        assert.equal(requests.length,4);
        assert.ok(requests.every(path=>fs.existsSync(path)));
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
    assert.equal(requests.length,6);
});

test('each land role responds to orders, ships use a bell, and dead or foreign units stay silent',async()=>{
    const {audio,heard,end,tick} = await player();
    const cases = [
        ['villager','food','worker.food'],['villager','stone','worker.stone'],['villager','gold','worker.gold'],
        ['villager','build','worker.build.0'],['warrior','attack','infantry.attack.0'],
        ['crossbowman','move','ranged.move.0'],['catapult','move','crew.move'],
        ['ballista','select','crew.select'],['warship','move','ship']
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
    assert.equal(guest.heard.length,2);
    host.tick(2000);
    assert.equal(host.audio.guestSounds(),undefined);
});

test('production cues distinguish both siege units, naval roles and workers',async()=>{
    const {audio,heard,tick,end} = await player();
    for (const [type,cue] of Object.entries({warship:'warship',fishingBoat:'fishing',transportSmall:'transport',
        transportLarge:'transport',catapult:'catapult',ballista:'ballista',archer:'ranged',militia:'infantry',villager:'worker'})) {
        tick(1300);
        audio.unitTrained(unit(type));
        await flush();
        assert.equal(heard.at(-1).key,cue);
        await end();
    }
});
