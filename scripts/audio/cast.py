"""Who speaks for each people, how they sound and what they say. voices.py records them.

Each people has a way of talking of its own:
  Valmere   plain country English at work, courtly in armour; proverbs and good manners
  Shamsar   courteous and full of pictures, with an Arabic accent and a few Arabic words
  Ferrgard  as few words as will do, with a German accent
  Noctharn  quiet, slow and dry, with a Slavic accent
  Skarnvik  loud, merry and boastful, with a Norwegian accent

`voice` describes the speaker. `tongue` is the language each of them learned first: a speaker is
recorded talking it, and that recording is what gives the English lines their accent.

Workers name the job they are given. Siege crews share the infantry speaker. `chat` holds short
exchanges between a worker (a) and a soldier (b), heard now and then in peace. The herald tells
of what happens to the whole people, after its call has sounded (calls.py).
"""

# Ferrgard's lines as a German would write down their sound. A German voice that recognises an
# English word drops its accent; it cannot recognise these.
SPELT = {
    'Ja?': 'Ja?',
    'Work?': 'Wörk?',
    'Hammer is ready.': 'Hammer is reddi.',
    'Speak. I am busy.': 'Spiek. Ei äm bissi.',
    'Good. I go.': 'Gutt. Ei goh.',
    'Ja, ja. Walking.': 'Ja, ja. Woking.',
    'One step, then the next.': 'Wonn stepp, denn se next.',
    'Hands off my forge!': 'Hents off mei fortsch!',
    'Hammers up! Hit them!': 'Hammers app! Hitt semm!',
    'Out! Out of here!': 'Aut! Aut off hier!',
    'Nein.': 'Nein.',
    'You click. I work. Who is useful?': 'Ju klick. Ei wörk. Huh is jusful?',
    'I have soot older than you.': 'Ei häw sutt older sänn ju.',
    'New worker. Strong back.': 'Nju wörker. Strong bäck.',
    'Wood for the fire.': 'Wudd for se feier.',
    'Tree falls. Good.': 'Trie fohls. Gutt.',
    'Stone. Finally.': 'Stohn. Feineli.',
    'The mountain can spare some.': 'Se maunten känn spär samm.',
    'Down the shaft. Good luck.': 'Daun se schaft. Gutt lack.',
    'Heavy. I like heavy.': 'Hewwi. Ei leik hewwi.',
    'Soup needs things in it.': 'Suhp nieds sings in itt.',
    'Bread and sausage.': 'Bredd änd sossitsch.',
    'Thick walls. Thicker.': 'Thick wolls. Thicker.',
    'I measure two times.': 'Ei mescher tuh teims.',
    'Meat. Very good.': 'Miet. Werri gutt.',
    'Finished. It will not fall.': 'Finischt. Itt will nott fohl.',
    'Ja, commander.': 'Ja, kommander.',
    'Shield is up.': 'Schield is app.',
    'Orders.': 'Orders.',
    'We stand.': 'We ständ.',
    'March.': 'Martsch.',
    'Forward. All.': 'Forwerd. Oll.',
    'Left, right. Simple.': 'Left, reit. Simpel.',
    'Vorwärts!': 'Vorwärts!',
    'For Ferrgard!': 'For Ferrgard!',
    'Break them!': 'Brehk semm!',
    'The helmet is not a doorbell.': 'Se helmet is nott ä dohrbell.',
    'I am iron. Iron does not chat.': 'Ei äm eiern. Eiern dass nott tschätt.',
    'Again? Write it down.': 'Ägenn? Reit itt daun.',
    'One more in the wall.': 'One mohr in se wall.',
    'Machine is oiled.': 'Maschien is eult.',
    'Push. Harder.': 'Pusch. Harder.',
    'Wall? What wall?': 'Woll? Wott woll?',
    'Bolt is loaded.': 'Bolt is lohdet.',
    'Distance?': 'Distenz?',
    'I have counted them.': 'Ei häw kauntet semm.',
    'Ready. Obviously.': 'Reddi. Obwiesli.',
    'New position.': 'Nju position.',
    'Understood.': 'Anderstudd.',
    'Moving. Quietly.': 'Muhwing. Kweietli.',
    'Aim. Shoot. Next.': 'Ehm. Schuht. Next.',
    'Through the armour!': 'Sruh se armer!',
    'Shoot!': 'Schuht!',
    'Winding takes time. So do you.': 'Weinding tehks teim. Soh duh ju.',
    'This is not in the plan.': 'Sis is nott in se plänn.',
    'Point at the enemy. Not at me.': 'Peunt ätt se ennemi. Nott ätt mie.',
    'Crossbow. Checked and ready.': 'Krossboh. Tscheckt änd reddi.',
    'The pig is hungry.': 'Se pigg is hangri.',
    'Good pig. Ugly pig.': 'Gutt pigg. Aggli pigg.',
    'Run, fat one!': 'Rann, fätt wann!',
    'Through the mud!': 'Sruh se madd!',
    'Tusks first!': 'Tasks först!',
    'Over them, pig!': 'Ohwer demm, pigg!',
    'Pig has armour. Me also.': 'Pigg häs armer. Mie olso.',
    'The mountain is silent.': 'Se maunten is seilent.',
    'Show me the wound.': 'Schoh mie se wuhnd.',
    'Hm.': 'Hmm.',
    'I go. Slowly.': 'Ei goh. Slohli.',
    'Stone does not hurry.': 'Stohn dass nott harri.',
    'No. I mend.': 'Noh. Ei mend.',
    'Now we are quiet.': 'Nau wie ahr kweiet.',
    'I came down from the mountain.': 'Ei kehm daun fromm se maunten.',
    'Attack! Our men are fighting!': 'Ättäck! Auer menn ahr feiting!',
    'Alarm! They hit our line!': 'Alarm! Seh hitt auer lein!',
    'Alarm! They hit the walls!': 'Alarm! Seh hitt se wolls!',
    'Everyone up! The town is attacked!': 'Ewriwann app! Se taun is ättäckt!',
    'Enemy army. Coming now.': 'Ennemi armi. Kamming nau.',
    'They come. Many. Good.': 'Seh kamm. Männi. Gutt.',
    'One building less. Build again.': 'Wann bilding less. Bild ägenn.',
    'New tool. Better tool.': 'Nju tuhl. Better tuhl.',
    'New age. Same iron. More of it.': 'Nju ehdsch. Sehm eiern. Mohr off itt.',
    'We won. Of course we won.': 'Wie wann. Off kohrs wie wann.',
    'The fire is out.': 'Se feier is aut.',
    'Storm. Stay away from trees.': 'Storm. Steh äweh fromm tries.',
    'No water. Drink beer.': 'Noh woter. Drink bier.',
    'Witch work! Stand firm!': 'Witsch wörk! Ständ förm!',
    'The soup was good today.': 'Se suhp wos gutt tudeh.',
    'It was the same soup.': 'Itt wos se sehm suhp.',
    'I made that sword, you know.': 'Ei mehd sätt sord, ju noh.',
    'I know. It is bent.': 'Ei noh. Itt is bent.',
    'Do you ever laugh?': 'Duh ju ewwer läff?',
    'I did. In spring.': 'Ei didd. In spring.',
    'Count off!': 'Kaunt off!',
    'One. Only me.': 'Wonn. Ohnli mie.',
}

