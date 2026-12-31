// Don't Give Up, phase 0 (#13 day 1, #34 the later days): from the crash to the Lark Hill gate.
// English is written first; story/hu has the same knots, stitches, variables, tags and choices.
// Source of every rule and writer: docs/narrative/story-bible.md.

VAR warmth = 3
VAR food = 1
VAR hope = 2
VAR trust = 5
VAR memory = 0
VAR camp = ""
VAR trunk = false
VAR cabin_days = 0
VAR dog = "none"
VAR dog_care = 0
VAR mg_fire = ""
VAR mg_patch = ""

-> intro

// Beat 0. The five lines of the intro. With the cutscene (# cutscene: intro_crash) each line is
// shown with one picture; without it they are plain story lines.
=== intro ===
Snow falls on a narrow road through the wood. A horse cart creaks along. # scene: wood_road # cutscene: intro_crash
A rock waits under the snow. The cart tips, and everything goes white.
Far off, between the trees, wolves howl. The carter freezes.
He unties the horse and rides away. The pack runs after him, and the howling fades.
Mira opens her eyes. Lili. Dani. She knows their names. She knows nothing else.
-> cart

// Beat 1. Choice P0-1.
=== cart ===
The cart leans crooked in the snow, its front wheel up on the rock. # scene: cart_camp
The carter is gone, and so is the horse.
Lili and Dani are right beside Mira, snowy and blinking. Nobody is hurt.
The light is already turning blue.
Lili: "Mama? What do we do now?"
+ ["We stay with the cart. Someone will come."] -> stay
+ ["We find a roof before dark."] -> explore

= stay
~ camp = "cart"
Mira pulls the tarp over the tipped cart and makes a shelter underneath. # cast: mira lili dani
~ trunk = true
~ change(food, 2, 10)
In the trunk they find blankets, bread, a lantern and a jar of honey.
~ change(memory, 1, 5)
A luggage tag hangs from the handle. Lili reads it out: "Lark Hill." # cast: mira lili_tag dani
Nobody knows what it means. Mira tucks it into her pocket anyway. # cast: mira lili dani
By lantern light she tells a story she makes up as she goes. Dani falls asleep in the middle. # cast: family_huddle
~ change(warmth, -1, 10)
~ change(hope, -1, 10)
Nobody comes back. The night is long and cold.
Far away something howls once, then the wood is still. The children sleep through it.
In the morning they follow a footpath through the trees. # scene: wood_path # cast: family_walk
-> lodge

= explore
~ camp = "wood"
Mira takes Dani's hand. # cast: mira lili dani
Mira: "Lili, you have the sharpest eyes. You lead."
~ change(trust, 1, 10)
They follow a narrow footpath between the pines. # scene: wood_path # cast: family_walk
At dusk Lili stops and points. Above a door among the trees, a lark is carved in the wood.
Lili: "Mama, look! A house!"
~ change(hope, 2, 10)
A roof before dark. Dani cheers so loudly that the snow falls off a branch.
-> lodge

// Beat 2. Reads camp: midday (cart) or dusk (wood).
=== lodge ===
{ camp == "cart":
    At midday they reach a small lodge. A lark is carved over the door.
- else:
    The door creaks open in the last of the light.
}
Inside there is dust, a cold stove, a hole in the wall, a woodbox and a bench chest. # scene: cabin # cast: mira lili dani
Grey light seeps through the hole, and cold air pours in with it.
Dani: "The lodge has a second window!"
An old map hangs on the wall: this lodge with a small lark, a path down the valley, and a big house about two hours' walk away.
The lettering on the map has faded. Nobody can read the name.
Mira checks the stove, the flue and the woodbox without thinking.
Mira: "My hands remember what I don't."
-> day.first

// Beat 3. Day 1: Explore has one pick (fire or patch), Stay has two, at least one of them a task.
// The pick count is the number of tunnel calls; no variable holds it.
=== day ===
= first
-> slot.menu(camp == "wood") ->
{ camp == "cart":
    -> slot.menu(mg_fire == "" and mg_patch == "") ->
}
-> dog_chance

// Days 2 to 4: one pick from the full menu, then the night.
= next
-> slot.menu(false) ->
-> night

// The slot menu and its tasks, as tunnels. Fire and patch are offered while their band is "";
// the trunk walk while trunk is false; forage and loft once each; rest and play always.
=== slot ===
= menu(tasks_only)
{ costs_hint:
    Mira looks around. What next?
- else:
    -> costs_hint ->
}
+ {mg_fire == ""} [Light the stove] -> fire
+ {mg_patch == ""} [Patch the hole in the wall] -> patch
+ {not tasks_only} {not trunk} [Walk back to the cart] -> trunk_walk
+ {not tasks_only} {not forage} [Forage in the wood] -> forage
+ {not tasks_only} {not loft} [Explore the loft] -> loft
+ {not tasks_only} [Rest and play] -> rest_play

