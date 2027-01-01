"""What each people hears when something happens: its own calls on its own instruments.

Every note is a recording of a real instrument from two CC0 libraries, VCSL and VSCO 2 CE
(docs/audio.md); the tunes are written here. Valmere has trumpets and church bells, Shamsar
reeds, a plucked psaltery and hand drums, Ferrgard an anvil and low brass, Noctharn an organ,
a slow bell and singing glasses, Skarnvik a rough war horn, a bowed psaltery and hide drums.

    python scripts/audio/calls.py /path/to/instruments
"""
import re
import sys
from functools import lru_cache
from pathlib import Path
import numpy as np
import soundfile
from scipy import signal
from pack import RATE, pack, room

SOURCE = None
V, W = 'VSCO-2-CE/', 'VCSL/'
STRUCK, SKIN, BLOWN = W + 'Idiophones/Struck Idiophones/', W + 'Membranophones/Struck Membranophones/', W + 'Aerophones/Edge-blown Aerophones/'
PSALTERY = W + 'Chordophones/Zithers/Psaltery, Bowed and Plucked/'
GIANT = V + 'VSCO 1 Percussion/drums/other/ethnic/giant/'
# Pitched instruments: folder, which files, and the fade that ends a note.
PITCHED = {
    'trumpet': (V + 'Brass/Trumpet/sus', '_v3_', .09), 'blast': (V + 'Brass/Trumpet/stac', '_v3_rr1', .05),
    'horn': (V + 'Brass/F Horn/sus', '_v3_', .14), 'trombone': (V + 'Brass/Tenor Trombone/sus', '_v2_', .12),
    'tuba': (V + 'Brass/Tuba/sus', '_v3_', .14), 'lur': (V + 'Brass/OldTrombone/Buzz', '_v2_', .12),
    'reed': (V + 'Woodwinds/Oboe/Vib', '_v3_', .08), 'nip': (V + 'Woodwinds/Oboe/Stacc', '_v3_rr1', .05),
    'cello': (V + 'Strings/Cello Section/trem', '_v2_', .2), 'bass': (V + 'Strings/Solo Contrabass/SusNV', '_v3_', .2),
    'bow': (PSALTERY + 'LongBow', '', .15), 'pluck': (PSALTERY + 'Pluck', '', .3), 'harp': (W + 'Chordophones/Composite Chordophones/Folk Harp', '_v3_', .3),
    'organ': (BLOWN + 'Pipe Organ/Loud', '', .25), 'pipe': (BLOWN + 'Pipe Organ/Quiet', '', .25), 'flute': (BLOWN + 'Baroque Tenor Recorder/Sustain', '', .1),
    'bell': (STRUCK + 'Tubular Bells 1', '_f', .5), 'glass': (W + 'Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow', '', .3)
}
BEATEN = {
    'snare': SKIN + 'Snare Drum, Rope Tension/Low/RopeSnare_low_sn_Main_vl3_rr1.wav', 'tabor': SKIN + 'Snare Drum, Rope Tension/Low/RopeSnare_low_ns_Main_vl3_rr1.wav',
    'dum': SKIN + 'Darbuka/Darbuka_1_hit_vl2_rr1.wav', 'tek': SKIN + 'Darbuka/Darbuka_3_hit_vl2_rr1.wav', 'ka': SKIN + 'Darbuka/Darbuka_4_hit_vl2_rr2.wav',
    'frame': SKIN + 'Frame Drum/HDrumL_Hit_v3_rr1_Sum.wav', 'zill': STRUCK + 'Finger Cymbals/Fing_Cymb.wav',
    'anvil': STRUCK + 'Anvil/Anvil_Hit1_v3_rr1_Mid.wav', 'anvil2': STRUCK + 'Anvil/Anvil_Hit2_v3_rr1_Mid.wav', 'anvil3': STRUCK + 'Anvil/Anvil_Hit3_v2_rr1_Mid.wav',
    'plate': STRUCK + 'Brake Drum/BrakeDrum1_Hammer_v3_rr1_Mid.wav', 'kettle': SKIN + 'Bass Drum 1/BDrumNew_hit_v7_rr1_Sum.wav', 'thud': SKIN + 'Bass Drum 1/BDrumNew_hit_v5_rr1_Sum.wav',
    'hide': GIANT + 'mallet/EthnicLargeMallet_hit_ff_1.wav', 'hide2': GIANT + 'mallet/EthnicLargeMallet_hit_f_1.wav', 'stick': GIANT + 'sticks/EthnicLargeSticks_hit_f_1.wav',
    'chain': STRUCK + 'Ratchet/Ratchet1_Slow_rr1_Mid.wav'
}
STEPS = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}


