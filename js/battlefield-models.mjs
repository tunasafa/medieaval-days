import * as THREE from '../vendor/three/three.module.min.js';

// The first 25 swatches are five families of painted facades. The remaining
// sixteen are trades, building materials and ornaments. See bake-field-buildings.
export const atlasGrid = { cols:7, rows:6, pitch:224, inset:12 };
const [door, windows, shingles, masonry, arms] = [0,1,2,3,4];
const [fire, shop, gear, target, glass, library, shields, grille, slit, planks, nets, coals,
    clockFace, arch, frame, brick] = Array.from({length:16},(_,i)=>25+i);
const guilds = {
    kingdom: [0, 0x146277, 0xffcd66], desert: [1, 0xd78129, 0x72e2cc],
    host: [2, 0x992d21, 0xd29d56], gothic: [3, 0x693680, 0xf3cddd],
    clan: [4, 0x366137, 0xe7b669]
};
const oak = 0x975e36, beam = 0x4c3027, iron = 0x373036, shade = 0xc3b5a4;
const signs = [-1,1];
const TAU = Math.PI*2;
const repeatSize = new Map([[masonry,61],[shingles,55],[planks,63],[brick,73],[frame,62],[grille,78]]);
const aspect = new Map([[door,1.21],[windows,.93]]);
const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);

// Panels are indexed independently for hard corners. Project onto the plane
// of the surface, even on hips and battered walls. The two upper corners of a
// trapezoid must sample *inside* the swatch instead of pinching a whole row.
class Panels {
    position = [];
    index = [];
    uv = [];
    span = [];
    pigment = [];
    wind = [];

    constructor(style, team, distant=false) {
        const [row, cloth, trim] = guilds[style];
        Object.assign(this,{ style, row, cloth, trim, team:team || cloth, distant });
    }

    panel(points, texture, tint=0xffffff, wind=0, coords=null) {
        const [a,b] = points;
        const width = distance(a,b);
        const horizontal = p => ((p[0]-a[0])*(b[0]-a[0]) + (p[1]-a[1])*(b[1]-a[1]) +
            (p[2]-a[2])*(b[2]-a[2])) / width;
        const xy = coords || points.map((p,i)=>{
            if (i<2) return [i*width,0];
            const along = horizontal(p);
            return [along, Math.sqrt(Math.max(0,distance(a,p)**2-along**2))];
        });
        const left = Math.min(...xy.map(p=>p[0])), right = Math.max(...xy.map(p=>p[0]));
        const height = Math.max(...xy.map(p=>p[1]));
        const w = right-left;
        const size = !coords && repeatSize.get(texture);
        const ratio = w / height / (aspect.get(texture) || 1);
        // Complete window bays and other painted features have their own
        // proportions. Crop narrow returns and repeat on longer galleries.
        const bays = texture===windows || texture===library || texture===shop || texture===shields;
        const repeats = bays ? Math.max(1,Math.round(ratio)) : 1;
        const sx = size ? w/size : repeats;
        const sy = size ? height/size : 1;
        const crop = coords || size || texture==null ? 1 : ratio/repeats;
        const tile = texture==null ? 0 : 1+texture+(texture<5 ? 5*this.row : 0);
        const base = this.position.length / 3;
        const color = new THREE.Color(texture===shields ? this.cloth : tint);
        if(texture===planks) color.multiply(new THREE.Color(0xcdc0ba));
        for (let i=0;i<points.length;i++) {
            const u = coords ? coords[i][0] : (xy[i][0]-left)/w, v = coords ? coords[i][1] : xy[i][1]/height;
            this.position.push(...points[i]);
            this.uv.push((u-.5)*Math.min(1,crop)+.5,(v-.5)*Math.min(1,1/crop)+.5);
            this.span.push(sx,sy);
            const light = size ? .61+.39*v : texture===windows || texture===library ? 1-.26*v : 1;
            this.pigment.push(color.r*light,color.g*light,color.b*light,tile);
            this.wind.push(wind*u);
            if(i>1) this.index.push(base,base+i-1,base+i);
        }
    }

    // The ordering is front, right, back, left, looking down the y axis.
    box(x,z,y,w,d,h,front=masonry,side=front,color=0xffffff,cap=false,topW=w,topD=d) {
        const ring = (a,b,t)=>[[x-a/2,t,z+b/2],[x+a/2,t,z+b/2],[x+a/2,t,z-b/2],[x-a/2,t,z-b/2]];
        const bottom=ring(w,d,y), top=ring(topW,topD,y+h);
        for(let i=0;i<4;i++) {
            const j=(i+1)%4;
            this.panel([bottom[i],bottom[j],top[j],top[i]],i ? side : front,color);
        }
        if(cap) this.panel(top,side===windows ? masonry : side,color);
    }

    timber(x,z,y,w,d,h,tint=beam) {
        this.box(x,z,y,w,d,h,null,null,tint,true);
    }

