const assert = require('node:assert/strict');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { fetchJson, delay } = require('./perf-smoke');
const fieldBrowser = require('./field-browser');

function sample() {
    cancelAnimationFrame(__gameFrameId);
    FogOfWar.setEnabled(false);
    const owners = ['player',...GAME_CONFIG.enemyFactions.map(f=>f.id)];
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    const center = { x: 7200, z: 7330 };
    gameState.zoomLevel = Math.min(1.38,GAME_CONFIG.canvas.width/1130,GAME_CONFIG.canvas.height/705);
    gameState.camera.x = center.x - GAME_CONFIG.canvas.width/2/gameState.zoomLevel;
    gameState.camera.y = center.z - GAME_CONFIG.canvas.height/2/gameState.zoomLevel;
    Battlefield3D.rotate(-Math.PI/4);
    gameState.buildings = [];
    gameState.units = [];
    gameState.worldObjects = [];
    gameState.enemyBuildings = [];
    gameState.enemyUnits = [];
    const make = (type,player,x,y) => ({type,player,x,y,id:generateId(),health:100,maxHealth:100,state:'idle'});
    function draw(now) {
        ctx.clearRect(0,0,GAME_CONFIG.canvas.width,GAME_CONFIG.canvas.height);
        Battlefield3D.render(canvas,ctx,now);
        return Battlefield3D.stats();
    }
    document.querySelectorAll('.minimap-controls,.notification,.battlefield-plate,.camera-controls').forEach(el=>el.style.display='none');
    const roles = Object.keys(GAME_CONFIG.units);
    for(const [i,owner] of owners.entries()) {
        const x = center.x+(i-2)*210;
        const b = { ...getBuildingConfig('house'), ...make('house',owner,x-90,center.z-305) };
        gameState.buildings.push(b);
        roles.forEach((role,j)=>{
            gameState.units.push(make(role,owner,x+((j%3)-1)*62,center.z-44+Math.floor(j/3)*102));
        });
    }
    const tree = {id:101,type:'resource',resourceType:'wood',amount:1,spriteName:'wood1',
        width:100,height:100,x:center.x-560,y:center.z-200};
    gameState.worldObjects.push(tree);
    window.testDraw = draw;
    return draw(100);
}

// Fixed-camera art review on the actual map. Captures contain the renderer's
// pixels alone, without the HUD. These formations never run in a real match.
function review(fleet) {
    const owners = ['player','enemy-2','enemy-1','enemy-3','enemy-4'];
    const x = fleet ? 5344 : 12000;
    const z = fleet ? 10465 : 7960;
    const zoom = 1.48;
    const offset = .38;
    if (!fleet) Battlefield3D.rotate(offset-.58,-.42);
    GAME_CONFIG.canvas.width = 1780;
    GAME_CONFIG.canvas.height = fleet?580:770;
    gameState.zoomLevel = zoom;
    gameState.camera.x = x-890/zoom;
    gameState.camera.y = z-GAME_CONFIG.canvas.height/2/zoom;
    gameState.buildings = [];
    gameState.units = [];
    gameState.worldObjects = [];
    const location = (dx,dz) => ({
        x:x+dx*Math.cos(offset)+dz*Math.sin(offset),
        y:z-dx*Math.sin(offset)+dz*Math.cos(offset)
    });
    let id=1;
    function entity(type,player,dx,dz) {
        const {maxHealth} = GAME_CONFIG.units[type]||getBuildingConfig(type);
        return {id:id++,player,type,health:maxHealth,maxHealth,...location(dx,dz),state:'idle'};
    }
    function plant(spriteName,dx,dz,h) {
        const p=location(dx,dz);
        gameState.worldObjects.push({id:id++,type:'decoration',spriteName,x:p.x-h/2,y:p.y-h/2,width:h,height:h});
    }
    if (!fleet) {
        for(let i=0;i<24;i++) plant('tree'+(i%3+1),i*55-630,-307+Math.sin(i*3)*38,136+i%5*21);
        for(let i=-2;i<=3;i++) {
            plant('bush'+(Math.abs(i)%4+1),i*233-116,-110,95);
            plant('tree'+(Math.abs(i)%3+1),i*233-116,-154,135);
        }
        for(let i=0;i<6;i++) plant('bush'+(i%4+1),-586+i*234,373,117);
    }
    owners.forEach((owner,i)=>{
        const dx=(i-2)*233;
        if(!fleet) {
            const b=entity('barracks',owner,dx,-111);
            Object.assign(b,{width:250,height:178,x:b.x-125,y:b.y-89});
            gameState.buildings.push(b);
        }
        const types=fleet ? ['transportLarge','warship','fishingBoat','transportSmall'] :
            ['villager','archer','crossbowman','militia','warrior','axeman','catapult','ballista'];
        types.forEach((type,j)=>{
            const px=dx+(fleet || j>=6 ? j%2*112-56 : (j%3-1)*60);
            const pz=fleet ? Math.floor(j/2)*211-110+j%2*89 : j<6 ? 62+Math.floor(j/3)*98 : 296;
            const unit=entity(type,owner,px,pz);
            const dir=(fleet ? 1 : j%2===0 ? -1 : 1)*Math.PI/4+offset;
            unit.x-=5*Math.sin(dir);
            unit.y-=5*Math.cos(dir);
            KingdomArt.pose(unit,550,offset);
            Object.assign(unit,location(px,pz));
            gameState.units.push(unit);
        });
    });
    testDraw(600);
    testDraw(1200);
    return document.querySelector('.battlefield-3d').toDataURL('image/webp',.97).split(',')[1];
}