= costs_hint
Mira rolls up her sleeves. Where to begin? # tutorial: slot_costs
->->

// The lead-in writes nothing and reads well when shown again; the tag ends its last line.
= fire
Mira kneels by the cold stove.
The wood in the woodbox is dry. # minigame: fire
-> fire_band

= fire_band
{ mg_fire:
- "good":
    ~ change(warmth, 3, 10)
    ~ change(hope, 1, 10)
    The stove catches at once and purrs like a small, happy bear.
- "fair":
    ~ change(warmth, 2, 10)
    ~ change(trust, 1, 10)
    The fire holds, but only if someone feeds it.
    Lili: "I'll do it. You sit."
- "poor":
    ~ change(hope, 1, 10)
    Smoke fills the room. Mira comes out with a sooty face, and Lili laughs until she hiccups.
}
{ not band_hint:
    -> band_hint ->
}
->->

= patch
{ trunk:
    Mira takes the cart tarp, a hammer and nails from the trunk.
- else:
    Mira ties pine boughs and moss into a mat. In the bench chest she finds a hammer, nails and an old sack to nail over it.
}
She pulls the bench chest under the hole and climbs up. # minigame: patch
-> patch_band

= patch_band
{ mg_patch:
- "good":
    ~ change(warmth, 2, 10)
    ~ change(hope, 1, 10)
    The patch holds tight. Not a single snowflake gets in.
- "fair":
    ~ change(warmth, 1, 10)
    ~ change(trust, 1, 10)
    The patch sags a little. Mira and Lili hold it up together until it sets.
- "poor":
    ~ change(hope, 1, 10)
    The patch sags and drips. Dani names the drip Gerald.
}
{ not band_hint:
    -> band_hint ->
}
->->

= band_hint
Mira brushes off her hands. # tutorial: band_result
->->

// Explore only (trunk is false): the same trunk and the same tag as on Stay, by daylight.
= trunk_walk
They walk back along the footpath to the cart, all three together. # scene: cart_camp # cast: mira lili dani {dog == "ours": dog}
By daylight the wood is only a wood.
The cart leans where they left it, deep in new snow.
{ dog == "ours":
    Patch runs ahead and back, ahead and back.
}
~ change(food, 2, 10)
In the trunk they find blankets, bread, a lantern and a jar of honey.
~ change(memory, 1, 5)
A luggage tag hangs from the handle. Lili reads it out: "Lark Hill." # cast: mira lili_tag dani {dog == "ours": dog}
Nobody knows what it means. Mira tucks it into her pocket anyway. # cast: mira lili dani {dog == "ours": dog}
~ trunk = true
They tie the trunk onto the cart tarp and pull it home like a sledge. Dani rides on top until the first hill.
They are back at the lodge before dark. # scene: cabin # cast: mira lili dani {dog == "ours": dog}
->->

= forage
Mira takes a basket out into the wood. # scene: wood_clearing # cast: mira_basket
Rose hips glow red against the snow. Under an old stump, a squirrel has hidden a whole store of hazelnuts.
~ change(food, 2, 10)
Mira: "Sorry, squirrel. We'll leave you half."
She comes home with a full basket. # scene: cabin # cast: mira lili dani {dog == "ours": dog}
->->

= loft
Lili climbs the ladder to the loft. # scene: cabin_loft # pov: lili # cast: lili
Dust dances in a stripe of light. Under it lies an old guest book.
The last entry is years old: a short thank-you to the lodge in a neat, old-fashioned hand, signed only with an A. # cast: lili_reading
Lili reads it aloud: "Snow on the pines, a fire in the stove. Thank you, old lodge."
~ change(memory, 1, 5)
~ change(trust, 1, 10)
Lili: "Mama, I can read joined-up writing. Somebody made me copy whole pages of it. I can feel it in my fingers."
Mira: "Then we both have clever hands."
Lili climbs down with the book under her arm. # scene: cabin # pov: mira # cast: mira lili dani {dog == "ours": dog}
->->

