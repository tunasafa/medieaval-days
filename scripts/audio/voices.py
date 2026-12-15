"""Offline voice direction and dialogue. See docs/audio.md for the build steps."""
from pathlib import Path
import sys
import numpy as np
from scipy import signal
from kokoro_onnx import Kokoro
from pack import RATE, pack, room

# Each role has two selection, two movement and two attack replies. Workers
# also have four resource replies and two construction replies. Siege crews
# have three dedicated acknowledgements using the infantry cast.
CAST = {
    'kingdom': {
        'worker': ('bf_emma', 1.03, [
            "Ready to work.", "What needs doing?", "On my way.", "Right away.",
            "For our homes!", "Stand together!", "Timber it is.", "To the quarry.",
            "I'll find the gold.", "I'll fill the larder.", "Foundations first.", "Hand me the plans."]),
        'infantry': ('bm_george', .95, [
            "At your service.", "The Crown commands.", "By your leave.", "We march.",
            "For the Crown!", "Raise the banner!", "Royal engineers.", "Roll out.", "By royal decree!"]),
        'ranged': ('bf_alice', 1.0, [
            "Crown watch.", "Your orders?", "Taking position.", "We move as one.",
            "Mark the moment!", "For the realm!"])
    },
    'emirate': {
        'worker': ('am_liam', 1.02, [
            "Peace to you.", "Another commission?", "The road is clear.", "With pleasure.",
            "Guard the market!", "Stand with me!", "To the palms.", "Stone for the city.",
            "Gold for the bazaar.", "To the gardens.", "The guild will build it.", "Brick by brick."]),
        'infantry': ('am_onyx', .97, [
            "Sun guard.", "I hear you.", "With the dawn.", "The sands guide us.",
            "For the Emir!", "Like the rising sun!", "Guild engineers.", "Wheels in motion.", "For the golden city!"]),
        'ranged': ('af_kore', 1.01, [
            "Eyes on the horizon.", "Sun scouts ready.", "Swift as the wind.", "Across the dunes.",
            "Blaze bright!", "For the oasis!"])
    },
    'iron-host': {
        'worker': ('bm_lewis', .95, [
            "Tools ready.", "Name the job.", "Aye, foreman.", "Boots on stone.",
            "Defend the forge!", "Hold fast!", "Wood for the fires.", "To the stone pit.",
            "Down to the seams.", "Rations coming.", "Make it solid.", "I'll lay the stone."]),
        'infantry': ('am_fenrir', .87, [
            "Iron Host.", "Awaiting orders.", "In step.", "On the double.",
            "Iron endures!", "No retreat!", "Heavy crew ready.", "Keep it rolling.", "Hear the iron sing!"]),
        'ranged': ('am_eric', .91, [
            "Watch detail.", "All accounted for.", "Moving out.", "As ordered.",
            "For the Host!", "Stand firm!"])
    },
    'night-court': {
        'worker': ('af_nicole', .98, [
            "Still awake.", "You called?", "Without a sound.", "Through the mist.",
            "Save the court!", "No more hiding!", "Into the grove.", "Pale stone.",
            "A glint in the dark.", "A midnight harvest.", "Before sunrise.", "The work begins."]),
        'infantry': ('bm_daniel', .93, [
            "The court listens.", "At dusk, we rise.", "Through the veil.", "Quietly now.",
            "Night falls!", "For the pale throne!", "The bell awaits.", "Under cover of night.", "Let it toll!"]),
        'ranged': ('bf_isabella', .94, [
            "Moon watch.", "I see them.", "On silent feet.", "Into shadow.",
            "By moonlight!", "The veil lifts!"])
    },
    'warlike-clan': {
        'worker': ('af_bella', .96, [
            "What do we need?", "Hands are free.", "Off I go.", "Lead the way.",
            "For our kin!", "Together now!", "Into the pines.", "Up the ridge.",
            "I'll bring back gold.", "Food for the hall.", "Raise the beams.", "Let's build it!"]),
        'infantry': ('bm_fable', .86, [
            "Clan stands ready.", "Speak, chief.", "Follow my lead.", "Over the hills.",
            "For the clan!", "Let them hear us!", "The crew is here.", "Heave together!", "Shake the hills!"]),
        'ranged': ('af_river', .95, [
            "Ridge runners.", "I know these woods.", "Through the trees.", "Quick feet.",
            "For the wilds!", "Hear us roar!"])
    }
}


def keys(role):
    names = [f'{role}.{action}.{i}' for action in ('select', 'move', 'attack') for i in range(2)]
    if role == 'worker':
        names += ['worker.wood', 'worker.stone', 'worker.gold', 'worker.food', 'worker.build.0', 'worker.build.1']
    if role == 'infantry':
        names += ['crew.select', 'crew.move', 'crew.attack']
    return names


def speak(model, voice, pitch, text, court):
    accent = 'en-gb' if voice.startswith('b') else 'en-us'
    phones = model.tokenizer.phonemize(text, accent)
    tokens = model.tokenizer.tokenize(phones)
    # This ONNX export expects floating-point speed even for the input_ids interface.
    samples = model.sess.run(None, {
        'input_ids': [[0, *tokens, 0]],
        'style': model.get_voice_style(voice)[len(tokens)],
        'speed': np.array([(1.04 if court else 1.115) / pitch], dtype=np.float32)
    })[0].flatten()
    samples = signal.resample_poly(samples, 100, round(100 * pitch))
    samples = signal.sosfilt(signal.butter(2, 85, 'highpass', fs=RATE, output='sos'), samples)
    active = np.flatnonzero(abs(samples) > .006 * np.max(abs(samples)))
    samples = samples[max(0, active[0]-720):active[-1]+1080]
    samples *= .12 / np.sqrt(np.mean(samples**2))
    samples = np.tanh(2.4 * samples)
    return room(samples, .36 if court else .17, .24 if court else .10)


if __name__ == '__main__':
    source = Path(sys.argv[1])
    model = Kokoro(str(source/'kokoro-v1.0.onnx'), str(source/'voices-v1.0.bin'))
    for name, roles in CAST.items():
        clips = {}
        for role, (voice, pitch, lines) in roles.items():
            for key, text in zip(keys(role), lines, strict=True):
                clips[key] = speak(model, voice, pitch, text, name == 'night-court')
        pack(name, clips)