    // Small flat insets and medallions share the building draw call. dir=0
    // faces south, dir=1 east, dir=2 north and dir=3 west.
    inset(x,z,y,w,h,texture,dir=0,tint=0xffffff,lean=0) {
        const dx=[1,0,-1,0][dir]*w/2, dz=[0,-1,0,1][dir]*w/2;
        const tx=x+[0,1,0,-1][dir]*lean, tz=z+[1,0,-1,0][dir]*lean;
        this.panel([[x-dx,y,z-dz],[x+dx,y,z+dz],[tx+dx,y+h,tz+dz],[tx-dx,y+h,tz-dz]],texture,tint);
    }

    disc(x,z,y,r,texture,dir=0) {
        const points=[], coords=[];
        const count=this.distant ? 8 : 12;
        for(let i=0;i<count;i++) {
            const u=Math.cos(TAU*i/count), v=Math.sin(TAU*i/count);
            points.push([x+[1,0,-1,0][dir]*r*u,y+r*v,z+[0,-1,0,1][dir]*r*u]);
            coords.push([.5+.47*u,.5+.47*v]);
        }
        this.panel(points,texture,0xffffff,0,coords);
    }

    pennant(x,z,y,size) {
        const t=y+size, r=size*.033;
        if(this.distant) this.inset(x,z,y-3,2*r,size+3,null,0,beam);
        else this.box(x,z,y-3,2*r,2*r,size+3,null,null,beam);
        this.panel([[x,t-size*.58,z],[x+size*.59,t-size*.5,z],[x+size*.59,t,z],[x,t,z]],arms,0xffffff,1);
        this.panel([[x,t-size*.67,z],[x+size*.69,t-size*.63,z],[x+size*.56,t-size*.5,z],[x,t-size*.57,z]],null,this.team,1);
    }

    banner(x,z,y,size) {
        this.inset(x,z,y-size,size,size,arms);
        this.inset(x,z,y,size*1.1,size*.11,null,0,this.team);
        this.panel([[x,y-size*1.3,z],[x+size*.48,y-size,z],[x-size*.48,y-size,z]],null,this.cloth);
    }

    // One frustum per change in slope, never one face per stone or tile.
    round(x,z,y,r,t,h,sides,texture,tint=0xffffff) {
        const ring = (i,radius,level)=>[x+radius*Math.sin((i-.5)*TAU/sides),level,z+radius*Math.cos((i-.5)*TAU/sides)];
        for(let i=0;i<sides;i++) {
            const face = [ring(i,r,y),ring(i+1,r,y),ring(i+1,t,y+h)];
            if(t) face.push(ring(i,t,y+h));
            this.panel(face,texture,tint);
        }
    }

    hip(x,z,y,w,d,h,ridge,texture=shingles) {
        const a=[x-w/2,y,z+d/2], b=[x+w/2,y,z+d/2], c=[x+w/2,y,z-d/2], e=[x-w/2,y,z-d/2];
        const left=[x-ridge,y+h,z], right=[x+ridge,y+h,z];
        this.panel(ridge?[a,b,right,left]:[a,b,right],texture);
        this.panel([b,c,right],texture);
        this.panel(ridge?[c,e,left,right]:[c,e,left],texture);
        this.panel([e,a,left],texture);
    }

    // A cross gable runs towards the street and exposes the triangular end.
    gable(x,z,y,w,d,h,face=frame) {
        h*=[1,.94,.87,1.3,1.12][this.row];
        const l=x-w/2, r=x+w/2, a=z+d/2, b=z-d/2;
        this.panel([[l,y,a],[r,y,a],[x,y+h,a]],face);
        this.panel([[r,y,b],[l,y,b],[x,y+h,b]],face);
        this.panel([[r,y,a],[r,y,b],[x,y+h,b],[x,y+h,a]],shingles);
        this.panel([[l,y,b],[l,y,a],[x,y+h,a],[x,y+h,b]],shingles);
        for(const end of [a,b]) for(const side of signs) {
            const tip=x+side*w*.53;
            const edge=end===a?a+.35:b-.35;
            const horn=this.row===4 ? -side*w*.12 : 0;
            const rise=this.row===4 ? h*.23 : 0;
            this.panel([[tip,y-4,edge],[x+horn,y+h+rise-4,edge],[x+horn,y+h+rise+2,edge],[tip,y+2,edge]],null,beam);
        }
    }

    // Trim below the eaves, a distinctive pitch and a finished ridge.
    roof(x,z,y,w,d,h) {
        if(!this.distant) this.box(x,z,y-4,w+6,d+6,5,null,null,beam);
        if(this.style==='desert') {
            if(!this.distant) this.box(x,z,y,w+7,d+7,5,null,null,0x167675);
            this.box(x,z,y,w+5,d+5,10,masonry,masonry,0xfff5e4,true);
            this.crown(x,z,y+10,Math.min(w,d)*.446,h,8);
            if(w>180 && !this.distant) for(const side of signs) {
                const r=Math.min(w,d)*.245, px=x+side*w*.343;
                this.round(px,z,y+10,r,r*.75,h*.38,6,shingles);
                this.round(px,z,y+10+h*.38,r*.75,0,h*.23,6,shingles);
            }
            return y+h+10;
        }
        const ridge = w*(this.style==='clan'?.48:this.style==='host'?.39:.30);
        this.hip(x,z,y,w+14,d+14,h,ridge);
        if(this.row===2 && !this.distant) {
            this.box(x,z,y+h*.54,w*.74,d*.52,h*.25,brick);
            this.hip(x,z,y+h*.79,w*.88,d*.69,h*.59,w*.32);
            h*=1.38;
        }
        if(!this.distant) this.timber(x,z,y+h-2,ridge*2+8,5,5,this.row===4 ? oak : this.trim);
        if(this.row===4) for(const sign of signs) {
            const tip=x+ridge*sign;
            this.panel([[tip-5,y+h,z],[tip+5,y+h,z],[tip+sign*16,y+h+14,z]],null,this.trim);
        }
        return y+h;
    }

