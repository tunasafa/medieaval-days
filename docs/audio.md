# Game audio

[Listen to the preview](audio-preview.mp3). Each people raises its alarm and its herald explains it, then a worker, a soldier, an archer, a rider and a priest speak, and two of them chat. After that come three engine and ship cues, work, battle, the sounds of disasters and six animals.

## In the game

Open **Options** on the main menu or **Settings** during play. Each browser remembers the five sliders.

- **Music** plays a theme on the menu and a playlist for each map: pastoral for River Valley, arid themes for Red Canyon and Dune Sea, winter strings for Frost Peaks, Irish and sea themes for Emerald Isles, dark woods for Blackwood Moor, wide orchestral themes for Great Waterfall, brooding drums for Volcano, ancient temple themes for Sunken Ruins, harvest folk for Autumn Forest, Viking marches for Fjords, and Greek and seafaring themes for the Mediterranean, with Roman and Greek battle music. When blows land within view, battle music fades in. It fades out again about 20 seconds after the fighting stops, and the map's track carries on where it left off. Victory and defeat have their own themes. The note button in the toolbar turns music on or off. [Music credits](../assets/music/README.md).
- **Ambience** is a bed of field recordings that differs on every map, and parts of it follow what is in view:

  | Map | Heart of the bed | Grows in view | Heard now and then |
  | --- | --- | --- | --- |
  | River Valley | dawn birdsong | river, wind in the trees | geese, cranes |
  | Red Canyon | dry wind echoing off the canyon walls | river | coyotes, ravens, a rattlesnake |
  | Frost Peaks | a gale whistling over the ridges | meltwater | wolves, ravens |
  | Emerald Isles | sea breeze over the grass | surf | gulls, geese |
  | Dune Sea | wind with blowing sand | | a rattlesnake |
  | Blackwood Moor | steady rain | dripping trees, frogs by the water | ravens, wolves, a fox, thunder |
  | Great Waterfall | a mountain stream, a few birds | river, the roar of the fall | cranes, ravens |
  | Volcano | heavy ashen wind, deep rumble | steam vents, bubbling mud and fire by the crater | thunder, ravens |
  | Sunken Ruins | water welling up through old stone, birds | canals | cranes |
  | Autumn Forest | autumn woods | wind in the trees, river | a woodpecker, ravens, geese |
  | Fjords | a cold wind off the sea | swell breaking under the cliffs, wind in the pines | loons, gulls, ravens |
  | Mediterranean | a calm sea lapping at the shore in a warm breeze, a small wave now and then running up the sand | the shore, wind in the pines | gulls, a donkey on a farm across the water |

  The animals you can see call out from time to time. Press **Play** beside **Ambience** to start or stop the current map's ambience.
- **Effects** are the sounds of the world, recorded rather than synthesized: axes on wood and a falling tree, picks on stone, a ring on gold, hammers, sickles, butchering, deliveries, blades meeting, wounds, bows and crossbows, arrows striking, catapults, siege hits, death cries, sinking ships, collapsing buildings and the calls of the animals. Every animal is a real recording of its own kind or a close one: grizzlies, bison, wapiti, red deer, moose and reindeer, boar, goats and wild sheep, peafowl, junglefowl, capercaillie, ostrich, tortoise, gazelle, wild horse and pheasant. A wounded or dying animal cries out in its own voice. A sound is placed where it happens. It plays at full volume in the middle of the view, fades past the edges and pans left or right. Busy scenes keep to a few copies of each sound at once. Interface clicks and command clicks use this slider too.
- **Alerts** tell what happens to your people: an approaching army, two damage alarms, a building lost or finished, research, a new age, storms, droughts, curses, blessings and the end of the game. Each people sounds them on instruments of its own, and then its herald says what happened. Under sustained damage the troop alarm can repeat every 12 seconds and the settlement alarm every 10 seconds. An alarm interrupts speech and displays a warning even if you are looking elsewhere. Muting alerts keeps the text visible; muting voices keeps the calls and silences the herald. Ships and siege engines sound a cue when they are ready.
- **Unit voices** answer selection, movement and attack orders. Each line has three or four takes, used in turn. Workers name the job: wood, stone, gold, food, building or a hunt. They also say when a building they worked on is finished. A soldier, archer, rider, priest or worker introduces themselves when trained. Riders and priests have speakers of their own. Click the same unit five times quickly and it grumbles. While no fighting is near, two of your people on screen sometimes trade a line or two. One unit answers for the group, and ships answer with a bell. Under **Preview voices from**, choose a civilization and press **Play** beside **Unit voices** or **Alerts** to hear it. A preview leaves your match assignment unchanged.

