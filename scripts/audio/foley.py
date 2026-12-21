"""Recorded foley and ambience, cut from CC0 sound packs. See docs/audio.md for the
packs, where each one goes and the build steps."""
import json
import subprocess
import sys
from pathlib import Path
import numpy as np
from scipy import signal
from pack import RATE, OUT, pack

SOURCE = None
rng = np.random.default_rng(1207)


def read(rel):
    """Decode any file to mono float samples at RATE."""
    path = SOURCE / rel
    if not path.exists():
        raise SystemExit(f'Missing source {path}. docs/audio.md lists the packs.')
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-i', str(path), '-ac', '1', '-ar', str(RATE),
                          '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, '<f4').astype(np.float64)


def shape(pcm, rate=1.0, hp=None, lp=None, gain=1.0):
    if rate != 1.0:
        up = 1000
        pcm = signal.resample_poly(pcm, up, round(up * rate))
    if hp:
        pcm = signal.sosfilt(signal.butter(2, hp, 'highpass', fs=RATE, output='sos'), pcm)
    if lp:
        pcm = signal.sosfilt(signal.butter(2, lp, 'lowpass', fs=RATE, output='sos'), pcm)
    return pcm * gain


def trim(pcm, floor=.02, tail=.12):
    """Cut leading and trailing quiet and fade the ends."""
    level = np.max(abs(pcm)) or 1
    loud = np.flatnonzero(abs(pcm) > floor * level)
    pcm = pcm[max(0, loud[0] - 48):loud[-1] + round(tail * RATE)]
    fade = min(len(pcm) // 3, round(.04 * RATE))
    pcm[-fade:] *= np.linspace(1, 0, fade) ** 2
    return pcm


def take(rel, start=0.0, length=None, floor=.02, **kw):
    pcm = read(rel)[round(start * RATE):]
    if length:
        pcm = pcm[:round(length * RATE)]
    return trim(shape(pcm, **kw), floor)


def hits(rel, count, gap=.09, length=.5, skip=0, **kw):
    """The loudest separate strikes in a recording of many."""
    pcm = shape(read(rel), **kw)
    env = signal.sosfiltfilt(signal.butter(2, 30, fs=RATE, output='sos'), abs(pcm))
    peaks, _ = signal.find_peaks(env, distance=round(gap * 4 * RATE), height=.25 * env.max())
    peaks = sorted(peaks[skip:], key=lambda p: -env[p])[:count]
    out = []
    for p in sorted(peaks):
        begin = p
        while begin > 0 and env[begin] > .08 * env[p] and p - begin < .08 * RATE:
            begin -= 1
        out.append(trim(pcm[max(0, begin - 24):begin + round(length * RATE)].copy()))
    return out


def mix(*layers):
    """(pcm, at seconds, gain) layers summed into one clip."""
    end = max(round(at * RATE) + len(pcm) for pcm, at, _ in layers)
    out = np.zeros(end)
    for pcm, at, gain in layers:
        start = round(at * RATE)
        out[start:start + len(pcm)] += pcm * gain
    return trim(out, .01)


def brown(seconds, cutoff):
    noise = np.cumsum(rng.normal(size=round(seconds * RATE)))
    noise = signal.sosfilt(signal.butter(2, [12, cutoff], 'bandpass', fs=RATE, output='sos'), noise)
    return noise / np.max(abs(noise))


K = 'kenney-rpg/OGG/'
MW = 'metal-wood/'
R80 = 'rpg80/'
CR = 'creature80/'
WOW = 'weapon-on-weapon/'
WT = 'weapon-textures/'
AMB = 'australwaves/AustralWaves_CC0_Ambience_Pack/'


def battle():
    clips = {}
    clashes = [take(f'sword-clash/sword_clash.{i}.ogg') for i in (1, 3, 6, 9)]
    clashes += hits(WOW + 'Axe Norse Sword Blade on Blade.wav', 2, length=.45)
    clashes += hits(WOW + 'Sabre Norse Sword Blade on Blade.wav', 2, length=.45)
    for i, pcm in enumerate(clashes):
        clips[f'clash.{i}'] = pcm
    for i, n in enumerate((7, 9, 4, 8)):
        clips[f'swing.{i}'] = take(f'swishes/swish-{n}.wav', rate=.92)
    for i, n in enumerate((1, 2, 3)):
        clips[f'flesh.{i}'] = mix((take(R80 + f'blade_0{n}.ogg', lp=4500), 0, .7),
                                  (take(K + 'dropLeather.ogg', rate=.8), 0, .8))
    bows = hits(WT + 'English Longbow Shoot.wav', 2, length=.35) + hits(WT + 'Scythian Recurve Shoot.wav', 2, length=.35)
    for i, pcm in enumerate(bows):
        clips[f'bow.{i}'] = pcm
    for i, pcm in enumerate(hits(WT + 'Crossbow Shoot.wav', 2, length=.4)):
        clips[f'crossbow.{i}'] = pcm
    for i, n in enumerate((1, 5, 9, 13)):
        clips[f'arrowHit.{i}'] = take(f'wood-cracks/impactwood{n:02d}.mp3.flac', length=.35, hp=500)
    swoosh = take('swishes/swish-9.wav', rate=.55)
    clips['launch.0'] = mix((take(K + 'creak1.ogg', rate=.85), 0, .8), (take(MW + 'wood_slam_01.ogg', rate=.8), .3, 1), (swoosh, .33, .7))
    clips['launch.1'] = mix((take(K + 'creak3.ogg', rate=.75), 0, .8), (take(MW + 'wood_hit_04.ogg', rate=.7), .22, 1), (swoosh, .25, .7))
    wall = take('naval/cannon_hit_wall_1.ogg', length=1.6)
    clips['smash.0'] = wall
    clips['smash.1'] = mix((take(MW + 'wood_breaking_01.ogg', rate=.85), 0, 1), (take(R80 + 'stones_03.ogg'), .05, .8))
    clips['smash.2'] = mix((take(MW + 'wood_breaking_02.ogg', rate=.8), 0, 1), (take(R80 + 'stones_01.ogg', rate=.85), .04, .9))
    raw = read('death-grunts/death pain grunts.wav')
    for i, (a, b) in enumerate(((.45, 1.95), (3.9, 6.1), (10.0, 12.4), (14.4, 16.1), (17.4, 18.7), (20.3, 22.3))):
        clips[f'death.{i}'] = trim(shape(raw[round(a * RATE):round(b * RATE)].copy(), hp=90), .03)
    for i in range(6):
        clips[f'hurt.{i}'] = take(f'strain/slightscream-{i + 1:02d}.flac', hp=110)
    clips['sink'] = take('naval/ship_destroyed_short.ogg', length=3.6)
    clips['splash'] = take('naval/cannon_miss_1.ogg', start=.25, length=1.3)
    return clips


def work():
    clips = {}
    chops = [take(K + 'chop.ogg'), take(R80 + 'wood_01.ogg', rate=.85), take(R80 + 'wood_03.ogg', rate=.8)]
    chops += hits('tree-chop/chop-tree-fall.ogg', 1, length=.4)
    for i, pcm in enumerate(chops):
        clips[f'chop.{i}'] = pcm
    clips['treeFall'] = take('tree-chop/chop-tree-fall.ogg', start=.35)
    picks = hits('mining/mining_1.ogg', 3, length=.42, hp=180) + [take('rock-break/rock_break_0.ogg')]
    for i, pcm in enumerate(picks):
        clips[f'mine.{i}'] = pcm
    for i, n in enumerate(('clink1', 'ping')):
        clips[f'gold.{i}'] = mix((picks[i], 0, .8), (take(f'workshop/workshop - {n}.wav', length=.6, hp=900), .01, .5))
    for i, name in enumerate(('wood_hammer_01', 'wood_hammer_02', 'hammer_02', 'hammer_04')):
        clips[f'hammer.{i}'] = take(MW + name + '.ogg')
    for i, name in enumerate(('steps/leaves01.ogg', 'steps/leaves02.ogg', K + 'cloth2.ogg')):
        clips[f'reap.{i}'] = take(name, hp=250)
    for i, name in enumerate(('knifeSlice', 'knifeSlice2')):
        clips[f'butcher.{i}'] = take(K + name + '.ogg', rate=.85)
    clips['deposit.wood'] = take(R80 + 'item_wood_01.ogg')
    clips['deposit.stone'] = take(R80 + 'item_stone_01.ogg')
    clips['deposit.gold'] = take('gold-sack/gold_sack.wav', length=1.1)
    clips['deposit.food'] = take(K + 'dropLeather.ogg')
    clips['foundation'] = mix((take(MW + 'wood_slam_01.ogg'), 0, 1), (take(MW + 'wood_falling_01.ogg'), .14, .7))
    quake = take('earthquake/shake.flac', lp=900)
    rubble = take('naval/cannon_hit_wall_1.ogg', start=.0, length=2.4)
    clips['collapse.0'] = mix((take(MW + 'wood_breaking_01.ogg', rate=.75), 0, 1), (take(R80 + 'stones_02.ogg'), .12, .9))
    clips['collapse.1'] = mix((take(MW + 'wood_breaking_02.ogg', rate=.7), 0, 1), (rubble, .08, .85), (quake[:round(1.6 * RATE)], 0, .6))
    clips['collapse.2'] = mix((quake[:round(3.2 * RATE)], 0, .9), (rubble, .1, 1), (take(MW + 'wood_breaking_01.ogg', rate=.6), .35, .9),
                              (take(R80 + 'stones_03.ogg', rate=.8), .8, .9))
    return clips


def wild():
    clips = {}
    clips['roar.0'] = take('bear/ogg/bear_01.ogg')
    clips['roar.1'] = take('bear/ogg/bear_02.ogg')
    clips['bellow.0'] = take('camel/ogg/camel_01.ogg', length=2.2, rate=.8)
    clips['bellow.1'] = take(CR + 'grunt_01.ogg', rate=.62, lp=2500)
    clips['grunt.0'] = take(CR + 'grunt_02.ogg', rate=.85)
    clips['grunt.1'] = take(CR + 'grunt_04.ogg', rate=.9)
    clips['bleat.0'] = take(CR + 'cute_03.ogg', rate=.8)
    clips['bleat.1'] = take(CR + 'cute_02.ogg', rate=.75)
    clips['cry.0'] = take(CR + 'hurt_01.ogg', rate=.9)
    clips['cry.1'] = take(CR + 'hurt_03.ogg', rate=.8)
    birds = read('birds/birds-isaiah658_0.ogg')
    for i, (a, b) in enumerate(((1.46, 3.2), (8.19, 9.68), (12.52, 13.92))):
        clips[f'bird.{i}'] = trim(birds[round(a * RATE):round(b * RATE)].copy())
    clips['gull.0'] = take('seagulls/Seagull Ambient 1.wav', length=2.2)
    clips['gull.1'] = take('seagulls/Seagull Ambient 4.wav')
    return clips


def loop(pcm, seconds, start, overlap=1.5):
    """A seamless loop: the end is cross-faded into the beginning."""
    n, x = round(seconds * RATE), round(overlap * RATE)
    part = pcm[round(start * RATE):round(start * RATE) + n + x].copy()
    t = np.linspace(0, np.pi / 2, x)
    part[:x] = part[:x] * np.sin(t) + part[n:n + x] * np.cos(t)
    part = part[:n]
    return part / np.sqrt(np.mean(part ** 2)) * .12


def ambience():
    beds = {}
    beds['wind'] = loop(shape(read('park/park_ambience_wind.wav'), hp=90), 24, 30)
    beds['gale'] = loop(shape(read('park/park_ambience_wind.wav'), rate=.8, hp=60, lp=5000), 24, 70)
    river = read(AMB + '02_River_High_Flow.mp3')
    beds['river'] = loop(shape(river, lp=3800), 22, 60)
    # A waterfall: the river's rush over the same river slowed into a deep roar.
    near, deep = river[round(200 * RATE):round(240 * RATE)], river[round(100 * RATE):round(125 * RATE)]
    beds['falls'] = loop(shape(near, lp=3000) + shape(deep, rate=.6, lp=900, gain=1.4)[:len(near)], 22, 2)
    beds['birds'] = loop(shape(read('park/park_ambience_birds.wav'), hp=300), 26, 40)
    beds['surf'] = loop(read(AMB + '05_Ocean_Surf_Chuburna.mp3'), 26, 80)
    beds['night'] = loop(read(AMB + '09_Night_River_Crickets_Frogs.mp3'), 24, 30)
    beds['autumn'] = loop(read(AMB + '08_Autumn_Forest_Morasko.mp3'), 24, 30)
    beds['jungle'] = loop(read(AMB + '04_Rainforest_Night_Guatemala.mp3'), 24, 60)
    fire = read(AMB + '07_Fire_After_Rain_Forest.mp3')
    beds['fire'] = loop(fire, 20, 20)
    rumble = brown(40, 140) * .6 + shape(fire, rate=.55, lp=1800, gain=1.6)[:round(40 * RATE)]
    beds['lava'] = loop(rumble, 22, 4)
    (OUT / 'ambience').mkdir(exist_ok=True, parents=True)
    index = {}
    pad = 4800
    for name, pcm in beds.items():
        # Two loop lengths of the same audio: the browser loops between the points
        # in the middle, clear of any encoder padding at either end.
        body = np.concatenate([pcm[-pad:], pcm, pcm[:pad]])
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-',
                        '-codec:a', 'libmp3lame', '-b:a', '48k', str(OUT / 'ambience' / (name + '.mp3'))],
                       input=np.clip(body, -1, 1).astype('<f4').tobytes(), check=True)
        index[name] = [round(pad / RATE, 5), round(len(pcm) / RATE, 5)]
        print('ambience', name, index[name][1], 'seconds', flush=True)
    (OUT / 'ambience' / 'index.json').write_text(json.dumps(index, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    SOURCE = Path(sys.argv[1])
    pack('battle', battle())
    pack('work', work())
    pack('wild', wild())
    ambience()
