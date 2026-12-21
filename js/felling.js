// How a tree answers the axe: a shiver at each blow, then the fall, toward the side it was cut from.
const Felling = (() => {
    const trees = new WeakMap();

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

    return { strikeTree, treePose };
})();

if (typeof module !== 'undefined') module.exports = Felling;