// Repeatable: the game changes with cabin_days, so no game is shown twice.
= rest_play
Dani: "Rest means play. Everybody knows that." # pov: dani
{ cabin_days:
- 0:
    They build a snowman by the door. He gets a pine-cone nose and a very serious face. # scene: wood_path # cast: mira lili dani
    Dani: "He's the lodge's grandpa. He keeps an eye on things."
- 1:
    They slide down the slope behind the lodge on the lid of the bench chest. # scene: wood_path # cast: mira lili dani {dog == "ours": dog}
    Dani: "I won. I make the rules, so I always win."
    { dog == "ours":
        Patch chases the lid all the way down and barks at the bottom, very proud.
    }
- 2:
    Dani invents a game called Snow Pirates. Lili adds rules. Dani takes them out. # scene: wood_path # cast: mira lili dani {dog == "ours": dog}
    Lili: "A game needs rules."
    Dani: "Pirates don't."
    { dog == "ours":
        Patch is the pirate ship's dog. He takes the job very seriously.
    }
- else:
    They lie in the snow and make snow angels. Dani's has extra arms, because he wiggled. # scene: wood_path # cast: mira lili dani {dog == "ours": dog}
    { dog == "ours":
        Patch flops down beside them and makes a dog angel.
    }
}
~ change(hope, 2, 10)
{ dog == "ours":
    ~ change(dog_care, 1, 10)
}
They come in pink-cheeked, and the lodge feels a little less empty. # scene: cabin # pov: mira # cast: mira lili dani {dog == "ours": dog}
->->

// Beat 4. The first dog chance.
=== dog_chance ===
Before supper they fetch wood from the woodshed.
A thin dog watches from under the woodshed. One eye sits in a dark patch.
Dani: "Mama, can he have my crust? He's looking at it."
+ ["Give him your crust, Dani."] -> share
+ ["Keep your crust, Dani. We need our bread tonight."] -> refuse

= share
~ food_cost()
~ dog = "ours"
~ change(dog_care, 4, 10)
Mira: "Go on, then. Slowly, so he isn't scared."
The dog takes the crust as politely as a gentleman.
Dani: "He's got a patch, like a pirate. He's Patch!" # cast: mira lili dani dog
-> night

= refuse
~ change(hope, -1, 10)
Mira: "Not tonight, love. Let's see what we find first."
Dani: "Bye, dog. Don't go far."
The dog curls up under the woodshed, close enough to watch them.
Lili: "He's guarding us. We've got a night watchman, and he's free."
Dani giggles into his sleeve.
-> night

// Beat 5. Every cabin night: meal, children by hope, undone tasks, dog, night line by warmth.
// At night cabin_days is the number of nights already slept (0 on the first night).
=== night ===
{
- not first_evening:
    -> first_evening ->
- cabin_days == 1:
    The light goes blue between the pines.
- cabin_days == 2:
    Snow falls softly as evening comes.
- else:
    Frost draws ferns on the window.
}
{ food == 0:
    Supper is thin barley from the lodge's old stores. It fills them, just. # cast: family_huddle {dog == "ours": dog_sleep}
- else:
    They share supper on the bench chest, slowly, to make it last. # cast: family_huddle {dog == "ours": dog_sleep}
}
~ food_cost()
{ hope <= 2:
    The children eat without a word.
    { cabin_days == 0:
        Mira: "Tomorrow we make this place ours, one corner at a time."
    - else:
        Mira: "Tomorrow we find one more good thing. Then another."
    }
    Lili leans on her shoulder. Dani holds on to her sleeve.
- else:
    { cabin_days:
    - 0:
        Dani: "Tomorrow I'm counting every spider in this house."
        Lili: "Then you'll be up all week."
    - 1:
        Dani: "When I'm big, I'll build a house with a stove in every room."
        Lili: "And who carries the wood?"
        Dani: "You do."
    - 2:
        Lili: "I'm writing down everything that creaks in this lodge."
        Dani: "Write me down! I creak!"
    - else:
        Dani tells a joke about a snowman and forgets how it ends. They laugh anyway.
    }
}
{ slot.forage and mg_patch == "" and not rose_hips:
    -> rose_hips ->
}
{ mg_patch == "":
    ~ change(warmth, -1, 10)
    The hole in the wall whistles all night. They sleep in their coats.
}
{ mg_fire == "":
    ~ change(warmth, -1, 10)
    The stove stays cold. Three noses, one blanket.
}
{ dog == "ours":
    Patch sleeps across the doorway, his nose on Dani's boot.
- else:
    Under the woodshed, the thin dog sighs in his sleep. Dani whispers goodnight to him.
}
{
- warmth == 0 and not cabin_cold:
    -> cabin_cold ->
- warmth <= 2:
    They sleep in one heap under every coat.
- warmth <= 5:
    The lodge creaks in the frost. Nobody's toes are warm, but nobody complains.
- else:
    Dani kicks off his blanket in his sleep. The lodge is warm.
}
~ change(cabin_days, 1, 4)
-> morning

= first_evening
Evening comes to the lodge. # tutorial: night_cost
->->

= rose_hips
Lili: "Rose hips for supper, and a hole in the wall for a view."
Mira: "We chose the rose hips. Tonight we pay for them in socks."
Dani: "I'm wearing four!"
->->

