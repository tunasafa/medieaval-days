"""Verify every compressed clip and assemble the short listening reel."""
import json
import subprocess
import numpy as np
from pack import OUT, RATE

SEQUENCE = {
    'kingdom': ('worker.select.0', 'ranged.move.1', 'infantry.attack.0'),
    'emirate': ('worker.gold', 'ranged.move.0', 'infantry.attack.0'),
    'iron-host': ('worker.build.0', 'ranged.select.0', 'infantry.attack.0'),
    'night-court': ('worker.select.0', 'ranged.move.0', 'infantry.attack.0'),
    'warlike-clan': ('worker.wood', 'ranged.move.0', 'infantry.attack.0'),
    'signals': ('attack', 'base', 'catapult', 'ballista', 'warship', 'research')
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
        assert np.sqrt(np.mean(part**2)) > .03, (name,cue,'quiet')
        assert abs(part[:100]).max() < .015 and abs(part[-100:]).max() < .015, (name,cue,'edge')
        clips[cue] = part
    assert abs(end-len(pcm)/RATE)<.01
    print(name,len(clips),'clips checked')
    return clips


if __name__ == '__main__':
    reel = []
    voice_keys = None
    for name, cues in SEQUENCE.items():
        bank = read(name)
        if name != 'signals':
            if voice_keys is None:
                voice_keys = bank.keys()
            assert voice_keys == bank.keys()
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
