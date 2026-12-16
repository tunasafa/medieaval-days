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
    const zoom = fleet ? 1.27 : 1.48;
    const offset = .38;
    if (!fleet) Battlefield3D.rotate(offset-.58,-.42);
    GAME_CONFIG.canvas.width = 1780;
    GAME_CONFIG.canvas.height = fleet?620:966;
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
        for(let i=0;i<24;i++) plant('tree'+(i%3+1),i*55-630,-314+Math.sin(i*3)*38,136+i%5*21);
        for(let i=-2;i<=3;i++) {
            plant('bush'+(Math.abs(i)%4+1),i*233-116,-110,95);
            plant('tree'+(Math.abs(i)%3+1),i*233-116,-154,135);
        }
        for(let i=0;i<6;i++) plant('bush'+(i%4+1),-586+i*234,453,117);
    }
    owners.forEach((owner,i)=>{
        const dx=(i-2)*(fleet?276:233);
        if(!fleet) {
            const b=entity('barracks',owner,dx,-81);
            Object.assign(b,{width:250,height:178,x:b.x-125,y:b.y-89});
            gameState.buildings.push(b);
        }
        const types=fleet ? ['transportLarge','warship','fishingBoat','transportSmall'] :
            ['villager','archer','crossbowman','militia','warrior','axeman','catapult','ballista'];
        types.forEach((type,j)=>{
            const px=dx+(fleet ? j%2*136-68 : j>=6 ? j%2*112-56 : (j%3-1)*60);
            const pz=fleet ? Math.floor(j/2)*239-130+j%2*99 : j<6 ? 108+Math.floor(j/3)*115 : 376;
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

// Exercise the real grid lengths, gate lifts, overview meshes and the
// relationship between a deployed figure and a finished wall.
function district(proof) {
    const x=11850, z=8200;
    Battlefield3D.rotate(.26-.58,-.42);
    gameState.buildings=[];
    gameState.worldObjects=[];
    gameState.units=[];
    let id=1;
    const entity=(type,dx,dz)=>({id:id++,type,player:'player',health:100,maxHealth:100,x:x+dx,y:z+dz});
    for (const [type,a,b] of [['town-center',0,-126],['university',430,-268],['barracks',438,-4],
        ['archeryRange',-460,-39],['house',-378,-247],['house',-556,-247],
        ['craftery',250,197],['blacksmith',-222,186],['defenseTower',483,196],['defenseTower',-511,172]]) {
        const {width,height}=getBuildingConfig(type);
        gameState.buildings.push({...entity(type,a-width/2,b-height/2),width,height});
    }
    const wall=(dx,dz,ux,uy,type='cityWall')=>{
        const n=Math.hypot(ux,uy);
        const w=wallBox(x+dx,z+dz,WALL_SPACING*n,WALL_DEPTH,ux/n,uy/n);
        gameState.buildings.push({...entity(type,dx,dz),...w,wallFootprint:w,gateLocked:false});
    };
    for (let i=-3;i<=3;i++) wall(i*160,375,1,0,i===0?'largeGate':i===-2?'smallGate':'cityWall');
    for(const dir of [-1,1]) {
        wall(dir*640,295,dir,-1);
        for(let j=0;j<4;j++) wall(dir*720,135-160*j,0,1);
    }
    for(let i=0;i<70;i++){
        const h=110+i%7*14;
        gameState.worldObjects.push({...entity('decoration',i*24-860,-505+60*Math.sin(i*2.7)),
            spriteName:'tree'+(i%3+1),width:h,height:h});
    }
    for(let i=0;i<18;i++) {
        const dx=(i%2===0 ? -1:1)*(538+i*9);
        gameState.worldObjects.push({...entity('decoration',dx-38,420+91*Math.sin(i*1.3)),
            spriteName:'bush'+(i%4+1),width:81,height:81});
    }
    for(const dx of [-444,-226,188,406]) {
        for(let i=-1;i<=1;i++) gameState.units.push(entity(i===0?'warrior':'archer',dx+49*i,486));
    }
    const view=zoom=>{
        GAME_CONFIG.canvas.width=Math.round(1730*zoom);
        GAME_CONFIG.canvas.height=Math.round(1100*zoom);
        gameState.zoomLevel=zoom;
        gameState.camera.x=x-865;
        gameState.camera.y=z-610;
    };
    buildUnitSpatialIndex();
    const snapshot=()=>document.querySelector('.battlefield-3d').toDataURL('image/webp',.96).split(',')[1];
    view(.5);
    const far=testDraw(2200);
    const overview=proof && snapshot();
    view(1.12);
    const near=testDraw(2300);
    const closed=proof && snapshot();
    const unit=entity('villager',0,410);
    gameState.units.push(unit);
    buildUnitSpatialIndex();
    testDraw(2520);
    const open=testDraw(2780);
    const lifted=proof && snapshot();
    unit.x-=320;
    buildUnitSpatialIndex();
    const other=testDraw(3250);
    let rear;
    if(proof) {
        Battlefield3D.rotate(Math.PI);
        testDraw(3300);
        rear=snapshot();
        Battlefield3D.rotate(-Math.PI);
    }
    Battlefield3D.rotate(.58-.26,.42);
    return {far,near,open:open.batches,other:other.batches,closed,lifted,overview,rear};
}

function checkCanvasArt() {
    const cv=document.createElement('canvas');
    cv.width=cv.height=384;
    const ctx=cv.getContext('2d',{willReadFrequently:true});
    const verify=(label,paint)=>{
        ctx.clearRect(0,0,384,384);
        if(!paint()) throw Error('Missing Canvas art for '+label);
        const rgba=ctx.getImageData(0,0,384,384).data;
        if(!rgba.some((v,i)=>i%4===3 && v>180)) throw Error('Empty Canvas art for '+label);
    };
    for (const player of ['player',...GAME_CONFIG.enemyFactions.map(f=>f.id)]) {
        for(const type of [...Object.keys(BUILDING_GROUND_PLANS),'cityWall']) {
            verify(player+' '+type,()=>KingdomArt.drawBuilding(ctx,type,player,384,384));
        }
        for (const type of ['cityWall','smallGate','largeGate']) for (const dy of [0,1]) {
            const n=Math.hypot(1,dy);
            const wallFootprint=wallBox(192,192,WALL_SPACING*n,WALL_DEPTH,1/n,dy/n);
            verify(player+' '+type,()=>KingdomArt.drawWall(ctx,{x:0,y:0,player,type,wallFootprint}));
        }
    }
    return true;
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
        assert.ok(await run('('+checkCanvasArt.toString()+')()'));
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
        const town=await run('('+district.toString()+')('+!!process.env.FIELD_PROOF+')');
        assert.ok(town.far.triangles<town.near.triangles,'Overview must use lower geometry budgets');
        assert.equal(town.near.batches['door:kingdom:120'],1);
        assert.equal(town.near.batches['door:kingdom:84'],1);
        assert.equal(town.open['door:kingdom:120'],undefined);
        assert.equal(town.open['door:kingdom:84'],1);
        assert.equal(town.other['door:kingdom:120'],1);
        assert.equal(town.other['door:kingdom:84'],undefined);
        console.log('Fortified town triangles',town.far.triangles,'overview,',town.near.triangles,'close');
        if (process.env.FIELD_PROOF) {
            for(const view of ['closed','lifted','overview','rear']) {
                fs.writeFileSync(process.env.FIELD_PROOF+'-'+view+'.webp',Buffer.from(town[view],'base64'));
            }
            for(const fleet of [false,true]) {
                const data = await run('('+review.toString()+')('+fleet+')');
                fs.writeFileSync(process.env.FIELD_PROOF+(fleet?'-fleet.webp':'-army.webp'),Buffer.from(data,'base64'));
            }
        }
    } finally {server.kill();}
}).catch(e=>{ console.error(e); process.exitCode=1; });