// The first night that ends at warmth 0, once (visit count): the hidden quilts, in place of the
// night line.
= cabin_cold
Lili lifts a loose board in the bench chest, looking for a sock.
Lili: "Mama! Someone hid the good quilts!"
Under the board lie two old feather quilts.
~ change(warmth, 1, 10)
{ dog == "ours":
    Patch leaves the doorway and settles across their feet, warm as a stove.
}
Dani: "We're a sandwich. I'm the filling!"
They fall asleep in one warm heap.
->->

// One line per morning by cabin_days: day 2 next, the leave choice after day 2 and day 3, then
// departure.
=== morning ===
{ cabin_days:
- 1:
    Morning comes softly to the lodge. Outside, the snow lies blue and still. # cast: mira lili dani {dog == "ours": dog}
    -> day.next
- 2:
    A crow calls from the roof. Icicles drip from the eaves. # cast: mira lili dani {dog == "ours": dog}
    -> leave.choice
- 3:
    The sky is low and grey. Snow sifts down without a sound. # cast: mira lili dani {dog == "ours": dog}
    -> leave.choice
- else:
    Mira wakes before the children and listens to them breathe.
    -> leave.forced
}

// Beat 6. The leave choice: both options always, no cost in the text (the cost is the tutorial
// hint).
=== leave ===
= choice
{ cost_hint:
    Lili traces the valley path on the map with one finger.
- else:
    -> cost_hint ->
}
+ ["We go on to the manor on the map."] -> kindling
+ ["One more day here."] -> one_more_day

= cost_hint
Mira stands by the old map and looks at the path down the valley. # tutorial: leave_cost
->->

// Writes nothing. The extra day costs one more night (a meal, and warmth while the stove is cold
// or the hole is open) and leaves less kindling (leave.kindling reads cabin_days).
= one_more_day
{ cabin_days == 2:
    Dani: "One more day! I knew it."
    Lili: "You didn't know it. You hoped it."
- else:
    Mira: "One more day, then. Let's use it well."
    Lili is already rolling up her sleeves.
}
-> day.next

// After day 4: a reason in the story, not a timer. Reads cabin_days only; the woodbox empties on
// every path.
= forced
Mira lifts the lid of the woodbox. Only bark and dust are left.
Mira: "A lodge is no place for a whole winter. Today we go to the big house on the map." # cast: mira lili dani {dog == "ours": dog}
Dani: "Can I carry something?"
Lili: "You can carry yourself. That's plenty."
-> kindling

// Text only; phase 1 reads cabin_days for the first manor fire.
= kindling
{ cabin_days:
- 2:
    Mira fills a sack with dry kindling, right to the top.
- 3:
    Mira ties a small bundle of dry kindling.
- else:
    There is no kindling to carry. They travel light.
}
Lili takes the old map off the wall and rolls it up.
Mira pulls the lodge door shut. The carved lark watches them go. # scene: wood_path # cast: mira lili dani {dog == "ours": dog}
-> gate

// Beat 7. The gate at dusk, the end of M1: the only end of the story.
=== gate ===
The path down the valley is longer in deep snow than it looked on the map. # scene: wood_path # cast: mira lili dani {dog == "ours": dog}
Lili: "Two hours, the map said."
Dani: "The map doesn't have short legs."
It is dusk when the path climbs out of the trees. # scene: manor_gate # cast: family_walk
{ cabin_days:
- 2:
    Still tired, they climb the hill.
- 3:
    They climb the hill at a steady pace.
- else:
    Rested, they almost race each other up the hill.
}
At the top stands an iron gate, and beyond it a big, dark house.
Lili unrolls the map. The hill, the path, the house: they match.
Iron letters over the gate spell a name: Lark Hill.
{ trunk:
    Lili holds up the luggage tag: "Lark Hill. Mama, we were coming here?"
    Mira squeezes her hand: "It seems we were. Then we're in the right place."
}
{ dog == "ours":
    Patch runs ahead and sits by the gate, as if he has always lived here. # cast: family_walk dog
- else:
    Behind them, two eyes shine in the bushes. One of them sits in a dark patch.
}
Mira pushes the gate. It squeals, and swings open.
-> END

// The only writer of numbers: clamps to 0..top. Self-contained (the AC 9 test compiles it alone).
=== function change(ref value, amount, top) ===
~ value = MAX(0, MIN(top, value + amount))

// The food cost rule: at food 0 the cost becomes hope -1 (the thin barley), and nobody goes
// without.
=== function food_cost() ===
{ food == 0:
    ~ change(hope, -1, 10)
- else:
    ~ change(food, -1, 10)
}