    crown(x,z,y,r,h,n=8) {
        if(this.distant) {
            if(this.row===1) {
                this.round(x,z,y,r*.89,r*.8,h*.58,6,shingles);
                this.round(x,z,y+h*.58,r*.8,0,h*.42,6,shingles);
            } else this.round(x,z,y,r,0,h,6,shingles);
            return y+h;
        }
        if(this.row===1) {
            this.round(x,z,y,r*.89,r,h*.27,n,shingles);
            this.round(x,z,y+h*.27,r,r*.79,h*.38,n,shingles);
            this.round(x,z,y+h*.65,r*.79,0,h*.35,n,shingles);
        } else {
            this.round(x,z,y,r,r*.72,h*.19,n,shingles);
            this.round(x,z,y+h*.19,r*.72,0,h*.81,n,shingles);
        }
        this.round(x,z,y+h*.9,r*.11,0,Math.max(h*.31,7),5,this.row===4 ? planks : null,this.trim);
        return y+h;
    }

    finish() {
        const mesh=new THREE.BufferGeometry();
        for(const [name,n] of [['position',3],['uv',2],['span',2],['pigment',4],['wind',1]]) {
            mesh.setAttribute(name,new THREE.Float32BufferAttribute(this[name],n));
        }
        mesh.setIndex(this.index);
        mesh.computeVertexNormals();
        return mesh;
    }
}

// Wall runs stay on their original grid. The walk behind the merlons and the
// flared foot are visible from either side, including on diagonal runs.
export const WALL_HEIGHT = 109;
export const GATE_CLEARANCE = 88;

function curtain(m,x,z,w,d,height,axis=0) {
    const rect=(along,breadth,y,length,depth,h,texture=masonry,tint=0xffffff,cap=false)=>{
        m.box(x+(axis?breadth:along),z+(axis?along:breadth),y,axis?depth:length,axis?length:depth,h,
            texture,texture,tint,cap);
    };
    const h=height-21;
    if(m.distant) m.box(x,z,0,w,d,h,masonry);
    else {
        m.box(x,z,0,w+(axis?10:0),d+(axis?0:10),h*.23,masonry,masonry,shade,false,w,d);
        m.box(x,z,h*.23,w,d,h*.77-8,masonry);
        m.box(x,z,h-8,w,d,8,masonry,masonry,shade,false,w+(axis?9:0),d+(axis?0:9));
    }
    const length=axis?d:w, depth=axis?w:d;
    rect(0,0,h,length,depth+10,7,masonry,0xffffff,true);
    const count=Math.max(1,Math.round(length/32));
    if(m.distant) {
        for(let i=0;i<count;i++) {
            rect(length*((i+.5)/count-.5),0,h+7,length/count*.61,depth+6,14,masonry,0xffffff,true);
        }
    }
    for(const sign of signs) {
        const offset=sign*(depth/2-1);
        if(!m.distant) for(let i=0;i<count;i++) rect(length*((i+.5)/count-.5),offset,h+7,length/count*.61,12,14,masonry,0xffffff,true);
        if (length<80) continue;
        const px=x+(axis?sign*(depth*.5+1):0), pz=z+(axis?0:sign*(depth*.5+1));
        const dir=axis ? (sign>0 ? 1:3) : (sign>0 ? 0:2);
        // Two slits between a projecting, bannered buttress and the ends.
        for(const side of signs) {
            const delta=length*.32*side;
            m.inset(px+(axis?0:delta),pz+(axis?delta:0),h*.47,23,30,slit,dir,
                [0xf8ebd9,0xffbf64,0x737182,0xaaa1c2,0xce9661][m.row]);
        }
        if(!m.distant) rect(0,sign*depth/2,0,23,12,h-2,masonry,shade);
        const relief=m.distant?0:6;
        m.inset(px+(axis?sign*relief:0),pz+(axis?0:sign*relief),h*.52,22,25,arms,dir);
    }
}

// Shallow stone arch with a dark soffit, independent of the moving gate.
function portal(m,x,z,y,w,d,rise) {
    const points=m.distant ? [[-.5,0],[0,1],[.5,0]] : [[-.5,0],[-.43,.5],[-.27,.85],[0,1],[.27,.85],[.43,.5],[.5,0]];
    const point=(i,side,top=false)=>[x+points[i][0]*w,y+rise*(top?1.26:points[i][1]),z+side*d/2];
    for(let i=0;i<points.length-1;i++) {
        for(const side of signs) {
            const a=point(i,side), b=point(i+1,side);
            m.panel([a,b,point(i+1,side,true),point(i,side,true)],masonry,i===2||i===3?0xffffff:shade);
        }
        m.panel([point(i,1),point(i+1,1),point(i+1,-1),point(i,-1)],masonry,0x987861);
    }
}

