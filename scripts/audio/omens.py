"""Disasters and curses, and what they do to people: storms, droughts, the witch's bargains.
Cut from the CC0 recordings listed in docs/audio.md.

    python scripts/audio/omens.py /path/to/recordings /path/to/instruments
"""
import json
import subprocess
import sys
from pathlib import Path
import numpy as np
import calls
import foley
from foley import hits, loop, mix, shape, take, gusts
from pack import OUT, RATE, pack

B, C, D = 'breaking/x/', 'creature/x/', 'creature2/x/'


def find(folder, name):
    """A file somewhere under an unpacked sound pack."""
    return str(next((foley.SOURCE / folder).rglob(name)).relative_to(foley.SOURCE))


def swell(pcm, rise, fall):
    t = np.arange(len(pcm)) / RATE
    return pcm * np.minimum(1, t / rise) ** 1.5 * np.minimum(1, (t[-1] - t) / fall) ** 1.5


def omens():
    clips = {}
    rumble = foley.read('rumble/rumble.wav')
    quake = take('earthquake/shake.flac', lp=1400)
    level = lambda pcm: pcm / np.max(abs(pcm))
    # A storm gathers: wind out of nowhere over a low growl.
    wind = foley.brown(3.6, 900)
    clips['gather'] = mix((swell(level(shape(wind, hp=160)), 1.6, 1.4), 0, .8), (swell(level(shape(rumble[:round(3.6 * RATE)], lp=300)), 1.2, 1.5), 0, 1))
    # The ground groans under the volcano.
    clips['tremor.0'] = swell(level(quake[:round(3.8 * RATE)]), .5, 1.5)
    clips['tremor.1'] = swell(level(shape(quake, rate=.75)[:round(3.8 * RATE)]), .7, 1.7)
    # People near a bolt cry out together.
    crowd = foley.read('crowd/crowd_shouting.ogg')
    for i, at in enumerate((2.5, 9, 15.5, 21)):
        clips[f'panic.{i}'] = swell(level(shape(crowd[round(at * RATE):round((at + 2.1) * RATE)], rate=1.04, hp=180)), .07, .9)
    # Dry throats, and sleepers under the Leaden Sleep.
    for i, pcm in enumerate([take(find('creature', f'cough_0{n}.ogg'), hp=110, length=1.6) for n in (1, 2, 3)] + [take('cough/old-man-cough.flac', start=2.4, hp=110, length=2)]):
        clips[f'cough.{i}'] = pcm
    clips['snore.0'] = take(find('creature', 'snore.ogg'), hp=70, length=3.4)
    clips['snore.1'] = take(find('creature2', 'snore_02.ogg'), hp=70, length=3.4)
    # Earth splitting as it dries.
    for i in (1, 2, 3):
        clips[f'parch.{i - 1}'] = mix((take(find('breaking', f'bfh1_rock_breaking_0{i}.ogg'), rate=.9, hp=140, length=1.2), 0, 1),
                                      (take(find('breaking', f'bfh1_rock_falling_0{i}.ogg'), rate=1.2, hp=900, length=1.2), .12, .5))
    # Woodworm: timber creaking from within while something gnaws.
    creak = foley.read('creak/tree_creak.flac')
    rng = np.random.default_rng(23)
    tick = take(find('breaking', 'bfh1_wood_hit_01.ogg'), rate=2.6, hp=1500, length=.05)
    for i, at in enumerate((.2, 3.2)):
        bites = [(tick, t, .22 * rng.uniform(.5, 1)) for t in np.cumsum(rng.uniform(.035, .11, 26))]
        clips[f'gnaw.{i}'] = mix((level(shape(creak[round(at * RATE):round((at + 2.6) * RATE)], rate=.85)), 0, .9), *bites)
    # Blunted Iron: an edge ringing out false.
    clips['blunt'] = mix(*((calls.note('plate', -5 - i * 2, 1.2), i * .17, 1 - i * .2) for i in range(4)))
    # Leaden Sleep: glasses sinking.
    clips['sleep'] = mix(*((swell(calls.note('glass', 86 - i * 3, 1.6), .12, .9), i * .3, 1) for i in range(5)))
    return clips


def parched():
    """The air over dry land: cicadas and a hot breeze."""
    song = shape(foley.read('cicada/cicada.wav'), hp=1200)
    song /= np.sqrt(np.mean(song ** 2))
    air = gusts(shape(foley.brown(40, 2600), hp=250), 40)
    air /= np.sqrt(np.mean(air ** 2))
    pcm, pad = loop(song[:round(30 * RATE)] * .7 + air[:round(30 * RATE)] * .5, 22, 3), 4800
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-codec:a', 'libmp3lame', '-b:a', '48k', str(OUT / 'ambience/parched.mp3')],
                   input=np.clip(np.concatenate([pcm[-pad:], pcm, pcm[:pad]]), -1, 1).astype('<f4').tobytes(), check=True)
    path = OUT / 'ambience/index.json'
    index = json.loads(path.read_text()) | {'parched': [round(pad / RATE, 5), round(len(pcm) / RATE, 5)]}
    path.write_text(json.dumps(index, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    foley.SOURCE, calls.SOURCE = Path(sys.argv[1]), Path(sys.argv[2])
    pack('omens', omens())
    parched()
