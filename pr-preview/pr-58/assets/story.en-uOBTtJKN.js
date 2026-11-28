var e={inkVersion:21,root:[[{"->":`intro`},[`done`,{"#f":5,"#n":`g-0`}],null],`done`,{intro:[`^Snow falls on a narrow road through the wood. A horse cart creaks along. `,`#`,`^scene: wood_road `,`/#`,`#`,`^cutscene: intro_crash`,`/#`,`
`,`^A rock waits under the snow. The cart tips, and everything goes white.`,`
`,`^Far off, between the trees, wolves howl. The carter freezes.`,`
`,`^He unties the horse and rides away. The pack runs after him, and the howling fades.`,`
`,`^Mira opens her eyes. Lili. Dani. She knows their names. She knows nothing else.`,`
`,{"->":`cart`},{"#f":1}],cart:[[`^The cart lies on its side in the snow. The carter is gone, and so is the horse. `,`#`,`^scene: cart_camp`,`/#`,`
`,`^Lili and Dani sit up beside her, snowy and blinking. Nobody is hurt.`,`
`,`^The light is already turning blue.`,`
`,`^Lili: "Mama? What do we do now?"`,`
`,`ev`,`str`,`^"We stay with the cart. Someone will come."`,`/str`,`/ev`,{"*":`.^.c-0`,flg:4},`ev`,`str`,`^"We find a roof before dark."`,`/str`,`/ev`,{"*":`.^.c-1`,flg:4},{"c-0":[`^ `,{"->":`cart.stay`},`
`,{"#f":5}],"c-1":[`^ `,{"->":`cart.explore`},`
`,{"#f":5}]}],{stay:[`ev`,`str`,`^cart`,`/str`,`/ev`,{"VAR=":`camp`,re:!0},`^Mira pulls the tarp over the tipped cart and makes a shelter underneath.`,`
`,`ev`,!0,`/ev`,{"VAR=":`trunk`,re:!0},`ev`,{"^var":`food`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`^In the trunk they find blankets, bread, a lantern and a jar of honey.`,`
`,`ev`,{"^var":`memory`,ci:-1},1,5,{"f()":`change`},`pop`,`/ev`,`
`,`^A luggage tag hangs from the handle. Lili reads it out: "Lark Hill."`,`
`,`^Nobody knows what it means. Mira tucks it into her pocket anyway.`,`
`,`^By lantern light she tells a story she makes up as she goes. Dani falls asleep in the middle.`,`
`,`ev`,{"^var":`warmth`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,`ev`,{"^var":`hope`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Nobody comes back. The night is long and cold.`,`
`,`^Far away something howls once, then the wood is still. The children sleep through it.`,`
`,`^In the morning they follow a footpath through the trees. `,`#`,`^scene: wood_path`,`/#`,`
`,{"->":`lodge`},{"#f":1}],explore:[`ev`,`str`,`^wood`,`/str`,`/ev`,{"VAR=":`camp`,re:!0},`^Mira takes Dani's hand.`,`
`,`^Mira: "Lili, you have the sharpest eyes. You lead."`,`
`,`ev`,{"^var":`trust`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^They follow a narrow footpath between the pines. `,`#`,`^scene: wood_path`,`/#`,`
`,`^At dusk Lili stops and points. Above a door among the trees, a lark is carved in the wood.`,`
`,`^Lili: "Mama, look! A house!"`,`
`,`ev`,{"^var":`hope`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`^A roof before dark. Dani cheers so loudly that the snow falls off a branch.`,`
`,{"->":`lodge`},{"#f":1}],"#f":1}],lodge:[`ev`,{"VAR?":`camp`},`str`,`^cart`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^At midday they reach a small lodge. A lark is carved over the door.`,`
`,{"->":`lodge.9`},null]}],[{"->":`.^.b`},{b:[`
`,`^The door creaks open in the last of the light.`,`
`,{"->":`lodge.9`},null]}],`nop`,`
`,`^Inside there is dust, a cold stove, a hole in the roof, a woodbox and a bench chest. `,`#`,`^scene: cabin`,`/#`,`
`,`^An old map hangs on the wall: this lodge with a small lark, a path down the valley, and a big house about two hours' walk away.`,`
`,`^The lettering on the map has faded. Nobody can read the name.`,`
`,`^Mira checks the stove, the flue and the woodbox without thinking.`,`
`,`^Mira: "My hands remember what I don't."`,`
`,{"->":`day.first`},{"#f":1}],day:[{"->":`.^.first`},{first:[`ev`,{"VAR?":`camp`},`str`,`^wood`,`/str`,`==`,`/ev`,{"->t->":`slot.menu`},`ev`,{"VAR?":`camp`},`str`,`^cart`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`ev`,{"VAR?":`mg_fire`},`str`,`^`,`/str`,`==`,{"VAR?":`mg_patch`},`str`,`^`,`/str`,`==`,`&&`,`/ev`,{"->t->":`slot.menu`},{"->":`.^.^.^.16`},null]}],`nop`,`
`,{"->":`dog_chance`},{"#f":1}],"#f":1}],slot:[{menu:[{"temp=":`tasks_only`},[`ev`,{"CNT?":`slot.costs_hint`},`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Mira looks around. What next?`,`
`,{"->":`.^.^.^.5`},null]}],[{"->":`.^.b`},{b:[`
`,{"->t->":`slot.costs_hint`},{"->":`.^.^.^.5`},null]}],`nop`,`
`,`ev`,`str`,`^Light the stove`,`/str`,{"VAR?":`mg_fire`},`str`,`^`,`/str`,`==`,`/ev`,{"*":`.^.c-0`,flg:5},`ev`,`str`,`^Patch the roof hole`,`/str`,{"VAR?":`mg_patch`},`str`,`^`,`/str`,`==`,`/ev`,{"*":`.^.c-1`,flg:5},`ev`,`str`,`^Forage in the wood`,`/str`,{"VAR?":`tasks_only`},`!`,{"CNT?":`slot.forage`},`!`,`&&`,`/ev`,{"*":`.^.c-2`,flg:5},`ev`,`str`,`^Explore the loft`,`/str`,{"VAR?":`tasks_only`},`!`,{"CNT?":`slot.loft`},`!`,`&&`,`/ev`,{"*":`.^.c-3`,flg:5},`ev`,`str`,`^Rest and play`,`/str`,{"VAR?":`tasks_only`},`!`,{"CNT?":`slot.rest_play`},`!`,`&&`,`/ev`,{"*":`.^.c-4`,flg:5},{"c-0":[`^ `,{"->":`slot.fire`},`
`,{"#f":5}],"c-1":[`^ `,{"->":`slot.patch`},`
`,{"#f":5}],"c-2":[`^ `,{"->":`slot.forage`},`
`,{"#f":5}],"c-3":[`^ `,{"->":`slot.loft`},`
`,{"#f":5}],"c-4":[`^ `,{"->":`slot.rest_play`},`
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
`,`^Mira takes the cart tarp and a hammer from the trunk.`,`
`,{"->":`.^.^.^.5`},null]}],[{"->":`.^.b`},{b:[`
`,`^Mira gathers pine boughs and moss by the door.`,`
`,{"->":`.^.^.^.5`},null]}],`nop`,`
`,`^She climbs up onto the roof. `,`#`,`^minigame: patch`,`/#`,`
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
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],forage:[`^Mira takes a basket out into the wood. `,`#`,`^scene: wood_clearing`,`/#`,`
`,`^Rose hips glow red against the snow. Under an old stump, a squirrel has hidden a whole store of hazelnuts.`,`
`,`ev`,{"^var":`food`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Mira: "Sorry, squirrel. We'll leave you half."`,`
`,`^She comes home with a full basket. `,`#`,`^scene: cabin`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],loft:[`^Lili climbs the ladder to the loft. `,`#`,`^scene: cabin_loft `,`/#`,`#`,`^pov: lili`,`/#`,`
`,`^Dust dances in a stripe of light. Under it lies an old guest book.`,`
`,`^The last entry is years old: a short thank-you to the lodge in a neat, old-fashioned hand, signed only with an A.`,`
`,`^Lili reads it aloud: "Snow on the pines, a fire in the stove. Thank you, old lodge."`,`
`,`ev`,{"^var":`memory`,ci:-1},1,5,{"f()":`change`},`pop`,`/ev`,`
`,`ev`,{"^var":`trust`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Lili: "Mama, I can read joined-up writing. Somebody made me copy whole pages of it. I can feel it in my fingers."`,`
`,`^Mira: "Then we both have clever hands."`,`
`,`^Lili climbs down with the book under her arm. `,`#`,`^scene: cabin `,`/#`,`#`,`^pov: mira`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],rest_play:[`^Dani: "Rest means play. Everybody knows that." `,`#`,`^pov: dani`,`/#`,`
`,`^They build a snowman by the door. He gets a pine-cone nose and a very serious face.`,`
`,`ev`,{"^var":`hope`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Dani: "He's the lodge's grandpa. He keeps an eye on things."`,`
`,`^They come in pink-cheeked, and the lodge feels a little less empty. `,`#`,`^pov: mira`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],"#f":1}],dog_chance:[[`^Before supper they fetch wood from the woodshed.`,`
`,`^A thin dog watches from under the woodshed. One eye sits in a dark patch.`,`
`,`^Dani: "Mama, can he have my crust? He's looking at it."`,`
`,`ev`,`str`,`^"Give him your crust, Dani."`,`/str`,`/ev`,{"*":`.^.c-0`,flg:4},`ev`,`str`,`^"Keep your crust, Dani. We need our bread tonight."`,`/str`,`/ev`,{"*":`.^.c-1`,flg:4},{"c-0":[`^ `,{"->":`.^.^.^.share`},`
`,{"#f":5}],"c-1":[`^ `,{"->":`.^.^.^.refuse`},`
`,{"#f":5}]}],{share:[`ev`,{"f()":`food_cost`},`pop`,`/ev`,`
`,`ev`,`str`,`^ours`,`/str`,`/ev`,{"VAR=":`dog`,re:!0},`ev`,{"^var":`dog_care`,ci:-1},4,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Mira: "Go on, then. Slowly, so he isn't scared."`,`
`,`^The dog takes the crust as politely as a gentleman.`,`
`,`^Dani: "He's got a patch, like a pirate. He's Patch!"`,`
`,{"->":`night`},{"#f":1}],refuse:[`ev`,{"^var":`hope`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Mira: "Not tonight, love. Let's see what we find first."`,`
`,`^Dani: "Bye, dog. Don't go far."`,`
`,`^The dog curls up under the woodshed, close enough to watch them.`,`
`,`^Lili: "He's guarding us. We've got a night watchman, and he's free."`,`
`,`^Dani giggles into his sleeve.`,`
`,{"->":`night`},{"#f":1}],"#f":1}],night:[`^Evening comes to the lodge. `,`#`,`^tutorial: night_cost`,`/#`,`
`,`ev`,{"VAR?":`food`},0,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Supper is thin barley from the jar on the shelf. It fills them, just.`,`
`,{"->":`night.12`},null]}],[{"->":`.^.b`},{b:[`
`,`^They share supper on the bench chest, slowly, to make it last.`,`
`,{"->":`night.12`},null]}],`nop`,`
`,`ev`,{"f()":`food_cost`},`pop`,`/ev`,`
`,`ev`,{"VAR?":`hope`},2,`<=`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^The children eat without a word.`,`
`,`^Mira: "Tomorrow we make this place ours, one corner at a time."`,`
`,`^Lili leans on her shoulder. Dani holds on to her sleeve.`,`
`,{"->":`night.26`},null]}],[{"->":`.^.b`},{b:[`
`,`^Dani: "Tomorrow I'm counting every spider in this house."`,`
`,`^Lili: "Then you'll be up all week."`,`
`,{"->":`night.26`},null]}],`nop`,`
`,`ev`,{"CNT?":`slot.forage`},{"VAR?":`mg_patch`},`str`,`^`,`/str`,`==`,`&&`,{"CNT?":`.^.rose_hips`},`!`,`&&`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,{"->t->":`night.rose_hips`},{"->":`night.41`},null]}],`nop`,`
`,`ev`,{"VAR?":`mg_patch`},`str`,`^`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`ev`,{"^var":`warmth`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^The roof hole whistles all night. They sleep in their coats.`,`
`,{"->":`night.51`},null]}],`nop`,`
`,`ev`,{"VAR?":`mg_fire`},`str`,`^`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`ev`,{"^var":`warmth`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^The stove stays cold. Three noses, one blanket.`,`
`,{"->":`night.61`},null]}],`nop`,`
`,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Patch sleeps across the doorway, his nose on Dani's boot.`,`
`,{"->":`night.72`},null]}],[{"->":`.^.b`},{b:[`
`,`^Under the woodshed, the thin dog sighs in his sleep. Dani whispers goodnight to him.`,`
`,{"->":`night.72`},null]}],`nop`,`
`,[`ev`,{"VAR?":`warmth`},2,`<=`,`/ev`,{"->":`.^.b`,c:!0},{b:[`
`,`^They sleep in one heap under every coat.`,`
`,{"->":`night.77`},null]}],[`ev`,{"VAR?":`warmth`},5,`<=`,`/ev`,{"->":`.^.b`,c:!0},{b:[`
`,`^The lodge creaks in the frost. Nobody's toes are warm, but nobody complains.`,`
`,{"->":`night.77`},null]}],[{"->":`.^.b`},{b:[`
`,`^Dani kicks off his blanket in his sleep. The lodge is warm.`,`
`,{"->":`night.77`},null]}],`nop`,`
`,`ev`,{"^var":`cabin_days`,ci:-1},1,4,{"f()":`change`},`pop`,`/ev`,`
`,{"->":`morning`},{rose_hips:[`^Lili: "Rose hips for supper, and a hole for a ceiling."`,`
`,`^Mira: "We chose the rose hips. Tonight we pay for them in socks."`,`
`,`^Dani: "I'm wearing four!"`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],"#f":1}],morning:[`^Morning comes softly to the lodge. Outside, the snow lies blue and still.`,`
`,`end`,{"#f":1}],change:[{"temp=":`top`},{"temp=":`amount`},{"temp=":`value`},`ev`,0,{"VAR?":`top`},{"VAR?":`value`},{"VAR?":`amount`},`+`,`MIN`,`MAX`,`/ev`,{"temp=":`value`,re:!0},`
`,{"#f":1}],food_cost:[`ev`,{"VAR?":`food`},0,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`ev`,{"^var":`hope`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,{"->":`.^.^.^.7`},null]}],[{"->":`.^.b`},{b:[`
`,`ev`,{"^var":`food`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,{"->":`.^.^.^.7`},null]}],`nop`,`
`,{"#f":1}],"global decl":[`ev`,3,{"VAR=":`warmth`},1,{"VAR=":`food`},2,{"VAR=":`hope`},5,{"VAR=":`trust`},0,{"VAR=":`memory`},`str`,`^`,`/str`,{"VAR=":`camp`},!1,{"VAR=":`trunk`},0,{"VAR=":`cabin_days`},`str`,`^none`,`/str`,{"VAR=":`dog`},0,{"VAR=":`dog_care`},`str`,`^`,`/str`,{"VAR=":`mg_fire`},`str`,`^`,`/str`,{"VAR=":`mg_patch`},`/ev`,`end`,null],"#f":1}],listDefs:{}};export{e as default};
//# sourceMappingURL=story.en-uOBTtJKN.js.map