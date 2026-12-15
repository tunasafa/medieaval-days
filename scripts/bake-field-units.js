// Offline costume and animation source. Run with Node and CHROME_BIN.
// Joints are posed in world space, then projected and painted back to front at 3x.
// Only the compressed sheets go into the game.
const fs = require('node:fs');
const fieldBrowser = require('./field-browser');

function illustrate(style,frameRect) {
    const sheet = document.createElement('canvas');
    sheet.width = 2048;
    sheet.height = 2020;
    const out = sheet.getContext('2d');
    const tile = document.createElement('canvas');
    const g = tile.getContext('2d');
    const [cloth, bright, trim, steel, shadow, skin, hair, symbol] = {
        kingdom: ['#126579','#45b5bf','#ffce64','#b3d5df','#24374b','#edac79','#7b4323','♛'],
        desert: ['#dd7419','#ffcd51','#67f2dd','#ffdda3','#664330','#bc7046','#332128','☀'],
        host: ['#9b1723','#ff5231','#f5b04e','#8b9aac','#242635','#dc9062','#48281f','◆'],
        gothic: ['#502876','#b666df','#ffe2d2','#bdbce6','#221c38','#efd2c4','#d8c8ed','☾'],
        clan: ['#254e37','#81bc49','#ffd774','#93b3ae','#332822','#d38453','#a04621','ᛉ']
    }[style];
    const sun = style === 'desert', crown = style === 'kingdom', clan = style === 'clan';
    const iron = style === 'host', night = style === 'gothic';
    const ink = '#231923', oak = '#995127', cream = '#fff1c4', white = '#faffff';
    const pi = Math.PI;
    let c, s, tilt, mid, origin;
    const layers = [];
    function point([x,y,z]) {
        const depth = z*c + x*s;
        return [mid + x*c - z*s, origin - y*Math.cos(tilt) + depth*Math.sin(tilt), depth + y*Math.tan(tilt)];
    }
    function tint(hex, n) {
        const v = parseInt(hex.slice(1),16);
        return 'rgb(' + [16,8,0].map(i=>Math.round((v>>i&255)*n)).join(',') + ')';
    }
    function gradient(color, x, y, w, h = 0) {
        const paint = g.createLinearGradient(x,y,x+w,y+h);
        for (const [stop,amount] of [[0,.73],[.24,1.32],[.55,.97],[1,.44]]) paint.addColorStop(stop,tint(color,amount));
        return paint;
    }
    function fill(color, stroke = ink, width = .85) {
        if (color) { g.fillStyle = color; g.fill(); }
        if (stroke && width) { g.lineWidth = width; g.strokeStyle = stroke; g.stroke(); }
    }
    function path(points, color, stroke, width) {
        g.beginPath();
        for (const p of points) g.lineTo(p[0],p[1]);
        if (color) g.closePath();
        fill(color,stroke,width);
    }
    function oval(x,y,w,h,color,stroke = ink,width,angle = 0) {
        g.beginPath();
        g.ellipse(x,y,w,h,angle,0,2*pi);
        fill(typeof color === 'string' ? gradient(color,x-w,y-h,w*2,h*.45) : color,stroke,width);
    }
    function line(a,b,width,color,outline = .55) {
        if (outline) path([a,b],null,ink,width + outline*2);
        path([a,b],null,color,width);
    }
    function paintAt(at, draw, offset = 0) {
        const [x,y,depth] = point(at);
        layers.push([depth+offset,()=>{ g.save(); g.translate(x,y); draw(); g.restore(); }]);
    }
    function limb(a,b,r,t,color,offset=0) {
        const A=point(a), B=point(b);
        layers.push([(A[2]+B[2])/2+offset,()=>{
            g.save();
            g.translate(A[0],A[1]);
            g.rotate(Math.atan2(B[1]-A[1],B[0]-A[0]));
            const d=Math.hypot(B[0]-A[0],B[1]-A[1]);
            g.beginPath();
            g.moveTo(0,-r);
            g.quadraticCurveTo(d*.5,-r*1.1,d,-t);
            g.arc(d,0,t,-pi/2,pi/2);
            g.lineTo(0,r);
            g.arc(0,0,r,pi/2,pi*1.5);
            fill(gradient(color,0,-r,0,r*2));
            g.restore();
        }]);
    }
    function crest(x,y,size) {
        g.font='bold '+size+'px serif';
        g.textAlign='center'; g.textBaseline='middle';
        g.strokeStyle=shadow; g.lineWidth=1.1; g.strokeText(symbol,x,y);
        g.fillStyle=trim; g.fillText(symbol,x,y);
    }
    function face(worker,heavy,ranger) {
        const helm = heavy || iron && !worker;
        const hood = night || ranger && !sun;
        const metal = helm ? steel : hair;
        oval(0,0,5.15,5.95,skin);
        if (c>-.3) {
            const a=-s*4;
            if (clan || iron || sun) {
                path([[a-3.8,1],[a-1,3],[a+3.8,1],[a+3,6],[a,clan?10:7],[a-2.5,6]],gradient(hair,a-3,0,6));
                if (clan) line([a-1,6],[a+1,6],1.2,trim,0);
            } else line([a-1.6,3.8],[a+.9,3.8],.85,'#8a483b',0);
            for (const d of [-1,1]) {
                const x = a+d*2.15*Math.max(.45,c);
                if (Math.abs(x)<4.8) {
                    line([x-d,.6],[x+d,0],1.2,ink,0);
                    line([x-.8,1.65],[x+.75,1.65],.7,'#ffd3a0',0);
                }
            }
            line([a,1],[a-s,2.4],1.2,helm?steel:skin,.35);
        }
        if(c<.3) oval(s*2,-.5,4.6,6.1,hood?cloth:metal);
        const base=gradient(hood?cloth:metal,-6,-6,12,4);
        g.beginPath();
        g.moveTo(-5.6,1);
        g.quadraticCurveTo(-7,-8,0,hood?-9:-7.4);
        g.quadraticCurveTo(6.7,-8,5.7,1);
        g.quadraticCurveTo(-s*5,c>0?-4:5,-5.6,1);
        fill(base);
        if(sun) {
            oval(0,-4,7.2,4.9,worker?cloth:cream);
            for (let k=0;k<2;k++) oval(0,-3+k*1.8,7.7,2.2,k?bright:cream,oak,.5,(k?1:-1)*.19);
            oval(-s*5,-1,1.75,2.2,trim,shadow,.5);
            oval(-s*5,-1,1,1.35,cloth,null);
            if(heavy) path([[-s*5,-2],[-s*5-1,-9],[-s*5+4,-11],[-s*5+2,-5]],bright,trim,.7);
        } else if (clan) {
            if(heavy) for(const d of [-1,1]) {
                path([[d*4,-4],[d*9,-6],[d*10,-10],[d*10,-4],[d*6,0]],cream);
            }
            else for(let j=-2;j<3;j++) oval(j*2.3,-4-Math.abs(j%2),2.3,3.2,hair,ink,.5);
            line([-5,-1],[5,-1],1.7,bright);
        } else if(hood) {
            path([[-6,4],[-6,-4],[s*4,-10],[6,-4],[6,4],[-s*3,-3]],base);
            path([[-5,3],[-s*3,-3],[5,3]],null,trim,.85);
            if(night) {
                path([[-2,-6],[s*4,-10],[2,-6],[0,-4]],trim,shadow,.65);
                oval(.7*s,-6,1.1,1.35,bright,null);
            } else {
                path([[3,-4],[7,-10],[10,-10],[8,-6]],cream,shadow,.5);
                line([3,-4],[9,-9],.85,trim,0);
            }
        } else if (worker && crown) {
            oval(0,-1,8.8,3.5,'#e3ac51');
            oval(0,-4,5.5,3.1,'#e9b957');
            line([-5,-2],[5,-2],1.4,cloth);
            for(let x=-3;x<=3;x+=2) line([x,-6],[x-1,-3.3],.65,'#a97136',0);
        } else {
            if(heavy || iron) {
                oval(0,-5,2.4,3.1,trim);
                path([[-2,-6],[s*4-2,-10],[s*10,-8],[s*8,-3],[1,-6]],gradient(bright,-4,-10,8,5));
            }
            line([-5,-1],[5,-1],1.6,trim);
            if (helm && c>0) {
                line([-s*4,-1],[-s*4,4],1.8,steel);
                for(const d of [-1,1]) line([d*4,-.5],[d*4,3],1.4,steel);
                path([[-4.8,-2],[-4,-4.6],[-1,-5.7]],null,white,.85);
                line([-s*4,-5.5],[-s*4,-1],.9,trim,.25);
            }
        }
    }

    function soldier(role,frame) {
        const worker=role===0, heavy=role===2 || role===3, archer=role===4, ranger=role>=4;
        const run=frame>=2 && frame<=7 || frame>=20;
        const work=frame>=8 && frame<20;
        const carry=frame>=20, build=frame>=12 && frame<16, pick=frame>=16 && frame<20;
        const phase=run ? (frame-2)*2*pi/(carry?4:6) : 0;
        const swing=work ? [0,-.52,1,.48][frame%4] : 0;
        const stride=Math.cos(phase)*(run?8.2:1.55);
        const lift=run ? Math.sin(phase)*5 : 0;
        const hip=22 + (run?Math.abs(Math.sin(phase))*1.6:frame===1?.7:0) - (pick?6:1.4)*Math.max(0,swing);
        const lean=run?2.3:work?(pick?10:ranger?2:6)*swing:0;
        const width=heavy?8.5:worker?6.6:7.3;
        const cape=night || role===2 || ranger || sun;
        const over=heavy?steel:worker?(sun?cream:clan?'#b88d5a':'#dabb8c'):cloth;
        if(cape) paintAt([0,hip+6,-6],()=>{
            const drift=s*(run?12:5);
            path([[-6,-10],[6,-10],[10+drift,13],[drift+3,10],[drift,night?21:15],[drift-8,14]],
                gradient(cloth,-8,0,16),shadow);
            for(const fold of [-1,1]) {
                path([[fold*4,-6],[fold*5+drift*.5,4],[drift+fold*7,12]],null,fold<0?bright:shadow,1.1);
            }
            path([[drift-7,11],[drift,night?18:13],[drift+3,8],[drift+9,11]],null,trim,1);
            crest(drift*.4,2,9);
        },-4);
        for(const d of [-1,1]) {
            const foot=[d*4,2.4+Math.max(0,d*lift),d*stride];
            const knee=[d*4,12+Math.max(0,d*lift),foot[2]*.55+2.6+Math.max(0,d*lift)];
            limb([d*3.3,hip,0],knee,3.4,2.6,shadow);
            limb(knee,foot,2.85,1.85,heavy?steel:'#784025');
            limb(foot,[foot[0],foot[1]-.55,foot[2]+3.6],2.2,1.9,'#533225',.6);
            paintAt(knee,()=>{
                if(heavy) {
                    path([[-3,-1],[0,-3],[3,-1],[2,1],[0,2.7],[-2,1]],gradient(steel,-3,-1,6),ink,.65);
                    line([-1,-1],[1,-1.5],.9,white,0);
                } else line([-2.5,1],[2.5,.4],1.45,worker?oak:cloth,.4);
            },1);
            const shoulder=[d*width,hip+13,lean];
            const pull=work && ranger, reach=carry || pull || build || pick;
            const extend=d===1 || reach;
            const handY=carry?hip+6:pull?hip+13:extend && work?hip+10-swing*(pick?14:7):hip+2;
            const handZ=carry?10:pull?(d===1?17:5+8*swing):extend && work?10+8*swing:6-d*stride*.74;
            const hand=[d*(reach?5.8:10),handY,handZ+lean];
            const elbow=[d*(width+2.8),hip+6+(handY-hip-4)*.52,(handZ-7)*.55+lean];
            limb(shoulder,elbow,3.9,3.2,cloth,1);
            limb(elbow,hand,3.05,2.1,heavy?steel:oak,2);
            const cuff=hand.map((v,i)=>v*.61+elbow[i]*.39);
            paintAt(cuff,()=>{
                const a=point(elbow), b=point(hand);
                g.rotate(Math.atan2(b[1]-a[1],b[0]-a[0]));
                line([0,-2.5],[0,2.5],1.3,heavy?trim:bright,.38);
            },3);
            paintAt(hand,()=>oval(0,0,2.6,2.7,worker?skin:'#73462d'),4);
            if(heavy || clan) paintAt(shoulder,()=>{
                if(clan) {
                    path([[-5,-2],[-2,-5],[4,-4],[6,0],[4,4],[2,2],[0,5],[-3,2],[-5,4]],gradient('#be9464',-4,-3,9),ink);
                    path([[-4,0],[0,2],[3,0]],null,cream,1);
                } else {
                    oval(0,0,iron?5.7:4.7,4.55,steel,ink);
                    path([[-4,1],[0,3],[4,1]],null,shadow,2.2);
                    path([[-4,1],[0,3],[4,1]],null,trim,1.15);
                    line([-3,-1.6],[-.3,-3],1,white,0);
                }
            },1);
            if (d<0 && (role===1 || role===2)) paintAt(hand,()=>{
                const r=heavy?9:7;
                g.rotate(s*.25);
                if(clan || sun) oval(0,0,r,r,cloth,trim,1.6);
                else path([[-r,-r*.95],[0,-r*1.15],[r,-r*.95],[r*.77,r*.4],[0,r*1.27],[-r*.77,r*.4]],
                    gradient(cloth,-r,0,r*2),trim,1.4);
                for(const sign of [-1,1]) for(const y of [-.6,.32]) {
                    oval(sign*r*.67,y*r,.72,.72,cream,ink,.45);
                }
                crest(0,-1,heavy?13:10);
            },c*6);
            if(d<0 || carry || pick) continue;
            const [px,py]=point(hand);
            paintAt(hand,()=>{
                if(archer) {
                    g.rotate(.22 + swing*.25);
                    g.beginPath();g.moveTo(-3,-16);g.bezierCurveTo(7,-9,7,9,-3,16);
                    fill(null,ink,3);fill(null,trim,1.5);
                    path([[-3,-16],[-4-(work?6:0),0],[-3,16]],null,cream,.8);
                } else if (role===5) {
                    const tip=point([0,hand[1]+1,hand[2]+11]);
                    const p=[tip[0]-px,tip[1]-py];
                    line([0,0],p,4,oak);
                    line([p[0]-11*c,p[1]-7*s],[p[0]+11*c,p[1]+7*s],2,trim);
                    line([-1,-1],p,1.3,white);
                } else {
                    g.rotate((work?.34+1.55*swing:.28)-(work?s*.36:s*.48));
                    line([0,5],[0,-17],1.9,oak);
                    if(worker || role===3) {
                        if(build) line([-4,-12],[4,-12],4,steel);
                        else path([[-3,-18],[3,-17],[8,-21],[8,-10],[3,-13],[-3,-13]],gradient(steel,0,-19,7),ink);
                    } else {
                        path([[-1.7,-4],[0,-25],[2,-4]],gradient(steel,-2,0,4));
                        line([-4,-4],[4,-4],1.6,trim);
                    }
                }
            },5);
        }
        paintAt([0,hip+6,lean*.45],()=>{
            const w=width, drop=sun?13:clan?6:9;
            g.rotate(-s*lean*.035);
            path([[-w,-9],[0,-12],[w,-9],[w*.77,0],[w+1,drop],[0,drop+2],[-w-1,drop],[-w*.77,0]],
                gradient(over,-w,-6,w*2,3));
            path([[-w,-10],[0,-6],[w,-10],[3,-1],[4,drop],[0,drop+2],[-4,drop],[-3,-1]],
                gradient(cloth,-5,-9,10,5),shadow,.6);
            line([-w,-10],[0,-6],1.5,trim);line([w,-10],[0,-6],1.5,trim);
            path([[-w+1,drop-2],[0,drop],[w-1,drop-2]],null,trim,1);
            if(worker || ranger) {
                line([-w*.85,-9],[w*.67,1],2,'#733e28',.5);
                oval(-w*.74,3,2.9,3.4,oak,ink,.7);
                line([-w*.74-2,2],[-w*.74+2,2],.9,trim,0);
            } else {
                for (const y of [-4,-1.9]) path([[-w*.75,y-1.1],[0,y+1],[w*.75,y-1.1]],null,heavy?steel:bright,1);
                oval(0,-5,1.7,1.7,trim,ink,.5);
                path([[-2,3],[-1,drop-1],[0,drop],[1,drop-1],[2,3]],null,bright,.9);
            }
            line([-w*.86,1],[w*.86,1],2.7,'#542d21');
            oval(-s*3,1,1.6,1.7,trim);
        });
        if(ranger || carry || worker) paintAt([0,hip+9,-6],()=>{
            if(ranger) {
                g.rotate(.4); line([0,6],[0,-9],6,oak);
                for(const x of [-2,1,3]) {
                    line([x,-8],[x,-15+x],1.1,trim);
                    line([x,-13+x],[x-.4,-16+x],1.9,cream,.4);
                }
            } else {
                oval(0,0,carry?9:6,carry?11:7,carry?'#e1ac68':oak);
                for(const x of [-3,3]) line([x,-6],[x,5],1.1,'#74462f',.25);
                line([-5,-2],[5,-2],2,trim);
                oval(0,-1,1.25,1.35,steel,shadow,.55);
            }
        },-c*5);
        paintAt([0,hip+20,lean+1],()=>face(worker,heavy,ranger),6);
    }

    function vehicle(role,frame) {
        const motion=[0,1,0,-1,.3][frame];
        const action=frame===4;
        const poly=(ps,color,stroke,width)=>path(ps.map(point),color,stroke,width);
        const stroke=(a,b,w,col)=>line(point(a),point(b),w,col);
        const sideView=Math.abs(s);
        if (role<2) {
            for(const side of [-1,1]) for(const z of [-14,14]) {
                const axle=[side*15,7,z];
                paintAt(axle,()=>{
                    const r=iron?9:clan?8:sun?5.8:7;
                    g.scale(.35+.65*sideView,1);
                    oval(0,0,r,r,oak,ink,1.8);
                    oval(0,0,r-1,r-1,shadow,trim,1);
                    g.rotate(frame*pi/8);
                    for(let i=0;i<4;i++) { g.rotate(pi/4); line([-r+1,0],[r-1,0],1.2,iron?steel:oak,0); }
                    if(iron) oval(0,0,r*.68,r*.68,shadow,steel,1.3);
                    for(let i=0;i<6;i++) {
                        g.rotate(pi/3);
                        oval(r-1,0,.73,.75,cream,ink,.35);
                    }
                    oval(0,0,2.4,2.4,steel);
                    oval(0,0,1.12,1.12,oak,shadow,.5);
                },side*s*8);
            }
            paintAt([0,8,0],()=>{
                g.resetTransform(); g.scale(3,3);
                const w=iron?18:sun?11:13;
                for(let z=-20;z<20;z+=5) poly([[-w,11,z],[w,11,z],[w,11,z+5],[-w,11,z+5]],
                    gradient(z%2?oak:'#c1843d',20,30,40));
                for(const z of [-18,18]) {
                    stroke([-w,12,z],[w,12,z],3,steel);
                    for(const dx of [-.8,-.4,.4,.8]) {
                        const [u,v]=point([w*dx,13,z]);
                        oval(u,v,.85,.85,trim,ink,.45);
                    }
                }
                for(const d of [-1,1]){
                    stroke([d*w,12,-21],[d*w,12,21],2.7,shadow);
                    stroke([d*w,13,-21],[d*w,13,21],1,trim);
                    if (iron) {
                        poly([[d*w,12,-20],[d*w,24,-19],[d*w,24,8],[d*w,12,20]],
                            gradient(steel,14,24,49),shadow,1.6);
                        stroke([d*w,22,-18],[d*w,22,8],3,cloth);
                    } else if (clan) {
                        for(const z of [-17,-7,3,13]) {
                            stroke([d*w,13,z],[d*16,23,z+3],3,oak);
                            stroke([d*16,23,z+3],[d*17,26,z+5],1.7,cream);
                        }
                    } else if (night) {
                        poly([[d*w,12,-17],[d*20,36,-16],[d*w,21,-4],[d*18,29,2],[d*w,12,17]],cloth,trim,1);
                    } else if (sun) {
                        const [px,py]=point([d*w,18,-5]);
                        oval(px,py,8,7.6,cloth,trim,1.4);
                        crest(px,py,11);
                    } else {
                        poly([[d*w,12,-17],[d*w,19,-13],[d*w,15,12],[d*w,12,17]],cloth,trim,1.1);
                    }
                }
                if(crown || sun) {
                    const p=point([w,33,-16]);
                    stroke([w,12,-16],[w,33,-16],1.4,oak);
                    path([p,[p[0]+11,p[1]+3],[p[0]+1,p[1]+7]],cloth,trim,.8);
                }
                if(role===0) {
                    for(const x of [-9,9]) for(const z of [-12,11]) stroke([x,12,z],[x,25,1],3.7,oak);
                    stroke([-12,24,1],[12,24,1],3,steel);
                    const arm=action ? [0,42,-5] : [0,31,-19];
                    stroke([0,16,14],arm,4,oak);
                    stroke([0,17,14],arm,1.6,trim);
                    const [x,y]=point(arm);
                    oval(x,y,7,5,steel);
                    oval(x,y+2,7,3,shadow,trim,1.3);
                } else {
                    stroke([0,14,-14],[0,20,19],6,oak);
                    for(const d of [-1,1]){
                        stroke([0,20,17],[d*22,19,8],3.5,steel);
                        stroke([d*22,19,8],[0,18,-8+(action?16:0)],1,cream);
                    }
                    stroke([0,22,-14+(action?9:0)],[0,22,24+(action?9:0)],2,trim);
                }
                const [x,y]=point([0,15,-18]);
                oval(x,y,5,5,cloth,trim);crest(x,y,7);
            });
            return;
        }
        const boat=role===2, war=role===5, big=role>=4;
        const w=clan?8:iron?16:11;
        const d=(big?30:24)+(clan?4:iron?-4:0);
        const shape=[[-w*.53,-d],[-w,-d*.52],[-w,d*.48],[-w*.66,d*.77],[0,d],[w*.66,d*.77],[w,d*.48],[w,-d*.52],[w*.53,-d]];
        const rail=shape.map(([x,z])=>[x,7+(Math.abs(z/d)**5)*(clan?12:5),z]);
        const bottom=rail.map(([x,,z])=>[x*.8,-1,z*.91]);
        poly(bottom,shadow);
        for(let i=0;i<rail.length;i++){
            const j=(i+1)%rail.length;
            poly([bottom[i],bottom[j],rail[j],rail[i]],gradient(iron?shadow:oak,18,30,44));
            const stripe=k=>rail[k].map((v,id)=>v*.56+bottom[k][id]*.44);
            stroke(stripe(i),stripe(j),1.25,cloth);
        }
        poly(rail,gradient('#bb7844',18,30,44),trim,1.6);
        for(const z of [-16,-8,0,8,16]) stroke([-w*.83,8,z],[w*.83,8,z],2.2,oak);
        for(const u of [-1,1]) {
            if(u*s>0) for(const z of [-12,-4,4,12]){
                const [x,y]=point([u*w,7,z]);
                oval(x,y,3,3.8,z%3?bright:cloth,trim,.7);
                oval(x,y,1.2,1.45,steel,ink,.55);
            }
            if (!big || war) for (const z of (boat?[0]:[-10,1,12])) {
                const end=[u*(w+9),2+motion*2,z+Math.cos(frame*pi/2)*6];
                stroke([u*w*.68,9,z],end,1.45,cream);
                stroke(end,[u*(w+12),end[1],end[2]+2],2.6,oak);
            }
        }
        if(boat) {
            for(const z of [-11,12]){
                const [x,y]=point([0,9,z]);
                oval(x,y,5.6,4.2,'#d7ad68',oak,1.5);
                for(const i of [-2,0,2])line([x+i-2,y-3],[x+i+1,y+3],.8,cream,0);
            }
        }
        if (action && boat) {
            poly([[8,9,-7],[23,1,-11],[28,0,9],[7,9,7]],'#a29476',cream,1.3);
            for(const z of [-5,0,5]) stroke([8,9,z],[25,1,z*1.5],.9,shadow);
            for(const x of [13,18,23]) stroke([x,6,-6],[x,6,6],1,cream);
        } else if (action && war) {
            const [x,y]=point([0,14,24]);
            path([[x-8,y+5],[x-3,y],[x-5,y-7],[x+1,y-4],[x+4,y-10],[x+5,y+1],[x+9,y+3]],'#ffba39',cream);
        } else if(action) {
            for(const dx of [-5,3]) {
                const [x,y]=point([dx,15,12]);
                oval(x,y,3.8,5.1,cloth);oval(x,y-5,3.1,3.6,steel);
            }
        }
        if(clan) {
            stroke([0,10,d-2],[0,26,d],4,oak);
            stroke([0,26,d],[0,26,d-5],2.8,trim);
            const [px,py]=point([0,26,d]);
            path([[px-3,py+3],[px-5,py-6],[px,py-3],[px+5,py-6],[px+3,py+3]],trim,oak,1);
        } else if(iron) {
            for(const z of [-15,15]) {
                poly([[-w+2,10,z-5],[w-2,10,z-5],[w-2,10,z+5],[-w+2,10,z+5]],shadow,steel,2.4);
                for(const u of [-1,1]) stroke([u*w,10,z],[u*w,19,z],4,steel);
            }
        } else if(night) {
            for(const u of [-1,1]) poly([[u*w,8,-13],[u*(w+6),28,-25],[u*w,6,-23]],cloth,trim);
        }
        if(iron || war) {
            poly([[-9,14,-22],[9,14,-22],[9,14,-12],[-9,14,-12]],shadow,trim);
            for(const u of [-1,1])stroke([u*9,8,-17],[u*9,17,-17],3.4,steel);
        }
        const mast=(z,h,span)=>{
            for(const sign of [-1,1]) {
                stroke([0,h-2,z],[sign*w*.88,8,z+sign*d*.46],.72,'#e1c686');
            }
            stroke([0,7,z],[0,h+4,z],2.1,oak);
            const [x,y]=point([0,h,z]);
            const a=span*(.52+.48*Math.abs(c));
            const b=h*(iron?.49:clan?.65:.59);
            const billow=motion*1.7;
            const col=war?cloth:boat?cream:bright;
            g.save();g.translate(x,y);
            g.rotate(.25*s);
            line([-a,sun?-6:0],[a,sun?b*.74:0],2,oak);
            g.beginPath();
            if (sun) {
                g.moveTo(-a,-6);g.lineTo(a,b*.74);
                g.quadraticCurveTo(0,b+4+billow,-a*.95,b);
                g.quadraticCurveTo(-a+2+billow,b*.4,-a,-6);
            } else if(night) {
                g.moveTo(-a,-4);g.quadraticCurveTo(0,4,a,-4);
                g.quadraticCurveTo(a-3+billow,b*.44,a,b+6);
                g.quadraticCurveTo(a*.4,b*.5,0,b+6);
                g.quadraticCurveTo(-a*.4,b*.5,-a,b+6);
                g.quadraticCurveTo(-a+4+billow,b*.4,-a,-4);
            } else {
                g.moveTo(-a,0);g.lineTo(a,0);
                g.quadraticCurveTo(a+4+billow,b/2,a*.8,b);
                g.quadraticCurveTo(0,b+3,-a*.86,b);
                g.quadraticCurveTo(-a+4+billow,b*.6,-a,0);
            }
            fill(gradient(col,-a,0,a*2,4),ink,1.1);
            g.save();
            g.clip();
            for(const t of [-.73,-.42,.42,.73]) {
                g.beginPath();
                g.moveTo(a*t,-6);
                g.quadraticCurveTo(a*t+billow+2,b*.47,t*a*.84,b+7);
                fill(null,t<0?'rgba(255,244,204,.42)':'rgba(46,27,42,.35)',1.15);
            }
            g.restore();
            if(clan) for(const i of [-.65,-.13,.37])line([i*a+1,1],[i*a+2,b],3.2,cream,0);
            if(iron) for (const i of [.16,.89]) line([-a*.8,i*b],[a*.89,i*b],1.4,shadow,0);
            if(!boat || sun) {
                const left=sun?-a*.38:1;
                oval(left,b*.51,a*(sun?.34:.49),b*.36,cloth,trim,1.1);
                crest(left,b*.52,a*(sun?.65:.84));
            }
            path([[0,-3],[a*.85,-5+motion],[a*.68,-2],[a,-1],[0,-1]],cloth,trim,.6);
            g.restore();
        };
        if (war && !clan) mast(14,27,sun?14:11);
        mast(-5,boat?23:big?(iron?33:39):32,boat?10:big?(sun?21:18):13);
    }
    function render(id,frame,direction,mobile) {
        const size=mobile?80:64;
        tile.width=tile.height=size*3;
        g.scale(3,3);g.lineCap='round';g.lineJoin='round';
        mid=size/2;origin=mobile?51:55;tilt=mobile ? .58 : .51;
        c=Math.cos(direction*pi/4);s=Math.sin(direction*pi/4);
        layers.length=0;
        if(mobile)vehicle(id,frame);
        else soldier(id,frame);
        layers.sort((a,b)=>a[0]-b[0]).forEach(([,draw])=>draw());
        out.drawImage(tile,...frameRect(mobile?id+6:id,frame,direction));
    }
    out.imageSmoothingQuality='high';
    for (let id=0;id<6;id++) for (let d=0;d<8;d++) {
        for(let f=0;f<(id===0?24:12);f++) render(id,f,d,false);
        for(let f=0;f<5;f++) render(id,f,d,true);
    }
    return sheet.toDataURL('image/webp',.94).split(',')[1];
}

fieldBrowser(async (_, run) => {
    for(const style of ['kingdom','desert','host','gothic','clan']) {
        const image = await run('(' + illustrate.toString() + ')("' + style + '",' + require('../js/kingdom-art').frameRect.toString() + ')');
        const data = Buffer.from(image,'base64');
        fs.writeFileSync('assets/art/field/' + style + '.webp', data);
        console.log(style, data.length);
    }
}).catch(e => { console.error(e); process.exitCode = 1; });