export function wallModel(length,depth,opening,style,team,distant=false) {
    const m=new Panels(style,team,distant);
    if(!opening) {
        curtain(m,0,0,length,depth,WALL_HEIGHT);
    } else {
        const pier=(length-opening)/2;
        for(const sign of signs) {
            const x=sign*(opening+pier)/2;
            m.box(x,0,0,pier,depth+13,distant?118:108,masonry);
            if(!distant) {
                m.box(x,0,0,pier+4,depth+23,23,masonry,masonry,shade,false,pier,depth+13);
                m.box(x,0,108,pier,depth+13,10,masonry,masonry,shade,false,pier+12,depth+23);
            }
            m.box(x,0,118,pier+12,depth+23,24,windows,windows,0xffffff,true);
            for(const end of signs) m.inset(x,end*(depth/2+7),56,Math.min(33,pier),34,arms,end>0?0:2);
            const h=m.row===3?53:29;
            if(distant) m.hip(x,0,142,pier+19,depth+30,h,0);
            else m.crown(x,0,142,Math.min(35,pier*.5+9),h,6);
        }
        portal(m,0,0,62,opening,depth+4,21);
        m.box(0,0,GATE_CLEARANCE,opening,depth+4,25,masonry);
        for(const side of signs) m.inset(0,side*(depth/2+3),86,29,29,arms,side>0?0:2);
        m.hip(0,0,113,opening+10,depth+15,19,opening*.36);
        m.pennant(0,0,131,41);
    }
    return m.finish();
}

export function gateModel(style,opening=84) {
    const m=new Panels(style);
    // Keep the bottom of the texture on the rising edge while the lintel
    // hides the top. No vertically compressed grating during the animation.
    const a=opening/2, h=GATE_CLEARANCE;
    for(const side of signs) {
        const z=side*3;
        m.panel([[-a,0,z],[a,0,z],[a,h,z],[-a,h,z]],grille);
    }
    m.panel([[-a,0,3],[a,0,3],[a,0,-3],[-a,0,-3]],null,iron);
    return m.finish();
}

function watch(m,x,z,y,r,h,flag=false) {
    if(m.distant) {
        const w=r*1.86;
        const rise=r*[1.46,1.1,.42,2.26,1.28][m.row];
        if(r>34 && m.row!==2) {
            m.round(x,z,y,r*1.08,r*.97,h*.76,6,masonry);
            m.round(x,z,y+h*.76,r*1.14,r*1.14,h*.24,6,windows);
            m.crown(x,z,y+h,r*1.35,rise,6);
        } else {
            m.box(x,z,y,w,w,h*.76,masonry);
            m.box(x,z,y+h*.76,w*1.12,w*1.12,h*.24,windows);
            m.hip(x,z,y+h,w*1.37,w*1.37,rise,m.row===2?w*.3:0);
        }
        if(flag) m.pennant(x,z,y+h+rise-2,Math.max(31,r*.91));
        return;
    }
    const n=m.row===2?4:8, span=n===4?r*1.35:r;
    m.round(x,z,y,span*1.09,span*.94,h*.17,n,masonry,shade);
    m.round(x,z,y+h*.17,span*.94,span*.84,h*.50,n,masonry);
    m.round(x,z,y+h*.67,span*.84,span*1.10,h*.09,n,masonry,shade);
    m.round(x,z,y+h*.76,span*1.10,span*1.10,h*.24,n,windows);
    const top=y+h;
    let peak=top;
    if(m.row===2) {
        m.box(x,z,top,2.13*r,2.13*r,5,brick,brick,0xffffff,true);
        for(const i of signs) for(const j of signs) {
            m.box(x+i*.79*r,z+j*.79*r,top+5,r*.5,r*.5,r*.44,masonry,masonry,0xffffff,true);
        }
    } else {
        m.round(x,z,top-1,span*1.14,span*1.28,5,n,null,beam);
        peak=m.crown(x,z,top+4,span*1.35,r*[1.46,1.1,1,2.26,1.28][m.row],n);
    }
    if(flag) m.pennant(x,z,peak-2,Math.max(31,r*.91));
}

// Offset markings from the actual tapered face. The overview hexagon has
// points on the x axis and flats on the z axis.
function towerFace(m,r,t,side=false) {
    if(m.distant) {
        if(m.row===2) return r*.93+.4;
        return r*(1.08-.11*t/.76)*(side ? 1:Math.cos(Math.PI/6))+.4;
    }
    const apothem=m.row===2 ? 1.35*Math.cos(Math.PI/4) : Math.cos(Math.PI/8);
    return r*apothem*(.94-.2*(t-.17))+.4;
}

