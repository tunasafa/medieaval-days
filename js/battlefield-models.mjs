import * as THREE from '../vendor/three/three.module.min.js';

// The atlas is painted, so use measured seams and stay inside each panel.
const columns = [0, 309, 538, 764, 1010, 1254];
const rows = [0, 259, 503, 750, 990, 1254];
const [door, windows, shingles, masonry, arms, boards] = [0, 1, 2, 3, 4, 5];
const guilds = {
    kingdom: [0, 0x146277, 0xffcd66], desert: [1, 0xd78129, 0x72e2cc],
    host: [2, 0x992d21, 0xd29d56], gothic: [3, 0x693680, 0xf3cddd],
    clan: [4, 0x366137, 0xe7b669]
};
const oak = 0x71442b, beam = 0x412b26;

// Counterclockwise faces from lower left. Each panel has independent UVs and
// shares vertices between its triangles. The model never stores individual tiles.
class Panels {
    position = [];
    index = [];
    uv = [];
    color = [];
    wind = [];

    constructor(style, team) {
        const [row, cloth, trim] = guilds[style];
        Object.assign(this, { style, row, cloth, trim, team: team || cloth });
    }

    panel(points, texture, tint = 0xffffff, wind = false) {
        const tile = texture === boards ? masonry : texture ?? masonry;
        const row = texture === boards ? 4 : this.row;
        const u0 = (columns[tile] + 8) / 1254, u1 = (columns[tile + 1] - 8) / 1254;
        const v0 = 1 - (rows[row + 1] - 8) / 1254, v1 = 1 - (rows[row] + 8) / 1254;
        const base = this.position.length / 3;
        const color = new THREE.Color(tint);
        for (let i = 0; i < points.length; i++) {
            const right = i === 1 || i === 2;
            this.position.push(...points[i]);
            this.uv.push(points.length === 3 && i === 2 ? (u0 + u1) / 2 : right ? u1 : u0, i < 2 ? v0 : v1);
            this.color.push(color.r, color.g, color.b, texture == null ? 0 : 1);
            this.wind.push(wind && right ? 1 : 0);
            if (i > 1) this.index.push(base, base + i - 1, base + i);
        }
    }

    storey(x, z, y, w, d, h, front, side = front, color, cap = true) {
        const bottom = [[x-w/2,y,z+d/2], [x+w/2,y,z+d/2], [x+w/2,y,z-d/2], [x-w/2,y,z-d/2]];
        const top = bottom.map(([a,b,c]) => [a,b+h,c]);
        for (let i = 0; i < 4; i++) {
            const j = (i+1)%4;
            this.panel([bottom[i],bottom[j],top[j],top[i]], i ? side : front, color);
        }
        if (cap) this.panel(top, side === windows ? masonry : side, color);
    }

    pennant(x, z, y, size) {
        const t = y+size, r = size*.035;
        this.storey(x,z,y-3,2*r,2*r,size+3,null,null,beam);
        this.panel([[x,t-size*.51,z],[x+size*.7,t-size*.44,z],[x+size*.7,t,z],[x,t,z]], arms, 0xffffff, true);
        this.panel([[x,t-size*.65,z],[x+size*.8,t-size*.6,z],[x+size*.8,t-size*.45,z],[x,t-size*.5,z]], null, this.team, true);
    }

    // One texture per roof slope. End the hip at a ridge or a single peak.
    hip(x,z,y,w,d,h,halfRidge) {
        const a=[x-w/2,y,z+d/2], b=[x+w/2,y,z+d/2], c=[x+w/2,y,z-d/2], e=[x-w/2,y,z-d/2];
        const left=[x-halfRidge,y+h,z], right=[x+halfRidge,y+h,z];
        this.panel(halfRidge ? [a,b,right,left] : [a,b,right],shingles);
        this.panel([b,c,right],shingles);
        this.panel(halfRidge ? [c,e,left,right] : [c,e,left],shingles);
        this.panel([e,a,left],shingles);
    }

    cupola(x,z,y,r,h) {
        const sides = r>28 ? 8 : 5;
        const turn = Math.PI*2/sides;
        const ring = (i, radius, height) => [x+radius*Math.sin(i*turn),y+height,z+radius*Math.cos(i*turn)];
        for (let i=0;i<sides;i++) {
            const p=ring(i,r*.84,h*.55), q=ring(i+1,r*.84,h*.55);
            this.panel([ring(i,r,0),ring(i+1,r,0),q,p],shingles);
            this.panel([p,q,[x,y+h,z]],shingles);
        }
    }

