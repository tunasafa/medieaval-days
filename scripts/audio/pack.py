"""Collect mono PCM clips into an indexed MP3 with silent seek margins."""
import json
from pathlib import Path
import subprocess
import numpy as np
from scipy import signal

RATE = 24000
OUT = Path(__file__).resolve().parents[2] / 'assets/audio'


def room(samples, seconds, mix):
    rng = np.random.default_rng(42)
    t = np.arange(int(seconds * RATE)) / RATE
    ir = rng.normal(size=t.size) * np.exp(-6 * t / seconds)
    ir[t < .019] = 0
    ir = signal.sosfilt(signal.butter(2, 4800, fs=RATE, output='sos'), ir)
    ir *= mix / np.linalg.norm(ir)
    ir[0] = 1
    return signal.fftconvolve(samples, ir)


def pack(name, clips):
    OUT.mkdir(exist_ok=True, parents=True)
    data, times = [], {}
    offset = 0
    for key, pcm in clips.items():
        assert np.all(np.isfinite(pcm)) and .05 < len(pcm)/RATE < 4, key
        pcm = pcm / max(np.max(abs(pcm)) / .89, np.sqrt(np.mean(pcm**2)) / .14)
        pcm[:96] *= np.linspace(0, 1, 96)
        pcm[-480:] *= np.linspace(1, 0, 480)
        # Tolerate MP3 encoder delay on browsers that keep leading padding.
        clip = np.pad(pcm, (480, 1920))
        data.append(clip)
        times[key] = [round(offset / RATE, 5), round(len(clip) / RATE, 5)]
        offset += len(clip)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(RATE),
                    '-ac', '1', '-i', '-', '-codec:a', 'libmp3lame', '-b:a', '80k', str(OUT/(name+'.mp3'))],
                   input=np.concatenate(data).astype('<f4').tobytes(), check=True)
    (OUT/(name+'.json')).write_text(json.dumps(times, separators=(',', ':'))+'\n')
    print(name, len(times), round(offset/RATE, 2), 'seconds', flush=True)
