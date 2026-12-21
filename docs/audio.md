# Game audio

[Listen to the 74-second preview](audio-preview.mp3). It has each civilization's worker, archer and soldier, a few riders and grumbles, and some short conversations. Then come six alerts, a run of work sounds (axe, falling tree, pick, gold, hammer, collapse), battle sounds (clash, wound, bow, arrow, catapult, wall hit, death cry) and six animals: a grizzly, a bison, a goat, a peacock, a wolf and a loon.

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
- **Alerts** include an approaching computer-controlled wave, two damage alarms, building loss and completion, research, age advancement and game results. Under sustained damage the troop alarm can repeat every 12 seconds and the settlement alarm every 10 seconds. An alarm interrupts speech and displays a warning even if you are looking elsewhere. Muting alerts keeps the text visible. Ships and siege engines sound a cue when they are ready.
- **Unit voices** answer selection, movement and attack orders. Each line has three or four takes, used in turn. Workers name the job: wood, stone, gold, food, building or a hunt. They also say when a building they worked on is finished. A soldier, archer or worker introduces themselves when trained. Riders on horse, camel, boar, wolf or bear have their own speaker. Click the same unit five times quickly and it grumbles. While no fighting is near, two of your people on screen sometimes trade a line or two. One unit answers for the group, and ships answer with a bell. Under **Preview voices from**, choose a civilization and press **Play** beside **Unit voices** to hear its lines. A preview leaves your match assignment unchanged.

| Civilization | Worker | Archer | Soldier | Rider |
| --- | --- | --- | --- | --- |
| Crown Kingdom | Ready to work. | Bow strung. | For the Crown! | Sir knight, ready. |
| Sun Emirate | Gold for the bazaar. | Swift as the wind. | For the Emir! | My camel is restless. |
| Iron Host | Make it solid. | Crossbow loaded. | Iron endures! | The boar is fed. |
| Night Court | Still awake. | On silent feet. | Night falls! | The wolves are hungry. |
| Warlike Clan | Into the pines. | Through the trees. | For the clan! | The bear is grumpy. |

## Files

The game serves finished files from `assets/audio/` and `assets/music/`. Each sound bank is one MP3 with a JSON index of start times and durations in seconds.

- `signals`: the 28 alerts and interface cues.
- `battle`, `work`, `wild`: recorded effects.
- One bank per civilization: its 72 lines.
- `ambience/`: one seamless loop per kind of place, with `index.json` giving each loop's start and length.

A match loads the common banks, the recorded effects and the local player's civilization. Other voice sets load only for a preview. Sound plays in a 24 kHz audio context, which halves the memory decoded sound needs. Music streams through two audio elements, so a track is never held in memory whole. LAN guests receive event IDs for alerts in game snapshots. Tool strikes, blows, wounds, animal calls, falling trees and collapses are placed by each browser from what it draws, so each player hears their own view.

## Sources

