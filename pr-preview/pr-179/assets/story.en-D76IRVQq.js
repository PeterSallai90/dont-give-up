var e={inkVersion:21,root:[[{"->":`intro`},[`done`,{"#f":5,"#n":`g-0`}],null],`done`,{intro:[`^Snow falls on a narrow road through the wood. A horse cart creaks along. `,`#`,`^scene: wood_road `,`/#`,`#`,`^cutscene: intro_crash`,`/#`,`
`,`^A rock waits under the snow. The cart tips, and everything goes white.`,`
`,`^Far off, between the trees, wolves howl. The carter freezes.`,`
`,`^He unties the horse and rides away. The pack runs after him, and the howling fades.`,`
`,`^Mira opens her eyes. Lili. Dani. She knows their names. She knows nothing else.`,`
`,{"->":`cart`},{"#f":1}],cart:[[`^The cart leans crooked in the snow, its front wheel up on the rock. `,`#`,`^scene: cart_camp`,`/#`,`
`,`^The carter is gone, and so is the horse.`,`
`,`^Lili and Dani are right beside Mira, snowy and blinking. Nobody is hurt.`,`
`,`^The light is already turning blue.`,`
`,`^Lili: "Mama? What do we do now?"`,`
`,`ev`,`str`,`^"We stay with the cart. Someone will come."`,`/str`,`/ev`,{"*":`.^.c-0`,flg:4},`ev`,`str`,`^"We find a roof before dark."`,`/str`,`/ev`,{"*":`.^.c-1`,flg:4},{"c-0":[`^ `,{"->":`cart.stay`},`
`,{"#f":5}],"c-1":[`^ `,{"->":`cart.explore`},`
`,{"#f":5}]}],{stay:[`ev`,`str`,`^cart`,`/str`,`/ev`,{"VAR=":`camp`,re:!0},`^Mira pulls the tarp over the tipped cart and makes a shelter underneath. `,`#`,`^cast: mira lili dani`,`/#`,`
`,`ev`,!0,`/ev`,{"VAR=":`trunk`,re:!0},`ev`,{"^var":`food`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`^In the trunk they find blankets, bread, a lantern and a jar of honey.`,`
`,`ev`,{"^var":`memory`,ci:-1},1,5,{"f()":`change`},`pop`,`/ev`,`
`,`^A luggage tag hangs from the handle. Lili reads it out: "Lark Hill." `,`#`,`^cast: mira lili_tag dani`,`/#`,`
`,`^Nobody knows what it means. Mira tucks it into her pocket anyway. `,`#`,`^cast: mira lili dani`,`/#`,`
`,`^By lantern light she tells a story she makes up as she goes. Dani falls asleep in the middle. `,`#`,`^cast: family_huddle`,`/#`,`
`,`ev`,{"^var":`warmth`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,`ev`,{"^var":`hope`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Nobody comes back. The night is long and cold.`,`
`,`^Far away something howls once, then the wood is still. The children sleep through it.`,`
`,`^In the morning they follow a footpath through the trees. `,`#`,`^scene: wood_path `,`/#`,`#`,`^cast: family_walk`,`/#`,`
`,{"->":`lodge`},{"#f":1}],explore:[`ev`,`str`,`^wood`,`/str`,`/ev`,{"VAR=":`camp`,re:!0},`^Mira takes Dani's hand. `,`#`,`^cast: mira lili dani`,`/#`,`
`,`^Mira: "Lili, you have the sharpest eyes. You lead."`,`
`,`ev`,{"^var":`trust`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^They follow a narrow footpath between the pines. `,`#`,`^scene: wood_path `,`/#`,`#`,`^cast: family_walk`,`/#`,`
`,`^At dusk Lili stops and points. Above a door among the trees, a lark is carved in the wood.`,`
`,`^Lili: "Mama, look! A house!"`,`
`,`ev`,{"^var":`hope`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`^A roof before dark. Dani cheers so loudly that the snow falls off a branch.`,`
`,{"->":`lodge`},{"#f":1}],"#f":1}],lodge:[`ev`,{"VAR?":`camp`},`str`,`^cart`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^At midday they reach a small lodge. A lark is carved over the door.`,`
`,{"->":`lodge.9`},null]}],[{"->":`.^.b`},{b:[`
`,`^The door creaks open in the last of the light.`,`
`,{"->":`lodge.9`},null]}],`nop`,`
`,`^Inside there is dust, a cold stove, a hole in the wall, a woodbox and a bench chest. `,`#`,`^scene: cabin `,`/#`,`#`,`^cast: mira lili dani`,`/#`,`
`,`^Grey light seeps through the hole, and cold air pours in with it.`,`
`,`^Dani: "The lodge has a second window!"`,`
`,`^An old map hangs on the wall: this lodge with a small lark, a path down the valley, and a big house about two hours' walk away.`,`
`,`^The lettering on the map has faded. Nobody can read the name.`,`
`,`^Mira checks the stove, the flue and the woodbox without thinking.`,`
`,`^Mira: "My hands remember what I don't."`,`
`,{"->":`day.first`},{"#f":1}],day:[{"->":`.^.first`},{first:[`ev`,{"VAR?":`camp`},`str`,`^wood`,`/str`,`==`,`/ev`,{"->t->":`slot.menu`},`ev`,{"VAR?":`camp`},`str`,`^cart`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`ev`,{"VAR?":`mg_fire`},`str`,`^`,`/str`,`==`,{"VAR?":`mg_patch`},`str`,`^`,`/str`,`==`,`&&`,`/ev`,{"->t->":`slot.menu`},{"->":`.^.^.^.16`},null]}],`nop`,`
`,{"->":`dog_chance`},{"#f":1}],next:[`ev`,!1,`/ev`,{"->t->":`slot.menu`},{"->":`night`},{"#f":1}],"#f":1}],slot:[{menu:[{"temp=":`tasks_only`},[`ev`,{"CNT?":`slot.costs_hint`},`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Mira looks around. What next?`,`
`,{"->":`.^.^.^.5`},null]}],[{"->":`.^.b`},{b:[`
`,{"->t->":`slot.costs_hint`},{"->":`.^.^.^.5`},null]}],`nop`,`
`,`ev`,`str`,`^Light the stove`,`/str`,{"VAR?":`mg_fire`},`str`,`^`,`/str`,`==`,`/ev`,{"*":`.^.c-0`,flg:5},`ev`,`str`,`^Patch the hole in the wall`,`/str`,{"VAR?":`mg_patch`},`str`,`^`,`/str`,`==`,`/ev`,{"*":`.^.c-1`,flg:5},`ev`,`str`,`^Walk back to the cart`,`/str`,{"VAR?":`tasks_only`},`!`,{"VAR?":`trunk`},`!`,`&&`,`/ev`,{"*":`.^.c-2`,flg:5},`ev`,`str`,`^Forage in the wood`,`/str`,{"VAR?":`tasks_only`},`!`,{"CNT?":`slot.forage`},`!`,`&&`,`/ev`,{"*":`.^.c-3`,flg:5},`ev`,`str`,`^Explore the loft`,`/str`,{"VAR?":`tasks_only`},`!`,{"CNT?":`slot.loft`},`!`,`&&`,`/ev`,{"*":`.^.c-4`,flg:5},`ev`,`str`,`^Rest and play`,`/str`,{"VAR?":`tasks_only`},`!`,`/ev`,{"*":`.^.c-5`,flg:5},{"c-0":[`^ `,{"->":`slot.fire`},`
`,{"#f":5}],"c-1":[`^ `,{"->":`slot.patch`},`
`,{"#f":5}],"c-2":[`^ `,{"->":`slot.trunk_walk`},`
`,{"#f":5}],"c-3":[`^ `,{"->":`slot.forage`},`
`,{"#f":5}],"c-4":[`^ `,{"->":`slot.loft`},`
`,{"#f":5}],"c-5":[`^ `,{"->":`slot.rest_play`},`
`,{"#f":5}]}],{"#f":1}],costs_hint:[`^Mira rolls up her sleeves. Where to begin? `,`#`,`^tutorial: slot_costs`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],fire:[`^Mira kneels by the cold stove.`,`
`,`^The wood in the woodbox is dry. `,`#`,`^minigame: fire`,`/#`,`
`,{"->":`slot.fire_band`},{"#f":1}],fire_band:[`ev`,{"VAR?":`mg_fire`},`/ev`,[`du`,`ev`,`str`,`^good`,`/str`,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`ev`,{"^var":`warmth`,ci:-1},3,10,{"f()":`change`},`pop`,`/ev`,`
`,`ev`,{"^var":`hope`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^The stove catches at once and purrs like a small, happy bear.`,`
`,{"->":`.^.^.^.7`},null]}],[`du`,`ev`,`str`,`^fair`,`/str`,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`ev`,{"^var":`warmth`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`ev`,{"^var":`trust`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^The fire holds, but only if someone feeds it.`,`
`,`^Lili: "I'll do it. You sit."`,`
`,{"->":`.^.^.^.7`},null]}],[`du`,`ev`,`str`,`^poor`,`/str`,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`ev`,{"^var":`hope`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Smoke fills the room. Mira comes out with a sooty face, and Lili laughs until she hiccups.`,`
`,{"->":`.^.^.^.7`},null]}],`pop`,`nop`,`
`,`ev`,{"CNT?":`slot.band_hint`},`!`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,{"->t->":`slot.band_hint`},{"->":`.^.^.^.14`},null]}],`nop`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],patch:[`ev`,{"VAR?":`trunk`},`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Mira takes the cart tarp, a hammer and nails from the trunk.`,`
`,{"->":`.^.^.^.5`},null]}],[{"->":`.^.b`},{b:[`
`,`^Mira ties pine boughs and moss into a mat. In the bench chest she finds a hammer, nails and an old sack to nail over it.`,`
`,{"->":`.^.^.^.5`},null]}],`nop`,`
`,`^She pulls the bench chest under the hole and climbs up. `,`#`,`^minigame: patch`,`/#`,`
`,{"->":`slot.patch_band`},{"#f":1}],patch_band:[`ev`,{"VAR?":`mg_patch`},`/ev`,[`du`,`ev`,`str`,`^good`,`/str`,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`ev`,{"^var":`warmth`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`ev`,{"^var":`hope`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^The patch holds tight. Not a single snowflake gets in.`,`
`,{"->":`.^.^.^.7`},null]}],[`du`,`ev`,`str`,`^fair`,`/str`,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`ev`,{"^var":`warmth`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`ev`,{"^var":`trust`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^The patch sags a little. Mira and Lili hold it up together until it sets.`,`
`,{"->":`.^.^.^.7`},null]}],[`du`,`ev`,`str`,`^poor`,`/str`,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`ev`,{"^var":`hope`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^The patch sags and drips. Dani names the drip Gerald.`,`
`,{"->":`.^.^.^.7`},null]}],`pop`,`nop`,`
`,`ev`,{"CNT?":`slot.band_hint`},`!`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,{"->t->":`slot.band_hint`},{"->":`.^.^.^.14`},null]}],`nop`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],band_hint:[`^Mira brushes off her hands. `,`#`,`^tutorial: band_result`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],trunk_walk:[`^They walk back along the footpath to the cart, all three together. `,`#`,`^scene: cart_camp `,`/#`,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.14`},null]}],`nop`,`/#`,`
`,`^By daylight the wood is only a wood.`,`
`,`^The cart leans where they left it, deep in new snow.`,`
`,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Patch runs ahead and back, ahead and back.`,`
`,{"->":`.^.^.^.29`},null]}],`nop`,`
`,`ev`,{"^var":`food`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`^In the trunk they find blankets, bread, a lantern and a jar of honey.`,`
`,`ev`,{"^var":`memory`,ci:-1},1,5,{"f()":`change`},`pop`,`/ev`,`
`,`^A luggage tag hangs from the handle. Lili reads it out: "Lark Hill." `,`#`,`^cast: mira lili_tag dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.60`},null]}],`nop`,`/#`,`
`,`^Nobody knows what it means. Mira tucks it into her pocket anyway. `,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.74`},null]}],`nop`,`/#`,`
`,`ev`,!0,`/ev`,{"VAR=":`trunk`,re:!0},`^They tie the trunk onto the cart tarp and pull it home like a sledge. Dani rides on top until the first hill.`,`
`,`^They are back at the lodge before dark. `,`#`,`^scene: cabin `,`/#`,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.97`},null]}],`nop`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],forage:[`^Mira takes a basket out into the wood. `,`#`,`^scene: wood_clearing `,`/#`,`#`,`^cast: mira_basket`,`/#`,`
`,`^Rose hips glow red against the snow. Under an old stump, a squirrel has hidden a whole store of hazelnuts.`,`
`,`ev`,{"^var":`food`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Mira: "Sorry, squirrel. We'll leave you half."`,`
`,`^She comes home with a full basket. `,`#`,`^scene: cabin `,`/#`,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.34`},null]}],`nop`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],loft:[`^Lili climbs the ladder to the loft. `,`#`,`^scene: cabin_loft `,`/#`,`#`,`^pov: lili `,`/#`,`#`,`^cast: lili`,`/#`,`
`,`^Dust dances in a stripe of light. Under it lies an old guest book.`,`
`,`^The last entry is years old: a short thank-you to the lodge in a neat, old-fashioned hand, signed only with an A. `,`#`,`^cast: lili_reading`,`/#`,`
`,`^Lili reads it aloud: "Snow on the pines, a fire in the stove. Thank you, old lodge."`,`
`,`ev`,{"^var":`memory`,ci:-1},1,5,{"f()":`change`},`pop`,`/ev`,`
`,`ev`,{"^var":`trust`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Lili: "Mama, I can read joined-up writing. Somebody made me copy whole pages of it. I can feel it in my fingers."`,`
`,`^Mira: "Then we both have clever hands."`,`
`,`^Lili climbs down with the book under her arm. `,`#`,`^scene: cabin `,`/#`,`#`,`^pov: mira `,`/#`,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.57`},null]}],`nop`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],rest_play:[`^Dani: "Rest means play. Everybody knows that." `,`#`,`^pov: dani`,`/#`,`
`,`ev`,{"VAR?":`cabin_days`},`/ev`,[`du`,`ev`,0,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^They build a snowman by the door. He gets a pine-cone nose and a very serious face. `,`#`,`^scene: wood_path `,`/#`,`#`,`^cast: mira lili dani`,`/#`,`
`,`^Dani: "He's the lodge's grandpa. He keeps an eye on things."`,`
`,{"->":`.^.^.^.12`},null]}],[`du`,`ev`,1,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^They slide down the slope behind the lodge on the lid of the bench chest. `,`#`,`^scene: wood_path `,`/#`,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.16`},null]}],`nop`,`/#`,`
`,`^Dani: "I won. I make the rules, so I always win."`,`
`,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Patch chases the lid all the way down and barks at the bottom, very proud.`,`
`,{"->":`.^.^.^.29`},null]}],`nop`,`
`,{"->":`.^.^.^.12`},null]}],[`du`,`ev`,2,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^Dani invents a game called Snow Pirates. Lili adds rules. Dani takes them out. `,`#`,`^scene: wood_path `,`/#`,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.16`},null]}],`nop`,`/#`,`
`,`^Lili: "A game needs rules."`,`
`,`^Dani: "Pirates don't."`,`
`,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Patch is the pirate ship's dog. He takes the job very seriously.`,`
`,{"->":`.^.^.^.31`},null]}],`nop`,`
`,{"->":`.^.^.^.12`},null]}],[{"->":`.^.b`},{b:[`pop`,`
`,`^They lie in the snow and make snow angels. Dani's has extra arms, because he wiggled. `,`#`,`^scene: wood_path `,`/#`,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.16`},null]}],`nop`,`/#`,`
`,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Patch flops down beside them and makes a dog angel.`,`
`,{"->":`.^.^.^.27`},null]}],`nop`,`
`,{"->":`.^.^.^.12`},null]}],`nop`,`
`,`ev`,{"^var":`hope`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`ev`,{"^var":`dog_care`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,{"->":`.^.^.^.30`},null]}],`nop`,`
`,`^They come in pink-cheeked, and the lodge feels a little less empty. `,`#`,`^scene: cabin `,`/#`,`#`,`^pov: mira `,`/#`,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.49`},null]}],`nop`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],"#f":1}],dog_chance:[[`^Before supper they fetch wood from the woodshed.`,`
`,`^A thin dog watches from under the woodshed. One eye sits in a dark patch.`,`
`,`^Dani: "Mama, can he have my crust? He's looking at it."`,`
`,`ev`,`str`,`^"Give him your crust, Dani."`,`/str`,`/ev`,{"*":`.^.c-0`,flg:4},`ev`,`str`,`^"Keep your crust, Dani. We need our bread tonight."`,`/str`,`/ev`,{"*":`.^.c-1`,flg:4},{"c-0":[`^ `,{"->":`.^.^.^.share`},`
`,{"#f":5}],"c-1":[`^ `,{"->":`.^.^.^.refuse`},`
`,{"#f":5}]}],{share:[`ev`,{"f()":`food_cost`},`pop`,`/ev`,`
`,`ev`,`str`,`^ours`,`/str`,`/ev`,{"VAR=":`dog`,re:!0},`ev`,{"^var":`dog_care`,ci:-1},4,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Mira: "Go on, then. Slowly, so he isn't scared."`,`
`,`^The dog takes the crust as politely as a gentleman.`,`
`,`^Dani: "He's got a patch, like a pirate. He's Patch!" `,`#`,`^cast: mira lili dani dog`,`/#`,`
`,{"->":`night`},{"#f":1}],refuse:[`ev`,{"^var":`hope`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Mira: "Not tonight, love. Let's see what we find first."`,`
`,`^Dani: "Bye, dog. Don't go far."`,`
`,`^The dog curls up under the woodshed, close enough to watch them.`,`
`,`^Lili: "He's guarding us. We've got a night watchman, and he's free."`,`
`,`^Dani giggles into his sleeve.`,`
`,{"->":`night`},{"#f":1}],"#f":1}],night:[[`ev`,{"CNT?":`.^.^.first_evening`},`!`,`/ev`,{"->":`.^.b`,c:!0},{b:[`
`,{"->t->":`night.first_evening`},{"->":`night.4`},null]}],[`ev`,{"VAR?":`cabin_days`},1,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`
`,`^The light goes blue between the pines.`,`
`,{"->":`night.4`},null]}],[`ev`,{"VAR?":`cabin_days`},2,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`
`,`^Snow falls softly as evening comes.`,`
`,{"->":`night.4`},null]}],[{"->":`.^.b`},{b:[`
`,`^Frost draws ferns on the window.`,`
`,{"->":`night.4`},null]}],`nop`,`
`,`ev`,{"VAR?":`food`},0,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Supper is thin barley from the lodge's old stores. It fills them, just. `,`#`,`^cast: family_huddle `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog_sleep`,{"->":`.^.^.^.12`},null]}],`nop`,`/#`,`
`,{"->":`night.13`},null]}],[{"->":`.^.b`},{b:[`
`,`^They share supper on the bench chest, slowly, to make it last. `,`#`,`^cast: family_huddle `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog_sleep`,{"->":`.^.^.^.12`},null]}],`nop`,`/#`,`
`,{"->":`night.13`},null]}],`nop`,`
`,`ev`,{"f()":`food_cost`},`pop`,`/ev`,`
`,`ev`,{"VAR?":`hope`},2,`<=`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^The children eat without a word.`,`
`,`ev`,{"VAR?":`cabin_days`},0,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Mira: "Tomorrow we make this place ours, one corner at a time."`,`
`,{"->":`.^.^.^.10`},null]}],[{"->":`.^.b`},{b:[`
`,`^Mira: "Tomorrow we find one more good thing. Then another."`,`
`,{"->":`.^.^.^.10`},null]}],`nop`,`
`,`^Lili leans on her shoulder. Dani holds on to her sleeve.`,`
`,{"->":`night.27`},null]}],[{"->":`.^.b`},{b:[`
`,`ev`,{"VAR?":`cabin_days`},`/ev`,[`du`,`ev`,0,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^Dani: "Tomorrow I'm counting every spider in this house."`,`
`,`^Lili: "Then you'll be up all week."`,`
`,{"->":`.^.^.^.8`},null]}],[`du`,`ev`,1,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^Dani: "When I'm big, I'll build a house with a stove in every room."`,`
`,`^Lili: "And who carries the wood?"`,`
`,`^Dani: "You do."`,`
`,{"->":`.^.^.^.8`},null]}],[`du`,`ev`,2,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^Lili: "I'm writing down everything that creaks in this lodge."`,`
`,`^Dani: "Write me down! I creak!"`,`
`,{"->":`.^.^.^.8`},null]}],[{"->":`.^.b`},{b:[`pop`,`
`,`^Dani tells a joke about a snowman and forgets how it ends. They laugh anyway.`,`
`,{"->":`.^.^.^.8`},null]}],`nop`,`
`,{"->":`night.27`},null]}],`nop`,`
`,`ev`,{"CNT?":`slot.forage`},{"VAR?":`mg_patch`},`str`,`^`,`/str`,`==`,`&&`,{"CNT?":`.^.rose_hips`},`!`,`&&`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,{"->t->":`night.rose_hips`},{"->":`night.42`},null]}],`nop`,`
`,`ev`,{"VAR?":`mg_patch`},`str`,`^`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`ev`,{"^var":`warmth`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^The hole in the wall whistles all night. They sleep in their coats.`,`
`,{"->":`night.52`},null]}],`nop`,`
`,`ev`,{"VAR?":`mg_fire`},`str`,`^`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`ev`,{"^var":`warmth`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^The stove stays cold. Three noses, one blanket.`,`
`,{"->":`night.62`},null]}],`nop`,`
`,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Patch sleeps across the doorway, his nose on Dani's boot.`,`
`,{"->":`night.73`},null]}],[{"->":`.^.b`},{b:[`
`,`^Under the woodshed, the thin dog sighs in his sleep. Dani whispers goodnight to him.`,`
`,{"->":`night.73`},null]}],`nop`,`
`,[`ev`,{"VAR?":`warmth`},0,`==`,{"CNT?":`.^.^.cabin_cold`},`!`,`&&`,`/ev`,{"->":`.^.b`,c:!0},{b:[`
`,{"->t->":`night.cabin_cold`},{"->":`night.79`},null]}],[`ev`,{"VAR?":`warmth`},2,`<=`,`/ev`,{"->":`.^.b`,c:!0},{b:[`
`,`^They sleep in one heap under every coat.`,`
`,{"->":`night.79`},null]}],[`ev`,{"VAR?":`warmth`},5,`<=`,`/ev`,{"->":`.^.b`,c:!0},{b:[`
`,`^The lodge creaks in the frost. Nobody's toes are warm, but nobody complains.`,`
`,{"->":`night.79`},null]}],[{"->":`.^.b`},{b:[`
`,`^Dani kicks off his blanket in his sleep. The lodge is warm.`,`
`,{"->":`night.79`},null]}],`nop`,`
`,`ev`,{"^var":`cabin_days`,ci:-1},1,4,{"f()":`change`},`pop`,`/ev`,`
`,{"->":`morning`},{first_evening:[`^Evening comes to the lodge. `,`#`,`^tutorial: night_cost`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],rose_hips:[`^Lili: "Rose hips for supper, and a hole in the wall for a view."`,`
`,`^Mira: "We chose the rose hips. Tonight we pay for them in socks."`,`
`,`^Dani: "I'm wearing four!"`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],cabin_cold:[`^Lili lifts a loose board in the bench chest, looking for a sock.`,`
`,`^Lili: "Mama! Someone hid the good quilts!"`,`
`,`^Under the board lie two old feather quilts.`,`
`,`ev`,{"^var":`warmth`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Patch leaves the doorway and settles across their feet, warm as a stove.`,`
`,{"->":`.^.^.^.22`},null]}],`nop`,`
`,`^Dani: "We're a sandwich. I'm the filling!"`,`
`,`^They fall asleep in one warm heap.`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],"#f":1}],morning:[`ev`,{"VAR?":`cabin_days`},`/ev`,[`du`,`ev`,1,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^Morning comes softly to the lodge. Outside, the snow lies blue and still. `,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.13`},null]}],`nop`,`/#`,`
`,{"->":`day.next`},{"->":`.^.^.^.7`},null]}],[`du`,`ev`,2,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^A crow calls from the roof. Icicles drip from the eaves. `,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.13`},null]}],`nop`,`/#`,`
`,{"->":`leave.choice`},{"->":`.^.^.^.7`},null]}],[`du`,`ev`,3,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^The sky is low and grey. Snow sifts down without a sound. `,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.13`},null]}],`nop`,`/#`,`
`,{"->":`leave.choice`},{"->":`.^.^.^.7`},null]}],[{"->":`.^.b`},{b:[`pop`,`
`,`^Mira wakes before the children and listens to them breathe.`,`
`,{"->":`leave.forced`},{"->":`.^.^.^.7`},null]}],`nop`,`
`,{"#f":1}],leave:[{"->":`.^.choice`},{choice:[[`ev`,{"CNT?":`leave.cost_hint`},`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Lili traces the valley path on the map with one finger.`,`
`,{"->":`.^.^.^.5`},null]}],[{"->":`.^.b`},{b:[`
`,{"->t->":`leave.cost_hint`},{"->":`.^.^.^.5`},null]}],`nop`,`
`,`ev`,`str`,`^"We go on to the manor on the map."`,`/str`,`/ev`,{"*":`.^.c-0`,flg:4},`ev`,`str`,`^"One more day here."`,`/str`,`/ev`,{"*":`.^.c-1`,flg:4},{"c-0":[`^ `,{"->":`leave.kindling`},`
`,{"#f":5}],"c-1":[`^ `,{"->":`leave.one_more_day`},`
`,{"#f":5}]}],{"#f":1}],cost_hint:[`^Mira stands by the old map and looks at the path down the valley. `,`#`,`^tutorial: leave_cost`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],one_more_day:[`ev`,{"VAR?":`cabin_days`},2,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Dani: "One more day! I knew it."`,`
`,`^Lili: "You didn't know it. You hoped it."`,`
`,{"->":`.^.^.^.7`},null]}],[{"->":`.^.b`},{b:[`
`,`^Mira: "One more day, then. Let's use it well."`,`
`,`^Lili is already rolling up her sleeves.`,`
`,{"->":`.^.^.^.7`},null]}],`nop`,`
`,{"->":`day.next`},{"#f":1}],forced:[`^Mira lifts the lid of the woodbox. Only bark and dust are left.`,`
`,`^Mira: "A lodge is no place for a whole winter. Today we go to the big house on the map." `,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.13`},null]}],`nop`,`/#`,`
`,`^Dani: "Can I carry something?"`,`
`,`^Lili: "You can carry yourself. That's plenty."`,`
`,{"->":`.^.^.kindling`},{"#f":1}],kindling:[`ev`,{"VAR?":`cabin_days`},`/ev`,[`du`,`ev`,2,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^Mira fills a sack with dry kindling, right to the top.`,`
`,{"->":`.^.^.^.6`},null]}],[`du`,`ev`,3,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^Mira ties a small bundle of dry kindling.`,`
`,{"->":`.^.^.^.6`},null]}],[{"->":`.^.b`},{b:[`pop`,`
`,`^There is no kindling to carry. They travel light.`,`
`,{"->":`.^.^.^.6`},null]}],`nop`,`
`,`^Lili takes the old map off the wall and rolls it up.`,`
`,`^Mira pulls the lodge door shut. The carved lark watches them go. `,`#`,`^scene: wood_path `,`/#`,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.24`},null]}],`nop`,`/#`,`
`,{"->":`gate`},{"#f":1}],"#f":1}],gate:[`^The path down the valley is longer in deep snow than it looked on the map. `,`#`,`^scene: wood_path `,`/#`,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`gate.14`},null]}],`nop`,`/#`,`
`,`^Lili: "Two hours, the map said."`,`
`,`^Dani: "The map doesn't have short legs."`,`
`,`^It is dusk when the path climbs out of the trees. `,`#`,`^scene: manor_gate `,`/#`,`#`,`^cast: family_walk`,`/#`,`
`,`ev`,{"VAR?":`cabin_days`},`/ev`,[`du`,`ev`,2,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^Still tired, they climb the hill.`,`
`,{"->":`gate.35`},null]}],[`du`,`ev`,3,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^They climb the hill at a steady pace.`,`
`,{"->":`gate.35`},null]}],[{"->":`.^.b`},{b:[`pop`,`
`,`^Rested, they almost race each other up the hill.`,`
`,{"->":`gate.35`},null]}],`nop`,`
`,`^At the top stands an iron gate, and beyond it a big, dark house.`,`
`,`^Lili unrolls the map. The hill, the path, the house: they match.`,`
`,`^Iron letters over the gate spell a name: Lark Hill.`,`
`,`ev`,{"VAR?":`trunk`},`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Lili holds up the luggage tag: "Lark Hill. Mama, we were coming here?"`,`
`,`^Mira squeezes her hand: "It seems we were. Then we're in the right place."`,`
`,{"->":`gate.47`},null]}],`nop`,`
`,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Patch runs ahead and sits by the gate, as if he has always lived here. `,`#`,`^cast: family_walk dog`,`/#`,`
`,{"->":`gate.58`},null]}],[{"->":`.^.b`},{b:[`
`,`^Behind them, two eyes shine in the bushes. One of them sits in a dark patch.`,`
`,{"->":`gate.58`},null]}],`nop`,`
`,`^Mira pushes the gate. It squeals, and swings open.`,`
`,`end`,{"#f":1}],change:[{"temp=":`top`},{"temp=":`amount`},{"temp=":`value`},`ev`,0,{"VAR?":`top`},{"VAR?":`value`},{"VAR?":`amount`},`+`,`MIN`,`MAX`,`/ev`,{"temp=":`value`,re:!0},`
`,{"#f":1}],food_cost:[`ev`,{"VAR?":`food`},0,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`ev`,{"^var":`hope`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,{"->":`.^.^.^.7`},null]}],[{"->":`.^.b`},{b:[`
`,`ev`,{"^var":`food`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,{"->":`.^.^.^.7`},null]}],`nop`,`
`,{"#f":1}],"global decl":[`ev`,3,{"VAR=":`warmth`},1,{"VAR=":`food`},2,{"VAR=":`hope`},5,{"VAR=":`trust`},0,{"VAR=":`memory`},`str`,`^`,`/str`,{"VAR=":`camp`},!1,{"VAR=":`trunk`},0,{"VAR=":`cabin_days`},`str`,`^none`,`/str`,{"VAR=":`dog`},0,{"VAR=":`dog_care`},`str`,`^`,`/str`,{"VAR=":`mg_fire`},`str`,`^`,`/str`,{"VAR=":`mg_patch`},`/ev`,`end`,null],"#f":1}],listDefs:{}};export{e as default};
//# sourceMappingURL=story.en-D76IRVQq.js.map