function capital(m,parts) {
    for(const {name,x,z,w,d} of parts) {
        if(name==='wall') {
            curtain(m,x,z,w,d,92,d>w);
        } else if(name==='tower') {
            const r=Math.min(w,d)*.51;
            const h=z>0?122:161;
            watch(m,x,z,0,r,h,z>0);
            m.banner(x,z+towerFace(m,r,38/h),80,32);
        } else if(name==='keep') {
            // Recessed gallery, raised council hall and central clock tower.
            m.box(x,z,0,w,d,19,masonry,masonry,shade,true);
            m.box(x,z,19,w-12,d-12,76,windows,windows);
            m.box(x,z,95,w,d,9,masonry,masonry,shade,true);
            m.box(x,z,104,w-28,d-23,57,windows,windows);
            m.roof(x,z,161,w-18,d-10,81);
            const front=z+d/2;
            if(!m.distant) for(const sign of signs) {
                m.box(x+sign*w*.244,front,18,53,40,83,windows,masonry);
                m.gable(x+sign*w*.244,front-6,101,64,61,44,masonry);
                m.banner(x+sign*w*.244,front+26,123,33);
            }
            m.box(x,front-6,0,108,74,96,door,masonry);
            m.gable(x,front-9,96,119,89,61,masonry);
            m.disc(x,front+37,117,18,glass);
            const top=292;
            m.box(x,z,155,94,93,top-155,windows,windows);
            m.box(x,z,top,109,108,9,masonry,masonry,shade,true);
            m.disc(x,z+48,262,28,clockFace);
            m.disc(x+48,z,262,28,clockFace,1);
            m.disc(x,z-48,262,28,clockFace,2);
            m.disc(x-48,z,262,28,clockFace,3);
            const peak=m.crown(x,z,top+9,77,m.row===3?154:93);
            m.pennant(x,z,peak,72);
        }
    }
    const front=parts.filter(p=>p.name==='wall' && p.w>p.d);
    if(front.length===2) {
        const z=front[0].z, d=front[0].d+8;
        const span=front[1].x-front[0].x-front[0].w;
        // A paved courtyard is flush with the ground, leaving the central
        // route and the spawn point unobstructed.
        const edge=front[1].x+front[1].w, back=parts[0].z+parts[0].d/2-2;
        m.panel([[-edge,.24,z],[edge,.24,z],[edge,.24,back],[-edge,.24,back]],masonry,0xe5d6bd);
        const half=span*.22, mid=(z+back)/2;
        m.panel([[-half,.41,mid+half],[half,.41,mid+half],[half,.41,mid-half],[-half,.41,mid-half]],arms);
        for(const sign of signs) m.box(sign*(span/2+8),z,0,27,d+13,110,masonry);
        portal(m,0,z,65,span,d,27);
        m.box(0,z,99,span+50,d+18,36,windows,windows);
        m.hip(0,z,135,span+65,d+31,38,span*.42);
        m.banner(0,z+d/2+10,142,43);
    }
}

function cottage(m,{x,z,w,d}) {
    // The front bay enters the main roof at right angles.
    const h=d*.68;
    m.box(x,z,0,w,d,10,masonry,masonry,shade,true);
    m.box(x,z,10,w-5,d-5,h-10,windows,windows);
    const peak=m.roof(x,z,h,w,d,d*(m.row===3?.62:.44));
    const bx=x-w*.174, bz=z+d*.315;
    m.box(bx,bz,0,w*.5,d*.48,h*.81,door,masonry);
    m.gable(bx,bz,h*.81,w*.55,d*.6,d*.37,m.row===0?frame:masonry);
    m.inset(bx,bz+d*.3+1,h*.86,13,14,arms);
    const cx=x+w*.29, cz=z-d*.18;
    m.box(cx,cz,h,17,17,peak-h+11,brick);
    m.box(cx,cz,peak+11,21,21,7,masonry,masonry,shade,true);
    if(!m.distant) m.timber(cx,cz,peak+18,14,14,1,iron);
}

function barracks(m,{x,z,w,d},tower) {
    // A fortified drill court between two high guard rooms. The front is
    // carried on an open central arch with matching shield bays on the wings.
    const front=z+d*.38;
    m.box(x,z-d*.27,0,w*.86,d*.46,85,windows,masonry);
    m.roof(x,z-d*.27,85,w*.86,d*.47,38);
    m.box(x,z+d*.05,0,w*.95,d*.86,5,planks,planks,shade,true);
    for(const sign of signs) {
        const px=x+sign*w*.33;
        m.box(px,z+d*.12,5,w*.34,d*.72,70,shields,masonry);
        m.box(px,z+d*.12,75,w*.36,d*.76,10,masonry,masonry,shade,true);
        const tx=sign>0 && tower?tower.x:x-w*.38;
        const tz=sign>0 && tower?tower.z:z-d*.28;
        watch(m,tx,tz,0,w*.137,sign>0?134:117,true);
        m.banner(px,front+d*.13,91,23);
        if(!m.distant) m.inset(x+sign*(w*.5+.6),z+d*.12,21,36,36,arms,sign>0 ? 1:3);
    }
    portal(m,x,front,46,w*.33,d*.24,23);
    m.box(x,front,75,w*.38,d*.28,12,masonry,masonry,0xffffff,true);
    const n=m.distant?1:3;
    for(let i=-n;i<=n;i++) m.box(x+i*w*.39/n,front+d*.058,85,18,14,13,masonry,masonry,0xffffff,true);
    m.inset(x,z-.038*d,4,73,71,arch);
    if(!m.distant) {
        m.inset(x,z-d*.5-1,0,86,75,shields,2);
        for(const sign of signs) m.inset(x+sign*w*.25,z-d*.5-1,29,28,36,slit,2);
    }
}