fieldBrowser(async (client,run)=>{
    const port = process.env.FIELD_PORT || 9143;
    const url = 'http://127.0.0.1:'+port+'/';
    const server = spawn(process.execPath,['server.js','--lan'],{env:{...process.env,PORT:port,HOST:'127.0.0.1'},stdio:'ignore'});
    try {
        await fetchJson(url+'healthz');
        const loaded = new Promise(resolve=>client.on('Page.loadEventFired',resolve));
        await client.send('Page.navigate',{url});
        await loaded;
        const capture = async name=>{
            if (!process.env.FIELD_PROOF) return;
            await delay(240);
            const {data} = await client.send('Page.captureScreenshot',{format:'png'});
            fs.writeFileSync(process.env.FIELD_PROOF+'-'+name+'.png',Buffer.from(data,'base64'));
        };
        assert.ok(await run('beginGameFromMenu()'));
        await delay(600);
        const live = await run('Battlefield3D.stats()');
        assert.ok(live?.triangles>0,'Expected live WebGL battlefield');
        console.log('Initial match',live);
        await capture('match');
        await run('Battlefield3D.zoomAt(GAME_CONFIG.canvas.width*.65,GAME_CONFIG.canvas.height*.6,1.10)');
        await capture('town');
        await run('GAME_CONFIG.world.enemyCount=4;assetManager.preloadGameAssets()');
        const mixed = await run('('+sample.toString()+')()');
        console.log('Five armies',mixed);
        for (const style of ['kingdom','desert','host','gothic','clan']) {
            assert.equal(mixed.batches['cards:'+style],12);
        }
        await capture('roster');
        const pick = await run(`(() => {
            const u=gameState.units[0], p=Battlefield3D.project(u.x,u.y,0);
            return Battlefield3D.entityAt(p.x,p.y-29*gameState.zoomLevel)?.id === u.id;
        })()`);
        assert.ok(pick,'Clicking a villager should select it');
        const fall = await run(`(() => {
            const t=gameState.worldObjects[0]; t.amount=0;
            testDraw(200);testDraw(900);
            const angle=KingdomArt.treePose(t,900).angle;
            return [angle,testDraw(1750).batches['cards:grove']||0];
        })()`);
        assert.ok(Math.abs(fall[0])>.7 && fall[1]===0,'Felled tree should land then disappear');
        const baseline = await run('Battlefield3D.rotate(.58,.42);testDraw(1900)');
        const crowd = await run(`(() => {
            const soldiers = gameState.units;
            gameState.units = Array.from({length:600},(_,i)=>({...soldiers[i%60],id:i+2000,
                x:7200+i%30*21-315, y:7330+Math.floor(i/30)*21-210}));
            testDraw(2000);
            gameState.units.forEach(u=>{u.y+=5;u.state='moving'});
            return testDraw(2100);
        })()`);
        console.log('600 units',crowd);
        assert.equal(crowd.calls,baseline.calls,'No additional batches for additional soldiers or poses');
        assert.equal(crowd.triangles-baseline.triangles,(600-60)*4,'Each additional sprite and shadow costs four triangles');
        await capture('crowd');
        if (process.env.FIELD_PROOF) {
            for(const fleet of [false,true]) {
                const data = await run('('+review.toString()+')('+fleet+')');
                fs.writeFileSync(process.env.FIELD_PROOF+(fleet?'-fleet.webp':'-army.webp'),Buffer.from(data,'base64'));
            }
        }
    } finally {server.kill();}
}).catch(e=>{ console.error(e); process.exitCode=1; });
