"""Records the lines in cast.py with speech models that run on this computer. See docs/audio.md.

    python scripts/audio/voices.py audition /path/to/takes [people ...]
    python scripts/audio/voices.py rouse /path/to/takes [people ...]
    python scripts/audio/voices.py record /path/to/takes [people ...]
    python scripts/audio/voices.py mend /path/to/takes [people ...]

Audition designs every speaker from the description in cast.py, has them talk in the language
they learned first, and carries that voice over to English in several ways. A listener model
says how foreign each attempt sounds and writes down what it understood; the attempt with the
strongest accent that is still understood word for word becomes the speaker's voice.
Rouse has the speaker raise that voice, for battle cries and alarms.
Record speaks every line in that voice, again and again until the listener has heard it right.
Mend tries the lines again that came out unclear or lost their accent, and keeps what is better.
"""
import difflib
import json
import re
import sys
import zlib
from pathlib import Path
import mlx.core as mx
import numpy as np
import soundfile
from scipy import signal
from mlx_audio.stt.models.whisper import decoding
from mlx_audio.stt.models.whisper.audio import N_SAMPLES, log_mel_spectrogram, pad_or_trim
from mlx_audio.stt.utils import load as load_listener
from mlx_audio.tts.utils import load
from cast import CAST, SPELT, TONGUE, lines
from pack import RATE, pack, room

QWEN = 'mlx-community/Qwen3-TTS-12Hz-1.7B-'
CODES = {'English': 'en', 'Arabic': 'ar', 'German': 'de', 'Russian': 'ru', 'Norwegian': 'no'}
TRIAL = 'We wake when the village sleeps. Walk softly, my brother, for the water is very cold, and three wolves are waiting there.'
# An accent wears off in short lines. Reading English by the rules of the speaker's first language
# keeps it: Qwen does that for Russian, Chatterbox for Arabic, Norwegian and German (see SPELT).
READ = {'night-court': 'Russian'}
CRY = 'Forward! Forward, all of you! They are at the gate! Strike now, strike hard, and do not let them through!'
CRIED = ('.attack', '.base', '.wave', '.victory')
# Halls: a bare field for most, a vault for the Night Court.
ROOMS = {'night-court': (.5, .2)}
listener = None


def sound(results):
    return np.concatenate([np.array(r.audio).flatten() for r in results]).astype(np.float64)


def hear(pcm):
    """What a listener understands, and how sure it is that the speaker grew up with English."""
    global listener
    listener = listener or load_listener('mlx-community/whisper-small-mlx')
    pcm = signal.resample_poly(pcm, 2, 3).astype('f4')
    mel = pad_or_trim(log_mel_spectrogram(pcm, n_mels=listener.dims.n_mels, padding=N_SAMPLES), 3000, axis=-2).astype(mx.float16)
    _, odds = decoding.detect_language(listener, mel)
    odds = odds[0] if isinstance(odds, list) else odds
    return listener.generate(np.pad(pcm, (4000, 8000)), language='en', temperature=0.0).text.strip(), odds


def plain(text):
    return re.sub(r'[^a-z0-9 ]', '', text.lower().replace('-', ' ')).split()


def likeness(said, wanted):
    a, b = ''.join(plain(said)), ''.join(plain(wanted))
    return difflib.SequenceMatcher(None, a, b, autojunk=False).ratio()


def speakers(name):
    return {role: entry[0] for role, entry in CAST[name].items() if role != 'chat' and entry[0]}


def seed(*parts):
    mx.random.seed(zlib.crc32('/'.join(map(str, parts)).encode()))


def save(path, pcm):
    path.parent.mkdir(parents=True, exist_ok=True)
    soundfile.write(path, pcm, RATE)