function range(m,{x,z,w,d},targets) {
    const front=z+d*.44;
    m.box(x,z,0,w,d,7,planks,planks,shade,true);
    m.box(x,z-d*.38,7,w,d*.24,55,windows,masonry);
    // Open shooting line. The braced supports carry a long, low canopy.
    for(const t of [-.47,-.16,.16,.47]) {
        const px=x+w*t;
        m.box(px,front,7,8,8,55,planks);
        m.inset(px,front+4.5,35,8,17,null,0,m.cloth);
        for(const sign of signs) m.panel([[px,37,front+4],[px,51,front+4],[px+sign*20,61,front+4]],null,beam);
    }
    m.timber(x,front,58,w+9,9,7);
    m.hip(x,z,62,w+15,d+15,[36,27,30,51,43][m.row],w*.43);
    const bx=x-w*.37;
    m.box(bx,z,61,43,43,51,windows);
    const peak=m.crown(bx,z,112,35,m.row===3 ? 68:43,6);
    m.pennant(bx,z,peak-2,39);
    m.disc(x,z+d*.59,72,22,target);
    m.disc(x,z-d*.51,35,20,target,2);
    if(targets) for(const n of [-1,0,1]) {
        const px=targets.x+n*targets.w*.36;
        const tz=targets.z;
        for(const sign of signs) {
            const leg=px+sign*13;
            m.panel([[leg-3,0,tz],[leg+3,0,tz],[px+3,40,tz],[px-3,40,tz]],null,oak);
        }
        m.disc(px,tz+1,31,21,target);
    }
}

function workshop(m,{x,z,w,d},porch) {
    // Two joined workshops with offset ridge heights and a covered loading bay.
    for(const sign of signs) {
        const px=x+sign*w*.25, h=sign<0?94:68;
        m.box(px,z,0,w*.5,d,h,shop,windows);
        m.gable(px,z,h,w*.52,d+8,sign<0?48:37,masonry);
        m.disc(px,z+d/2+5,h+9,sign<0?23:16,gear);
        m.disc(px,z-d/2-5,h+9,sign<0?23:16,gear,2);
    }
    m.disc(x+w/2+1,z,35,28,gear,1);
    if(!porch) return;
    const front=porch.z+porch.d*.44;
    m.box(porch.x,porch.z,0,porch.w,porch.d,8,planks,planks,shade,true);
    for(const sign of signs) {
        const px=porch.x+sign*porch.w*.45;
        m.box(px,front,8,9,10,46,planks);
        m.timber(px,porch.z,52,10,porch.d+13,7);
    }
    m.timber(porch.x,front,54,porch.w+12,9,8,oak);
    const a=porch.x-porch.w*.53, b=porch.x+porch.w*.53;
    m.panel([[a,59,front+8],[b,59,front+8],[b,75,front-porch.d],[a,75,front-porch.d]],shingles);
    m.box(porch.x+porch.w*.23,porch.z,8,47,24,16,planks,planks,0xffffff,true);
}

function chimney(m,x,z,width,y,h) {
    m.box(x,z,y,width,width,h*.25,brick,brick,0xffffff,false,width*.59,width*.59);
    m.box(x,z,y+h*.25,width*.59,width*.59,h*.65,brick,brick,0xffffff,false,width*.43,width*.43);
    m.box(x,z,y+h*.9,width*.52,width*.52,h*.10,masonry,masonry,shade,true);
    m.timber(x,z,y+h,width*.36,width*.36,1,0x211c23);
}

function smithy(m,{x,z,w,d},forge) {
    const bx=forge?.x ?? x-w*.17, bz=forge?.z ?? z+d*.5;
    const size=w*.39;
    // The tall, sooty furnace breaks through a low, asymmetrical lean-to.
    m.box(x,z-d*.12,0,w,d*.76,64,shop,brick);
    m.inset(x,z-d*.5-1,5,55,52,fire,2);
    for (const sign of signs) m.inset(x+sign*(w*.5+1),z-d*.19,15,34,32,coals,sign>0 ? 1:3);
    m.roof(x,z-d*.12,64,w,d*.76,29);
    m.box(bx,bz-22,0,size,size,67,fire,brick);
    m.inset(bx+size*.5+.7,bz-22,13,size*.58,size*.58,coals,1);
    m.box(bx,bz-22,67,size+4,size+4,7,masonry,masonry,shade,true);
    chimney(m,bx,bz-22,size,74,103);
    chimney(m,x+w*.25,z-d*.14,45,63,70);
    const px=x+w*.34;
    m.box(px,z+d*.33,0,w*.29,d*.32,41,coals,masonry,0xffffff,true);
    m.gable(px,z+d*.29,41,w*.34,d*.54,22,masonry);
    m.inset(px,z+d*.57,45,13,12,arms);
}

