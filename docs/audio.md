# Game audio

[Listen to the 29-second preview](audio-preview.mp3). Each civilization has three speakers. In the preview a worker speaks first, followed by a ranged unit and an infantry unit. The last six sounds announce damage to troops, damage to a settlement, a catapult, a ballista, a warship and completed research.

| Civilization in playback order | Worker | Ranged | Infantry |
| --- | --- | --- | --- |
| Crown Kingdom | Ready to work. | We move as one. | For the Crown! |
| Sun Emirate | Gold for the bazaar. | Swift as the wind. | For the Emir! |
| Iron Host | Make it solid. | Watch detail. | Iron endures! |
| Night Court | Still awake. | On silent feet. | Night falls! |
| Warlike Clan | Into the pines. | Through the trees. | For the clan! |

## In the game

Open **Options** on the main menu or **Settings** during play. Choose **Preview voices from** and press **Play** beside **Unit voices** repeatedly to hear infantry, workers, ranged troops and siege crews. A preview leaves your match assignment unchanged. Each browser remembers the three volume sliders. Music has its own control.

- **Unit voices** respond to selection, movement and attack orders. Workers also acknowledge construction and the specific resource they will gather. Siege crews share the infantry speaker and have their own lines. One unit answers for the group. Ships answer with a bell.
- **Alerts** include an approaching computer-controlled wave, two damage alarms, building loss and completion, research, age advancement and game results. Under sustained damage the troop alarm can repeat every 12 seconds and the settlement alarm every 10 seconds. An alarm interrupts speech and displays a warning even if the player is looking elsewhere. Muting alerts keeps the text visible.
- **Production** uses the alerts volume. Workers, infantry, ranged troops, catapults, ballistas, fishing boats, transports and warships each have a distinct sound. The cue plays once the unit deploys. A blocked exit delays the cue.
- **Effects** include interface clicks, construction, resource delivery, ship replies and combat sounds.

## Files and rebuilding

The game serves the finished files directly from `assets/audio/`. Each MP3 has a JSON index of start times and durations in seconds. A match loads the common sounds and the local player's civilization. Other voice sets load on demand for previews. LAN guests receive event IDs in game snapshots and play their own local audio. No speech engine or internet connection is needed to play on LAN.

The 135 English lines are synthesized offline using [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M). The [cast and dialogue](../scripts/audio/voices.py) define the three voice presets and 27 lines for each civilization. The [28 common sounds](../scripts/audio/cues.py) are generated from waveforms and filtered noise.

To rebuild, use Python 3.10 with a virtual environment and FFmpeg with `libmp3lame` on your path. For speech, download `kokoro-v1.0.onnx` and `voices-v1.0.bin` from the [kokoro-onnx model release](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.1) into a directory outside the project. Run the following from the project root, replacing `/path/to/weights` with that directory.

```sh
python -m pip install kokoro-onnx==0.4.9 scipy
python scripts/audio/voices.py /path/to/weights
python scripts/audio/cues.py
python scripts/audio/preview.py
```

The last command checks decoded levels, clip boundaries, timing and matching voice keys before writing the preview. Run `npm test` for playback logic. Run `SOAK_LAN=1 npm run test:multiplayer` with Chrome available to check local voices, repeated damage and production cues across two browsers.
