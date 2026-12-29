"""Offline voice direction and dialogue. See docs/audio.md for the build steps."""
from pathlib import Path
import sys
import numpy as np
from scipy import signal
from kokoro_onnx import Kokoro
from pack import RATE, pack, room

# Every land role answers selection, movement and attack orders in several ways,
# grumbles when clicked too often and announces itself when trained. Workers name
# the job they are given. Siege crews share the infantry speaker, riders have their
# own. `chat` holds short exchanges between a worker (a) and a soldier (b), heard
# now and then while the army is at peace.
CAST = {
    'kingdom': {
        'worker': ('bf_emma', 1.03, {
            'select': ["Ready to work.", "What needs doing?", "Yes, my lord?", "At your service, sire."],
            'move': ["On my way.", "Right away.", "Off I go, then."],
            'attack': ["For our homes!", "Stand together!", "I'll give it a go!"],
            'annoyed': ["I do have work, you know.", "Still here. Still waiting.", "My hands aren't getting any younger."],
            'trained': ["A new pair of hands for the realm."],
            'wood': ["Timber it is.", "I'll fell a few oaks."],
            'stone': ["To the quarry.", "Good stone for the walls."],
            'gold': ["I'll find the gold.", "There's gold in them rocks."],
            'food': ["I'll fill the larder.", "Bread for the village."],
            'build': ["Foundations first.", "Hand me the plans."],
            'hunt': ["Venison tonight!"], 'done': ["It's finished, my lord!"]}),
        'infantry': ('bm_george', .95, {
            'select': ["At your service.", "The Crown commands.", "By your leave.", "Sword and shield ready."],
            'move': ["We march.", "Form up, lads!", "Onward."],
            'attack': ["For the Crown!", "Raise the banner!", "Have at them!"],
            'annoyed': ["Yes, I'm still here.", "Sir, my patience has a limit.", "Shall I polish my boots while I wait?"],
            'trained': ["Reporting for duty."]}),
        'crew': ('bm_george', .95, {'select': ["Royal engineers."], 'move': ["Roll out."], 'attack': ["By royal decree!"]}),
        'ranged': ('bf_alice', 1.0, {
            'select': ["Crown watch.", "Your orders?", "Bow strung.", "Eyes sharp."],
            'move': ["Taking position.", "We move as one.", "Moving to cover."],
            'attack': ["Mark the moment!", "For the realm!", "Loose!"],
            'annoyed': ["My string is quite taut, thank you.", "Pick a target, please.", "I could hit you from here."],
            'trained': ["Archer ready."]}),
        'rider': ('bm_lewis', 1.0, {
            'select': ["Sir knight, ready.", "My steed awaits."], 'move': ["Spurs in!", "Ride on!"],
            'attack': ["Charge!", "For king and Crown!"], 'trained': ["A knight of the realm."]}),
        'chat': [("Fine weather for the harvest.", "Fine weather for a war, too."),
                 ("Heard the king's got a new hat.", "He'll want a new tax to pay for it."),
                 ("I'd rather watch the oven than the road.", "Then who'll watch the road?"),
                 ("When do we rest?", "When the walls are finished.")]
    },
    'emirate': {
        'worker': ('am_liam', 1.02, {
            'select': ["Peace to you.", "Another commission?", "How may I serve?", "Speak, and it is done."],
            'move': ["The road is clear.", "With pleasure.", "Quick as a caravan."],
            'attack': ["Guard the market!", "Stand with me!", "Sand in their eyes!"],
            'annoyed': ["The sun is hot, and so is my temper.", "I am counting grains of sand.", "Even the camels are bored."],
            'trained': ["Ready to serve the city."],
            'wood': ["To the palms.", "Cedar for the bazaar."],
            'stone': ["Stone for the city.", "Sandstone, fine and golden."],
            'gold': ["Gold for the bazaar.", "The mine is rich today."],
            'food': ["To the gardens.", "Dates and figs, coming up."],
            'build': ["The guild will build it.", "Brick by brick."],
            'hunt': ["A gazelle for the feast."], 'done': ["The work is complete."]}),
        'infantry': ('am_onyx', .97, {
            'select': ["Sun guard.", "I hear you.", "Command me.", "Steel and sunlight."],
            'move': ["With the dawn.", "The sands guide us.", "Across the dunes."],
            'attack': ["For the Emir!", "Like the rising sun!", "Strike true!"],
            'annoyed': ["I have heard you, honoured one.", "Patience is a virtue. Mine is gone.", "Must you shine that light on me?"],
            'trained': ["The Sun Guard is ready."]}),
        'crew': ('am_onyx', .97, {'select': ["Guild engineers."], 'move': ["Wheels in motion."], 'attack': ["For the golden city!"]}),
        'ranged': ('af_kore', 1.01, {
            'select': ["Eyes on the horizon.", "Sun scouts ready.", "Arrow on the string.", "I see far."],
            'move': ["Swift as the wind.", "Over the sand.", "Following the stars."],
            'attack': ["Blaze bright!", "For the oasis!", "Let fly!"],
            'annoyed': ["The horizon is more interesting.", "Yes, still here.", "Shall I count the dunes for you?"],
            'trained': ["Scout ready."]}),
        'rider': ('am_adam', .96, {
            'select': ["My camel is restless.", "Lance ready."], 'move': ["Hut, hut!", "Ride with the wind!"],
            'attack': ["Charge the line!", "For the Emir!"], 'trained': ["Camel rider ready."]}),
        'chat': [("The well is low again.", "Then pray for rain, and sharpen your sword."),
                 ("Have you seen the new market?", "Seen it? I guard it."),
                 ("These dunes move every night.", "So do the thieves."),
                 ("One more tower, and then tea.", "There is always one more tower.")]
    },
    'iron-host': {
        'worker': ('bm_lewis', .95, {
            'select': ["Tools ready.", "Name the job.", "Foreman?", "What's the quota?"],
            'move': ["Aye, foreman.", "Boots on stone.", "Moving."],
            'attack': ["Defend the forge!", "Hold fast!", "Hammers up!"],
            'annoyed': ["Quota won't meet itself.", "Clock's ticking, foreman.", "I've got soot to scrub."],
            'trained': ["Another pair of hands for the forge."],
            'wood': ["Wood for the fires.", "Fuel for the furnace."],
            'stone': ["To the stone pit.", "Rock for the walls."],
            'gold': ["Down to the seams.", "Ore, heavy and bright."],
            'food': ["Rations coming.", "Stew for the line."],
            'build': ["Make it solid.", "I'll lay the stone."],
            'hunt': ["Meat for the mess hall."], 'done': ["Built to last."]}),
        'infantry': ('am_fenrir', .87, {
            'select': ["Shields locked.", "Awaiting orders.", "Ready for the line.", "Awaiting orders."],
            'move': ["In step.", "On the double.", "March."],
            'attack': ["Iron endures!", "No retreat!", "Crush them!"],
            'annoyed': ["Orders, not pokes.", "This armour is heavy, you know.", "Stop tapping my helmet."],
            'trained': ["Shield wall, reporting."]}),
        'crew': ('am_fenrir', .87, {'select': ["Heavy crew ready."], 'move': ["Keep it rolling."], 'attack': ["Hear the iron sing!"]}),
        'ranged': ('am_eric', .91, {
            'select': ["Watch detail.", "All accounted for.", "Crossbow loaded.", "Bolts ready."],
            'move': ["Moving out.", "As ordered.", "Relocating."],
            'attack': ["For the Host!", "Stand firm!", "Fire!"],
            'annoyed': ["Cranking this thing takes time.", "Yes. Still loaded.", "Point me at something."],
            'trained': ["Crossbow, reporting."]}),
        'rider': ('am_michael', .9, {
            'select': ["The boar is fed.", "Tusks sharp."], 'move': ["Through the mud!", "Forward, pig!"],
            'attack': ["Gore them!", "Ride them down!"], 'trained': ["Boar rider ready."]}),
        'chat': [("Shift ends at sundown?", "Shift ends when the war ends."),
                 ("I forged that blade, you know.", "It's blunt."),
                 ("The furnace never sleeps.", "Neither do we, apparently."),
                 ("Count off!", "One. Just me, sir.")]
    },
    'night-court': {
        'worker': ('af_nicole', .98, {
            'select': ["Still awake.", "You called?", "In the dark, as ever.", "Whisper, and I'll hear."],
            'move': ["Without a sound.", "Through the mist.", "Softly, softly."],
            'attack': ["Save the court!", "No more hiding!", "Teeth and claws!"],
            'annoyed': ["The night is long, and so is this.", "I'd rather be asleep in my coffin.", "Must you stare?"],
            'trained': ["Another servant of the night."],
            'wood': ["Into the grove.", "Blackwood, cut by moonlight."],
            'stone': ["Pale stone.", "Stone for the crypts."],
            'gold': ["A glint in the dark.", "Gold for the pale throne."],
            'food': ["A midnight harvest.", "Bread for the living."],
            'build': ["Before sunrise.", "The work begins."],
            'hunt': ["The hunt is on."], 'done': ["Finished, before the dawn."]}),
        'infantry': ('bm_daniel', .93, {
            'select': ["The court listens.", "At dusk, we rise.", "Speak softly.", "I serve the night."],
            'move': ["Through the veil.", "Quietly now.", "Into the dark."],
            'attack': ["Night falls!", "For the pale throne!", "Let them bleed!"],
            'annoyed': ["You are very persistent.", "Darkness is patient. I am not.", "The sun isn't up. Neither is my mood."],
            'trained': ["Risen and ready."]}),
        'crew': ('bm_daniel', .93, {'select': ["The bell awaits."], 'move': ["Under cover of night."], 'attack': ["Let it toll!"]}),
        'ranged': ('bf_isabella', .94, {
            'select': ["Moon watch.", "I see them.", "Silent as frost.", "The moon is bright tonight."],
            'move': ["On silent feet.", "Into shadow.", "Following the moon."],
            'attack': ["By moonlight!", "The veil lifts!", "Pierce them!"],
            'annoyed': ["Even ghosts need rest.", "Yes, yes, I'm watching.", "You'll scare the bats."],
            'trained': ["Moon watch, ready."]}),
        'rider': ('am_echo', .92, {
            'select': ["The wolves are hungry.", "Ready to howl."], 'move': ["Run with the pack!", "Swift and silent."],
            'attack': ["Let the wolves loose!", "Tear them down!"], 'trained': ["Wolf rider, ready."]}),
        'chat': [("Did you hear that?", "Only the wolves. Probably."),
                 ("The moon is full tonight.", "Then lock the larder."),
                 ("Why do we never work by day?", "Because the day is rude."),
                 ("Who left the bell tower open?", "Not me. I fear heights.")]
    },
    'warlike-clan': {
        'worker': ('af_bella', .96, {
            'select': ["What do we need?", "Hands are free.", "Aye?", "Here, chief."],
            'move': ["Off I go.", "Lead the way.", "Over the stones."],
            'attack': ["For our kin!", "Together now!", "Get them!"],
            'annoyed': ["I'm not a drum, stop beating on me.", "The bears are smarter than this.", "Ask me nicely."],
            'trained': ["Another hand for the clan."],
            'wood': ["Into the pines.", "Logs for the long hall."],
            'stone': ["Up the ridge.", "Stones for the cairn."],
            'gold': ["I'll bring back gold.", "Shiny rocks, coming up."],
            'food': ["Food for the hall.", "Berries and roots."],
            'build': ["Raise the beams.", "Let's build it!"],
            'hunt': ["Spear the beast!"], 'done': ["Done! Feast tonight."]}),
        'infantry': ('bm_fable', .86, {
            'select': ["Clan stands ready.", "Speak, chief.", "Axe in hand.", "Who needs a fight?"],
            'move': ["Follow my lead.", "Over the hills.", "Move it!"],
            'attack': ["For the clan!", "Let them hear us!", "Blood and thunder!"],
            'annoyed': ["Poke me again and I'll bite.", "I'm saving my rage for them.", "Chief, I'm getting bored."],
            'trained': ["Clan warrior, here!"]}),
        'crew': ('bm_fable', .86, {'select': ["The crew is here."], 'move': ["Heave together!"], 'attack': ["Shake the hills!"]}),
        'ranged': ('af_river', .95, {
            'select': ["Ridge runners.", "I know these woods.", "Javelin ready.", "Quiet in the trees."],
            'move': ["Through the trees.", "Quick feet.", "Up the ridge."],
            'attack': ["For the wilds!", "Hear us roar!", "Throw!"],
            'annoyed': ["The trees talk more than you.", "Yes, chief. Still here.", "Find me something to hunt."],
            'trained': ["Ridge runner, ready."]}),
        'rider': ('am_puck', .9, {
            'select': ["The bear is grumpy.", "Ready to ride."], 'move': ["Lumber on!", "Hold on tight!"],
            'attack': ["Maul them!", "Bear charge!"], 'trained': ["Bear rider ready."]}),
        'chat': [("Who ate the honey?", "Ask the bear."),
                 ("My axe is thirsty.", "Then dip it in the river."),
                 ("The chief snores like thunder.", "That was thunder."),
                 ("Sing the war song!", "Not before breakfast.")]
    }
}


def lines(cast):
    """Clip keys and their text. A role's only line of a kind has no number."""
    for role, entry in cast.items():
        if role == 'chat':
            for i, (a, b) in enumerate(entry):
                yield f'chat.{i}.a', 'worker', a
                yield f'chat.{i}.b', 'infantry', b
            continue
        for action, texts in entry[2].items():
            for i, text in enumerate(texts):
                yield (f'{role}.{action}.{i}' if len(texts) > 1 else f'{role}.{action}'), role, text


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
    for name, cast in CAST.items():
        clips = {}
        for key, role, text in lines(cast):
            voice, pitch, _ = cast[role]
            clips[key] = speak(model, voice, pitch, text, name == 'night-court')
        pack(name, clips)