TONGUE = {
    'kingdom': ('English', "Stand fast now, and mind the river road. My father kept this farm, and his father before him, and there has never been a harder winter than the last."),
    'emirate': ('Arabic', "السلام على هذا الطريق يا صديقي. الخيول مرتاحة والماء عذب، وسنركب قبل أن ترتفع الشمس."),
    'iron-host': ('German', "Wir arbeiten, wir essen, wir arbeiten wieder. Diese Mauer wird stehen, wenn der Berg längst Staub ist. Gib mir den Hammer und tritt zurück."),
    'night-court': ('Russian', "Мы просыпаемся, когда деревня спит. Ступай тихо, мой друг, ведь у ночи очень хорошие уши. Чего ты желаешь?"),
    'warlike-clan': ('Norwegian', "Ha! Vinden er god og øksa er skarp. Vi ror ved daggry, brødre, og vi drikker i hallen deres før natten kommer!")
}

CAST = {
    'kingdom': {
        'worker': ("A cheerful English countrywoman of about thirty with a West Country farm accent and rolled R's. Warm, earthy, practical.", {
            'select': ["Mornin', m'lord.", "What wants doing?", "Aye, I'm listening.", "Sleeves are rolled."],
            'move': ["Right you are.", "Off I trot, then.", "I'll be there before the kettle."],
            'attack': ["Get off our land!", "Pitchforks, everyone!", "Not my barn, you don't!"],
            'annoyed': ["The cow's more patient than I am.", "Poke the dough, not the baker.", "I've a field to get back to, m'lord."],
            'trained': ["Fresh from the farm, m'lord."],
            'wood': ["I'll fell us an oak.", "Good timber makes a good home."], 'stone': ["To the quarry, then.", "Stone for stout walls."],
            'gold': ["There's a glint in them hills.", "Gold for the king's purse."], 'food': ["Bread won't bake itself.", "I'll fill the larder."],
            'build': ["Foundations first.", "Straight and true, I promise."], 'hunt': ["Venison pie tonight!"], 'done': ["There she stands, m'lord!"]}),
        'infantry': ("An English sergeant at arms in his forties. Deep, sturdy, warm British baritone, proud and dependable.", {
            'select': ["At your service, my liege.", "Shield up, chin up.", "Your word, my lord?", "Valmere stands ready."],
            'move': ["Form up, lads.", "By the left, march.", "Banners forward."],
            'attack': ["For Valmere!", "Have at them, lads!", "Hold the line and strike!"],
            'annoyed': ["My lord, I am already standing.", "A watched soldier never marches.", "Shall I salute again, my liege?"],
            'trained': ["Sworn in and standing tall."]}),
        'crew': (None, {'select': ["Engine greased, my lord."], 'move': ["Mind the wheels, lads."], 'attack': ["Knock on their gate!"]}),
        'ranged': ("A young English noblewoman, an archer. Clear, bright, crisp British voice, witty and confident.", {
            'select': ["String's dry, eye's keen.", "Point me at it.", "Goose feather, straight as truth.", "Longbow, my lord."],
            'move': ["Light feet, ladies.", "To higher ground.", "We'll find a better view."],
            'attack': ["Nock, draw, loose!", "Mind your heads!", "Straight to the mark!"],
            'annoyed': ["I never miss. Do keep that in mind.", "Patience is half of archery.", "That's my good sleeve, thank you."],
            'trained': ["An archer of Valmere, my lord."]}),
        'rider': ("A gallant young English knight. Ringing, courtly British tenor, cheerful and bold.", {
            'select': ["Saddled and sworn.", "My horse says yes."], 'move': ["At the gallop!", "Ride, and ride well!"],
            'attack': ["Lances down!", "For crown and honour!"], 'trained': ["A knight takes the field."]}),
        'priest': ("An elderly English abbot. Gentle, kind, slightly husky British voice, slow and comforting.", {
            'select': ["The flame is lit.", "Who is hurt, my child?", "Peace on this house."], 'move': ["I walk in the light.", "Slow steps, but sure."],
            'attack': ["I carry no sword, my lord."], 'pray': ["Let us keep the Dawnflame."], 'trained': ["The Dawnflame sends me to you."]}),
        'herald': ("An English town crier. Loud, ringing, carrying British voice, formal and urgent.", {
            'attack': ["My lord! Our men are set upon!", "To arms! Our company is attacked!"], 'base': ["Ring the bells! They strike our homes!", "To the walls! The town is attacked!"],
            'wave': ["Banners on the road! They are coming!", "The watch sees an army, my lord!"], 'loss': ["Alas, a roof has fallen."],
            'research': ["Our craftsmen have learned something new."], 'age': ["Hear ye! A new age dawns on Valmere!"],
            'victory': ["Victory, my lord! Ring every bell!"], 'defeat': ["The crown has fallen. Keep the flame alive."],
            'storm': ["Black clouds, my lord! Get indoors!"], 'drought': ["The wells run low, my lord."], 'curse': ["Foul witchcraft is upon us!"]}),
        'chat': [("My gran says it'll rain by noon.", "Your gran says that every day."), ("Heard the king's got a new hat?", "Aye. And we've got a new tax."),
                 ("You ever fought a dragon?", "No, but I've met your goose."), ("When do we rest?", "When the walls are finished.")]
    },
    'emirate': {
        'worker': ("A friendly Arab craftsman in his thirties. Warm, lively, generous male voice with melodic phrasing.", {
            'select': ["Ahlan, my friend.", "You honour me.", "Hadir. What shall I do?", "My hands are yours."],
            'move': ["Yalla, I am going.", "With joy, with joy.", "Like water down the channel."],
            'attack': ["Away from my garden!", "Together, my brothers!", "Sand in their eyes!"],
            'annoyed': ["My friend, even the camel sighs.", "Drink some tea. Then ask again.", "I have counted every grain of sand."],
            'trained': ["Peace be on you. I am ready."],
            'wood': ["Cedar, sweet as incense.", "I go to the trees."], 'stone': ["Stone that remembers the sun.", "White stone for the city."],
            'gold': ["Gold shines for the patient.", "The earth hides a small sun."], 'food': ["Dates, figs and honey.", "A guest must never go hungry."],
            'build': ["First the well, then the wall.", "It will be beautiful."], 'hunt': ["Tonight we feast, my friends!"], 'done': ["Look! Is it not a jewel?"]}),
        'infantry': ("A dignified Arab guard captain in his forties. Rich, deep, resonant male voice, calm and proud.", {
            'select': ["Hadir, my commander.", "The sun sees all.", "Speak, and it is done.", "My blade is awake."],
            'move': ["Yalla, forward!", "As the shadow follows.", "The sands know our feet."],
            'attack': ["For Shamsar!", "Strike like noon!", "Show them the sun!"],
            'annoyed': ["Patience is a tree with bitter roots.", "My commander, I heard you yesterday.", "You shine that lamp in my eyes."],
            'trained': ["The Sun Guard stands with you."]}),
        'crew': (None, {'select': ["The great wheel is ready."], 'move': ["Gently, she is heavy."], 'attack': ["Open their door for us!"]}),
        'ranged': ("A young Arab woman, a desert scout. Clear, quick, confident female voice with a smile in it.", {
            'select': ["I see the hawk before it sees me.", "Three arrows, three answers.", "The horizon is mine.", "Hadir."],
            'move': ["Lighter than dust.", "We follow the stars.", "Yalla, quickly!"],
            'attack': ["Fly, my little falcons!", "One breath, one arrow!", "For the oasis!"],
            'annoyed': ["Shh. You frighten the gazelles.", "I can see your patience from here. It is small.", "Ask the moon. She has more time."],
            'trained': ["The desert sent me."]}),
        'rider': ("A bold young Arab camel rider. Energetic, ringing male voice, laughing and fearless.", {
            'select': ["My camel has opinions.", "We drink the wind."], 'move': ["Yalla, yalla!", "Race me, brothers!"],
            'attack': ["Ride through them!", "Like a storm of sand!"], 'trained': ["Camel and rider, one heart."]}),
        'priest': ("An old Arab sage. Soft, deep, gravelly male voice, slow, wise and tender.", {
            'select': ["A lamp for every traveller.", "Sit. Tell me where it hurts.", "Peace, peace."], 'move': ["The road is also a prayer.", "I bring the light."],
            'attack': ["My hand is only for healing."], 'pray': ["We light the seven lamps."], 'trained': ["I have crossed the dark to you."]}),
        'herald': ("An Arab court herald. Powerful, carrying male voice, solemn, urgent and musical.", {
            'attack': ["My Emir! They fall on our riders!", "Swords out! Our people are attacked!"], 'base': ["The city! They strike the city!", "Close the gates! Enemies at the wall!"],
            'wave': ["Dust on the horizon! An army comes!", "My Emir, they march on us!"], 'loss': ["A house of ours is dust."],
            'research': ["Our scholars open a new book."], 'age': ["Rejoice! A new sun rises over Shamsar!"],
            'victory': ["Victory! Let the drums speak all night!"], 'defeat': ["The lamps go out, one by one."],
            'storm': ["The sky is angry! Find shelter!"], 'drought': ["The land is thirsty. We know this thirst."], 'curse': ["An evil eye has fallen on us!"]}),
        'chat': [("The well is low again.", "Then we will tell shorter stories."), ("Have you seen the new market?", "Seen it? I guard it."),
                 ("My camel winked at me.", "Then she has sold your lunch."), ("One more tower, and then tea.", "There is always one more tower.")]
    },
    'iron-host': {
        'worker': ("A stout middle-aged German smith. Low, rough, matter-of-fact male voice, tired but solid.", {
            'select': ["Ja?", "Work?", "Hammer is ready.", "Speak. I am busy."],
            'move': ["Good. I go.", "Ja, ja. Walking.", "One step, then the next."],
            'attack': ["Hands off my forge!", "Hammers up! Hit them!", "Out! Out of here!"],
            'annoyed': ["Nein.", "You click. I work. Who is useful?", "I have soot older than you."],
            'trained': ["New worker. Strong back."],
            'wood': ["Wood for the fire.", "Tree falls. Good."], 'stone': ["Stone. Finally.", "The mountain can spare some."],
            'gold': ["Down the shaft. Good luck.", "Heavy. I like heavy."], 'food': ["Soup needs things in it.", "Bread and sausage."],
            'build': ["Thick walls. Thicker.", "I measure two times."], 'hunt': ["Meat. Very good."], 'done': ["Finished. It will not fall."]}),
        'infantry': ("A veteran German soldier in heavy armour. Very deep, gravelly male voice, blunt, heavy and clipped.", {
            'select': ["Ja, commander.", "Shield is up.", "Orders.", "We stand."],
            'move': ["March.", "Forward. All.", "Left, right. Simple."],
            'attack': ["Vorwärts!", "For Ferrgard!", "Break them!"],
            'annoyed': ["The helmet is not a doorbell.", "I am iron. Iron does not chat.", "Again? Write it down."],
            'trained': ["One more in the wall."]}),
        'crew': (None, {'select': ["Machine is oiled."], 'move': ["Push. Harder."], 'attack': ["Wall? What wall?"]}),
        'ranged': ("A stern German crossbowman in his thirties. Dry, precise, clipped male voice with no nonsense.", {
            'select': ["Bolt is loaded.", "Distance?", "I have counted them.", "Ready. Obviously."],
            'move': ["New position.", "Understood.", "Moving. Quietly."],
            'attack': ["Aim. Shoot. Next.", "Through the armour!", "Shoot!"],
            'annoyed': ["Winding takes time. So do you.", "This is not in the plan.", "Point at the enemy. Not at me."],
            'trained': ["Crossbow. Checked and ready."]}),
        'rider': ("A huge jolly German boar rider. Booming, rough, throaty male voice.", {
            'select': ["The pig is hungry.", "Good pig. Ugly pig."], 'move': ["Run, fat one!", "Through the mud!"],
            'attack': ["Tusks first!", "Over them, pig!"], 'trained': ["Pig has armour. Me also."]}),
        'priest': ("An old German mountain hermit. Slow, hollow, very deep quiet male voice.", {
            'select': ["The mountain is silent.", "Show me the wound.", "Hm."], 'move': ["I go. Slowly.", "Stone does not hurry."],
            'attack': ["No. I mend."], 'pray': ["Now we are quiet."], 'trained': ["I came down from the mountain."]}),
        'herald': ("A German watch sergeant shouting from a tower. Hard, loud, deep male voice, urgent and brief.", {
            'attack': ["Attack! Our men are fighting!", "Alarm! They hit our line!"], 'base': ["Alarm! They hit the walls!", "Everyone up! The town is attacked!"],
            'wave': ["Enemy army. Coming now.", "They come. Many. Good."], 'loss': ["One building less. Build again."],
            'research': ["New tool. Better tool."], 'age': ["New age. Same iron. More of it."],
            'victory': ["We won. Of course we won."], 'defeat': ["The fire is out."],
            'storm': ["Storm. Stay away from trees."], 'drought': ["No water. Drink beer."], 'curse': ["Witch work! Stand firm!"]}),
        'chat': [("The soup was good today.", "It was the same soup."), ("I made that sword, you know.", "I know. It is bent."),
                 ("Do you ever laugh?", "I did. In spring."), ("Count off!", "One. Only me.")]
    },
    'night-court': {
        'worker': ("A pale young Slavic servant woman. Soft, breathy, low female voice, half asleep and quietly amused.", {
            'select': ["You are awake? So am I.", "Da, master?", "I heard you thinking.", "The candle is still burning."],
            'move': ["No one will hear me.", "I go with the fog.", "Softly, softly."],
            'attack': ["I also have teeth!", "Leave our village!", "Put out their lights!"],
            'annoyed': ["Even the owl has gone to bed.", "I will remember this. I remember everything.", "Master, you are breathing on me."],
            'trained': ["I rose early. It was midnight."],
            'wood': ["The black trees will not mind.", "I will ask the forest nicely."], 'stone': ["Cold stone. My favourite.", "Stone for a quiet house."],
            'gold': ["It glitters. How vulgar.", "Gold keeps well in the dark."], 'food': ["Beetroot. Only beetroot, I promise.", "The living must eat."],
            'build': ["Narrow windows, yes?", "It will have a good cellar."], 'hunt': ["I smell supper."], 'done': ["It is finished. Mind the cellar."]}),
        'infantry': ("A cold aristocratic Slavic nobleman. Low, smooth, quiet male voice, slow, elegant and menacing.", {
            'select': ["I was only resting.", "The night is listening.", "You rang?", "I have all the time in the world."],
            'move': ["Without a sound.", "We are already there.", "Follow the fog."],
            'attack': ["Good night.", "For Noctharn!", "Let them see the dark!"],
            'annoyed': ["I have waited a hundred years. You cannot wait one minute?", "How warm your hand is.", "Do not wake me for this."],
            'trained': ["It is good to be up again."]}),
        'crew': (None, {'select': ["The bell is hungry."], 'move': ["Cover the wheels with cloth."], 'attack': ["Wake them up."]}),
        'ranged': ("A mysterious Slavic woman, a night archer. Dark, velvety, calm female voice, almost a whisper.", {
            'select': ["I can hear a heart at ninety steps.", "The moon holds my lantern.", "Still here. Still watching.", "Whisper it."],
            'move': ["From shadow to shadow.", "They will not look up.", "I am the draught in the hall."],
            'attack': ["Sleep now.", "One for the moon.", "They never see the second arrow."],
            'annoyed': ["The bats are better company.", "Shh. I was listening to the snow.", "You stare. I also stare."],
            'trained': ["You did not hear me come in. Good."]}),
        'rider': ("A wild Slavic wolf rider. Hoarse, growling, low male voice, hungry and dangerous.", {
            'select': ["She bites. So do I.", "The pack is restless."], 'move': ["Run, my grey ones.", "Noses down."],
            'attack': ["Supper!", "Tear the line open!"], 'trained': ["The wolf chose me."]}),
        'priest': ("An ancient Slavic priestess. Thin, cracked, whispering old female voice, tender and eerie.", {
            'select': ["The dead send greetings.", "Give me your hand. So cold.", "I see you, little one."], 'move': ["I float. Nearly.", "Behind the veil and back."],
            'attack': ["They will come to me in time."], 'pray': ["Draw the veil."], 'trained': ["I have spoken with your grandmother."]}),
        'herald': ("A Slavic castle steward. Low, grave, resonant male voice, unhurried even in danger.", {
            'attack': ["Master. Someone is killing our people.", "Blood in the fog. Ours."], 'base': ["Master, they are breaking our windows.", "Guests at the gate. With torches."],
            'wave': ["Footsteps, master. Very many.", "They come while it is dark. How brave."], 'loss': ["One of our houses is very quiet now."],
            'research': ["An old secret has been found."], 'age': ["The long night begins, master."],
            'victory': ["It is done. Everyone sleeps."], 'defeat': ["The sun is coming up, master."],
            'storm': ["What lovely thunder. Come inside."], 'drought': ["The ground is dry as old bones."], 'curse': ["Somebody has been to the witch."]}),
        'chat': [("Did you hear that?", "Only the wolves. Probably."), ("I saw myself in the mirror today.", "Congratulations."),
                 ("Why do we never work by day?", "Because the day is rude."), ("Somebody slept in my coffin.", "It was raining.")]
    },
    'warlike-clan': {
        'worker': ("A strong cheerful Norwegian farm woman. Hearty, bright, loud female voice with a sing-song lilt.", {
            'select': ["Hei! What now?", "Ja, ja, I have two hands!", "Tell me, chief!", "Is it food? Is it work?"],
            'move': ["Out of the way, goat!", "I am going, I am going!", "Long legs, short road!"],
            'attack': ["I have raised five sons! Come on!", "Hit them with the ladle!", "Nobody touches my hall!"],
            'annoyed': ["Uff. Go and chop something.", "My mother asked nicer than you!", "Poke the bear instead. I dare you."],
            'trained': ["Hei! Where do I put my axe?"],
            'wood': ["Big tree! I like you!", "Timber for the long ships!"], 'stone': ["I lift it with one hand!", "Rocks! The giants left plenty!"],
            'gold': ["Shiny things for my belt!", "Gold! And we did not even sail!"], 'food': ["Herring! Always herring!", "A feast does not catch itself!"],
            'build': ["Up with the beams! Heave!", "A roof for the winter!"], 'hunt': ["Tonight we eat big!"], 'done': ["Ha! Now we drink in it!"]}),
        'infantry': ("A huge Norwegian warrior with a great beard. Booming, rough, hearty male voice, loud and joyful.", {
            'select': ["Ha! You called?", "My axe was getting bored!", "Ja, chief!", "Who do we fight?"],
            'move': ["Come on, you slow goats!", "Sing while you walk!", "Where the smoke is!"],
            'attack': ["For Skarnvik!", "Shields and thunder!", "Ha! Come and get it!"],
            'annoyed': ["Do that again and I sing.", "Chief, I have hugged bears softer than you.", "Is this a fight? It could be a fight."],
            'trained': ["I am here! Where is the mead?"]}),
        'crew': (None, {'select': ["She throws well today!"], 'move': ["Heave! And heave!"], 'attack': ["Catch this!"]}),
        'ranged': ("A young Norwegian huntress. Fresh, strong, teasing female voice with a sing-song lilt.", {
            'select': ["I smelled you coming, chief!", "My spear flies home to me!", "Ja, I see them!", "Quiet feet, loud spear!"],
            'move': ["Up the ridge, quick!", "Last one there guts the fish!", "Over the rocks!"],
            'attack': ["Catch!", "Straight in the beard!", "Fly, you beauty!"],
            'annoyed': ["I have thrown smaller men than you.", "Hush! I am listening to an elk.", "Chief, go and comb your beard."],
            'trained': ["I hunted here all winter!"]}),
        'rider': ("A giant Norwegian bear rider. Enormous, growling, laughing male voice.", {
            'select': ["He slept all winter. He is angry!", "Do not touch his nose!"], 'move': ["Walk, you furry mountain!", "Hold on to his ears!"],
            'attack': ["Bear hug!", "Breakfast, old friend!"], 'trained': ["The bear likes you. I think."]}),
        'priest': ("An old Norwegian seeress. Strong, weathered, chanting female voice full of wonder.", {
            'select': ["I hear hooves in the clouds.", "Show me that scratch.", "The Elk is watching, ja."], 'move': ["I follow the antlers.", "My staff knows the way."],
            'attack': ["I only hit fools. Gently."], 'pray': ["Run, great Elk, run!"], 'trained': ["The thunder told me your name!"]}),
        'herald': ("A Norwegian lookout shouting over the wind. Very loud, rough, excited male voice.", {
            'attack': ["Chief! They hit our boys!", "A fight! They started without us!"], 'base': ["Chief! They are at the hall!", "Axes! They burn our homes!"],
            'wave': ["Shields on the hill! Many shields!", "They are coming! Finally!"], 'loss': ["The roof is down! Save the mead!"],
            'research': ["Ha! The smith had an idea!"], 'age': ["Blow the horns! Our great days begin!"],
            'victory': ["We won! Open every barrel!"], 'defeat': ["They will sing of us, brothers."],
            'storm': ["The Elk is running! Get under a roof!"], 'drought': ["The stream is dry! Even the fish walk!"], 'curse': ["Witch tricks! Spit three times!"]}),
        'chat': [("Who ate the honey?", "Ask the bear. Politely."), ("My axe is thirsty.", "Then dip it in the river."),
                 ("The chief snores like thunder.", "That was thunder."), ("Sing the war song!", "Not before breakfast.")]
    }
}


def lines(cast):
    """Clip keys, the speaker and the text. A role's only line of a kind has no number."""
    for role, entry in cast.items():
        if role == 'chat':
            for i, (a, b) in enumerate(entry):
                yield f'chat.{i}.a', 'worker', a
                yield f'chat.{i}.b', 'infantry', b
            continue
        speaker = role if entry[0] else 'infantry'
        for action, texts in entry[1].items():
            for i, text in enumerate(texts):
                yield (f'{role}.{action}.{i}' if len(texts) > 1 else f'{role}.{action}'), speaker, text
