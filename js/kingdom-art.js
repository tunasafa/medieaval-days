// Shared atlas layout and animation state for WebGL, the HUD and Canvas2D.
const KingdomArt = (() => {
    const styles = { desert: 'desert', enemy: 'host', gothic_vampiric: 'gothic', jagged_warlike: 'clan' };
    const types = ['villager','militia','warrior','axeman','archer','crossbowman',
        'catapult','ballista','fishingBoat','transportSmall','transportLarge','warship'];
    // Keep a little space between deployed formations. These are visual
    // diameters only, independent of collision, weapon range and navigation.
    const sizes = [87,88,94,94,88,88,134,129,105,129,162,192];
    const buildings = ['town-center','house','barracks','archeryRange','craftery','blacksmith','university','defenseTower','navy','stable'];
    const scenery = {
        wood1:[1,1,351,323], wood2:[370,1,230,323], wood3:[607,1,331,323], wood4:[949,1,303,323],
        food1:[4,359,305,245], food2:[939,355,313,259], food3:[616,334,316,278], food4:[316,340,297,267],
        stone1:[1,624,313,288], stone2:[324,634,290,274], gold1:[627,636,313,277], gold2:[942,623,310,291],
        bush1:[2,957,314,250], bush2:[324,939,290,267], bush3:[624,941,300,267], bush4:[946,956,305,250]
    };
    Object.assign(scenery, { tree1:scenery.wood1, tree2:scenery.wood2, tree3:scenery.wood3, food5:scenery.bush1 });
    // The painted sheets only serve browsers without 3D. Newer units
    // borrow the closest painting there.
    const standIns = { cavalry:'axeman', elite:'warrior', vehicle:'ballista' };
    const sheetType = type => standIns[type] || type;
    // Printed by scripts/bake-field-wild.js: width in world units, and how far below its middle a picture stands.
    const wild = {
        deer:[88, 0.232], boar:[77, 0.185], bison:[85, 0.232], bighorn:[71, 0.232], reindeer:[85, 0.232], snowBear:[100, 0.208],
        tortoise:[69, 0.15], peafowl:[70, 0.18], gazelle:[71, 0.232], ostrich:[119, 0.232], moose:[112, 0.232], aurochs:[88, 0.232],
        ibex:[75, 0.232], goat:[65, 0.232], buffalo:[88, 0.232], brownBear:[96, 0.208], muskox:[73, 0.227], wildHorse:[95, 0.232],
        pheasant:[41, 0.232], chamois:[61, 0.232], mouflon:[68, 0.232], wapiti:[109, 0.232], junglefowl:[41, 0.232], capercaillie:[45, 0.229],
        cactus:[80.2, 0.3], pear:[39.4, 0.3], barrel:[42.5, 0.153], juniper:[132.3, 0.3], juniper2:[133.3, 0.3], joshua:[144.2, 0.3],
        mesquite:[156.5, 0.3], cottonwood:[182.5, 0.3]
    };
    // Game animals come first in the sheet, one row each; the dry plants share the last row.
    const GAME_ROWS = 24, game = Object.keys(wild).slice(0,GAME_ROWS), dryPlants = Object.keys(wild).slice(GAME_ROWS);
    const canyonTrees = { wood1:'juniper',wood2:'joshua',wood3:'cottonwood',wood4:'juniper2',tree1:'juniper2',tree2:'joshua',tree3:'mesquite' };
    const portraits = new Map();
    const actors = new WeakMap();
    const trees = new WeakMap();
    const headingStep = Math.PI/4;

    function styleFor(owner) {
        return styles[getFactionConfig(owner)?.assetFolder] || 'kingdom';
    }

    function image(name) {
        if (!assetManager.isLoaded('art',name)) {
            if (!expects3D()) assetManager.loadAsset('art',name);
            return null;
        }
        const loaded = assetManager.getAsset('art',name);
        return loaded.naturalWidth > 0 ? loaded : null;
    }

    // Also called by the offline costume bake. Keep sheets within 2048 pixels.
    function frameRect(id,frame,direction) {
        const mobile = id >= 6;
        const size = mobile ? 75 : 64;
        const cols = mobile ? 27 : 32;
        // The extra twelve worker poses occupy the last three infantry rows.
        const first = mobile ? (id-6)*5 : id === 0 && frame >= 12 ? 60 : id*12;
        const index = (first+frame)*8+direction;
        return [index%cols*size, (mobile?1344:0)+Math.floor(index/cols)*size, size, size];
    }

    const cells = types.map((type,id)=>Array.from({ length:id===0?24:id>=6?5:12 },(_,frame)=>
        Array.from({length:8},(_,direction)=>frameRect(id,frame,direction))));
    function cell(type,frame,direction) {
        return cells[types.indexOf(sheetType(type))][frame][direction];
    }

    function pose(unit, now, yaw = 0) {
        const x = unit.__renderX ?? unit.x, z = unit.__renderY ?? unit.y;
        let actor = actors.get(unit);
        if (!actor) {
            actor = { x, z, angle:0, moved:-Infinity, beat:-1, state:'', health:unit.health };
            actors.set(unit, actor);
        }
        const dx = x-actor.x, dz = z-actor.z;
        if (dx*dx+dz*dz > .025) {
            actor.angle = Math.atan2(dx,dz);
            actor.moved = now;
            actor.x = x;
            actor.z = z;
        }
        const state = unit.state;
        const moving = now-actor.moved < 95;
        const building = state === 'building', gathering = state === 'gathering';
        const working = building || gathering || state === 'attacking' || state === 'fishing';
        const target = state === 'attacking' ? unit.target || unit.targetPoint :
            gathering ? unit.targetResource : building && unit.buildTargetId && findBuildingById(unit.buildTargetId);
        if (!moving && target) actor.angle = Math.atan2(target.x+(target.width||0)/2-x,target.y+(target.height||0)/2-z);
        const cargo = unit.cargo?.length || 0;
        if (actor.cargo !== undefined && actor.cargo !== cargo) actor.transfer = now;
        actor.cargo = cargo;
        if (actor.state==='returning' && state!=='returning' && typeof ParticleSystem !== 'undefined') {
            ParticleSystem.emitGatherSparkle(x,z,actor.load);
        }
        actor.load = unit.gatherType;
        if (actor.state !== state) {
            actor.start = now;
            actor.state = state;
        }
        const id = types.indexOf(sheetType(unit.type));
        const time = now + (Number(unit.id) % 491 || 0);
        const reload = GAME_CONFIG.units[unit.type]?.reloadMs || 1000;
        const attack = unit.lastAttack == null ? now-actor.start : gameState.gameTime-unit.lastAttack;
        const attacking = state === 'attacking' && !moving;
        const tempo = attacking ? Math.max(0,attack) % reload / reload * 4 : (now-actor.start)/160;
        const beat = Math.floor(tempo) % 4;
        let frame;
        if (id >= 6) {
            frame = (working || moving || id>=8) ? Math.floor(time/(moving || working ? 145 : 390))%4 : 0;
            if (attacking) frame = beat === 0 ? 4 : 0;
            if ((state==='fishing' && beat===2) || now-actor.transfer<480) frame = 4;
        } else if (moving) {
            frame = state==='returning' && id===0 ? 20+Math.floor(time/128)%4 : 2+Math.floor(time/88)%6;
        } else if (working) {
            const food = (unit.gatherType || target?.resourceType) === 'food';
            frame = (id===0 && building ? 12 : id===0 && gathering && food ? 16 : 8) + (attacking ? (beat+2)%4 : beat);
        } else frame = Math.floor(time/790)%2;
        if (actor.health > unit.health) actor.hit = now;
        actor.health = unit.health;
        actor.impact = !moving && (gathering || building) && beat===2 && actor.beat!==2;
        actor.beat = beat;
        actor.moving = moving;
        actor.frame = frame;
        actor.direction = (Math.round((yaw-actor.angle)/headingStep)%8+8)%8;
        actor.rect = cells[id][frame][actor.direction];
        actor.size = sizes[id];
        actor.anchor = id>=6 ? 51/80 : 55/64;
        actor.recoil = Math.max(0,1-(now-(actor.hit ?? -Infinity))/190);
        if (actor.impact && target && typeof ParticleSystem !== 'undefined') {
            const px = x+Math.sin(actor.angle)*26, pz = z+Math.cos(actor.angle)*26;
            if (building) ParticleSystem.emitDust(px,pz);
            else {
                ParticleSystem.emitGatherSparkle(px,pz,target.resourceType);
                const tree = trees.get(target);
                if (tree) {
                    tree.cut = now;
                    tree.heading = actor.angle;
                }
            }
        }
        return actor;
    }

    // Work on local observations only. Both simulation ticks and LAN snapshots
    // change the same resource object. Never serialize visual state or revive a node.
    // The 3D field reports each axe blow: the tree shivers and later falls that way.
    function strikeTree(obj, now, heading) {
        const tree = trees.get(obj);
        if (tree) Object.assign(tree, { cut:now, heading });
    }

    function treePose(obj,now) {
        if (obj.resourceType !== 'wood' && obj.spriteName !== 'food3') return null;
        let state = trees.get(obj);
        if (obj.amount > 0) {
            if (!state || state.fall != null) {
                state = { cut:-Infinity, angle:0, sign:(obj.id%2 ? -1 : 1) };
                trees.set(obj,state);
            }
            state.seen = now;
            const elapsed = now-state.cut;
            state.angle = elapsed < 300 ? Math.sin(elapsed*.031)*.048*(1-elapsed/300) : 0;
        } else {
            if (!state || obj.amount !== 0 || now-state.seen>2000) return null;
            if (state.fall == null) {
                state.fall = now;
                // The creak and the thud: the recording lands 1.3 s in, the tree in 0.9 s.
                if (typeof SFX !== 'undefined') SFX.treeFall(obj.x+obj.width/2,obj.y+obj.height/2);
            }
            const t = (now-state.fall)/900;
            if (t >= 1.4) return null;
            state.angle = state.sign * (Math.PI*.49*Math.min(1,t*t) - (t>1 ? .07*Math.sin((t-1)*25) : 0));
            if (t>=1 && !state.landed) {
                state.landed = true;
                if(typeof ParticleSystem !== 'undefined') {
                    const heading = state.heading ?? state.sign*Math.PI/2;
                    ParticleSystem.emitDust(obj.x+obj.width/2+obj.height*.55*Math.sin(heading),
                        obj.y+obj.height/2+obj.height*.55*Math.cos(heading));
                }
            }
        }
        return state;
    }

    function portrait(type, owner = 'player') {
        const style = styleFor(owner), atlas = image('field/'+style);
        if (!atlas || !types.includes(sheetType(type))) return '';
        const key = style+'/'+type;
        if (!portraits.has(key)) {
            const cv = document.createElement('canvas');
            cv.width = cv.height = 80;
            cv.getContext('2d').drawImage(atlas,...cell(type,0,7),0,0,80,80);
            // A page opened from a file may not read its own pictures back.
            try { portraits.set(key,cv.toDataURL()); } catch { portraits.set(key,''); }
        }
        return portraits.get(key);
    }

    function drawObject(ctx,name,x,y,width,height,opacity=1) {
        const rect = scenery[name], atlas = image('field/grove');
        if (!rect || !atlas) return false;
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.globalAlpha *= opacity;
        ctx.drawImage(atlas,...rect,x,y,width,height);
        ctx.restore();
        return true;
    }

    function drawWild(ctx,column,row,[span,foot],x,y,{ scale=1,mirror=false }={}) {
        const sheet = image('field/wild'), size = span*scale;
        if (!sheet) return false;
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.translate(x,y);
        if (mirror) ctx.scale(-1,1);
        ctx.drawImage(sheet,column*128,row*128,128,128,-size/2,-size*(0.5+foot),size,size);
        ctx.restore();
        return true;
    }

    function drawAnimal(ctx,animal,x,y,now) {
        // Guests get no heading, so it is read from the last step.
        let actor = actors.get(animal);
        if (!actor) actors.set(animal,actor = { x:animal.x,mirror:animal.id%2===1 });
        if (Math.abs(animal.x-actor.x)>1.5) { actor.mirror = animal.x<actor.x; actor.x = animal.x; }
        const beat = Math.floor(now/(animal.state==='run'?130:260)+animal.id)%2;
        const column = animal.state==='graze'?1:animal.state==='walk'?2+beat:animal.state==='run'||animal.state==='attacking'?(beat?4:2):0;
        return drawWild(ctx,column,game.indexOf(animal.type),wild[animal.type],x,y,{ mirror:actor.mirror });
    }

    // Whole, opened, or picked clean
    const drawCarcass = (ctx,carcass,x,y) => drawWild(ctx,carcass.amount<=0?7:carcass.amount<carcass.fullAmount*0.75?6:5,
        game.indexOf(carcass.species),wild[carcass.species],x,y,{ mirror:carcass.animalId%2===1 });

    function drawPlant(ctx,name,x,y,scale=1) {
        if (!wild[name]) return drawFixture(ctx,name,x,y,scale);
        return drawWild(ctx,dryPlants.indexOf(name),game.length,wild[name],x,y,{ scale });
    }

    // Ruins, hedges, walls and spires have no painted sprite: a plain shape from above.
    const FIXTURE_LOOK = { column:['#d4c8aa',9], stump:['#c8bb9c',9], wallruin:['#bcae8e',14], drums:['#cdc0a0',18], seats:['#cbbd9d',14], arch:['#c6b898',16], hedge:['#4e6a34',16], drywall:['#948e80',13], haystack:['#c4a456',16], windmill:['#e4ddcc',30], spire:['#3a3634',18] };
    function drawFixture(ctx,name,x,y,scale) {
        const look = FIXTURE_LOOK[name];
        if (!look) return false;
        ctx.save();
        ctx.fillStyle = look[0]; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x,y,look[1]*scale,0,Math.PI*2); ctx.fill(); ctx.stroke();
        ctx.restore();
        return true;
    }

    // Trees that belong to a dry climate, in the same footprint as the painted ones
    function drawTree(ctx,name,climate,x,y,width,height) {
        const plant = climate==='canyon' && canyonTrees[name];
        return plant ? drawPlant(ctx,plant,x+width/2,y+height,height/100) : drawObject(ctx,name,x,y,width,height);
    }

    function drawBuilding(ctx,type,owner,width,height,opacity=1) {
        if (type==='lift') return drawStation(ctx,owner,width,height,opacity);
        const i = buildings.indexOf(type==='townCenter'?'town-center':type);
        const atlas = image('field/'+styleFor(owner)+'-buildings');
        if (!atlas) return false;
        if (type==='cityWall') {
            ctx.drawImage(atlas,24,1188,144,144,0,0,width,height);
            return true;
        }
        if (i<0) return false;
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.globalAlpha *= opacity;
        const size=Math.max(width,height);
        // The tenth building sits below the row of walls.
        ctx.drawImage(atlas,i%3*384,i===9?1344:Math.floor(i/3)*384,384,384,(width-size)/2,height-size,size,size);
        ctx.restore();
        return true;
    }

    // The flat view draws lift stations itself: stone foot, timber frame, rope wheel and a roof in the owner's colour.
    function drawStation(ctx,owner,width,height,opacity) {
        const box=(colour,x,y,w,h)=>{ ctx.fillStyle=colour; ctx.fillRect(x,y,w,h); };
        ctx.save();
        ctx.globalAlpha *= opacity;
        ctx.scale(width/100,height/100);
        ctx.fillStyle='rgba(23,19,14,.32)';
        ctx.beginPath(); ctx.ellipse(54,90,44,9,0,0,Math.PI*2); ctx.fill();
        box('#6f6a60',12,74,76,16); box('#8d877a',12,74,76,5);
        for (const x of [18,44,76]) { box('#4f3420',x,30,7,46); box('#7a5433',x,30,3,46); }
        box('#5f4128',14,50,72,5);
        ctx.strokeStyle='#33261a'; ctx.lineWidth=4;
        ctx.beginPath(); ctx.arc(62,56,13,0,Math.PI*2);
        for (let a=0;a<4;a++) { const c=Math.cos(a*Math.PI/4)*13, s=Math.sin(a*Math.PI/4)*13; ctx.moveTo(62-c,56-s); ctx.lineTo(62+c,56+s); }
        ctx.stroke();
        ctx.fillStyle=getFactionConfig(owner)?.color || '#4f7fc4';
        ctx.beginPath(); ctx.moveTo(6,34); ctx.lineTo(50,8); ctx.lineTo(94,34); ctx.closePath(); ctx.fill();
        ctx.fillStyle='rgba(20,14,8,.35)';
        ctx.beginPath(); ctx.moveTo(50,8); ctx.lineTo(94,34); ctx.lineTo(50,34); ctx.closePath(); ctx.fill();
        ctx.restore();
        return true;
    }

    // The rope or track between two stations, seen from above.
    function drawLine(ctx,building) {
        const { low,high }=building.lift, dx=high[0]-low[0], dy=high[1]-low[1], length=Math.hypot(dx,dy)||1;
        ctx.save();
        ctx.translate(-building.x,-building.y);
        ctx.strokeStyle=building.underConstruction?'rgba(51,38,26,.35)':'#33261a';
        ctx.lineWidth=2.5;
        ctx.beginPath();
        for (const side of [-7,7]) { const ox=-dy/length*side, oy=dx/length*side; ctx.moveTo(low[0]+ox,low[1]+oy); ctx.lineTo(high[0]+ox,high[1]+oy); }
        ctx.stroke();
        ctx.restore();
    }

    function drawWall(ctx,building) {
        const sheet=image('field/'+styleFor(building.player)+'-buildings');
        if (!sheet) return false;
        const f=building.wallFootprint;
        const opening=getWallOpening(building);
        const column=(f.length>WALL_SPACING+1?3:0)+(opening?building.type==='smallGate'?1:2:0);
        ctx.save();
        ctx.translate(f.cx-building.x,f.cy-building.y);
        ctx.rotate(Math.atan2(f.uy,f.ux)+(f.ux<0 || (f.ux===0 && f.uy<0)?Math.PI:0));
        if(building.gateLocked && opening) {
            ctx.fillStyle='#452b20';
            ctx.fillRect(-opening/2,-55,opening,61);
        }
        ctx.drawImage(sheet,column*192,1152,192,192,-120,-180,240,240);
        ctx.restore();
        return true;
    }

    function drawUnit(ctx,unit,now) {
        const atlas = image('field/'+styleFor(unit.player));
        if (!atlas || !types.includes(sheetType(unit.type))) return false;
        const { rect,size,anchor,recoil } = pose(unit,now);
        unit.__spriteDrawWidth = unit.__spriteDrawHeight = size;
        ctx.shadowBlur = 0;
        ctx.imageSmoothingEnabled = true;
        ctx.fillStyle = 'rgba(23,19,14,.32)';
        ctx.beginPath();
        ctx.ellipse(3,0,size*.22,size*.11,0,0,Math.PI*2);
        ctx.fill();
        ctx.drawImage(atlas,...rect,-size/2,-size*anchor-recoil*4,size,size);
        return true;
    }
    return { image,portrait,drawObject,drawAnimal,drawCarcass,drawPlant,drawTree,drawBuilding,drawWall,drawLine,drawUnit,styleFor,pose,cell,scenery,treePose,strikeTree,frameRect,types };
})();

if (typeof module !== 'undefined') module.exports = KingdomArt;