function academy(m,{x,z,w,d},dome) {
    // Library cloisters frame a high octagonal reading room. The observatory
    // and lantern remain visible from behind, even at the overview angle.
    const r=(dome?.w || w*.4)*.54, dz=dome?.z ?? z+d*.37;
    m.box(x,z,0,w,d,13,masonry,masonry,shade,true);
    m.box(x,z,13,w-6,d-6,m.distant?72:64,library,windows,0xffffff,m.distant);
    if(!m.distant) m.box(x,z,77,w,d,8,masonry,masonry,shade,true);
    m.box(x,z-d*.16,85,w*.88,d*.67,45,windows,windows);
    m.inset(x,z-d*.5-1,20,60,55,library,2);
    m.inset(x,z-d*.5-1,85,42,42,clockFace,2);
    m.roof(x,z-d*.16,130,w*.9,d*.7,39);
    for(const sign of signs) {
        const px=x+sign*w*.41;
        m.box(px,z+d*.31,76,45,49,41,glass,windows);
        m.gable(px,z+d*.31,117,54,55,34,masonry);
        if(!m.distant) for(const t of [.22,.467]) {
            m.box(x+sign*w*t,z+d*.5,12,11,13,66,masonry);
        }
    }
    const sides=m.distant?6:8;
    m.round(x,dz,0,r,r*.93,83,sides,windows);
    m.round(x,dz,83,r*.93,r*.93,m.distant?67:57,sides,glass);
    if(!m.distant) m.round(x,dz,140,r*.93,r*1.1,10,sides,masonry,shade);
    m.round(x,dz,150,r*1.12,r*.92,38,sides,shingles);
    m.round(x,dz,188,r*.92,r*.38,28,sides,shingles);
    m.round(x,dz,216,r*.4,r*.4,18,sides,windows);
    m.crown(x,dz,234,r*.5,31);
    m.inset(x,dz+r*.918,5,45,50,door);
    m.disc(x,dz+r*.9,107,25,clockFace);
    for(let i=0;i<(m.distant?1:3);i++) m.box(x,dz+r+i*5,0,57+i*6,11,9-i*3,masonry,masonry,0xffffff,true);
}

function shipyard(m,{x,z,w,d},dock) {
    // The boat shed is open on the water side, with a hull on its slip.
    m.box(x,z,0,w,d,11,planks,planks,shade,true);
    m.box(x,z-d*.41,11,w,d*.18,71,nets,planks);
    for(const sign of signs) {
        const px=x+sign*w*.44;
        m.box(px,z,11,w*.12,d,71,planks,nets);
        m.timber(px,z+d/2,11,10,12,74);
    }
    m.gable(x,z,82,w+13,d+14,60,m.row===0?frame:masonry);
    m.disc(x,z+d/2+8,102,19,arms);
    m.inset(x,z-d/2-1,12,w*.72,70,nets,2);
    const tip=[x,56,z+d*.79];
    const keel=[x,20,z+d*.58];
    m.panel([[x-39,37,z+d*.27],tip,[x+39,37,z+d*.27]],planks,0xeac09b);
    m.panel([[x-39,37,z+d*.27],[x+39,37,z+d*.27],[x+39,37,z-d*.25],[x-39,37,z-d*.25]],planks,0xeac09b);
    if(!m.distant) {
        for(let i=-1;i<=1;i++) m.timber(x,z+i*21,37.5,76,6,4,beam);
        m.timber(x,tip[2],43,6,6,25,m.trim);
    }
    for(const sign of signs) {
        const end=[x+sign*39,37,z+d*.27];
        const foot=[x+sign*28,12,z+d*.25];
        m.panel([foot,keel,tip,end],planks);
        m.panel([[end[0]+sign,end[1]-8,end[2]],[x,48,tip[2]+2],[x,56,tip[2]+2],[end[0]+sign,37,end[2]]],null,m.cloth);
        m.panel([[x+sign*28,12,z-d*.25],foot,end,[x+sign*39,37,z-d*.25]],planks);
    }
    if(!dock) return;
    const px=dock.x, pz=dock.z;
    m.box(px,pz,0,dock.w,dock.d,12,planks,planks,shade,true);
    for(const a of signs) for(const b of signs) {
        m.box(px+a*dock.w*.45,pz+b*dock.d*.45,0,10,10,26,planks,planks,shade,true);
    }
    m.box(px+17,pz+15,12,29,30,30,nets,planks,0xffffff,true);
    // Harbour crane, hanging tackle and pennant.
    const crane=px-6, back=pz-19;
    m.box(crane,back,12,16,16,112,planks);
    m.box(crane,back+24,110,15,99,10,planks,planks,0xffffff,true);
    if(!m.distant) {
        m.disc(crane+9,back,74,14,gear,1);
        m.box(crane,back+65,106,18,12,16,planks,planks,shade,true);
    }
    for(const sign of signs) {
        const a=crane+sign*6;
        m.panel([[a,52,back],[a,65,back],[a,111,back+54],[a,111,back+67]],null,beam);
        m.panel([[a,57,back+64],[a,57,back+66],[a,110,back+66],[a,110,back+64]],null,oak);
    }
    m.box(crane,back+65,43,20,20,19,nets,planks,0xffffff,true);
    m.pennant(crane,back,123,44);
}

