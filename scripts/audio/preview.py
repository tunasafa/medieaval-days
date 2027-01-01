"""Verify every compressed clip and assemble the short listening reel."""
import json
import subprocess
import numpy as np
from pack import OUT, RATE

PEOPLES = ('kingdom', 'emirate', 'iron-host', 'night-court', 'warlike-clan')
CLIPS = {
    **{name: {'-calls': ('base',), '': ('herald.base.0', 'worker.select.0', 'infantry.attack.0', 'ranged.move.0', 'rider.select.0', 'priest.select.0', f'chat.{i}.a', f'chat.{i}.b')}
       for i, name in zip((0, 2, 1, 2, 0), PEOPLES)},
    'signals': {'': ('catapult', 'ballista', 'warship')},
    'work': {'': ('chop.0', 'chop.2', 'treeFall', 'mine.1', 'gold.0', 'hammer.0', 'hammer.2', 'collapse.2')},
    'battle': {'': ('clash.0', 'flesh.1', 'clash.5', 'bow.0', 'arrowHit.1', 'launch.0', 'smash.0', 'death.2')},
    'omens': {'': ('gather', 'panic.0', 'cough.0', 'parch.1', 'sleep', 'snore.0', 'gnaw.0', 'tremor.0')},
    'wild': {'': ('bear.1', 'bison.0', 'goat.0', 'peafowl.0', 'wolf.0', 'loon.0')}
}


def read(name):
    raw = subprocess.check_output(['ffmpeg', '-loglevel', 'error', '-i', str(OUT/(name+'.mp3')),
                                   '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-'])
    pcm = np.frombuffer(raw, '<f4')
    times = json.loads((OUT/(name+'.json')).read_text())
    clips = {}
    end = 0
    for cue, (start, length) in times.items():
        assert abs(end-start) < .001 and length > .1
        end = start+length
        part = pcm[round(start*RATE):round(end*RATE)]
        assert abs(part).max() < .99, (name,cue,'clipped')
        # A crack or a bite is loud for a moment only
        assert np.sqrt(np.mean(part**2)) > .03 or abs(part).max() > .6, (name,cue,'quiet')
        assert abs(part[:100]).max() < .015 and abs(part[-100:]).max() < .015, (name,cue,'edge')
        clips[cue] = part
    assert abs(end-len(pcm)/RATE)<.01
    print(name,len(clips),'clips checked')
    return clips


if __name__ == '__main__':
    reel, same = [], {}
    for name, banks in CLIPS.items():
        for kind, cues in banks.items():
            bank = read(name + kind)
            if name in PEOPLES:
                assert same.setdefault(kind, bank.keys()) == bank.keys(), (name, kind)
            for key in cues:
                audio = bank[key]
                last = np.flatnonzero(abs(audio)>.004)[-1]
                reel.append(audio[:last+2000])
                reel.append(np.zeros(int(RATE*.12)))
        reel.append(np.zeros(int(RATE*.34)))
    audio = np.concatenate(reel)
    output = OUT.parents[1] / 'docs/audio-preview.mp3'
    subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(RATE),'-ac','1','-i','-',
                    '-codec:a','libmp3lame','-b:a','96k',str(output)],input=audio.astype('<f4').tobytes(),check=True)
    print(output,round(len(audio)/RATE,1),'seconds')