def audition(takes, names):
    folder = lambda name, role: takes / name / role
    model = load(QWEN + 'VoiceDesign-8bit')
    for name in names:
        tongue, native = TONGUE[name]
        for role, voice in speakers(name).items():
            here = folder(name, role)
            if tongue in ('English', 'German', 'Russian') and not (here / 'native.wav').exists():
                seed(name, role)
                save(here / 'native.wav', sound(model.generate_voice_design(text=native, instruct=voice, language=tongue)))
            if tongue != 'English' and not (here / 'timbre.wav').exists():
                seed(name, role, 't')
                save(here / 'timbre.wav', sound(model.generate_voice_design(text=TRIAL, instruct=voice, language='English')))
            if tongue == 'English':
                for i in range(3):
                    if (here / f'try-design{i}.wav').exists():
                        continue
                    seed(name, role, i)
                    save(here / f'try-design{i}.wav', sound(model.generate_voice_design(text=TRIAL, instruct=voice, language='English')))
        print('designed', name, flush=True)
    del model
    mx.clear_cache()
    foreign = [name for name in names if TONGUE[name][0] != 'English']
    if foreign:
        model = load('mlx-community/chatterbox-multilingual-v3')
        for name in foreign:
            tongue, native = TONGUE[name]
            for role in speakers(name):
                here, code = folder(name, role), CODES[tongue]
                if not (here / 'native.wav').exists():
                    seed(name, role)
                    save(here / 'native.wav', sound(model.generate(text=native, ref_audio=str(here / 'timbre.wav'), lang_code=code, verbose=False)))
                for i in range(2):
                    if not (here / f'try-direct{i}.wav').exists():
                        seed(name, role, i)
                        save(here / f'try-direct{i}.wav', sound(model.generate(text=TRIAL, ref_audio=str(here / 'native.wav'), lang_code=code, verbose=False)))
            print('spoken', name, flush=True)
        del model
        mx.clear_cache()
        model = load(QWEN + 'Base-8bit')
        for name in foreign:
            for role in speakers(name):
                here = folder(name, role)
                for i in range(3):
                    if not (here / f'try-carried{i}.wav').exists():
                        seed(name, role, i, 'c')
                        save(here / f'try-carried{i}.wav', sound(model.generate(text=TRIAL, ref_audio=str(here / 'native.wav'), ref_text=TONGUE[name][1], lang_code='English', verbose=False)))
            print('carried', name, flush=True)
        del model
        mx.clear_cache()
    for name in names:
        for role in speakers(name):
            tries = []
            for path in sorted(folder(name, role).glob('try-*.wav')):
                pcm, _ = soundfile.read(path)
                said, odds = hear(pcm)
                tries.append((path.name, round(likeness(said, TRIAL), 3), round(float(odds.get('en', 0)), 3), round(len(pcm) / RATE, 1)))
            clear = [t for t in tries if t[1] >= .95 and 5 < t[3] < 14] or sorted(tries, key=lambda t: -t[1])[:2]
            best = min(clear, key=lambda t: t[2]) if TONGUE[name][0] != 'English' else max(clear, key=lambda t: t[1])
            (folder(name, role) / 'choice.json').write_text(json.dumps({'take': best[0], 'tries': tries}))
            print(name.ljust(13), role.ljust(9), *best, '|', ' '.join(f'{t[0][4:-4]}:{t[1]}/{t[2]}' for t in tries), flush=True)


def height(pcm):
    """The middle pitch of a voice, in hertz: it climbs when somebody shouts."""
    found = []
    for at in range(0, len(pcm) - 1200, 600):
        part = pcm[at:at + 1200] * np.hanning(1200)
        if np.sqrt(np.mean(part ** 2)) < .02:
            continue
        echo = signal.correlate(part, part, method='fft')[1199:]
        lag = 48 + int(np.argmax(echo[48:360]))
        if echo[lag] > .45 * echo[0]:
            found.append(RATE / lag)
    return float(np.median(found)) if found else 0.0


def rouse(takes, names):
    model = load('mlx-community/chatterbox-multilingual-v3')
    for name in names:
        for role in speakers(name):
            here, tries = takes / name / role, []
            choice = json.loads((here / 'choice.json').read_text())
            calm = height(soundfile.read(here / choice['take'])[0])
            for i, force in enumerate((.7, .9, 1.1)):
                path = here / f'cry{i}.wav'
                if not path.exists():
                    seed(name, role, i, 'cry')
                    save(path, sound(model.generate(text=CRY, ref_audio=str(here / choice['take']), lang_code=CODES[TONGUE[name][0]], exaggeration=force, cfg_weight=.35, verbose=False)))
                pcm = soundfile.read(path)[0]
                said, odds = hear(pcm)
                tries.append((path.name, round(likeness(said, CRY), 3), round(height(pcm) / max(calm, 1), 2), round(float(odds.get('en', 0)), 2), round(len(pcm) / RATE, 1)))
            clear = [t for t in tries if t[1] > .93 and 1 < t[2] < 1.9 and 4 < t[4] < 13]
            choice['cry'] = max(clear, key=lambda t: t[2])[0] if clear and role != 'priest' else None
            (here / 'choice.json').write_text(json.dumps(choice))
            print(name.ljust(13), role.ljust(9), round(calm), choice['cry'], tries, flush=True)