@lru_cache(None)
def read(path):
    pcm, rate = soundfile.read(SOURCE / path, always_2d=True)
    pcm = signal.resample_poly(pcm.mean(axis=1), RATE, rate)
    loud = np.flatnonzero(abs(pcm) > .02 * np.max(abs(pcm)))
    pcm = pcm[max(0, loud[0] - 60):]
    return pcm / np.max(abs(pcm))


def heard(pcm, guess):
    """The pitch really sounding, near the guess or octaves from it: libraries number octaves differently."""
    part = pcm[2400:2400 + 12000]
    power = np.abs(np.fft.rfft(part * np.hanning(len(part)), 1 << 17))
    best = max(range(-2, 3), key=lambda o: sum(power[round(440 * 2 ** ((guess + 12 * o - 69) / 12) * k / RATE * (1 << 17))] / k ** .7 for k in (1, 2, 3, 4) if 440 * 2 ** ((guess + 12 * o - 69) / 12) * k < RATE / 2))
    return best


def sharp(pcm, key):
    """How many cents a recording sounds above its name; some are off, and a few are named wrongly."""
    part = pcm[3000:3000 + 9600]
    power, size = np.abs(np.fft.rfft(part * np.hanning(len(part)), 1 << 19)), (1 << 19) / RATE
    def strength(cents):
        pitch = 440 * 2 ** ((key - 69 + cents / 100) / 12) * size
        return sum(power[max(0, round(pitch * k) - 3):round(pitch * k) + 4].max() for k in range(1, 7) if pitch * k < 11000 * size)
    return max(range(-150, 151, 5), key=strength)


@lru_cache(None)
def keys(voice):
    folder, wanted, _ = PITCHED[voice]
    found = {}
    for path in sorted((SOURCE / folder).glob('*.wav')):
        name = re.search(r'_([A-G]#?)(-?\d)(?:_|\.|$)', path.name)
        if name and wanted in path.name:
            found.setdefault(STEPS[name[1]] + 12 * (int(name[2]) + 1), path.relative_to(SOURCE))
    assert found, voice
    votes = [heard(read(path), key) for key, path in found.items()]
    shift = 12 * max(set(votes), key=votes.count)
    return {key + shift + sharp(read(path), key + shift) / 100: path for key, path in found.items()}