| Civilization | How they talk | Accent | Instruments |
| --- | --- | --- | --- |
| Valmere | Plain country talk at work, courtly in armour. "I'll be there before the kettle." | English | trumpets, hunting horn, church bells, field drum |
| Shamsar | Courteous and full of pictures. "Like water down the channel." | Arabic | reed pipe, plucked psaltery, hand drums, finger cymbals |
| Ferrgard | As few words as will do. "Stone. Finally." | German | anvil, low brass, great drum |
| Noctharn | Quiet, slow and dry. "It will have a good cellar." | Slavic | organ, a slow bell, singing glasses, low strings |
| Skarnvik | Loud, merry and boastful. "Out of the way, goat!" | Norwegian | rough war horn, bowed psaltery, hide drums |

- **Disasters** are part of Effects. A storm gathers with a growl, then brings rain and a gale that swell as it comes into view, thunder at each bolt, and cries from the people and animals close to it. A drought brings cicadas and hot air; the ground cracks, and everyone in it but the Shamsar coughs. Under the Leaden Sleep people snore, in cursed timber woodworm gnaws, and a blunted edge rings false. Battered buildings crackle as they burn. The volcano's ground groans from time to time.

## Files

The game serves finished files from `assets/audio/` and `assets/music/`. Each sound bank is one MP3 with a JSON index of start times and durations in seconds.

- `signals`: the 20 cues every people shares, for units made ready, clicks and orders.
- `battle`, `work`, `wild`, `omens`: recorded effects; `omens` holds disasters and curses.
- One bank per civilization with its 94 lines, and one ending in `-calls` with its 13 calls.
- `ambience/`: one seamless loop per kind of place, with `index.json` giving each loop's start and length.

A match loads the common banks, the recorded effects and the local player's civilization. Other voice sets load only for a preview, and the beds of a storm, a drought or a fire the first time one is in sight. Sound plays in a 24 kHz audio context, which halves the memory decoded sound needs. Music streams through two audio elements, so a track is never held in memory whole. LAN guests receive event IDs for alerts in game snapshots. Tool strikes, blows, wounds, animal calls, falling trees and collapses are placed by each browser from what it draws, so each player hears their own view.

## Sources