    roof(x,z,y,w,d,tower) {
        const r = Math.min(w,d);
        const delta = r*.055;
        this.storey(x,z,y-delta,w+delta,d+delta,delta,null,null,beam,this.row===1 || this.row===2);
        if (this.row===1) {
            this.storey(x,z,y,w+delta,d+delta,r*.085,masonry);
            this.cupola(x,z,y+r*.085,r*.47,r*.48);
            if (w>250 && w>d*1.65) for (const sign of [-1,1]) {
                this.cupola(x+sign*w*.36,z,y+r*.085,r*.24,r*.26);
            }
            return y+r*.565;
        }
        if (this.row===2) {
            this.hip(x,z,y,w+2*delta,d+2*delta,r*.22,w*.29);
            this.storey(x,z,y+r*.135,w*.72,d*.57,r*.13,masonry);
            this.hip(x,z,y+r*.265,w*.81,d*.68,r*.19,tower ? 0 : w*.25);
            return y+r*.455;
        }
        const rise = r * (this.row===3 ? (tower ? 1.17 : .78) : this.row===4 ? .58 : tower ? .73 : .45);
        const half = tower ? 0 : w * (this.row===4 ? .51 : .34);
        this.hip(x,z,y,w+delta*3,d+delta*3,rise,half);
        if (half) this.storey(x,z,y+rise-delta*.48,half*2+delta,delta,delta,null,null,this.row===4?oak:this.trim);
        if (this.row===4 && half) for (const sign of [-1,1]) {
            const tip=x+half*sign;
            this.panel([[tip-delta,y+rise,z],[tip+delta,y+rise,z],[tip+sign*r*.135,y+rise+r*.17,z]],null,this.trim);
        }
        return y+rise;
    }

    // Distinct skyline at strategic zoom. Towers sit inside the existing plot.
    lookout(x,z,base,span,h) {
        this.storey(x,z,base,span,span,h*.64,masonry,masonry,0xdacabd,false);
        this.storey(x,z,base+h*.64,span*1.14,span*1.14,h*.36,windows);
        if (this.row !== 2) return this.roof(x,z,base+h,span*1.14,span*1.14,true);
        for (const i of [-1,1]) for (const j of [-1,1]) {
            this.storey(x+i*span*.4,z+j*span*.4,base+h,span*.31,span*.31,span*.32,masonry);
        }
        return base+h+span*.32;
    }

    banner(x,z,y,size) {
        const dx=size*.48;
        this.panel([[x-dx,y-size,z],[x+dx,y-size,z],[x+dx,y,z],[x-dx,y,z]],arms);
        this.panel([[x-dx,y,z],[x+dx,y,z],[x+dx,y+size*.12,z],[x-dx,y+size*.12,z]],null,this.team);
    }

    finish() {
        const mesh = new THREE.BufferGeometry();
        for (const [name,n] of [['position',3],['uv',2],['pigment',4],['wind',1]]) {
            mesh.setAttribute(name,new THREE.Float32BufferAttribute(name === 'pigment' ? this.color : this[name],n));
        }
        mesh.setIndex(this.index);
        mesh.computeVertexNormals();
        return mesh;
    }
}

export function wallModel(length, depth, opening, style, team) {
    const m = new Panels(style,team);
    const section = (x,w,h) => {
        m.storey(x,0,0,w,depth,h,masonry);
        m.storey(x,0,h-4,w,depth+4,6,null,null,m.trim);
        const n = Math.min(7,Math.max(1,Math.round(w/30)));
        for (let i=0;i<n;i++) m.storey(x+((i+.5)/n-.5)*w,0,h+2,w/n*.58,depth,9,masonry);
    };
    if (opening) {
        for(const sign of [-1,1]) section(sign*(length+opening)/4,(length-opening)/2,66);
        m.storey(0,0,54,opening+2,depth,18,masonry);
        m.hip(0,0,72,opening+6,depth+6,16,opening*.4);
        m.pennant(0,0,86,34);
    } else section(0,length,44);
    return m.finish();
}

export function gateModel(style) {
    const m = new Panels(style);
    m.storey(0,0,0,1,1,1,door);
    return m.finish();
}