- **Voices.** 360 lines are synthesized offline with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0). The [cast and dialogue](../scripts/audio/voices.py) give each civilization five speakers.
- **Alerts and interface cues.** The 28 sounds are generated from waveforms and filtered noise by [cues.py](../scripts/audio/cues.py).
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
| `earthquake` | [Earthquake and open sesame](https://opengameart.org/content/earthquake-and-open-sesame), mieki256 |
| `seagulls` | [Solo seagull sound effects](https://opengameart.org/content/solo-seagull-sound-effects): `Seagull Ambient 1` and `4`, Rango Mango |
| `park` | [Park ambiences](https://opengameart.org/content/park-ambiences): wind, shaped differently for the canyon, the peaks, the fjords, the dunes, the isles, the volcano and the Mediterranean shore, Thimras |
| `australwaves` | [CC0 nature, rain and water ambiences](https://opengameart.org/content/cc0-nature-rain-water-ambiences-11-long-field-recordings-%C2%B7-52-min), yorgen |
| `nps` | [Yellowstone sound library](https://www.nps.gov/yell/learn/photosmultimedia/soundlibrary.htm), US National Park Service staff recordings, public domain: grizzly vocalizations (Dan Bergum), bison and red fox (Shan Burson), elk bugles and coyotes (Neal Herbert), raven (David Restivo), sandhill cranes (Shan Burson), dawn chorus, chorus frogs, Maple fire, Porcelain Basin fumarole, Fountain Paint Pot, Black Growler, and thunder and birds (Jennifer Jerrett); wind in trees at Lower Geyser Basin, a stream on Geyser Hill and birds by Sulphide Spring (Peter Comley). Keep each MP3's original file name. |
| `commons` | Wikimedia Commons, under the original file names: [Elkbellow](https://commons.wikimedia.org/wiki/File:Elkbellow.ogg), [Wolf howls](https://commons.wikimedia.org/wiki/File:Wolf_howls.ogg), [Loons](https://commons.wikimedia.org/wiki/File:Loons.ogg), [Woodpecker tapping](https://commons.wikimedia.org/wiki/File:Woodpecker_tapping.ogg), [Rattlesnake](https://commons.wikimedia.org/wiki/File:Rattlesnake.ogg), [Geese Honking (distant)](https://commons.wikimedia.org/wiki/File:Geese_Honking_(distant).ogg), [Alligatorhiss](https://commons.wikimedia.org/wiki/File:Alligatorhiss.ogg) and [Alligatorbellow1](https://commons.wikimedia.org/wiki/File:Alligatorbellow1.ogg) (US Fish and Wildlife Service, public domain); [Herd of goats bleating](https://commons.wikimedia.org/wiki/File:Herd_of_goats_bleating.ogg) (stephan, public domain); [Indian Peafowl](https://commons.wikimedia.org/wiki/File:Indian_Peafowl.ogg) (Gypsypkd, public domain); [Pavo cristatus (call)](https://commons.wikimedia.org/wiki/File:Pavo_cristatus_(call).ogg) (Ke4roh, public domain); [Goat in Antefasy](https://commons.wikimedia.org/wiki/File:Goat_in_Antefasy.wav) (Gasybeaugosse2020, CC0); [Sheep bleat](https://commons.wikimedia.org/wiki/File:Sheep_bleat.ogg) (Eviatar Bach, CC0); [Greyjunglefowl](https://commons.wikimedia.org/wiki/File:Greyjunglefowl.ogg) (L. Shyamal, CC BY 2.5); [Pig grunt - Erdie](https://commons.wikimedia.org/wiki/File:Pig_grunt_-_Erdie.ogg) (erdie, CC BY 3.0); [Boar.Grwls(1)](https://commons.wikimedia.org/wiki/File:Boar.Grwls(1).ogg) (GrWolf1129, CC BY-SA 4.0); [Auerhahn](https://commons.wikimedia.org/wiki/File:Auerhahn.ogg) (Jugrü, CC BY-SA 3.0). |
| `med` | For the Mediterranean, each in its own folder: `vistula`, [Sea and river wave sounds](https://opengameart.org/content/sea-and-river-wave-sounds) (`VistulaShort_0.mp3`, RandomMind, CC0); `alki`, [Beach Ocean Waves](https://opengameart.org/content/beach-ocean-waves) (jasinski, CC0); `commons`, from Wikimedia Commons: [Wiehern](https://commons.wikimedia.org/wiki/File:Wiehern.ogg) (a neighing horse, public domain), [Phasianus colchicus](https://commons.wikimedia.org/wiki/File:Phasianus_colchicus.ogg) (public domain), [Phasianus colchicus - Common Pheasant - XC83152](https://commons.wikimedia.org/wiki/File:Phasianus_colchicus_-_Common_Pheasant_-_XC83152.ogg) (Jonathon Jongsma, CC BY-SA 3.0), [Phasianus colchicus - Common Pheasant XC503638](https://commons.wikimedia.org/wiki/File:Phasianus_colchicus_-_Common_Pheasant_XC503638.mp3) (Jochem Verweij, CC BY-SA 4.0) and [Домашний Осёл, Киприотский](https://commons.wikimedia.org/wiki/File:%D0%94%D0%BE%D0%BC%D0%B0%D1%88%D0%BD%D0%B8%D0%B9_%D0%9E%D1%81%D1%91%D0%BB,_%D0%9A%D0%B8%D0%BF%D1%80%D0%B8%D0%BE%D1%82%D1%81%D0%BA%D0%B8%D0%B9.ogg) (a Cypriot donkey, Warper up, CC BY-SA 3.0), saved with spaces as underscores. |

## Rebuilding

Use Python 3.10 in a virtual environment, with FFmpeg and `libmp3lame` on your path. For speech, download `kokoro-v1.0.onnx` and `voices-v1.0.bin` from the [kokoro-onnx model release](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.1) into a folder outside the project. The earlier `model-files-v1.0` release expects different inputs and will not work. Run the following from the project root:

```sh
python -m pip install kokoro-onnx==0.4.9 scipy
python scripts/audio/voices.py /path/to/weights
python scripts/audio/cues.py
python scripts/audio/foley.py /path/to/sound-packs
python scripts/audio/music.py /path/to/music-downloads
python scripts/audio/preview.py
```

The last command checks every clip for clipping, near-silence and clean edges, and checks that every civilization has the same lines. Then it writes the preview. Run `npm test` for the playback rules: which line answers, placed sounds, the limit on copies, and that every map has music and ambience whose files exist. Run `SOAK_LAN=1 npm run test:multiplayer` with Chrome available to check alerts across two browsers.