def tidy(pcm):
    """Cut the silence round a line and give it an even, close loudness."""
    pcm = signal.sosfilt(signal.butter(2, 75, 'highpass', fs=RATE, output='sos'), pcm)
    env = signal.sosfiltfilt(signal.butter(2, 25, fs=RATE, output='sos'), abs(pcm))
    loud = np.flatnonzero(env > .035 * env.max())
    pcm = pcm[max(0, loud[0] - 900):loud[-1] + 1900].copy()
    pcm[:240] *= np.linspace(0, 1, 240)
    pcm[-1200:] *= np.linspace(1, 0, 1200)
    return np.tanh(2.2 * pcm * .12 / np.sqrt(np.mean(pcm ** 2)))


def record(takes, names, mending=False):
    for name in names:
        tongue, native = TONGUE[name]
        own = tongue in ('Arabic', 'Norwegian', 'German')
        model = load('mlx-community/chatterbox-multilingual-v3' if own else QWEN + 'Base-8bit')
        # A strong accent may cost the listener a letter or two.
        good = .93 if tongue == 'English' else .85
        log = takes / name / 'report.json'
        report = json.loads(log.read_text()) if log.exists() else {}
        for key, role, text in lines(CAST[name]):
            here = takes / name / role
            path, choice = takes / name / 'lines' / (key + '.wav'), json.loads((here / 'choice.json').read_text())
            cried = choice.get('cry') if any(kind in key for kind in CRIED) else None
            chosen, heard = (here / cried, CRY) if cried else (here / choice['take'], TRIAL)
            words, best, tries = len(plain(text)), None, range(6)
            if path.exists():
                _, said, close, long, native_odds, _ = report.get(key, [0] * 6)
                if not mending or (close >= good and native_odds < .6):
                    continue
                best = ((min(close, good), -native_odds), soundfile.read(path)[0], said, long, native_odds, 0, close)
                tries = range(6, 18)
            for attempt in tries:
                seed(name, key, text, attempt)
                if own:
                    # The last try falls back on plain spelling, in case nobody understood the other.
                    written = SPELT[text] if tongue == 'German' and attempt != 5 else text
                    made = model.generate(text=written, ref_audio=str(chosen if cried and tongue != 'German' else here / 'native.wav'), lang_code=CODES[tongue], exaggeration=.7 if cried else .5, verbose=False)
                else:
                    made = model.generate(text=text, ref_audio=str(chosen), ref_text=heard, lang_code=READ.get(name, 'English'), temperature=.85, max_tokens=90, verbose=False)
                pcm = tidy(sound(made))
                said, odds = hear(pcm)
                long = len(pcm) / RATE
                close = likeness(said, text) - (.4 if not .22 * words < long < min(4.3, .75 * words + 1.3) else 0)
                # A second is too short to tell an accent by: let the listener hear it four times over.
                native_odds = float(hear(np.tile(np.pad(pcm, (0, 4000)), 4))[1].get('en', 0)) if tongue != 'English' else 0.0
                # Understood first, then the strongest accent.
                rank = (min(close, good), -native_odds)
                if best is None or rank > best[0]:
                    best = (rank, pcm, said, long, native_odds, attempt + 1, close)
                if close >= good and native_odds < .4:
                    break
            save(path, best[1])
            report[key] = [text, best[2], round(best[6], 2), round(best[3], 2), round(best[4], 2), best[5]]
            print(name, key, *report[key], sep=' | ', flush=True)
            log.write_text(json.dumps(report, indent=1))
        del model
        mx.clear_cache()


def mend(takes, names):
    record(takes, names, True)


def bundle(takes, names):
    for name in names:
        pack(name, {key: room(soundfile.read(takes / name / 'lines' / (key + '.wav'))[0], *ROOMS.get(name, (.16, .08))) for key, _, _ in lines(CAST[name])})


if __name__ == '__main__':
    step, takes, names = sys.argv[1], Path(sys.argv[2]), sys.argv[3:] or list(CAST)
    {'audition': audition, 'rouse': rouse, 'record': record, 'mend': mend, 'bundle': bundle}[step](takes, names)
