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


NPS = 'nps/'
COM = 'commons/'
MED = 'med/'


def press(pcm, drive):
    """Soft compression, so sparse clicks and taps carry as well as a call."""
    pcm = pcm / np.max(abs(pcm))
    return np.tanh(drive * pcm) / np.tanh(drive)


def snort(seed):
    """A nasal alarm blast: a short burst of real breath noise through a nose-like band."""
    hiss = shape(read(COM + 'Alligatorhiss.ogg')[round((4 + seed) * RATE):round((4.4 + seed) * RATE)], hp=500, lp=3200)
    env = np.exp(-np.linspace(0, 7, len(hiss))) * np.minimum(1, np.linspace(0, 40, len(hiss)))
    blast = hiss * env
    return mix((blast, 0, 1), (blast[:len(blast) * 2 // 3], .26 + .05 * seed, .6))


def wild():
    """Real recordings of each kind of game and of the wild animals heard in the distance."""
    clips = {}
    # Bears: grizzlies in Yellowstone.
    for i, (at, length) in enumerate(((31.1, 2.0), (66.2, 3.0), (88.4, 3.0))):
        clips[f'bear.{i}'] = press(take(NPS + 'yell-YELLGrizzlyBearVocalizations20160520Android1.mp3', at, length, hp=60), 2)
    # Wild cattle: bison bulls in the rut.
    clips['bison.0'] = take(NPS + 'yell-YELLMM8K2005914Bison.mp3', 1.3, 1.7, hp=40)
    clips['bison.1'] = take(NPS + 'yell-YELLMM8K2005918Bison.mp3', 5.8, 1.8, hp=40)
    clips['bison.2'] = take(NPS + 'yell-YELLMM8K2005918Bison.mp3', 8.6, 1.8, hp=40)
    # Wapiti bugle; red deer and moose bellow lower, reindeer grunt.
    clips['bugle.0'] = take(NPS + 'yell-ElkBugle1.mp3', 2.0, 3.7, hp=150)
    clips['bugle.1'] = take(NPS + 'yell-ElkBugle2.mp3', 1.6, 3.7, hp=150)
    clips['stag.0'] = take(COM + 'Elkbellow.ogg', 0, 2.6, rate=.82, hp=60)
    clips['stag.1'] = take(COM + 'Elkbellow.ogg', 2.5, 3.0, rate=.9, hp=60)
    clips['moose.0'] = take(COM + 'Elkbellow.ogg', 0, 2.6, rate=.66, lp=1600)
    clips['moose.1'] = take(NPS + 'yell-YELLMM8K2005914Bison.mp3', 4.9, 1.0, rate=1.15, lp=1400)
    clips['reindeer.0'] = take(COM + 'Pig grunt - Erdie.ogg', rate=.6, lp=1800)
    clips['reindeer.1'] = take(NPS + 'yell-YELLMM8K2005914Bison.mp3', 4.9, 1.0, rate=1.35, lp=2200)
    # Boar: a wild boar growling and a pig's grunt brought down.
    clips['boar.0'] = take(COM + 'Boar.Grwls(1).ogg', .3, 1.4)
    clips['boar.1'] = take(COM + 'Boar.Grwls(1).ogg', 4.1, 1.4)
    clips['boar.2'] = take(COM + 'Pig grunt - Erdie.ogg', rate=.78, lp=3000)
    # Goats and wild sheep.
    for i, clip in enumerate(hits(COM + 'Herd of goats bleating.ogg', 3, gap=.35, length=1.1, hp=150)):
        clips[f'goat.{i}'] = clip
    clips['goat.3'] = take(COM + 'Goat in Antefasy.wav', hp=150)
    clips['sheep.0'] = take(COM + 'Sheep bleat.ogg', rate=.95, hp=120)
    clips['sheep.1'] = take(COM + 'Goat in Antefasy.wav', rate=.8, hp=100)
    # Birds of the hunt.
    clips['peafowl.0'] = take(COM + 'Pavo cristatus (call).ogg', .55, 1.1)
    clips['peafowl.1'] = take(COM + 'Pavo cristatus (call).ogg', 6.05, 1.1)
    clips['peafowl.2'] = take(COM + 'Indian Peafowl.ogg', 12.8, 1.4)
    for i, clip in enumerate(hits(COM + 'Greyjunglefowl.ogg', 2, gap=.6, length=1.8, hp=250)):
        clips[f'junglefowl.{i}'] = clip
    clips['capercaillie.0'] = press(take(COM + 'Auerhahn.ogg', 2.0, 3.0, hp=300), 6)
    clips['capercaillie.1'] = press(take(COM + 'Auerhahn.ogg', 9.0, 3.0, hp=300), 6)
    # An ostrich booms low; a tortoise hisses; a gazelle snorts.
    clips['ostrich.0'] = take(COM + 'Alligatorbellow1.ogg', 1.3, 2.5, rate=1.25, hp=45, lp=700, gain=1.6)
    clips['ostrich.1'] = take(COM + 'Alligatorbellow1.ogg', 13.0, 2.5, rate=1.3, hp=45, lp=700, gain=1.6)
    clips['tortoise.0'] = take(COM + 'Alligatorhiss.ogg', 5.0, 1.4, rate=1.2, hp=500)
    clips['tortoise.1'] = take(COM + 'Alligatorhiss.ogg', 8.0, 1.1, rate=1.3, hp=600)
    clips['gazelle.0'] = snort(0)
    clips['gazelle.1'] = snort(1.5)
    # Wild horses neigh; pheasants crow.
    clips['horse.0'] = take(MED + 'commons/Wiehern.ogg', hp=120)
    clips['horse.1'] = take(MED + 'commons/Wiehern.ogg', rate=.86, hp=100, lp=5000)
    clips['pheasant.0'] = take(MED + 'commons/Phasianus_colchicus.ogg', hp=300)
    clips['pheasant.1'] = take(MED + 'commons/Phasianus_colchicus_-_Common_Pheasant_-_XC83152.ogg', hp=300)
    clips['pheasant.2'] = hits(MED + 'commons/Phasianus_colchicus_-_Common_Pheasant_XC503638.mp3', 1, gap=.5, length=1.4, hp=300)[0]
    # Calls of the wild from far off, one family per kind of place.
    # A donkey braying on a farm across the water, on the Mediterranean.
    clips['donkey.0'] = take(MED + 'commons/Домашний_Осёл,_Киприотский.ogg', 3.6, 3.7, hp=120)
    clips['wolf.0'] = take(COM + 'Wolf howls.ogg', 2.0, 3.7, hp=150)
    clips['wolf.1'] = take(COM + 'Wolf howls.ogg', 14.0, 3.7, hp=150)
    clips['coyote.0'] = take(NPS + 'yell-Coyotes.mp3', 20.5, 3.7, hp=200)
    clips['raven.0'] = take(NPS + 'yell-RavenBlackSandBasin.mp3', 3.2, 1.6, hp=250)
    clips['raven.1'] = take(NPS + 'yell-RavenBlackSandBasin.mp3', 6.0, 2.0, hp=250)
    clips['loon.0'] = take(COM + 'Loons.ogg', 16.3, 2.2, hp=200)
    clips['loon.1'] = take(COM + 'Loons.ogg', 18.6, 2.5, hp=200)
    clips['woodpecker.0'] = take(COM + 'Woodpecker tapping.ogg', 8.0, 3.0, hp=300)
    clips['rattle.0'] = take(COM + 'Rattlesnake.ogg', 1.0, 2.2, hp=800)
    clips['geese.0'] = take(COM + 'Geese Honking (distant).ogg', .5, 3.7, hp=200)
    clips['crane.0'] = take(NPS + 'yell-YELLFLBCSACR20075171.mp3', 8.8, 3.0, hp=250)
    clips['fox.0'] = take(NPS + 'yell-YELLMJ23200837redfox.mp3', .3, 1.2, hp=250)
    clips['gull.0'] = take('seagulls/Seagull Ambient 1.wav', length=2.2)
    clips['gull.1'] = take('seagulls/Seagull Ambient 4.wav')
    # Thunder rolling in the distance, over the moor and the volcano.
    clips['thunder.0'] = take(NPS + 'yell-Thunderandbirds140704.mp3', 10.8, 3.8, hp=30, lp=2500)
    return clips


def loop(pcm, seconds, start, overlap=1.5):
    """A seamless loop: the end is cross-faded into the beginning."""
    n, x = round(seconds * RATE), round(overlap * RATE)
    part = pcm[round(start * RATE):round(start * RATE) + n + x].copy()
    t = np.linspace(0, np.pi / 2, x)
    part[:x] = part[:x] * np.sin(t) + part[n:n + x] * np.cos(t)
    part = part[:n]
    return part / np.sqrt(np.mean(part ** 2)) * .12


def gusts(pcm, seconds, depth=.6, period=5.0):
    """Slow swells, as wind rises and falls."""
    t = np.arange(len(pcm)) / RATE
    swell = 1 - depth / 2 + depth / 2 * np.sin(2 * np.pi * t / period) * np.sin(2 * np.pi * t / (period * 2.7) + 1)
    return pcm * swell


def echo(pcm, taps):
    """Walls throwing a sound back: (delay in seconds, gain) taps, each a little duller."""
    out = pcm.copy()
    for delay, gain in taps:
        shift = round(delay * RATE)
        out[shift:] += shape(pcm, lp=2400)[:len(pcm) - shift] * gain
    return out


def ambience():
    """One loop per kind of place. Each map has a recording of its own at the heart of its
    bed, chosen for its weather and ground; sfx.js raises water, trees, falls and vents as
    they come into view."""
    beds = {}
    wind = read('park/park_ambience_wind.wav')
    seconds = round(34 * RATE)
    # Red Canyon: dry wind through the gorge, thrown back by the walls.
    beds['canyon'] = loop(echo(shape(wind, hp=250, lp=1800), ((.21, .35), (.47, .22), (.83, .12))), 24, 30)
    # Frost Peaks: a gale over snow, whistling over the ridges as it gusts.
    gale = shape(wind, rate=.72, hp=60, lp=4200)
    whistle = gusts(shape(wind, rate=1.9, hp=900, lp=1400, gain=2.4), 30, depth=.9, period=6.5)
    beds['blizzard'] = loop(gale[:seconds] + whistle[:seconds], 24, 4)
    # Fjords: a cold wind off the sea.
    beds['gale'] = loop(shape(wind, rate=.8, hp=60, lp=5000), 24, 70)
    # Dune Sea: dry wind with blown sand hissing in the gusts.
    beds['sand'] = loop(shape(wind, hp=90)[:seconds] + gusts(shape(wind, rate=1.4, hp=2200, gain=2.2), 30)[:seconds], 24, 2)
    # Emerald Isles: a light breeze over the grass of the shore.
    beds['breeze'] = loop(shape(wind, rate=1.1, hp=400, lp=6000), 24, 50)
    # Volcano: a heavy low wind laden with ash.
    beds['ash'] = loop(shape(wind, rate=.6, hp=40, lp=700, gain=1.4), 24, 10)
    river = read(AMB + '02_River_High_Flow.mp3')
    beds['river'] = loop(shape(river, lp=3800), 22, 60)
    # A waterfall: the river's rush over the same river slowed into a deep roar.
    near, deep = river[round(200 * RATE):round(240 * RATE)], river[round(100 * RATE):round(125 * RATE)]
    beds['falls'] = loop(shape(near, lp=3000) + shape(deep, rate=.6, lp=900, gain=1.4)[:len(near)], 22, 2)
    # River Valley: temperate birdsong at dawn.
    beds['meadow'] = loop(shape(read(NPS + 'yell-YELLDawnChorus.mp3'), hp=250), 26, 2)
    # Great Waterfall: a mountain stream and the wind over the plateau.
    beds['brook'] = loop(shape(read(NPS + 'yell-030401GeyserHillStreamOffBoardwalkBackgroundGeyserRumblesAndWindBinaural0101.mp3'), hp=120), 24, 8)
    # Sunken Ruins: water bubbling up through old stone, and birds in the warm air.
    beds['springs'] = loop(shape(read(NPS + 'yell-030402GeyserHillNearSulphideSpringBirdsBinaural0101.mp3'), hp=150), 26, 40)
    # Blackwood Moor: steady rain.
    beds['rain'] = loop(shape(read(AMB + '01_Rainy_Morning_Wyoming.mp3'), hp=200), 24, 120)
    # Wind in conifers, Lower Geyser Basin.
    beds['trees'] = loop(shape(read(NPS + 'yell-040201LowerGeyserBasinWindInTreesBinaural01011.mp3'), hp=70), 26, 20)
    # Boreal chorus frogs in a wet meadow.
    beds['frogs'] = loop(shape(read(NPS + 'yell-ChorusFrogs.mp3'), hp=300), 24, 4)
    beds['surf'] = loop(read(AMB + '05_Ocean_Surf_Chuburna.mp3'), 26, 80)
    # Mediterranean: a calm sea lapping at the shore in a warm breeze, a small wave now and then
    # running up the sand.
    lap = shape(read(MED + 'vistula/VistulaShort_0.mp3'), hp=70, lp=7000)[round(20 * RATE):round(56 * RATE)]
    lap += shape(wind, rate=1.25, hp=500, lp=4500, gain=.3)[:len(lap)]
    for k, at in enumerate(np.arange(2.0, 30.0, 6.2) + np.random.default_rng(41).uniform(-1.2, 1.2, 5)):
        wash = shape(read(MED + f'alki/wave_0{k % 4 + 1}_cc0-18363__jasinski__alkaibeach.flac'), hp=90, gain=.45)
        i = round(at * RATE)
        lap[i:i + len(wash)] += wash[:len(lap) - i]
    beds['shore'] = loop(lap, 28, 2)
    # Sea surging into rock: the waves under fjord cliffs.
    beds['cliffs'] = loop(shape(read(AMB + '06_Cavern_Waves_Pico.mp3'), hp=40), 26, 30)
    beds['autumn'] = loop(read(AMB + '08_Autumn_Forest_Morasko.mp3'), 24, 30)
    # The volcano: a forest fire, steam roaring from vents, bubbling mud, and a deep rumble.
    beds['fire'] = loop(shape(read(NPS + 'yell-YELLMapleFire20160814T08ms.mp3'), hp=80), 24, 4)
    beds['steam'] = loop(shape(read(NPS + 'yell-NorrisPorcelainBasinFumerole.mp3'), hp=120), 24, 4)
    beds['mud'] = loop(shape(read(NPS + 'yell-FountainPaintPot.mp3'), hp=60), 26, 10)
    growl = shape(read(NPS + 'yell-NorrisBlackGrowler.mp3'), rate=.55, lp=900, gain=1.3)
    beds['lava'] = loop(brown(40, 120) * .5 + np.resize(growl, round(40 * RATE)), 22, 4)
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
