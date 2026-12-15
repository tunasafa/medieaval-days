"""Original notification motifs and close-up sounds, rendered once at build time."""
import numpy as np
from scipy import signal
from pack import RATE, pack, room

rng = np.random.default_rng(907)
tau = 2*np.pi


def note(voice, hz, duration):
    t = np.arange(round(duration * RATE)) / RATE
    noise = rng.normal(size=t.size)
    vibrato = np.sin(tau*5*t)*np.minimum(1, 4*t)
    if voice == 'horn':
        # Two slightly detuned players. Breath precedes the stable pitch.
        f = hz*(1-.09*np.exp(-t*48)+.004*vibrato)
        phase = tau*np.cumsum(f)/RATE
        tone = sum(np.sin(phase*k)*weight + .39*np.sin(phase*k*1.006+.2)
                   for k, weight in enumerate([0, .64, .75, .37, .24, .12, .055]) if k)
        tone = np.tanh(.7*tone + .035*noise)
        env = (1-np.exp(-t*32))*np.minimum(1, (duration-t)/.11)**1.4
    elif voice in ('bell','steel','wood','string'):
        partials = {
            'bell': [(1,1),(2.01,.57),(2.42,.27),(3,.24),(4.15,.095),(5.4,.05)],
            'steel': [(1,.6),(1.54,.9),(2.68,.7),(3.4,.45),(4.17,.23)],
            'wood': [(1,1),(1.51,.44),(2.8,.4),(4.2,.13)],
            'string': [(1,1),(2.001,.45),(3.003,.26),(4.009,.12),(5.015,.08)]
        }[voice]
        tone = sum(np.sin(tau*hz*k*t)*weight*np.exp(-t*(k-1)*1.8/duration) for k,weight in partials)
        tone += .27*noise*np.exp(-120*t)
        env = (1-np.exp(-t*850))*np.exp(-5*t/duration)
    elif voice == 'drum':
        tone = np.sin(tau*hz*(t+.012*(1-np.exp(-54*t)))) + .42*np.sin(tau*hz*1.57*t)
        tone += .77*noise*np.exp(-88*t)
        env = (1-np.exp(-t*640))*np.exp(-6*t/duration)
    elif voice in ('wash','wind'):
        stream = signal.sosfilt(signal.butter(2,[hz,hz*3],btype='bandpass',fs=RATE,output='sos'),noise)
        tone = stream + .22*np.roll(stream,78)
        env = np.sin(np.pi*t/duration)**1.5
        if voice == 'wash':
            for start in rng.uniform(.025,duration*.75,55):
                u = np.maximum(0,t-start)
                tone += .12*np.sin(tau*rng.uniform(400,2000)*u*(1+u*5))*np.exp(-65*u)
    else:
        raise ValueError(voice)
    sound = tone*env
    return sound / np.max(abs(sound))


def score(*events):
    pcm = np.zeros(round(RATE*max(at+length for at,_,_,length,_ in events))+2)
    for at, voice, hz, length, volume in events:
        start = round(at*RATE)
        sound = note(voice,hz,length)
        pcm[start:start+len(sound)] += sound*volume
    return room(pcm, .20, .14)


def phrase(voice, pitches, beat, length, volume, start=0):
    return [(start+beat*i,voice,hz,length,volume) for i,hz in enumerate(pitches)]


if __name__ == '__main__':
    pack('signals', {
        'attack': score((0,'drum',94,.41,.83), *phrase('horn',[220,293.66],.24,.32,.78),
                        (.53,'horn',293.66,.59,1),(.53,'drum',89,.47,.68)),
        'base': score(*phrase('bell',[493.88]*3,.27,1.10,.88),(.04,'horn',123.47,1.1,.65),
                      (.52,'drum',77,.66,1)),
        'catapult': score(*phrase('wood',[134,151,131,157],.081,.19,.68),
                          (.24,'drum',76,.55,.92),(.34,'steel',461,.55,.64),(.4,'horn',146.83,.48,.42)),
        'ballista': score(*phrase('wood',[174,196,217],.067,.18,.7),
                          (.22,'string',220,.76,.98),(.23,'steel',672,.58,.67),(.29,'drum',108,.34,.57)),
        'warship': score((0,'wash',650,1.32,.62), (0,'drum',76,.54,.73),
                         (.09,'horn',110,.54,.88),(.46,'horn',164.81,.75,1),(.51,'bell',659.25,.84,.59)),
        'transport': score((0,'wash',500,1,.6),(.07,'wood',179,.25,.6),(.21,'bell',440,.88,.79),
                           (.4,'horn',146.83,.48,.5)),
        'fishing': score((0,'wash',810,.78,.56),*phrase('bell',[880,1108.73],.148,.59,.56,.05)),
        'infantry': score(*phrase('drum',[134,138,99],.112,.32,.95),(.22,'steel',647,.38,.38)),
        'ranged': score(*phrase('string',[293.66,440,587.33],.09,.47,.9),(.18,'wood',167,.25,.5)),
        'worker': score(*phrase('wood',[285,339],.116,.22,.59),(.14,'string',493.88,.45,.74)),
        'complete': score((0,'wood',160,.25,.74),(.145,'steel',521,.36,.53),(.26,'bell',659.25,.8,.67)),
        'research': score(*phrase('string',[392,493.88,587.33],.135,.69,.79),(.4,'bell',784,.83,.5)),
        'age': score(*phrase('horn',[196,293.66,392],.255,.42,.71),(.5,'bell',587.33,1.1,.54),
                     (.5,'drum',98,.61,.8)),
        'victory': score(*phrase('horn',[196,261.63,329.63,392],.215,.35,.74),
                         (.86,'horn',523.25,.95,.8),(.86,'horn',392,.93,.6),(.82,'bell',784,1.46,.63),
                         *phrase('drum',[98,121,103],.43,.57,.67)),
        'defeat': score((0,'bell',196,2.24,.86),(.22,'horn',233.08,.82,.59),(.9,'horn',146.83,1.19,.87)),
        'loss': score((0,'drum',85,.7,.9),(.04,'wash',219,.53,.58),*phrase('wood',[164,99,81],.11,.22,.74)),
        'click': score((0,'wood',472,.09,.7)),
        'order': score(*phrase('wood',[298,352],.061,.12,.8)),
        'ship': score((0,'bell',639,.35,.78),(.025,'wash',860,.24,.31)),
        'foundation': score(*phrase('wood',[138,188],.134,.25,.86)),
        'deposit': score(*phrase('steel',[770,987],.079,.17,.82)),
        'sword': score((0,'steel',827,.18,.74),(0,'wood',205,.09,.6)),
        'arrowFire': score((0,'wind',1690,.125,.6),(0,'string',276,.14,.53)),
        'arrow': score((0,'wood',245,.12,.71),(.02,'wind',2450,.085,.38)),
        'siegeFire': score((0,'wood',129,.19,.8),(.018,'wind',300,.35,.6)),
        'impact': score((0,'drum',72,.52,.86),(0,'wind',267,.21,.56)),
        'death': score((0,'wood',125,.22,.6),(.045,'wind',580,.17,.68)),
        'wave': score(*phrase('drum',[132,119,128,112,97],.13,.37,.76),
                      (.24,'horn',164.81,.94,.62))
    })