def note(voice, pitch, seconds):
    if voice in BEATEN:
        pcm = read(BEATEN[voice])
        if pitch:
            pcm = signal.resample_poly(pcm, 1000, round(1000 * 2 ** (pitch / 12)))
        pcm, fade = pcm[:round(seconds * RATE)].copy(), .06
    else:
        have = keys(voice)
        near = min(have, key=lambda key: (abs(key - pitch), key))
        pcm = signal.resample_poly(read(have[near]), 1000, round(1000 * 2 ** ((pitch - near) / 12)))
        pcm, fade = pcm[:round(seconds * RATE)].copy(), PITCHED[voice][2]
    n = min(len(pcm) // 2, round(fade * RATE))
    pcm[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    return pcm / max(1e-6, np.sqrt(np.mean(pcm[:RATE // 2] ** 2))) * .2


def play(events, hall):
    """events: (at, voice, pitch in MIDI steps or a shift for drums, seconds, loudness)"""
    out = np.zeros(round(RATE * max(at + seconds for at, _, _, seconds, _ in events)) + 48)
    for at, voice, pitch, seconds, gain in events:
        pcm = note(voice, pitch, seconds)
        start = round(at * RATE)
        out[start:start + len(pcm)] += pcm[:len(out) - start] * gain
    return np.tanh(1.3 * room(out, *hall) / np.max(abs(out)) * .8)


def tune(voice, notes, gain=1, start=0):
    """(pitch, length[, gap to the next]) one after the other; None rests."""
    at, out = start, []
    for pitch, length, *gap in notes:
        if pitch is not None:
            out.append((at, voice, pitch, gap[0] if gap else length * 1.06, gain))
        at += length
    return out


def beat(pattern, step, kit, gain=.8, start=0, seconds=.5):
    """One letter a step, looked up in the kit; a dot rests, a capital strikes harder."""
    return [(start + i * step, kit[c.lower()], 0, seconds, gain * (1.25 if c.isupper() else .8)) for i, c in enumerate(pattern) if c != '.']


def valmere():
    d = {'s': 'snare', 't': 'tabor', 'k': 'kettle'}
    return (.5, .22), {
        'attack': tune('blast', [(69, .13), (69, .13), (74, .2), (69, .13), (76, .6)]) + beat('KssKss', .13, d, .6),
        'base': [(i * .34, 'bell', 74 if i % 2 == 0 else 69, 1.2, .95) for i in range(4)] + tune('trumpet', [(62, .3), (69, .8)], .7, .5),
        'wave': beat('KssKssKKss', .15, d, .6) + tune('horn', [(50, .5), (57, .9)], 1, .2),
        'loss': tune('horn', [(62, .35), (60, .35), (57, .9)], .9) + [(0, 'bell', 62, 1.5, .6)],
        'complete': tune('blast', [(74, .14), (78, .14), (81, .4)], .7) + [(.28, 'bell', 74, 1.1, .7)],
        'research': tune('flute', [(74, .18), (76, .18), (78, .18), (81, .6)], .8) + [(0, 'harp', 62, 1, .5), (.54, 'harp', 69, 1, .5)],
        'age': tune('trumpet', [(62, .3), (69, .3), (74, .2), (76, .2), (78, .95)]) + tune('horn', [(50, .6), (57, .4), (54, .95)], .6) + [(1, 'bell', 74, 1.5, .6), (1, 'kettle', 0, .8, .6)],
        'victory': tune('trumpet', [(69, .2), (74, .3), (73, .15), (74, .15), (78, .4), (76, .2), (81, 1.1)]) + tune('horn', [(57, .5), (62, .7), (61, .2), (62, 1.1)], .7) +
            beat('K..ssK..ssK', .14, d, .5) + [(1.4, 'bell', 74, 1.7, .7), (1.75, 'bell', 78, 1.3, .6)],
        'defeat': [(0, 'bell', 62, 2.3, 1), (1.1, 'bell', 62, 1.6, .7)] + tune('horn', [(65, .55), (62, .55), (57, 1.1)], .8, .2),
        'storm': beat('KKsKKs', .11, d, .6) + tune('horn', [(50, .4), (51, .4), (50, .8)], .9, .1) + [(.2, 'bell', 62, 1.4, .5)],
        'drought': tune('flute', [(69, .4), (67, .25), (65, .25), (62, 1)], .9) + [(0, 'bell', 62, 1.7, .45)],
        'curse': [(0, 'bell', 63, 1.6, .8), (.06, 'bell', 62, 1.6, .7)] + tune('horn', [(51, 1.2)], .7, .2),
        'blessing': [(i * .16, 'bell', p, 1.3, .7) for i, p in enumerate((74, 78, 81, 86))] + tune('flute', [(81, 1)], .4, .5)}


def shamsar():
    d = {'d': 'dum', 't': 'tek', 'k': 'ka', 'f': 'frame', 'z': 'zill'}
    # D E-flat F-sharp G A B-flat C: the bright and the dark side of a hijaz mode.
    return (.32, .14), {
        'attack': beat('DtktDtkt', .1, d, .8) + tune('reed', [(74, .15), (75, .1), (78, .2), (79, .1), (78, .5)]),
        'base': beat('DDtDDtDDt', .13, d, .9) + tune('reed', [(81, .25), (82, .12), (81, .25), (82, .12), (81, .55)], 1) + [(0, 'frame', -3, .9, .7), (.78, 'frame', -3, .9, .7)],
        'wave': beat('D.tkD.tkDtD', .12, d, .9) + beat('F...F...F', .12, d, .8) + tune('reed', [(62, .9)], .7, .4),
        'loss': tune('reed', [(75, .25), (74, .25), (72, .2), (70, .2), (69, .8)], .8) + [(0, 'frame', -5, 1, .8)],
        'complete': tune('pluck', [(74, .11, .8), (78, .11, .8), (79, .11, .8), (81, .3, 1)], .9) + beat('..tkD', .11, d, .6) + [(.44, 'zill', 0, .8, .35)],
        'research': tune('pluck', [(81, .13, .8), (79, .13, .8), (78, .13, .8), (75, .13, .8), (74, .2, 1), (86, .4, 1)], .95) + [(.72, 'zill', 0, .8, .35)],
        'age': beat('D.tkD.tkDtktD', .12, d, .8) + tune('reed', [(69, .24), (74, .24), (75, .12), (78, .24), (79, .12), (81, .85)], .95) + [(1, 'zill', 0, .9, .4), (1, 'frame', 0, .9, .8)],
        'victory': beat('DtkDtkDtDtkDtkDtD', .11, d, .8) + tune('reed', [(74, .22), (78, .11), (79, .22), (81, .22), (82, .11), (81, .22), (79, .11), (78, .22), (74, .11), (86, .8)], .95) +
            tune('pluck', [(62, .44, 1), (69, .44, 1), (67, .44, 1), (62, .5, 1.1)], .6) + [(0, 'zill', 0, .7, .35), (1.76, 'zill', 0, .9, .45)],
        'defeat': tune('reed', [(81, .45), (82, .15), (79, .3), (78, .3), (75, .3), (74, 1)], .9) + [(0, 'frame', -5, 1.1, .8), (1, 'frame', -5, 1.1, .7)],
        'storm': beat('FkkFkkFkkkk', .1, d, .9) + tune('reed', [(63, .5), (62, .9)], .9, .15),
        'drought': tune('reed', [(74, .5), (75, .2), (74, .3), (70, .2), (69, .8)], .75) + [(.0, 'zill', -5, .9, .2), (1, 'zill', -5, .9, .2)],
        'curse': tune('pluck', [(63, .18, 1), (62, .18, 1), (68, .18, 1), (62, .5, 1.2)], .9) + [(0, 'frame', -7, 1.2, .8)] + tune('reed', [(63, .9)], .5, .3),
        'blessing': tune('pluck', [(62, .09, 1), (66, .09, 1), (69, .09, 1), (74, .09, 1), (78, .09, 1), (81, .09, 1), (86, .4, 1.2)], .9) + [(.54, 'zill', 0, 1, .45)]}


def ferrgard():
    d = {'a': 'anvil', 'b': 'anvil2', 'c': 'anvil3', 'k': 'kettle', 'p': 'plate', 'h': 'thud'}
    return (.6, .2), {
        'attack': beat('AbcA.A', .15, d, .7) + beat('K..K.K', .15, d, .9) + tune('trombone', [(50, .28), (50, .17), (53, .75)], 1, .1),
        'base': beat('A.A.A.A', .18, d, .85) + beat('K.K.K.K', .18, d, .8) + tune('tuba', [(38, .5), (39, .9)], 1, .1),
        'wave': beat('H..H..HHH', .19, d, 1) + tune('tuba', [(33, .7), (38, 1)], .9, .2) + beat('........P', .19, d, .5),
        'loss': beat('P...K', .17, d, .8) + tune('tuba', [(41, .4), (38, .4), (33, .9)], .9, .1),
        'complete': beat('bcA', .15, d, .9, 0, 1.1) + [(.3, 'kettle', 0, .7, .7)],
        'research': beat('c.cb.A', .12, d, .7, 0, 1) + tune('trombone', [(50, .25), (57, .6)], .6, .3),
        'age': beat('A...A...A', .15, d, .6, 0, 1.1) + beat('K...K...K', .15, d, .9) + tune('trombone', [(45, .6), (50, .3), (53, .3), (57, .9)], 1) + tune('tuba', [(33, .6), (38, .6), (41, .9)], .7),
        'victory': beat('A.bcA.bcA.bcA', .15, d, .6, 0, .9) + beat('K...K...K...K', .15, d, .9) + tune('trombone', [(50, .3), (50, .15), (53, .15), (57, .6), (55, .3), (53, .3), (62, .9)], 1) +
            tune('tuba', [(38, .6), (41, .6), (43, .6), (38, .9)], .8),
        'defeat': beat('H.....H.....H', .16, d, .9, 0, .9) + tune('tuba', [(41, .7), (40, .5), (33, 1.2)], 1) + [(2, 'anvil3', -8, .8, .4)],
        'storm': beat('KkkKkkK', .12, d, .9) + tune('tuba', [(33, .5), (34, .9)], .9) + [(.7, 'plate', -4, .9, .6)],
        'drought': beat('p....p....p', .14, d, .5, 0, 1) + tune('trombone', [(50, .6), (48, .4), (45, .8)], .6),
        'curse': [(0, 'anvil', -11, 1.6, .9), (0, 'kettle', -3, 1, .8)] + tune('tuba', [(33, .5), (39, .8)], .8, .2),
        'blessing': beat('c..b..A', .13, d, .6, 0, 1.3) + tune('horn', [(50, .5), (57, .9)], .7, .1)}


def noctharn():
    d = {'k': 'thud'}
    return (1.1, .42), {
        'attack': tune('cello', [(50, .8), (51, .7)], 1) + [(0, 'bell', 62, 1.5, .8), (.4, 'bell', 68, 1.2, .7)] + tune('organ', [(38, 1.2)], .5, .2),
        'base': [(i * .42, 'bell', 62 + i % 2, 1.5, .95) for i in range(4)] + tune('organ', [(38, .8), (39, .9)], .7),
        'wave': beat('K..k..K..k', .16, d, .8) + tune('bass', [(38, .7), (39, 1)], 1) + [(.9, 'bell', 62, 1.2, .5)],
        'loss': tune('pipe', [(65, .4), (63, .4), (62, 1)], .9) + [(0, 'bell', 56, 1.8, .7)],
        'complete': [(0, 'glass', 74, 1.5, .8), (.16, 'harp', 74, 1, .7), (.32, 'harp', 77, 1, .7), (.48, 'harp', 81, 1, .7)],
        'research': [(0, 'glass', 70, 1.7, .8), (.1, 'harp', 62, 1, .6), (.27, 'harp', 68, 1, .6), (.44, 'harp', 74, 1, .6), (.61, 'bell', 74, 1.2, .5)],
        'age': tune('organ', [(50, .5), (53, .4), (56, .4), (57, 1.1)], .9) + tune('organ', [(38, 1.3), (33, 1.1)], .6) + [(0, 'bell', 62, 1.6, .6), (1.3, 'bell', 69, 1.4, .7)],
        'victory': tune('organ', [(62, .35), (65, .35), (64, .35), (69, .35), (74, 1.3)], .8) + tune('organ', [(38, .7), (45, .7), (38, 1.3)], .7) + [(0, 'bell', 62, 1.5, .6), (.7, 'bell', 69, 1.5, .6), (1.4, 'bell', 74, 1.5, .8)],
        'defeat': [(0, 'bell', 56, 2.7, 1), (1.2, 'bell', 55, 1.7, .8)] + tune('pipe', [(63, .7), (62, .6), (57, 1.3)], .7, .1),
        'storm': tune('cello', [(39, .6), (38, 1)], 1) + tune('organ', [(33, 1.5)], .6, .1) + beat('K.k.k', .11, d, .8),
        'drought': [(0, 'glass', 78, 1.7, .7), (.5, 'glass', 73, 1.4, .7)] + tune('bass', [(38, 1.7)], .6),
        'curse': [(0, 'bell', 63, 1.9, .8), (.05, 'bell', 57, 1.9, .7)] + tune('pipe', [(69, .3), (68, .3), (63, 1.1)], .7, .15),
        'blessing': [(0, 'glass', 74, 1.9, .8), (.3, 'glass', 81, 1.5, .6)] + tune('pipe', [(62, .35), (65, .35), (69, 1)], .7)}


def skarnvik():
    d = {'h': 'hide', 'g': 'hide2', 's': 'stick'}
    # The horn keeps to the few notes a long wooden horn can blow.
    return (.55, .2), {
        'attack': beat('HgHgHH', .13, d, 1) + tune('lur', [(50, .2), (57, .8)], 1, .05),
        'base': beat('HHgHHgHHg', .13, d, 1) + tune('lur', [(57, .28), (50, .2), (57, .28), (50, .2), (57, .6)], 1),
        'wave': beat('H.ssH.ssHHH', .14, d, 1) + tune('lur', [(45, 1.3)], 1, .2),
        'loss': tune('bow', [(81, .3), (79, .3), (77, .3), (74, .8)], .8) + beat('H....H', .17, d, .9),
        'complete': beat('ssH', .13, d, .9) + tune('bow', [(74, .14), (81, .14), (86, .6)], .7, .1),
        'research': tune('bow', [(74, .16), (77, .16), (79, .16), (81, .24), (79, .12), (74, .6)], .85) + beat('s..s..H', .14, d, .5),
        'age': beat('H..gH..gHgHgH', .12, d, 1) + tune('lur', [(50, .48), (57, .48), (62, 1)], 1) + tune('bow', [(74, .48), (81, .48), (86, 1)], .5),
        'victory': beat('H.gH.gHgH.gH.gHgH', .115, d, 1) + tune('lur', [(50, .46), (57, .46), (62, .46), (57, .46), (62, .7)], .9) +
            tune('bow', [(74, .23), (77, .115), (79, .23), (81, .345), (79, .115), (77, .23), (79, .23), (81, .345), (86, .8)], .7),
        'defeat': beat('H......H......H', .14, d, 1) + tune('lur', [(57, .6), (55, .5), (50, 1.1)], .8) + tune('bow', [(74, 1.1), (72, 1.1)], .4),
        'storm': beat('HggHggHggH', .1, d, 1) + tune('lur', [(45, .4), (57, .9)], .9, .1),
        'drought': tune('bow', [(81, .5), (80, .2), (77, .4), (74, .8)], .85) + beat('g.....g', .17, d, .7),
        'curse': beat('H...H', .2, d, 1) + tune('bow', [(75, .35), (74, .35), (68, .9)], .8, .05) + tune('lur', [(44, 1.1)], .6, .3),
        'blessing': beat('sssH', .09, d, .8) + tune('lur', [(50, .25), (57, .25), (62, .9)], .7, .2)}


if __name__ == '__main__':
    SOURCE = Path(sys.argv[1])
    for name, people in {'kingdom': valmere, 'emirate': shamsar, 'iron-host': ferrgard, 'night-court': noctharn, 'warlike-clan': skarnvik}.items():
        hall, calls = people()
        pack(name + '-calls', {key: play(events, hall) for key, events in calls.items()})