export function buildingModel(building,parts,style,team,distant=false) {
    const m=new Panels(style,team,distant);
    const plan=parts.map(({x,y,width:w,height:d,name})=>({
        name,w,d,x:x+w/2-building.x-building.width/2,z:y+d/2-building.y-building.height/2
    }));
    const [main,secondary]=plan;
    switch(building.type) {
        case 'townCenter':
        case 'town-center': capital(m,plan); break;
        case 'barracks': barracks(m,main,secondary); break;
        case 'archeryRange': range(m,main,secondary); break;
        case 'craftery': workshop(m,main,secondary); break;
        case 'blacksmith': smithy(m,main,secondary); break;
        case 'university': academy(m,main,secondary); break;
        case 'navy': shipyard(m,main,secondary); break;
        case 'defenseTower': {
            const {x,z,w,d}=main, r=Math.min(w,d)*.51;
            watch(m,x,z,0,r,164,true);
            m.box(x,z+r*.92,0,43,15,44,door,masonry,0xffffff,true);
            m.banner(x,z+towerFace(m,r,67/164),104,28);
            const offset=towerFace(m,r,57/164,true);
            for(const sign of signs) m.inset(x+sign*offset,z,57,22,32,slit,sign>0?1:3,shade,
                towerFace(m,r,89/164,true)-offset);
            m.inset(x,z-towerFace(m,r,66/164),66,27,33,arms,2,
                towerFace(m,r,99/164)-towerFace(m,r,66/164));
            break;
        }
        case 'house': cottage(m,main); break;
    }
    return m.finish();
}

export function bridgeModel(length,width) {
    const m=new Panels('clan');
    m.box(0,0,1,length,width,12,planks,planks,0xffffff,true);
    for(const sign of signs) {
        const z=sign*(width/2-4);
        m.timber(0,z,22,length,5,5);
        for(const end of signs) m.timber(end*(length/2-4),z,12,7,7,17,oak);
    }
    return m.finish();
}

// The icon bake and live renderer share a material. Animate the painted
// wheel discs and embers in the vertex shader without separate mesh updates.
export function architectureMaterial(map,clock={value:0}) {
    const material=new THREE.MeshLambertMaterial({map,side:THREE.DoubleSide});
    material.onBeforeCompile=shader=>{
        shader.uniforms.windTime=clock;
        const {cols,rows,pitch,inset}=atlasGrid;
        shader.uniforms.grid={value:new THREE.Vector2(cols,rows)};
        shader.uniforms.border={value:inset/pitch};
        shader.vertexShader=`
            attribute float wind;
            attribute vec2 span;
            attribute vec4 pigment;
            varying vec4 panelColor;
            uniform float windTime;
        `+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            panelColor = pigment;
            vMapUv *= span;
            if (pigment.a == ${gear+1}.0) {
                float phase = windTime * 0.36;
                float s = sin(phase), c = cos(phase);
                vMapUv = mat2(c,s,-s,c) * (vMapUv - 0.5) + 0.5;
            }
            if (pigment.a == ${fire+1}.0 || pigment.a == ${coals+1}.0) {
                float glow = 0.16 * sin(7.0*windTime) + 0.09 * sin(17.0*windTime + position.x);
                panelColor.rgb *= vec3(1.19 + glow,1.08 + glow,1.0);
            }
            if (wind > 0.0) transformed.z += wind * 5.0 * sin(windTime * 4.0 + position.y * 0.09);
            #ifdef USE_INSTANCING
                if (pigment.a == ${grille+1}.0) vMapUv.y *= instanceMatrix[1].y;
            #endif
        `);
        // Take derivatives before wrapping. Otherwise the texture seams turn
        // into dark mip stripes at grazing angles. Never sample outside a tile.
        shader.fragmentShader=`
            varying vec4 panelColor;
            uniform vec2 grid;
            uniform float border;
        `+shader.fragmentShader.replace('#include <map_fragment>',`
            vec3 tint = panelColor.rgb;
            vec2 tileScale = (1.0 - 2.0 * border) / grid;
            vec2 dx = dFdx(vMapUv) * tileScale;
            vec2 dy = dFdy(vMapUv) * tileScale;
            if (panelColor.a > 0.5) {
                float id = floor(panelColor.a - 0.5);
                vec2 offset = vec2(mod(id,grid.x),grid.y-1.0-floor(id/grid.x));
                vec2 coord = (offset+border)/grid + fract(vMapUv)*tileScale;
                vec3 paint = textureGrad(map,coord,dx,dy).rgb;
                if (id == ${shields}.0) {
                    // Keep the metal trim, artwork and oak in the painting.
                    // Only the red heraldic dye picks up the local cloth colour.
                    float dye = smoothstep(0.38,0.82,(paint.r-3.0*paint.g)/max(paint.r,0.025));
                    paint = mix(paint,tint*paint.r*2.7,dye);
                    tint = vec3(1.0);
                }
                diffuseColor.rgb *= paint;
            }
            diffuseColor.rgb *= tint;
        `);
    };
    return material;
}