- **Voices.** 470 lines are synthesized offline; no real person's voice was copied. Each speaker is designed from a written description with [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) (Apache 2.0), talks first in the language they grew up with, where needed through [Chatterbox Multilingual](https://github.com/resemble-ai/chatterbox) (MIT), and carries the accent over into English. Short lines lose an accent easily, so Chatterbox reads the English of Shamsar, Skarnvik and Ferrgard by the rules of their own languages, Ferrgard's from a German spelling (`SPELT` in cast.py), and Qwen reads Noctharn's by Russian ones. `mend` tries again what came out unclear or without its accent. [Whisper](https://github.com/openai/whisper) (MIT) checks that every line is understood. The [cast and dialogue](../scripts/audio/cast.py) give each civilization seven speakers.
- **Calls.** The tunes are written in [calls.py](../scripts/audio/calls.py) and played on recordings of real instruments from two CC0 libraries, [VCSL](https://github.com/sgossner/VCSL) and [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE).
- **Shared cues.** The 20 sounds are generated from waveforms and filtered noise by [cues.py](../scripts/audio/cues.py).
- **Disasters.** [omens.py](../scripts/audio/omens.py) cuts them from the folders marked * below.
- **Effects and ambience.** [foley.py](../scripts/audio/foley.py) cuts, filters, levels and packs them from the recordings below. Each source goes in the folder named in the first column. All are CC0 or public domain except the Commons files marked otherwise. Two of those are CC BY-SA, so `assets/audio/wild.mp3` as a whole is shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

| Folder | Source |
| --- | --- |
| `kenney-rpg` | [50 RPG sound effects](https://opengameart.org/content/50-rpg-sound-effects), Kenney |
| `metal-wood` | [100 CC0 metal and wood SFX](https://opengameart.org/content/100-cc0-metal-and-wood-sfx), rubberduck |
| `rpg80` | [80 CC0 RPG SFX](https://opengameart.org/content/80-cc0-rpg-sfx), rubberduck |
| `weapon-on-weapon` | [Medieval sound effects: weapon impacts](https://opengameart.org/content/medieval-sound-effects-weapon-impacts), part 1, StillNorth Media |
| `weapon-textures` | [Medieval sound effects: weapon textures](https://opengameart.org/content/medieval-sound-effects-weapon-textures), part 1, StillNorth Media |
| `sword-clash` | [20 sword sound effects](https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes), clashes, StarNinjas |
| `swishes` | [Swishes sound pack](https://opengameart.org/content/swishes-sound-pack), artisticdude |
| `wood-cracks` | [35 wooden cracks, hits and destructions](https://opengameart.org/content/35-wooden-crackshitsdestructions), Independent.nu (the `wood_impact` folder) |
| `strain` | [15 vocal male strain and hurt sounds](https://opengameart.org/content/15-vocal-male-strainhurtpainjump-sounds), qubodup |
| `death-grunts` | [Grunts of male death and pain](https://opengameart.org/content/grunts-male-death-and-pain), thebardofblasphemy |
| `naval` | [Battle at sea](https://opengameart.org/content/battle-at-sea): `cannon_hit_wall_1`, `cannon_miss_1`, `ship_destroyed_short`, Thimras |
| `tree-chop` | [Tree chop fall thud](https://opengameart.org/content/tree-chop-fall-thud), kheetor |
| `mining` | [Mining sample](https://opengameart.org/content/mining-sample), jordan4ibanez |
| `rock-break` | [Breaking rock](https://opengameart.org/content/breaking-rock), themightyglider |
| `workshop` | [68 workshop sounds](https://opengameart.org/content/68-workshop-sounds), bart (the `workshop` folder) |
| `steps` | [Different steps on wood, stone, leaves, gravel and mud](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud), TinyWorlds |
| `gold-sack` | [Sack of gold](https://opengameart.org/content/sack-of-gold), Amarikah |
| `earthquake` * | [Earthquake and open sesame](https://opengameart.org/content/earthquake-and-open-sesame), mieki256 |
| `rumble` * | [Rumble fx](https://opengameart.org/content/rumble-fx), CC0 |
| `crowd` * | [Crowd shouting and speaking ambience](https://opengameart.org/content/crowd-shoutingspeaking-ambience), CC0 |
| `cough` * | [Old man cough](https://opengameart.org/content/old-man-cough), CC0 |
| `creature` *, `creature2` * | [80 CC0 creature SFX](https://opengameart.org/content/80-cc0-creature-sfx) and [part 2](https://opengameart.org/content/80-cc0-creture-sfx-2), rubberduck: only the human coughs and snores |
| `breaking` * | [75 CC0 breaking, falling and hit SFX](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx), rubberduck |
| `creak` * | [Tree creaking](https://opengameart.org/content/tree-creaking), CC0 |
| `cicada` * | [Cicada 20200619](https://commons.wikimedia.org/wiki/File:Cicada_20200619.wav), Shyamal, CC0, saved as `cicada.wav` |
| `seagulls` | [Solo seagull sound effects](https://opengameart.org/content/solo-seagull-sound-effects): `Seagull Ambient 1` and `4`, Rango Mango |
| `park` | [Park ambiences](https://opengameart.org/content/park-ambiences): wind, shaped differently for the canyon, the peaks, the fjords, the dunes, the isles, the volcano and the Mediterranean shore, Thimras |
| `australwaves` | [CC0 nature, rain and water ambiences](https://opengameart.org/content/cc0-nature-rain-water-ambiences-11-long-field-recordings-%C2%B7-52-min), yorgen |
| `nps` | [Yellowstone sound library](https://www.nps.gov/yell/learn/photosmultimedia/soundlibrary.htm), US National Park Service staff recordings, public domain: grizzly vocalizations (Dan Bergum), bison and red fox (Shan Burson), elk bugles and coyotes (Neal Herbert), raven (David Restivo), sandhill cranes (Shan Burson), dawn chorus, chorus frogs, Maple fire, Porcelain Basin fumarole, Fountain Paint Pot, Black Growler, and thunder and birds (Jennifer Jerrett); wind in trees at Lower Geyser Basin, a stream on Geyser Hill and birds by Sulphide Spring (Peter Comley). Keep each MP3's original file name. |
| `commons` | Wikimedia Commons, under the original file names: [Elkbellow](https://commons.wikimedia.org/wiki/File:Elkbellow.ogg), [Wolf howls](https://commons.wikimedia.org/wiki/File:Wolf_howls.ogg), [Loons](https://commons.wikimedia.org/wiki/File:Loons.ogg), [Woodpecker tapping](https://commons.wikimedia.org/wiki/File:Woodpecker_tapping.ogg), [Rattlesnake](https://commons.wikimedia.org/wiki/File:Rattlesnake.ogg), [Geese Honking (distant)](https://commons.wikimedia.org/wiki/File:Geese_Honking_(distant).ogg), [Alligatorhiss](https://commons.wikimedia.org/wiki/File:Alligatorhiss.ogg) and [Alligatorbellow1](https://commons.wikimedia.org/wiki/File:Alligatorbellow1.ogg) (US Fish and Wildlife Service, public domain); [Herd of goats bleating](https://commons.wikimedia.org/wiki/File:Herd_of_goats_bleating.ogg) (stephan, public domain); [Indian Peafowl](https://commons.wikimedia.org/wiki/File:Indian_Peafowl.ogg) (Gypsypkd, public domain); [Pavo cristatus (call)](https://commons.wikimedia.org/wiki/File:Pavo_cristatus_(call).ogg) (Ke4roh, public domain); [Goat in Antefasy](https://commons.wikimedia.org/wiki/File:Goat_in_Antefasy.wav) (Gasybeaugosse2020, CC0); [Sheep bleat](https://commons.wikimedia.org/wiki/File:Sheep_bleat.ogg) (Eviatar Bach, CC0); [Greyjunglefowl](https://commons.wikimedia.org/wiki/File:Greyjunglefowl.ogg) (L. Shyamal, CC BY 2.5); [Pig grunt - Erdie](https://commons.wikimedia.org/wiki/File:Pig_grunt_-_Erdie.ogg) (erdie, CC BY 3.0); [Boar.Grwls(1)](https://commons.wikimedia.org/wiki/File:Boar.Grwls(1).ogg) (GrWolf1129, CC BY-SA 4.0); [Auerhahn](https://commons.wikimedia.org/wiki/File:Auerhahn.ogg) (Jugrü, CC BY-SA 3.0). |
| `med` | For the Mediterranean, each in its own folder: `vistula`, [Sea and river wave sounds](https://opengameart.org/content/sea-and-river-wave-sounds) (`VistulaShort_0.mp3`, RandomMind, CC0); `alki`, [Beach Ocean Waves](https://opengameart.org/content/beach-ocean-waves) (jasinski, CC0); `commons`, from Wikimedia Commons: [Wiehern](https://commons.wikimedia.org/wiki/File:Wiehern.ogg) (a neighing horse, public domain), [Phasianus colchicus](https://commons.wikimedia.org/wiki/File:Phasianus_colchicus.ogg) (public domain), [Phasianus colchicus - Common Pheasant - XC83152](https://commons.wikimedia.org/wiki/File:Phasianus_colchicus_-_Common_Pheasant_-_XC83152.ogg) (Jonathon Jongsma, CC BY-SA 3.0), [Phasianus colchicus - Common Pheasant XC503638](https://commons.wikimedia.org/wiki/File:Phasianus_colchicus_-_Common_Pheasant_XC503638.mp3) (Jochem Verweij, CC BY-SA 4.0) and [Домашний Осёл, Киприотский](https://commons.wikimedia.org/wiki/File:%D0%94%D0%BE%D0%BC%D0%B0%D1%88%D0%BD%D0%B8%D0%B9_%D0%9E%D1%81%D1%91%D0%BB,_%D0%9A%D0%B8%D0%BF%D1%80%D0%B8%D0%BE%D1%82%D1%81%D0%BA%D0%B8%D0%B9.ogg) (a Cypriot donkey, Warper up, CC BY-SA 3.0), saved with spaces as underscores. |

## Rebuilding

Use Python 3.12 in a virtual environment, with FFmpeg and `libmp3lame` on your path. The voices need a Mac with Apple silicon and about 10 GB of free space for the models, which download by themselves into `HF_HOME`. Run the following from the project root:

```sh
python -m pip install mlx-audio soundfile scipy
python scripts/audio/voices.py audition /path/to/takes
python scripts/audio/voices.py rouse /path/to/takes
python scripts/audio/voices.py record /path/to/takes
python scripts/audio/voices.py mend /path/to/takes
python scripts/audio/voices.py bundle /path/to/takes
python scripts/audio/calls.py /path/to/instruments
python scripts/audio/cues.py
python scripts/audio/foley.py /path/to/sound-packs
python scripts/audio/omens.py /path/to/sound-packs /path/to/instruments
python scripts/audio/music.py /path/to/music-downloads
python scripts/audio/preview.py
```

`/path/to/instruments` holds the two instrument libraries in folders named `VCSL` and `VSCO-2-CE`. To change a few lines, edit `cast.py`, delete their recordings from the `lines` folder of the takes, and run `record` and `bundle` again.

The last command checks every clip for clipping, near-silence and clean edges, and checks that every civilization has the same lines. Then it writes the preview. Run `npm test` for the playback rules: which line answers, placed sounds, the limit on copies, and that every map has music and ambience whose files exist. Run `SOAK_LAN=1 npm run test:multiplayer` with Chrome available to check alerts across two browsers.
