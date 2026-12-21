"""Encode the soundtrack: trimmed silence, two-pass loudness normalisation, 80 kbps MP3.

The source folder holds one folder per track, named as below, containing the file
downloaded from the page listed in assets/music/README.md. Short loops are repeated
so a calm track lasts a couple of minutes; battle tracks loop in the game."""
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / 'assets/music'
# Output name: (source folders in playing order, times to play the last one, loudness in LUFS)
TRACKS = {
    'menu-for-the-king': (['for-the-king'], 1, -17),
    'menu-fall-of-arcana': (['fall-of-arcana'], 1, -17),
    'valley-exploration': (['exploration'], 1, -18),
    'valley-minstrel-dance': (['minstrel-dance'], 1, -18),
    'valley-market-day': (['market-day'], 1, -18),
    'valley-peaceful-place': (['peaceful-place'], 1, -18),
    'valley-castle': (['castle'], 1, -18),
    'canyon-treasure-hunter': (['treasure-hunter'], 2, -18),
    'canyon-steeps-of-destiny': (['steeps-of-destiny'], 1, -18),
    'canyon-heroes-theme': (['heroes-theme'], 1, -18),
    'frost-when-snow-become-ashes': (['when-snow-become-ashes'], 1, -18),
    'frost-ice-cave': (['ice-cave'], 2, -18),
    'frost-rising-moon': (['rising-moon'], 1, -18),
    'isles-irelands-coast': (['irelands-coast'], 1, -18),
    'isles-dryads-feast': (['dryads-feast'], 1, -18),
    'isles-brave-new-ocean': (['ocean-theme'], 1, -18),
    'dunes-negev-desert': (['negev-desert-intro', 'negev-desert-loop'], 4, -18),
    'dunes-desert-of-dreams': (['desert-of-dreams'], 1, -18),
    'moor-forest-of-abandoned-souls': (['forest-of-abandoned-souls'], 1, -18),
    'moor-mystery-forest': (['mystery-forest'], 1, -18),
    'moor-spiritwatcher': (['spiritwatcher'], 1, -18),
    'moor-lament': (['lament'], 1, -18),
    'falls-settlement-of-the-frontier': (['settlement-of-the-frontier'], 1, -18),
    'falls-path-to-lake-land': (['path-to-lake-land'], 1, -18),
    'falls-kings-feast': (['kings-feast'], 1, -18),
    'volcano-lava-area': (['lava-area'], 1, -18),
    'volcano-dark-descent': (['dark-descent'], 1, -18),
    'ruins-ancient-ruins': (['ancient-ruins'], 1, -18),
    'ruins-ancient-temple': (['ancient-temple'], 1, -18),
    'ruins-theme-of-agrual': (['theme-of-agrual'], 1, -18),
    'autumn-harvest-season': (['harvest-season'], 1, -18),
    'autumn-amber-forest': (['amber-forest'], 1, -18),
    'autumn-woodland-fantasy': (['woodland-fantasy'], 1, -18),
    'autumn-rejoicing': (['rejoicing'], 1, -18),
    'fjords-viking-march': (['viking-march'], 2, -18),
    'fjords-vikings-at-shore': (['vikings-at-shore'], 4, -18),
    'battle-medieval': (['medieval-battle'], 1, -16),
    'battle-wolfgang': (['wolfgang-battle'], 1, -16),
    'battle-ringing-of-steel': (['ringing-of-steel'], 1, -16),
    'battle-invasion-of-chaos': (['invasion-of-chaos'], 1, -16),
    'battle-fantasy-armies': (['fantasy-armies'], 1, -16),
    'battle-heroic-demise': (['heroic-demise'], 1, -16),
    'battle-darkness-march': (['darkness-march'], 1, -16),
    'battle-land-of-fearless': (['land-of-fearless'], 1, -16),
    'battle-negev-fight': (['negev-fight-intro', 'negev-fight-loop'], 1, -16),
    'end-victory': (['victory'], 1, -16),
    'end-defeat': (['defeat'], 1, -17),
}


def ffmpeg(*args):
    return subprocess.run(['ffmpeg', '-hide_banner', '-nostdin', *args], capture_output=True, text=True)


def graph(count, repeat):
    parts = [f'[{i}:a]aformat=sample_rates=44100:channel_layouts=stereo[a{i}]' for i in range(count)]
    last = f'a{count - 1}'
    if repeat > 1:
        parts.append(f'[{last}]aloop=loop={repeat - 1}:size=2147483647[rep]')
        last = 'rep'
    chain = ''.join(f'[a{i}]' for i in range(count - 1)) + f'[{last}]'
    parts.append(chain + f'concat=n={count}:v=0:a=1[j]' if count > 1 else f'[{last}]anull[j]')
    trim = 'silenceremove=start_periods=1:start_threshold=-55dB'
    parts.append(f'[j]{trim},areverse,{trim},areverse[t]')
    return ';'.join(parts)


def encode(source, name, folders, repeat, lufs):
    inputs = []
    for folder in folders:
        found = [p for p in (source / folder).iterdir() if p.suffix.lower() in ('.mp3', '.ogg', '.wav', '.flac')]
        if len(found) != 1:
            raise SystemExit(f'{source / folder} should hold the one downloaded file.')
        inputs += ['-i', str(found[0])]
    chain = graph(len(folders), repeat)
    measure = ffmpeg(*inputs, '-filter_complex', chain + f';[t]loudnorm=I={lufs}:TP=-1.5:LRA=11:print_format=json[o]',
                     '-map', '[o]', '-f', 'null', '-')
    m = json.loads(measure.stderr[measure.stderr.rindex('{'):measure.stderr.rindex('}') + 1])
    level = (f"loudnorm=I={lufs}:TP=-1.5:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}"
             f":measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")
    out = OUT / (name + '.mp3')
    done = ffmpeg('-y', *inputs, '-filter_complex', chain + f';[t]{level},aresample=44100[o]', '-map', '[o]',
                  '-map_metadata', '-1', '-codec:a', 'libmp3lame', '-b:a', '80k', '-ac', '2', str(out))
    if done.returncode:
        raise SystemExit(done.stderr[-400:])
    return f'{name} {out.stat().st_size / 1e6:.2f} MB'


if __name__ == '__main__':
    source = Path(sys.argv[1])
    with ThreadPoolExecutor(6) as pool:
        for line in pool.map(lambda item: encode(source, item[0], *item[1]), TRACKS.items()):
            print(line, flush=True)