export function buildingModel(building, parts, style, team) {
    const m = new Panels(style,team);
    const type = building.type;
    const town = type === 'town-center' || type === 'townCenter';
    for (const part of parts) {
        const { width:w, height:d, name } = part;
        const x=part.x+w/2-building.x-building.width/2;
        const z=part.y+d/2-building.y-building.height/2;
        const r=Math.min(w,d);
        if (name==='wall') {
            m.storey(x,z,0,w,d,r*1.17,masonry);
            m.storey(x,z,r*1.17,w+2,d+2,6,masonry,masonry,0xcac1b2);
            const count = Math.ceil(Math.max(w,d)/78);
            for(let i=0;i<count;i++) {
                const along = (i+.5)/count-.5;
                m.storey(x+(w>d?along*w:0),z+(d>w?along*d:0),r*1.17+6,
                    w>d?w/count*.6:w, d>w?d/count*.6:d, 11,masonry);
            }
        } else if (name==='tower') {
            const h=r*(type==='defenseTower'?1.36:type==='barracks'?2.9:.97);
            const peak=m.lookout(x,z,0,r,h);
            if (town) m.banner(x,z+r*.5+1,h*.61,r*.37);
            if(!town || z>0) m.pennant(x,z,peak-3,Math.max(32,r*.45));
        } else if (name==='targets') {
            for (const sign of [-1,0,1]) {
                const px = x+sign*w*.33;
                m.storey(px,z,0,5,d,37,null,null,oak);
                for (const [radius,depth,color] of [[15,1,0xffdda1],[9,2,0xa23224],[4,3,0xffdda1]]) {
                    const p=z+d/2+depth;
                    m.panel([[px-radius,35,p],[px,35-radius,p],[px+radius,35,p],[px,35+radius,p]],null,color);
                }
            }
        } else if (['dock','porch','forge'].includes(name)) {
            m.storey(x,z,0,w,d,11,boards,boards,0xcbb69f);
            for (const sign of [-1,1]) m.storey(x+sign*w*.45,z+d*.41,0,7,7,name==='porch'?54:25,null,null,beam);
            if(name==='porch') {
                m.hip(x,z,51,w*1.08,d*1.1,14,w*.45);
                m.storey(x-w*.22,z,11,w*.29,d*.46,20,boards);
            }
            if(name==='forge') {
                m.storey(x,z,10,w*.84,d,24,masonry);
                m.storey(x,z+d*.52,12,w*.48,2,14,null,null,0xff8822);
            }
            if(name==='dock') {
                m.pennant(x+w*.4,z,10,66);
                m.storey(x-w*.19,z+d*.14,11,29,25,24,boards);
                m.storey(x-w*.31,z-d*.1,11,21,21,19,boards);
            }
        } else {
            const h=r*(name==='keep' || type==='university' ? .86 : .72);
            const levels=town || type==='university' && name!=='dome';
            const low=levels?h*.56:h;
            if(w>low*1.7) {
                const entrance=Math.min(low*1.22,w*.55);
                const wing=(w-entrance)/2;
                m.storey(x,z,0,entrance,d,low,door,windows,0xffffff,false);
                for(const sign of [-1,1]) m.storey(x+sign*(wing+entrance)/2,z,0,wing,d,low,windows,windows,0xffffff,false);
            } else m.storey(x,z,0,w,d,low,door,windows,0xffffff,false);
            if(levels) m.storey(x,z,low,w*1.025,d*1.025,h-low,windows);
            const peak=m.roof(x,z,h,w,d,name==='dome');
            if(town || type==='university' && name==='hall') {
                const span=r*(style==='desert' ? .28 : .41);
                const offset=style==='desert' ? w*.29 : 0;
                const top=m.lookout(x-offset,z-r*.18,h,span,peak-h+r*.21);
                m.pennant(x-offset,z-r*.18,top,r*.41);
                if(style==='gothic') {
                    for(const sign of [-1,1]) m.lookout(x+sign*w*.425,z+r*.35,h,r*.14,r*.65);
                }
            } else if (type==='barracks') {
                for (const sign of [-1,1]) {
                    m.banner(x+sign*w*.32,z+d*.5+1,h*.86,r*.37);
                    m.pennant(x+sign*w*.32,z,peak*.88,r*.54);
                }
            } else if (type==='navy') {
                m.pennant(x,z,peak,r*.49);
            }
            if(type==='house' || type==='blacksmith') {
                const size=r*(type==='house' ? .12 : .21), top=peak+r*(type==='house' ? .12 : .37);
                m.storey(x+w*.27,z-d*.18,h,size,size,top-h,masonry);
                m.storey(x+w*.27,z-d*.18,top,size*1.25,size*1.25,5,null,null,beam);
            }
        }
    }
    if(town) {
        const w=building.width*.32, z=building.height*.7275-building.height/2, d=building.height*.055;
        for(const sign of [-1,1]) m.storey(sign*w*.443,z,0,w*.114,d,62,masonry);
        m.storey(0,z,62,w,d,28,windows);
        m.hip(0,z,90,w+10,d+12,24,w*.4);
        m.panel([[-18,52,z+d*.51],[18,52,z+d*.51],[18,89,z+d*.51],[-18,89,z+d*.51]],arms);
    }
    return m.finish();
}

export function bridgeModel(length,width) {
    const m = new Panels('clan');
    m.storey(0,0,1,length,width,12,masonry);
    for(const sign of [-1,1]) {
        const z=sign*(width/2-4);
        m.storey(0,z,22,length,5,5,null,null,beam);
        for(const end of [-1,1]) m.storey(end*(length/2-4),z,12,7,7,17,null,null,oak);
    }
    return m.finish();
}

// Both the icon bake and the live renderer use this material. Only cloth tips move.
export function architectureMaterial(map, clock = { value: 0 }) {
    const material = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide });
    material.onBeforeCompile = shader => {
        shader.uniforms.windTime = clock;
        shader.vertexShader = `
            attribute float wind;
            attribute vec4 pigment;
            varying vec4 panelColor;
            uniform float windTime;
        ` + shader.vertexShader.replace('#include <begin_vertex>', `
            #include <begin_vertex>
            panelColor = pigment;
            if (wind > 0.0) transformed.z += wind * 5.0 * sin(windTime * 4.0 + position.y * 0.09);
        `);
        shader.fragmentShader = 'varying vec4 panelColor;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
            diffuseColor.rgb *= panelColor.rgb;
            if (panelColor.a > 0.5) diffuseColor.rgb *= texture2D(map, vMapUv).rgb;
        `);
    };
    return material;
}
