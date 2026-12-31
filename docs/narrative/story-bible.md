# Story bible

Status: filled for issue #11 (2026-11-27). The story is decided by the owner's answers of rounds 1
to 3 on #11 (2026-11-26 and 2026-11-27) and recorded in docs/decisions.md D19 to D25. This file is
the single source for story facts; every later story, art and code issue builds on it. Any story
pull request that changes a character, place, variable, writer, reader or tag updates this file in
the same pull request.

Contents: Premise, Tone, Names, Characters, Places and scene values, Timeline and endings, Memory,
Story variables, Reachability, Phase 0 outline (M1), Minigame hooks, Minigame and choice contract,
Viewpoint, The dog, Game modes, Intro storyboard, Miss Agnes, old John and the lodge, Phases 1 to 5
outline (M2 and later), Tags, Honesty check, Ink knot map, Follow-up issues, Open questions,
Change log.

## Premise

In the middle of winter, Mira and her two children, Lili and Dani, ride a hired horse cart through
a snowy wood. The cart hits a rock hidden under the snow and tips. All three hit their heads and
wake up with headaches and no memory of their past. The carter, old John, gets up and calls to
them, but a pack of wolves howls far off between the trees. Out of fear he unties the horse and
rides away down the road, and the wolves, far off at the tree line, run after him, away from the
family.

The family did not lose a home. They lost their past: where they came from, where they were going
and why. They walk through the wood to Lark Hill's old hunting lodge, and from there to Lark Hill,
a ruined manor. The game is about surviving the winter there and building a new home, and a new
"who we are".

What only the player learns over the winter: Miss Agnes, the last of the Lark Hill family, had
hired Mira as Lark Hill's caretaker. The cart was taking them there. They had permission all along
without knowing it.

Setting: an unnamed Central-European countryside with a 1930s feel (oil lamps, wood stoves, horse
carts, a radio in the village shop), with no real historical events (owner Q5 a).

## Tone

- Bittersweet (owner Q7 b): warm and hopeful at heart, with losses that are allowed to linger for
  a moment. Rough balance: 55 % warm, 45 % sad. Humour comes mostly from Dani and Patch.
- Comfort follows a sad moment in the same scene. Sad lines may hold for a moment; they never blame
  anyone (see Honesty check).
- 12+ (docs/vision.md): hardship is cold, hunger and not knowing. No blood, no injury shown, no
  child in danger, the children are never alone outdoors at night. Dani's fever in phase 4 is the
  strongest moment (owner Q19 b) and its recovery is certain.
- The wolves appear only in the intro, at a distance, plus one distant howl on the first evening
  that fades away. They always move away from the family and never attack anyone.
- Old John is never a villain. Miss Agnes is never a threat.
- Short lines that read well on a phone screen: one thought per line, mostly under 15 words.

## Names

Ids (tags, variables, knot and stitch names, speaker ids) are language-neutral English and
identical in story/en and story/hu. Names are content and are translated as below.

| Id          | English                                        | Hungarian                                       | Note                                                                                                                                                                                    |
| ----------- | ---------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mira`      | Mira                                           | Mira                                            | Same in both.                                                                                                                                                                           |
| `lili`      | Lili                                           | Lili                                            | Same in both.                                                                                                                                                                           |
| `dani`      | Dani                                           | Dani                                            | Same in both.                                                                                                                                                                           |
| (address)   | Mama                                           | Anya                                            | How the children address Mira.                                                                                                                                                          |
| `dog`       | Patch                                          | Foltos                                          | Named for the patch over one eye. Before adoption the story says "the dog" / „a kutya”. Dani names him at adoption.                                                                     |
| `carter`    | old John (narration, Mira, the children); John | János (narration, Mira); János bácsi (children) | In English everyone says "old John" or "John". In Hungarian the children say „János bácsi”. Always "János" with the accent.                                                             |
| `heir`      | Miss Agnes (everyone)                          | Ágnes (narration); Ágnes néni (everyone)        | In Hungarian the narration says „Ágnes”, and everyone who speaks to or about her, children and adults, says „Ágnes néni”. No other form is used. Adults address her formally (magázás). |
| `lark_hill` | Lark Hill                                      | Pacsirtadomb                                    | The manor. Translated, as a descriptive name. "at Lark Hill" / „Pacsirtadombon”; adjective „pacsirtadombi”.                                                                             |
| `millbrook` | Millbrook                                      | Malompatak                                      | The village. "in Millbrook" / „Malompatakon”; adjective „malompataki”.                                                                                                                  |
| `lodge`     | the old lodge (Lark Hill's old hunting lodge)  | a régi vadászlak (a pacsirtadombi vadászlak)    | The cabin of phase 0.                                                                                                                                                                   |
| `wood`      | the wood                                       | az erdő                                         | Unnamed.                                                                                                                                                                                |
| `halt`      | the railway halt                               | a vasúti megállóhely                            | Mentioned, never shown.                                                                                                                                                                 |
| `town`      | the town                                       | a város                                         | Where Miss Agnes lives. Unnamed, mentioned, never shown.                                                                                                                                |

Translation notes (Hungarian):

- Menu items in the cabin slot menu are noun phrases („Gyűjtögetés az erdőben”). Spoken choices are
  Mira's own words in quotes („Sötétedés előtt fedelet keresünk.”).
- Hungarian quotation marks are „ and ”; a quote inside a quote uses » and «.
- Old John speaks to Mira formally (magázás) and calls her „asszonyom”. Miss Agnes speaks to the
  family in the formal plural and calls people „kedvesem” as a warm, old-fashioned touch.
- Adapt jokes and idioms instead of translating them word for word (for example, Dani's drip is
  "Gerald" in English and „Géza” in Hungarian).
- Lodge furniture (#13): the bench chest is „a padláda” („a padládán”, „a padládában”), the
  woodbox „a fásláda”, the cart's trunk „az utazóláda”. „Pádláda” is not a word.

## Characters

Palette roles come from docs/art-style.md (owner Q18 b): winter clothes in deep shadow #2E2347 and
cold blue #4D9DE0, with one warm accent per character. The accents grow larger and warmer as `manor`
rises, within the ceiling the character look sets (see Timeline: which variable drives which
visual). A character look is one of three pictures of Mira, Lili and Dani (gaunt, worn, mended),
picked by `warmth` + `hope` + `trust` when ink reaches the line that sets the picture (a line with a
`cast` tag, #103; docs/glossary.md, "Character look"). A minigame round picks no look of its own: it
shows the look the figures already have, the held cast look (#21). A character's drawn appearance as
a whole is its design. The family shares one skin tone and one blush per character look (table
below). The #20 tones, warm light olive #E8B98F with rosy cheeks #E8877A (Q18 a), are no longer used
for the family (owner decision 5a at the #74 Mira gate, 2026-12-07). The designs of Patch, old John
and Miss Agnes are final (owner FN7 a); old John's muffler is muted in the intro stills (owner Q4 b
on #74). Old John has no character looks; his design is final.

Character tones (owner decisions 4 a and 5 a on #20; the hexes approved by the owner at #20 gate 1,
2026-11-29; the family skin and blush per look approved at the #74 Mira gate, 2026-12-07). They
are not palette colours; docs/art-style.md allows them as character tones, and its "Character
looks (#74)" table is the source for the family rows. Each has at most one darker shade, made by
`tools/art/palette.ts`.

| Tone                 | Hex                     | Who                                        |
| -------------------- | ----------------------- | ------------------------------------------ |
| Family skin, worn    | #E1C2A8                 | Mira, Lili, Dani: worn look                |
| Family skin, gaunt   | #D9CCBF                 | Mira, Lili, Dani: gaunt look               |
| Family skin, mended  | #F0B98F                 | Mira, Lili, Dani: mended look              |
| Family hair          | #8E4B2C (shade #663620) | Mira, Lili, Dani: one shared brown         |
| Family blush, worn   | #D7A49D                 | Mira, Lili, Dani: worn look, faint         |
| Family blush, gaunt  | #CFB4B0                 | Mira, Lili, Dani: gaunt look, barely there |
| Family blush, mended | #EE9382                 | Mira, Lili, Dani: mended look, soft rosy   |
| Old John's skin      | #C68B5E                 | old John                                   |
| Old John's blush     | #C4604C                 | old John: his cheeks and ruddy nose        |

- Eye whites and old John's white stubble are snow #F4E9D8; pupils are deep shadow #2E2347. No
  #000000 anywhere.
- Hands are bare cartoon hands; only Lili wears mittens (owner decision 7 a on #20). No white
  gloves.
- A deep-shadow or snow coat (Mira, old John, Patch) may carry a thin, flat warm-light or snow rim
  on the outer silhouette (owner decision 8 b on #20; the rule is in docs/art-style.md).
- Heights follow the ages at one common scale: Mira is the tallest, old John a little shorter
  because he stoops, then Lili, then Dani. Patch is a medium mutt, his back at about Dani's chest
  (owner decision 6 a on #20).
- The owner calls these designs provisional: they may change once he sees all five characters
  together (#20 final previews).

Where characters are drawn in M1 (owner decision of 2026-12-11 on #103, which replaces owner
decision 2 a on #20): in the intro stills (#66), in the minigame rounds (only Mira, D70; #21, #165)
and in every Phase 0 scene picture where the family is there, from the answer to P0-1 to the gate
(#103). The story says who is in the picture with the `cast` tag (see Tags); where they stand is
placement data in code. Mira, Lili and Dani stand, or show one of five poses: `family_huddle` for
the nights (sitting close under one blanket, Mira's eyes open, the children's eyes hidden by hat,
hair and her coat), `family_walk` (all three from behind, on the way to the lodge and at the gate),
`mira_basket` (the forage), `lili_reading` (kneeling beside the guest book in the loft) and
`lili_tag` (at the trunk, one hand at the luggage tag). `cabin` always shows all three; `cabin_loft`
shows Lili alone and `wood_clearing` Mira alone. A pose that is missing or fails shows the standing
figure.

After a reload (#108) the family is in the picture at once, with no fade: the same figures, pose and
look as when the player left, Patch included if he was there. Nothing is worked out again from the
story numbers, so nobody looks different after a reload. If a round was on, it starts again with
Mira in that same look, and the figures come back with the first story line after it. The save keeps
only the names of the figures and of the look (docs/adr/0002-save-format.md); ink never reads them
and the next `cast` or `scene` tag replaces them.

In words (#108): a screen reader hears the place, then one sentence for the figures really drawn, as
one description. There are eight sentences (`scene.cast.*` in src/i18n): the three standing
(`trio`, also while Lili reaches for the luggage tag), the huddle (`huddle`), the family from
behind (`walk`), Lili alone, standing or kneeling (`lili`), Mira with her basket (`mira`), and
the first three with Patch (`trio_patch`, `huddle_patch`, `walk_patch`; the last one only at
the gate). They say who is there and what they do, never how worn they look and never that somebody
is asleep. The sentence changes silently with the picture. When no sentence is true for the picture,
a shorter true one is read (the family without Patch) or only the place.

Intro stills: Mira, Lili and Dani in beats 1 to 5 (Mira in beats 3 and 4 lying still on the snow in
front of the cart, next to it, not under the tarp, dazed with open eyes); old John in beats 1 to 4.
Intro picture 5 stays over `cart_camp` until P0-1 is answered; it fades out, and only when it is
gone does the standing family fade in (#19, #103; see Intro storyboard). Patch: in the scene
pictures once he is ours, from the line that names him, and asleep beside the huddle in the nights
(#104, #114, see The dog). Miss Agnes: nowhere in M1.

The #74 out-of-scope line "Characters in scenes (#20 owner decision 2 a)" no longer holds for Phase
0: the scene pictures call `characterLook` at the tagged line; an M2 place gets figures only through
its own issue. The pictures arrive step by step: the tags and their check with #106, the figures
with #107 to #114 and #104; until then a scene picture shows the place alone.

### Mira (`mira`)

- Age 31. The mother, and the player's viewpoint for most of the game (owner Q14). Raised on a farm
  (owner Q16 c), which she does not remember. Lark Hill's hired caretaker, which she does not know.
- Voice: warm, practical, few words, dry humour. She thinks with her hands: they remember farm
  work, tools and animals before her head knows why. This also gives the tutorial its voice.
- Want: a safe, warm place where the children can be children again.
- Fear: that without a past she has nothing to lean on.
- Colours: a deep-shadow coat, a cold-blue skirt and a scarf: the brick-red #D62828 in the mended
  look only; in the worn and gaunt looks the muted, faded red #B3504D of docs/art-style.md
  (`scarf_muted`, not the bleak rust #9A4B3C; owner Q4 b on #74, kept at the Mira gate). The intro
  stills (#66) always show the worn look, so her scarf there is the muted red. Skin, hair and
  blush: the family tones per look (Characters, above).
- Sample lines:
  - EN: "My hands remember what I don't." / "Roof first. Then we can worry, if there's time."
  - HU: „A kezem emlékszik arra, amire én nem.” / „Előbb a tető. Aztán ráérünk aggódni, ha
    marad rá idő.”

### Lili (`lili`)

- Age 11. The older child, Mira's right hand, viewpoint in a few short scenes.
- Voice: precise, serious, a little bossy and secretly funny. She keeps a notebook of everything
  they learn, and of her worries.
- Want: to be a real help, and to know what is true.
- Fear: that Mama is as lost as she is, and nobody is in charge.
- Colours: a cold-blue coat and deep-shadow boots, with friendly-green #5FAD56 mittens and scarf,
  the same in every look. Skin, hair and blush: the family tones per look (Characters, above).
- Sample lines:
  - EN: "I'm writing it all down. If we forget again, the notebook won't." / "Dani, don't lick the
    icicle. I'm not explaining why. Just don't."
  - HU: „Mindent leírok. Ha megint elfelejtünk mindent, a füzet akkor is emlékezni fog.” / „Dani,
    ne nyald meg a jégcsapot! Nem magyarázom el, miért. Csak ne.”

### Dani (`dani`)

- Age 6. The younger child, the family's laugh, viewpoint in a few short play scenes. His
  memories come back first, as small odd fragments (a smell, half a song).
- Voice: loud, literal, names everything, asks the questions nobody else dares to.
- Want: everyone in one warm heap, and a dog.
- Fear: people going away (the carter rode off and did not come back).
- Colours: a cold-blue coat that is a size too big, with a warm-light #FFD166 knitted hat, the
  same in every look. Skin, hair and blush: the family tones per look (Characters, above).
- Sample lines:
  - EN: "This drip is called Gerald. Gerald lives here now." / "I don't remember my old bed. I miss
    it anyway."
  - HU: „Ezt a csöpögést Gézának hívják. Géza mostantól itt lakik.” / „Nem emlékszem a régi
    ágyamra. Mégis hiányzik.”

### Patch (`dog`)

- About two years old, by his teeth. A thin stray who lives under the lodge's woodshed. An optional
  member of the family (see The dog).
- Voice: no words. Tail, ears and manners; he behaves like a polite old gentleman.
- Want: a warm spot and his own people.
- Fear: being shooed away, so he keeps a polite distance until he is asked in.
- Colours: a snow/paper #F4E9D8 coat, with a deep-shadow #2E2347 patch over one eye and on the ear
  tips. As a stray he has no accent. Once adopted, he gets a collar that Lili knits from the ends of
  her friendly-green scarf.
- Sample lines (narration):
  - EN: "The dog takes the crust as politely as a gentleman." / "Patch thumps his tail on the
    floor."
  - HU: „A kutya olyan finoman veszi el a héjat, mint egy úriember.” / „Foltos a farkával dobol a
    padlón.”

### Old John (`carter`)

- About 60. A hired carter from Millbrook (owner FN3 a). He drove the family from the railway halt
  towards Lark Hill, fled from the wolves, and is met again in phase 2.
- Voice: gruff, short sentences, honest to a fault. Calls Mira "missus".
- Want: to make it right.
- Fear: that he is a coward, and that his running cost them dearly.
- Colours: a deep-shadow coat and cap and cold-blue trousers, with a fire #F77F00 muffler the
  colour of the cart lantern; in the intro stills, his only M1 picture, it is the muted rust-orange
  (#BF7340, `muffler_muted`) of docs/art-style.md (owner Q4 b on #74). carter.svg keeps #F77F00. He
  has no character looks. Skin: a deep weathered tan #C68B5E, with his own blush #C4604C on the
  cheeks and the ruddy nose, and white stubble.
- Sample lines:
  - EN: "We went back for you, as soon as the road opened." / "The horse ran, and I ran with him.
    I'm not proud of it, missus."
  - HU: „Visszamentünk magukért, amint járható lett az út.” / „A ló futott, én meg vele. Nem vagyok
    rá büszke, asszonyom.”
- "The horse ran, and I ran with him" is his own softened account; the intro shows him untie the
  horse (beat 4) and ride off past the family lying in the snow, and "not proud of it" shows he
  knows.

### Miss Agnes (`heir`)

- In her late seventies. An elderly lady, the last of the Lark Hill family, living in town (owner
  FN6 a). She hired Mira as caretaker at one meeting in town and told her to go up in January and
  start. She comes at the thaw, once the roads open, and appears in all four endings.
- Voice: brisk, kind and old-fashioned, with a dry wit. Calls people "dear".
- Want: the house alive again, more than she wants it back.
- Fear: that Lark Hill dies with her, the last of the family.
- Colours: the only light coat in the game, a long snow/paper #F4E9D8 travelling coat that arrives
  with the spring, a deep-shadow hat and a warm-light #FFD166 hat ribbon that echoes Dani's hat.
  Skin: a light rosy tone, about #F2CDB4, with the lines of an elderly lady and white hair under the
  hat.
- Sample lines:
  - EN: "I didn't want it back. I wanted it lived in." / "Grandfather's sermons. Nobody ever read
    them, dear."
  - HU: „Nem visszakapni akartam. Azt akartam, hogy éljen benne valaki.” / „Nagyapám prédikációi.
    Soha senki nem olvasta őket, kedvesem.”

Millbrook's other people (the shopkeeper who is also the postmistress, the miller, the butcher,
neighbours) are minor roles without names until a story issue needs one; a name is then an owner
decision (naming trigger).

## Places and scene values

The tag key `scene` is supported (docs/architecture.md). The M1 values have their pictures and the
game shows them (#65, #18), with the world light and the detail groups by `hope` band (#76; Which
variable drives which visual). M2 and later values are proposed, not promised.

| `scene` value      | Place                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Mood                                                                                                             | Used in                                                                                                                   | Status       |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------ |
| `wood_road`        | The cart road through the wood                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Hushed blue dusk, then a cartoon tumble                                                                          | Intro, crash                                                                                                              | M1           |
| `cart_camp`        | The tipped cart under the tarp                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Scared at dusk, a long cold night, then plain daylight                                                           | P0-1, the night at the cart (Stay), the trunk walk (Explore, days 2 to 4)                                                 | M1           |
| `wood_path`        | The footpath to the lodge, looking at the lodge door with the carved lark                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Tired and quiet (Stay, morning to midday) or tired dusk (Explore); relief at the lark carved over the lodge door | Walk to the lodge; rest and play outside the lodge; the goodbye at the lodge door and the start of the valley path (#103) | M1           |
| `wood_clearing`    | Rose hips and the squirrel's store                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Still and grey, the red rose hips the one colour; a small triumph                                                | Forage slot                                                                                                               | M1           |
| `cabin`            | Lark Hill's old hunting lodge, inside and at the woodshed door; the base shows a real hole in the wall left of the stove pipe (`wall_hole`); `detail_patch_poor`, `detail_patch_fair` or `detail_patch_good` shows the patch by `mg_patch`, cloth on both paths and the same picture for the tarp and for the old sack over pine boughs and moss; the stove has one round door in every state, shut while it is cold (`mg_fire` "") and open once it is lit, when `detail_fire_poor`, `detail_fire_fair` or `detail_fire_good` shows the fire by `mg_fire` | Dusty and cold, warmer with each task                                                                            | Cabin days, nights, first dog chance                                                                                      | M1           |
| `cabin_loft`       | The lodge loft                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Secret, curious, dust in the light                                                                               | Loft slot (Lili)                                                                                                          | M1           |
| `manor_gate`       | Lark Hill's gate at dusk                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Awe, a little fear, the name on the gate                                                                         | Last M1 beat, phase 1 arrival                                                                                             | M1           |
| `courtyard`        | Lark Hill courtyard                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Frosty morning, a fresh start                                                                                    | Second dog chance, henhouse                                                                                               | M2, proposed |
| `manor_hall`       | The hall                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Vast and echoing, later full of candles                                                                          | First night, the feast                                                                                                    | M2, proposed |
| `manor_kitchen`    | The kitchen                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Small, sooty, the warmest room                                                                                   | First night, meals, the sickbed                                                                                           | M2, proposed |
| `manor_library`    | The library                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Dusty shelves, lamp-lit                                                                                          | Fuel choice, bedtime, sorting the books                                                                                   | M2, proposed |
| `root_cellar`      | The forgotten root cellar                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Dark, then a treasure find                                                                                       | Patch digs it out (phase 2)                                                                                               | M2, proposed |
| `manor_roof`       | The roof                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Windy and high, the valley below                                                                                 | Repairs, chimney, after the storm                                                                                         | M2, proposed |
| `millbrook_square` | Millbrook square                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Busy, curious, later festive                                                                                     | First trip, spring market in the epilogue                                                                                 | M2, proposed |
| `millbrook_shop`   | The shop, which is also the post office                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Warm, chatty                                                                                                     | Lili's errand, gossip                                                                                                     | M2, proposed |
| `millbrook_mill`   | The mill                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Flour dust, a creaking wheel, friendly                                                                           | Work at the mill, the stray in the epilogue                                                                               | M2, proposed |

Who is drawn in a place comes from the `cast` tag (Tags; Characters, "Where characters are drawn in
M1"). On `wood_path` the family is seen from behind when it walks to the lodge, and faces us, the
lodge at its back, when it plays outside and when it leaves.

A name drawn in a picture follows the Names table per language: `manor_gate.svg` reads Lark Hill,
`manor_gate.hu.svg` reads Pacsirtadomb (owner decision a, #65). Any other writing in a picture is
blank or illegible.

Story places with no `scene` value (mentioned, never shown): the railway halt (old John's and Miss
Agnes's words), the river where the pack lost interest (old John's words) and the town where Miss
Agnes lives and met Mira. If a later issue shows one of them, it gets a value then.

## Timeline and endings

| Phase              | When                        | Milestone      | Family state                                                                           | Manor state                                    |
| ------------------ | --------------------------- | -------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 0. The wood        | Early January, 2 to 4 days  | M1             | No past, bruised, scared and close. They learn the lodge, their skills and each other. | Not seen until the gate: a dark roof at dusk.  |
| 1. First night     | The evening after the lodge | M2 (starts M2) | Tired and awed. The first promise. The second dog chance next morning.                 | A ruin with one usable room (kitchen or hall). |
| 2. Settling in     | The first week              | M2 or later    | Routines. First trip to Millbrook, old John, the first facts from outside.             | Two repairs; `manor` 1 to 5.                   |
| 3. Midwinter feast | Late January                | Later          | A hope peak. The promise is tested. Gossip about Miss Agnes's notice.                  | The chimney; candles in the hall.              |
| 4. The long cold   | February                    | Later          | The hardest stretch: the storm, Dani's fever or a sniffle, who comes to help.          | Storm damage and the repair after it.          |
| 5. Thaw            | March                       | Later          | Miss Agnes arrives. The ending and the epilogue.                                       | As the winter left it; `manor` 1 to 9.         |

The midwinter feast is Millbrook's own winter feast, with candles and a small fir: a Christmas
feel, no religious content.

### Endings

Checked once, at the thaw (phase 5), in this order; the first match wins:

1. **Together**: `village` ≥ 7 and `manor` ≥ 3. Miss Agnes and Millbrook finish Lark Hill with the
   family, and she asks them to make it their home. Closing picture: the family on the front steps,
   Millbrook folk filling the courtyard, Miss Agnes among them.
2. **Home**: `manor` ≥ 6 and `hope` ≥ 3. Miss Agnes finds the house alive again and asks them to
   stay for good. Closing picture: the family at the open front door, smoke rising from the
   chimneys.
3. **Shelter**: `manor` 3 to 5, or `manor` ≥ 6 with `hope` ≤ 2 ("the house is ready before their
   hearts are"). They stay on as caretakers, with her blessing and much still to do. Closing
   picture: the family at the one bright window, ladders still against the wall.
4. **Moving on**: `manor` ≤ 2. Miss Agnes arrives while they are packing, gives Mira her letter in
   person and keeps the caretaker post open for when the house can be lived in. They leave by their
   own choice, knowing who they are now. It is never a punishment. Closing picture: the family on
   the road below the gate, looking back, Miss Agnes waving from it.

Starting values meet no ending, because endings are only checked at the thaw. Miss Agnes's line in
every ending where she welcomes them (Together, Home, Shelter): "I didn't want it back. I wanted it
lived in." / „Nem visszakapni akartam. Azt akartam, hogy éljen benne valaki.”

Each ending ends on one closing picture of the family, with Patch if `dog` = "ours".

### Which variable drives which visual

- `manor` drives the size and warmth of the costume accents and the colour of the restored rooms,
  in bands 0 to 2 / 3 to 5 / 6 to 10 (owner Q18 b), during the winter and in the closing picture,
  within the ceiling the character look sets (see below).
- `hope` drives the world light and the small swappable details of each place (#75), in bands
  0 to 2 (bleak and uneasy; no details; outside cold, foggy and washed-out; inside, in `cabin` and
  `cabin_loft`, the same room as steady with less light, no fog and no change of colour) / 3 to 5
  (steady: less bleak, still cold; the steady details) / 6 to 10 (bright, the friendliest the winter
  gets: a pale sun or a patch of pale blue at most, no hard shadows, never saturated; all details).
  Low is never pitch night, inside or outside: after Stay the family reaches the lodge at midday in
  the low band. A detail never lights, opens or adds anything the text calls dark, unlit or absent.
  The bands are the code constant `HOPE_BANDS` of #76 (docs/glossary.md, "Band"). The light answers
  a choice from the first line of its step, so it can lift at the cart before the roof is found
  (Explore) and step down before the thin supper is told; accepted (BA decisions on #76).
- `warmth` + `hope` + `trust` picks the character look of Mira, Lili and Dani: gaunt at 7 or less,
  worn at 8 to 13, mended at 14 or more (the code constant `LOOK_THRESHOLDS` and the function
  `characterLook` of #74). The world light follows `hope`; the character looks follow `warmth` +
  `hope` + `trust`. The game reads the three through src/story/runner.ts when ink reaches the line
  that sets the picture: a line with a `cast` tag (#103). The figures keep that look until the next
  `cast` or `scene` tag: never live while a line is shown or a round runs, never on a figure that
  stays in the same pose and place, and a change that only adds or removes Patch keeps the family's
  look (#104). A minigame round reads nothing itself: Mira has the held cast look in it, the look
  the family has in the cabin when the round starts (#21). A round result therefore shows with the
  next new pose or place, never as a sudden change on the same figures. An easy retry or a resume
  keeps the same look, and so does a reload: the save keeps the name of the look, not a new reading
  (#108). The intro stills (#66) read nothing and are always worn. Ink does not store the look, and
  no line, choice, tag, sound or cue names it. No look draws hunger: gaunt is more tired, paler and
  colder, mended is rested with a little more colour; no look has a thinner face or body (only
  gaunt's clothes hang a little looser). Old John, Patch and Miss Agnes have no character looks. The
  thresholds are set for M1; #82 retunes them for M2.
- The look and the light are read at different moments and are independent: the look carries the
  body (everything the stay has done so far), the light the mood of this step (`hope` after the
  step, #76). In the Phase 0 story pictures a mended family can stand in the bleak light and a gaunt
  one in the steady light (see Reachability); this is accepted (BA decision on #103, which extends
  the #74 decision for M2, confirmed by the owner on 2026-12-11). In M1 the scores at a round start
  never set the two against each other (Reachability), and the fire round shows no world light and
  no time of day.
- The character look and `manor` compose: the look sets the ceiling of Mira's scarf tone (the full
  brick-red #D62828 in mended only, the muted #B3504D in worn and gaunt; owner Q4 b); `manor` sets
  the size of every costume accent and warms it within that ceiling (owner Q18 b). In M1 `manor` is
  0, so only the look counts. The M2 art issue that draws the `manor` accent bands fixes the
  in-between tones and shows them to the owner.
- The last scene of a milestone never reads `hope` for a sadder line and ends on a hopeful action
  in every band; a bleak picture at a milestone end is answered by the text, never by a "you
  failed" signal.
- So the closing picture takes its costumes from `manor` and the character look, and its light from
  `hope`. The game reads both through src/story/runner.ts. Showing this is a proposal for the art
  and scene-display issues, not a promise.

### Epilogue lines

After the ending scene, one line per variable band, in every ending:

| Variable          | Band                        | Line (content)                                                                                                                                                                                                                                                                                                                             |
| ----------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `memory`          | 0 to 1 / 2 to 3 / 4 to 5    | See Memory.                                                                                                                                                                                                                                                                                                                                |
| `warmth`          | 0 to 2 / 3 to 5 / 6 to 10   | February in one room round the stove, then the first sunny day outside / the windows open for the first time in March / in March they forget to light the stove, and nobody notices.                                                                                                                                                       |
| `food`            | 0 to 2 / 3 to 10            | The first spring meal is nettle soup with Millbrook's bread / the saved seed potatoes are planted in the garden (taken along in Moving on).                                                                                                                                                                                                |
| `trust`           | 0 to 3 / 4 to 6 / 7 to 10   | Lili shows Mira the notebook of worries, and they talk / Lili asks a hundred questions about the garden / Lili and Mira plan the spring together, as equals.                                                                                                                                                                               |
| `village`         | 0 to 2 / 3 to 6 / 7 to 10   | Their own small thaw supper / neighbours come up with seedlings / Millbrook comes to the thaw feast.                                                                                                                                                                                                                                       |
| `promised_home`   | true / false                | True: "You kept your word, Mama." (Together, Home), "Not finished. Still ours." (Shelter); in Moving on Mira tells the truth about the promise: at `trust` ≥ 5 Lili says "Home is us.", below 5 a quiet talk and a new promise they can keep. False: Miss Agnes hears that Mira never claimed the house, and that honesty wins her warmth. |
| `burned`          | books / furniture / nothing | Miss Agnes notices the gap on the shelf: "Grandfather's sermons. Nobody ever read them, dear." / she notices the missing chairs, gently / she finds every room as it was, only cleaner.                                                                                                                                                    |
| `dog`             | ours / none                 | Patch at the table and in the picture / a stray at the mill wags at them.                                                                                                                                                                                                                                                                  |
| `carter_forgiven` | true / false                | Old John drives them to the spring market / he tips his hat to them from across the square.                                                                                                                                                                                                                                                |

Every ending also has Miss Agnes's lodge line: "So you found the old lodge. I spent my summers there
as a girl." / „Szóval megtalálták a régi vadászlakot. Lánykoromban ott töltöttem a nyarakat.” The
closing thought of the game, in every ending: "We don't remember who we were. We know who we are."
/ „Nem emlékszünk, kik voltunk. De tudjuk, kik vagyunk.”

## Memory

Owner FN1 b: the old life never fully comes back. Fragments return over the winter, and facts come
from outside.

- **What stays:** each of them knows their own name and the other two, and that they belong
  together. Skills stay: Mira's hands know farm work, tools and animals; Lili can read, write and
  reckon; Dani knows songs he cannot place.
- **What is lost:** everything before the crash: where they came from, where they were going, why,
  and who they were to anyone else.
- **What they re-learn (facts from outside):** the luggage tag ("Lark Hill"), the lodge map and
  guest book (where the big house is, and that someone once loved the lodge; neither names anyone,
  see "The lodge" under Miss Agnes, old John and the lodge), old John (where he picked them up and
  where they asked to go), Millbrook's gossip about Miss Agnes's notice, and at the thaw Miss Agnes
  herself (who hired Mira, and that they came by train).
- **Fragments (from inside):** Dani's half-song and smells; Lili's school (first in the loft, where
  she reads joined-up writing as easily as print and knows somebody taught her); Mira's farm and a
  red cow, which slip out in a bedtime story.
- **Sources of `memory`** (each counts once, maximum 5): the trunk (the cart night or the walk back,
  never both), the loft and its guest book, the books bedtime (phase 1, only if `burned` = "books"),
  old John (always, phase 2), the feast story told from memory, the children's gift "the song", and
  the fever tea (phase 4, only at fever with `village` < 3).
- **The best epilogue needs no hardship:** the trunk, the loft, old John, the feast story from
  memory and the song make 5 on a warm path that keeps the books and has no fever. Its price is
  ordinary trade-offs (cabin slots, and `hope` given up in the feast story and the gift). The books
  bedtime and the fever tea are alternative routes, not the only ones.

What `memory` sets in the epilogue (it never changes which ending they get, only what they know in
it):

- **0 to 1:** they know only what Miss Agnes tells them: who hired Mira, and that they came by
  train. (At the thaw `memory` is never below 1, because old John always gives +1.)
- **2 to 3:** their own fragments also line up with those facts: Dani's half-song is a lullaby from
  the town they came from, and Lili remembers her school.
- **4 to 5:** Mira also knows where she comes from: the farm and the red cow from the bedtime story
  were her childhood home, a place she can now name.

Questions that stay open for later chapters (never answered in this winter): the name of the town
they came from and who they knew there, why Mira took a caretaker post far from it, and whether
Mira's childhood farm still stands. No question about a father is raised (see Miss Agnes, old John
and the lodge: the father).

## Story variables

Every number is changed through one ink function that clamps it to the row's range (the developer
fixes the final form, for example `change(ref var, amount)` built on MIN and MAX). A value pushed
past its range stops at the bound; the line the story would show is still shown, and no number is
ever shown to the player. Ink never reads the game mode (`game_mode` is a game setting stored with
the save, not an ink variable). Once-only beats (forage, the loft, `cabin_cold`) use ink visit
counts, not variables.

| Variable          | Type and range                          | Start                         | Meaning                                                                     | Written by                                                                                                                                                                                                                                                                                                                                                                 | Read by                                                                                                                                                                                                                                                                                                                       |
| ----------------- | --------------------------------------- | ----------------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `warmth`          | int, 0 to 10                            | 3                             | How warm the family and their room are                                      | P0-1 stay -1; cabin fire and patch bands; cabin nights -1 while the stove is unlit (`mg_fire` "") and -1 while the hole in the wall is open (`mg_patch` ""); `cabin_cold` +1 (once); phase 1 kitchen +1, books or furniture +1, kindling +1, fire band; phase 2 first repair +1, roof of the base room +1; phase 4 Lili's fire band, storm -1, old John's firewood +2      | Cabin night lines (≤ 2 / 3 to 5 / ≥ 6), `cabin_cold` (0), phase 1 morning (≤ 3 / 4 to 5 / ≥ 6), phase 4 opening (≤ 3: fever, else a sniffle), epilogue, the character look (with the other two)                                                                                                                               |
| `food`            | int, 0 to 10                            | 1                             | Food in store                                                               | P0-1 stay +2, trunk walk +2, forage +2; each cabin meal -1; adopting Patch -1 (either chance); phase 1 proper supper -1; phase 2 Millbrook trip +2, bone into the soup +1, root cellar +2, henhouse +1; phase 3 feast with Millbrook -1; phase 4 the family eats first +1; "make it right" a) -1                                                                           | Food cost rule (at 0 a cost becomes `hope` -1, the thin barley), phase 1 breakfast (≥ 1), epilogue (≤ 2 / ≥ 3)                                                                                                                                                                                                                |
| `hope`            | int, 0 to 10                            | 2                             | Morale; belief that a new life can be built                                 | P0-1 stay -1, explore +2; refusing Patch -1 (either chance); poor and good bands +1; rest and play +2; food cost at 0 -1; phase 1 promise +2, hall +1, fire band, proper supper +1, bedtime book +1; phase 2 snow fort +1, sorting the library +1; phase 3 promise beat ±1, family feast +1, book story +1, the song +1, lanterns +2; phase 4 help +1, Patch by the bed +1 | Children's evening lines (≤ 2: quiet, with comfort in the same scene; ≥ 3: chatty), light of every scene and of the closing picture (0 to 2 / 3 to 5 / 6 to 10), endings (Home ≥ 3, Shelter at `manor` ≥ 6 with ≤ 2), the character look (with the other two)                                                                 |
| `trust`           | int, 0 to 10                            | 5                             | How much the children rely on Mira's word, now that she doesn't know either | P0-1 explore +1; fair cabin bands +1; the loft +1; phase 1 "It isn't ours" +2, morning tea after a fair fire +1; phase 2 keep a distance from old John +1; phase 3 promise beat (+1, or +1 and -2 by choice)                                                                                                                                                               | Phase 1 morning (≥ 7: Lili asks "Are we staying?"), phase 2 Lili's errand (≥ 6), Moving-on promise line (≥ 5), epilogue (0 to 3 / 4 to 6 / 7 to 10), the character look (with the other two)                                                                                                                                  |
| `village`         | int, 0 to 10                            | 0                             | Standing with Millbrook (written from phase 2)                              | Phase 2 Millbrook trip +1, Lili's errand +1, forgive old John +1, work at the mill +2; phase 3 invite Millbrook to the feast +2; phase 4 help Millbrook after the storm +2                                                                                                                                                                                                 | Phase 4 help at the fever (≥ 3), Together ending (≥ 7), epilogue (0 to 2 / 3 to 6 / 7 to 10)                                                                                                                                                                                                                                  |
| `manor`           | int, 0 to 10                            | 0                             | How much of Lark Hill is repaired (written from phase 2)                    | Phase 2 first repair +1 / +2 / +3 by band, roof of the base room +2, henhouse +1; phase 3 chimney +1 / +2 / +3 by band; phase 4 storm -2 (-1 with a well Patch), the roof +2 or Millbrook's help +1                                                                                                                                                                        | Phase 3 promise beat (≤ 3 / ≥ 4), endings, costume accents and restored rooms (0 to 2 / 3 to 5 / 6 to 10)                                                                                                                                                                                                                     |
| `memory`          | int, 0 to 5                             | 0                             | Recovered fragments and facts of the past                                   | The trunk +1, the loft +1, phase 1 books bedtime +1, phase 2 old John +1, phase 3 feast story from memory +1, the song +1, phase 4 fever tea +1                                                                                                                                                                                                                            | Epilogue (≤ 1 / 2 to 3 / ≥ 4)                                                                                                                                                                                                                                                                                                 |
| `camp`            | string: "", "cart", "wood"              | ""                            | The first decision of the game                                              | P0-1                                                                                                                                                                                                                                                                                                                                                                       | Day 1 slot count (2 or 1), arrival line at the lodge (midday or dusk)                                                                                                                                                                                                                                                         |
| `trunk`           | bool                                    | false                         | The family has the cart's trunk (blankets, food, the luggage tag)           | P0-1 stay, trunk walk                                                                                                                                                                                                                                                                                                                                                      | Slot menu (the trunk walk is offered while false), patch input (cloth on both paths: the tarp, or the old sack over boughs and moss), gate line (the tag matches the name on the gate)                                                                                                                                        |
| `cabin_days`      | int, 0 to 4                             | 0                             | Nights spent at the lodge                                                   | Each cabin night +1                                                                                                                                                                                                                                                                                                                                                        | Leave choice (offered at 2 and 3, departure after 4), gate line (2 / 3 / 4), kindling at the first manor fire (2 / 3 / 4)                                                                                                                                                                                                     |
| `dog`             | string: "none", "ours"                  | "none"                        | Patch's place in the family                                                 | First dog chance (lodge, first evening), second dog chance (courtyard, first morning at Lark Hill)                                                                                                                                                                                                                                                                         | Every dog scene; the second chance (offered only at "none"); the gate lines over `manor_gate`; every `dog_care` writer and reader; epilogue and closing picture                                                                                                                                                               |
| `dog_care`        | int, 0 to 10                            | 0 (set to 4 or 3 at adoption) | How safe and well Patch is (only while `dog` = "ours")                      | Adoption (4 at the lodge, 3 in the courtyard); rest and play +1; phase 1 proper supper +1; phase 2 Dani's dog bed +1, bone into the soup -1 or bone for Patch +2; phase 3 feast with Millbrook -1; phase 4 Lili keeps house +1, the family eats first -2 or share the last sack +1; "make it right" +3 or +2                                                               | Phase 2 root cellar (≥ 7), phase 4 Patch by the bed (≥ 5), storm bark (≥ 7), thin and quiet scene with "make it right" (≤ 2, phases 2 to 4), flavour lines (3 to 6)                                                                                                                                                           |
| `promised_home`   | bool                                    | false                         | Mira promised that Lark Hill will be home                                   | Phase 1 choice 1 a                                                                                                                                                                                                                                                                                                                                                         | Phase 3 promise beat, epilogue (and Moving-on promise line)                                                                                                                                                                                                                                                                   |
| `night_room`      | string: "", "kitchen", "hall"           | ""                            | The first base room                                                         | Phase 1 choice 2                                                                                                                                                                                                                                                                                                                                                           | Phase 1 fire input, morning background, phase 2 first repair target (hall: the roof hole; kitchen: the window), phase 4 sickbed room                                                                                                                                                                                          |
| `burned`          | string: "nothing", "books", "furniture" | "nothing"                     | What became fuel on the first manor night                                   | Phase 1 choice 3                                                                                                                                                                                                                                                                                                                                                           | Phase 1 fire input ("nothing": damp branches, the hardest start), bedtime (books: a story from memory), phase 3 feast story (the book option only if not "books"), epilogue                                                                                                                                                   |
| `carter_forgiven` | bool                                    | false                         | Mira forgave old John                                                       | Phase 2 old John choice a                                                                                                                                                                                                                                                                                                                                                  | Phase 4 old John's firewood (`warmth` +2), epilogue                                                                                                                                                                                                                                                                           |
| `mg_fire`         | string: "", "poor", "fair", "good"      | ""                            | Band of the last fire minigame ("" = not played at the lodge yet)           | The game, after `# minigame: fire` (lodge, first manor night, phase 4 as Lili)                                                                                                                                                                                                                                                                                             | The beat right after each fire, cabin slot menu (offered while ""), cabin nights (`warmth` -1 while ""), the cabin picture (the stove), phase 1 morning tea ("fair": `trust` +1). It holds the last fire anywhere: a later phase that shows the `cabin` again must not take the stove from it unchecked                       |
| `mg_patch`        | string: "", "poor", "fair", "good"      | ""                            | Band of the last patch minigame ("" = not played at the lodge yet)          | The game, after `# minigame: patch` (lodge hole in the wall, phase 2 first repair, phase 3 chimney)                                                                                                                                                                                                                                                                        | The beat right after each patch, cabin slot menu (offered while ""), cabin nights (`warmth` -1 while ""); the cabin picture (the patch detail groups, shown by #89) while the lodge is shown, phase 0 only; a later scene at the lodge would need its own input, because the phase 2 and phase 3 patches overwrite `mg_patch` |

### Clamp, floor and food cost rules

- **Clamp:** see above. `memory` stops at 5, every other number at 0 and 10.
- **Floors never end the story.** There is no game over. At a floor the story continues,
  differently:
  - `warmth` 0: the first time a cabin night ends at 0, stitch `cabin_cold` runs (see Phase 0).
    Later nights at 0 are one heap under every coat, with one short line and no number change.
    Morning always comes.
  - `food` 0: the food cost rule below; nobody goes without.
  - `hope` 0 to 2: the children are quiet and miss small things; Mira answers with a near goal, and
    comfort follows in the same scene. Low `hope` never makes the family leave.
  - `trust` low: Lili keeps her worries in her notebook; the epilogue gives them the talk.
  - `village` low: the family manages alone, in different scenes, with no penalty text.
  - `manor` low: living in one room is a normal winter state; only the thaw value counts, and Moving
    on is the family's own decision.
  - `dog_care` ≤ 2: Patch is thin and quiet, shown gently, and Mira always notices and gets the
    "make it right" choice in the same scene.
- **Food cost rule:** every food cost works the same way. If `food` is 0, the cost becomes `hope` -1
  instead (the thin barley from the lodge's old stores, or the last of the flour at Lark Hill), and
  nobody goes without. This applies to cabin meals, adopting Patch, the phase 1 supper, the feast
  and "make it right" a).

## Reachability

The values below come from a full model of the outline: a script that plays every path (every
choice and every band) with clamping, using the writers in this file. It was re-run for this file
with the rule that the Stay branch's first evening includes at least one of fire or patch, and with
the second dog chance on the first morning at Lark Hill. That gives about 6.1 million distinct
states at the thaw. The script and its output are in the pull request description of #11. Every
story issue that changes a writer re-runs it and updates this table in the same pull request.

| Variable                       | Gate (end of M1) | End of phase 2 | Thaw (ending check) |
| ------------------------------ | ---------------- | -------------- | ------------------- |
| `warmth`                       | 0 to 7           | 1 to 10        | 0 to 10             |
| `food`                         | 0 to 3           | 2 to 7         | 1 to 8              |
| `hope`                         | 0 to 8           | 0 to 10        | 1 to 10             |
| `trust`                        | 5 to 9           | 5 to 10        | 3 to 10             |
| `village`                      | 0 (not written)  | 1 to 5         | 1 to 9              |
| `manor`                        | 0 (not written)  | 1 to 5         | 1 to 9              |
| `memory`                       | 0 to 2           | 1 to 4         | 1 to 5              |
| `dog_care` (if `dog` = "ours") | 4 to 7           | 3 to 10        | 3 to 10             |

Every read threshold is reached both ways (true and false):

- Cabin nights: `warmth` ≤ 2 / 3 to 5 / ≥ 6, the barley meal (`food` 0). At the gate: `cabin_days`
  2, 3 and 4, `trunk` and `dog`.
- Phase 1 morning: `warmth` ≤ 3 / 4 to 5 / ≥ 6, `trust` ≥ 7, `food` ≥ 1.
- Phase 2: `trust` ≥ 6 (Lili's errand); root cellar `dog_care` ≥ 7 (for example: adopted at the
  lodge 4, one rest and play 5, the phase 1 supper 6, the bone for Patch 8). A Patch adopted in the
  courtyard reaches at most 6 by the root cellar, so the root cellar is a lodge Patch's find; the
  storm bark is reachable for both.
- `dog_care` ≤ 2 ("make it right"): reached in phases 2, 3 and 4 (the bone into the soup, the feast
  with guests, the last sack).
- Phase 3 promise beat: `manor` ≤ 3 and ≥ 4.
- Phase 4: fever (`warmth` ≤ 3 at the opening; the range there is 1 to 10), `village` ≥ 3,
  `dog_care` ≥ 5 (Patch by the bed), `dog_care` ≥ 7 (the storm bark), `carter_forgiven`.
- Epilogue: `memory` ≤ 1 / 2 to 3 / ≥ 4, `hope` 0 to 2 / 3 to 5 / ≥ 6, `trust` 0 to 3 / 4 to 6 / ≥ 7
  (and the Moving-on promise line ≥ 5 / < 5), `food` ≤ 2 / ≥ 3, `warmth` and `village` in all three
  bands.

- Character look (#74): the score `warmth` + `hope` + `trust` at a minigame round start. These
  numbers are scores at that moment, not the look on show: a round shows the held cast look, read at
  the last `cast` line that set it (Which variable drives which visual). `npm run check:story` plays
  every path of the real ink (EN and HU) and prints the reach of the scores; its guard (#74 AC 19)
  fails if the first round leaves 8 to 13 or if the round starts no longer reach 7 or less and 14 or
  more. Result on 2026-12-07:
  - First lodge round (fire or patch): 8 to 13 on every path (Stay 8 to 10, Explore 13), always a
    worn score, so neither P0-1 branch looks wrong the first time a round draws Mira.
  - Second lodge round: 7 to 15 (Stay 7 to 14, Explore 11 to 15), scores from gaunt to mended. All
    three looks are reached in M1. At the gate the score is 8 to 19 (no round; the gate picture
    shows the look, see below, and the M2 first manor fire shows the look held then).
  - Shares of paths by score (8,184 complete paths, every choice and band once; not of players):
    gaunt on 72 of 5,844 Stay paths (about 1 in 80) and on no Explore path; mended on 36 of 5,844
    Stay paths and 576 of 2,340 Explore paths (about 1 in 4). Gaunt has one route: Stay, the first
    round poor, forage, "We need it ourselves tonight" at the first dog chance, then the other round
    on day 2 (1 + 1 + 5 = 7). A player who plays only one minigame in M1 has a worn score at its
    start.
  - Look on show in the rounds (#21, played over the same 8,184 paths, EN and HU, on 2026-12-31): in
    today's ink the held cast look is the look the score would give at every round start, so the
    first round shows worn and the second one gaunt, worn or mended in the shares above. Only when
    both rounds are played on the first day (Stay, 828 paths) does the score move after the look was
    read, from 8 to 9 to 12, which is still worn. The guard checks only the scores: a change to the
    ink, a band value or a `cast` tag can part the look on show from the score, so play it again
    then.
  - Picture and text (review 11): no round starts mended with `hope` ≤ 2 or gaunt with `hope` ≥ 3 (0
    of 8,184 paths), so by the scores a mended Mira never meets the bleak band at a round start in
    M1, and a gaunt one never the steady band. A mended round start can be followed by the quiet
    children's line that evening (44 Explore paths: start 4 + 3 + 7, fair band, the thin barley
    takes `hope` from 3 to 2); that is accepted and carried by "Supper is thin barley from the
    lodge's old stores. It fills them, just." and the quiet line's comfort. A gaunt start is never
    followed by the chatty line. In M2 a mended family in bleak light becomes possible and is
    accepted (the look carries the body, the light the mood); #82 reports how often from the guard
    output.
- Character look in the scene pictures (#103), played over all 8,184 paths with the `cast` tags, the
  look read at the tagged line: from the cart to the first view of the cabin worn only; the slots
  and coming home worn or mended; the loft, the slide and the first morning also gaunt (204 Stay
  paths, no Explore path, all on day 2 of the one gaunt route); supper and the nights worn or mended
  (the huddle is never gaunt); the goodbye and the gate worn on 3,970 paths and mended on 4,214.
  Against the world light (`HOPE_BANDS`, read once per step, #76): mended under the bleak light on
  726 paths (supper, the mornings, the forage, the loft, the goodbye and the gate most often), gaunt
  under the steady light on 84 (rest and play on day 2 after a gaunt first morning: the game's
  `hope` +2 lifts the light for the whole step). Accepted (Which variable drives which visual). No
  text, counter, sound or prompt names the look, and the lines that name a past choice or a cost are
  never shown with a gaunt figure (D24).

Endings: all four are reached. As a share of distinct thaw states (not of players): Together 24 %,
Home 28 %, Shelter 33 %, Moving on 15 %. Shelter with `manor` ≥ 6 and `hope` ≤ 2 is also reached.

- Together (`village` ≥ 7): the first trip 1, Lili's errand 1, forgiving old John 1, work at the
  mill 2 and inviting Millbrook to the feast 2 make 7 by the end of phase 3; helping Millbrook after
  the storm adds 2 more (9 at most).
- Home (`manor` ≥ 6): with fair repair bands and the house first, 2 + roof 2 + chimney 2 - storm 2 +
  roof 2 = 6. With good bands it is 8, or 9 when a well Patch barks before the storm.
- The minigame bands alone never cause Moving on: with every repair band poor but the house chosen
  first, `manor` ends at 3 or 4 (Shelter). Moving on needs at least one choice that puts the village
  or the henhouse before the house.

Phase 0 balance (P0-1): 22 % of the Stay end states and 26 % of the Explore end states at the gate
are not beaten on every count (`warmth`, `food`, `hope`, `trust`, `memory`) by any end state of the
other choice, so neither choice dominates.

## Phase 0 outline (M1)

From the crash to the Lark Hill gate. Length: 2 to 4 days at the lodge. Start values: `warmth` 3,
`food` 1, `hope` 2, `trust` 5, `memory` 0. Before the story, the start screen offers the game mode
(a UI element, not a story choice), so P0-1 is the first choice.

### 0. Intro (`wood_road`)

`# cutscene: intro_crash`, then the five story lines (see Intro storyboard). The text is the same
with or without the pictures. Picture 5 stays into the cart scene below.

### 1. The cart, late afternoon (`cart_camp`): choice P0-1

Mira wakes by the tipped cart. Lili. Dani. She knows their names, and nothing else. The carter is
gone, and so is the horse. Writes `camp`. Intro picture 5 (Mira lying in the snow, Lili and Dani
kneeling beside her) stays over `cart_camp` for the cart lines and the open choice, and leaves when
P0-1 is answered (see Intro storyboard). Only when it is gone does the standing family fade in, so
Mira is never there twice; a reload on the open choice brings back picture 5, a later one the
family (#108). On Stay the luggage tag line shows Lili at the trunk (`lili_tag`), the lantern story
and the night show the family in the huddle, and the morning walk shows them from behind; on Explore
the trio stands by the cart until the footpath.

- a) **Stay.** EN: "We stay with the cart. Someone will come." / HU: „A szekérnél maradunk. Valaki
  majd jön.” A shelter under the cart with the tarp, a lantern and a story. They search the trunk:
  `trunk` = true, `food` +2, `memory` +1 (a luggage tag reads "Lark Hill", a name they don't
  understand). Nobody comes back. A cold night: `warmth` -1, `hope` -1. A distant howl, fading away.
  In the morning they follow a footpath and reach the lodge at midday, with **2 slots** on day 1.
- b) **Explore.** EN: "We find a roof before dark." / HU: „Sötétedés előtt fedelet keresünk.” Mira
  lets Lili lead, and Lili spots the carved lark over a door first: `trust` +1. A roof before dark:
  `hope` +2. The trunk stays at the cart. They arrive at dusk, with **1 slot** that must be fire or
  patch.
- Read later by: the day 1 slots, the trunk walk, the patch input, the gate line (the tag), the
  epilogue (`memory`). Neither branch is wrong: staying buys supplies and the clue, exploring buys
  spirits and Lili's trust.

### 2. The lodge (`wood_path`, then `cabin`)

The carved lark over the door. Inside: dust, a cold stove, a hole in the wall, a woodbox and a bench
chest. Grey light seeps through the hole in the wall and cold air pours in with it, and the cabin
picture draws the same hole in its base. After the patch the picture shows the patch by `mg_patch`:
good a neat board frame with one straight diagonal brace, fair four crooked boards over a belly (the
hole covered, no gap, no drip), poor torn, folded cloth with one drip (Gerald) and grey light still
showing through a gap at one side; with no patch the hole stays as it is. Dani: "The lodge has a
second window!" An old estate map on the wall shows the lodge, the valley path and a manor two hours
away. Mira: "My hands remember what I don't."

### 3. The slot menu and the tutorial (`cabin`)

The tutorial is the lodge from arrival to the first leave choice. It explains choices and
consequences by story, in plain words, with no long rules text. Cost hints appear only here, as
UI strings at four spots that ink marks with `# tutorial: <id>`. The hints are promised and ship
with #17 as a card over the story that the player closes with one tap on "Got it" / „Értem”. The
texts are t() keys (`tutorial.hint.<id>`), not story text. The card covers the line under it, so
each text names its own subject: `band_result` reads "How well a task goes shapes what comes
next." / „Hogy egy feladat mennyire sikerül, az alakítja a folytatást.” (only the stove and patch
tasks give a band):

| Id            | Where                    | EN                                                                                                                                     | HU                                                                                                                                               |
| ------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `slot_costs`  | The first slot menu      | A day has time for only a few things. Each night is colder while the stove or the hole in the wall still waits.                        | Egy napba csak kevés dolog fér bele. Amíg a kályhára vagy a lyukas falra nem kerül sor, minden éjszaka hidegebb.                                 |
| `band_result` | After the first minigame | How well a task goes shapes what comes next. A poor result is a different story, never a dead end.                                     | Hogy egy feladat mennyire sikerül, az alakítja a folytatást. A gyengébb eredmény sem zsákutca, csak másfelé viszi a történetet.                  |
| `night_cost`  | The first cabin night    | Every evening costs a meal; with none left, supper is thin and spirits sink. A cold stove or an unpatched wall makes the night colder. | Minden este elfogy egy adag étel; ha nincs több, sovány a vacsora, és lohad a kedv. Hideg kályhával vagy foltozatlan fallal hidegebb az éjszaka. |
| `leave_cost`  | The first leave choice   | One more day gives time for one more thing. It costs a meal, like every evening, and leaves less kindling to take along.               | Még egy nap még egy dologra ad időt. Ez is egy adag ételbe kerül, mint minden este, és kevesebb gyújtós marad az útra.                           |

**No cost hint appears in any later phase.** After the tutorial there is no cost hint, no cost note
in choice text and no number preview anywhere. Choice text, in the tutorial too, names only what
Mira does. Consequences are shown after the fact, in story lines.

Slots: arriving at dusk (Explore), Mira must pick fire or patch. Arriving at midday (Stay), she has
2 slots and at least one of them must be fire or patch; the other is free, so she can do both or
leave one undone (owner Q12). Each later day has 1 slot. The menu (EN / HU):

| Option                                                        | Played as         | Minigame or result                                                                                                                        | Repeat                         |
| ------------------------------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| Light the stove / A kályha begyújtása                         | Mira              | `# minigame: fire` (dry wood from the woodbox: an easy start)                                                                             | Once                           |
| Patch the hole in the wall / A fal befoltozása                | Mira              | `# minigame: patch` (hammer and nails on both paths; the tarp if `trunk`, otherwise an old sack nailed over pine boughs and moss: harder) | Once                           |
| Walk back to the cart / Séta vissza a szekérhez               | All three, by day | `trunk` = true, `food` +2, `memory` +1                                                                                                    | Once, only if `trunk` is false |
| Forage in the wood / Gyűjtögetés az erdőben (`wood_clearing`) | Mira              | Rose hips and a squirrel's hazelnut store: `food` +2                                                                                      | Once                           |
| Explore the loft / A padlás felfedezése (`cabin_loft`)        | Lili              | The guest book, last entry in Miss Agnes's own hand: `memory` +1, `trust` +1                                                              | Once                           |
| Rest and play / Pihenés és játék                              | Dani              | `hope` +2, and `dog_care` +1 if Patch is theirs                                                                                           | Repeatable                     |

Tutorial tag lines in the ink (#13): `slot_costs` on the first menu prompt "Mira rolls up her
sleeves. Where to begin?" / „Mira feltűri az ingujját. Hol kezdje?” (later prompts: "Mira looks
around. What next?" / „Mira körülnéz. Mi legyen a következő?”); `band_result` on "Mira brushes off
her hands." / „Mira leporolja a kezét.”, right after the first band line; `night_cost` on the
night's opening line "Evening comes to the lodge." / „Beesteledik a vadászlakban.” Each sits at the
end of a plain text line outside any choice or conditional, once, in the same stitch in story/hu,
and never on a line with `# minigame:`.

### 4. The first evening: the first dog chance (`cabin`, at the woodshed door)

"A thin dog watches from under the woodshed. One eye sits in a dark patch." / „Egy sovány kutya
figyel a fáskamra alól. Az egyik szeme egy sötét foltban ül.” Dani: "Mama, can he have my crust?
He's looking at it." / „Anya, megkaphatja a kenyérhéjamat? Nagyon nézi.”

- a) "Let him have it." / „Hadd egye meg.” `food` -1 (food cost rule), `dog` = "ours",
  `dog_care` = 4. Mira: "Go on, then. Slowly, so he isn't scared." / „Jól van. Csak lassan, hogy meg
  ne ijedjen.” The dog takes the crust as politely as a gentleman. Dani: "He's got a patch, like a
  pirate. He's Patch!" / „Folt van a szemén, mint egy kalóznak. Ő lesz Foltos!”
- b) "We need it ourselves tonight." / „Ma este nekünk is kell.” `hope` -1, because Dani is sad.
  Mira: "Not tonight, love. Let's see what we find first." / „Ma este még nem, kicsim. Előbb nézzük
  meg, mit találunk.” Dani: "Bye, dog. Don't go far." / „Szia, kutya. Ne menj messzire.” The dog
  curls up under the woodshed, close enough to watch them. Lili: "He's guarding us. We've got a
  night watchman, and he's free." / „Vigyáz ránk. Lett egy éjjeliőrünk, ráadásul ingyen.” Dani
  giggles into his sleeve.
- Read later by: every dog scene, the gate lines over `manor_gate`, the second chance, the endings'
  closing picture.
  After Explore, adopting takes `food` from 1 to 0, so that night is barley; after Stay it goes from
  3 to 2.

### 5. Each cabin night (`cabin`)

- The lines in this section are night 1's; nights 2 to 4 vary the opening line, Mira's middle line
  in the quiet exchange and the chatty exchange by `cabin_days`, as the Ink knot map names.
- The evening meal costs `food` -1 (food cost rule). At 0: "Supper is thin barley from the lodge's
  old stores. It fills them, just." / „Vacsorára híg árpakása a vadászlak régi készletéből. Épp
  elég, hogy jóllakjanak.” No line names the jar on the shelf: the picture draws it closed at low
  hope and with the green sprig from `hope` 3 (#75, #76).
- Each task not done yet (`mg_fire` or `mg_patch` still "") costs `warmth` -1, with a line that
  names the thing, never the time:
  - Patch undone: "The hole in the wall whistles all night. They sleep in their coats." / „A fal
    lyukán egész éjjel fütyül a szél. Kabátban alszanak.”
  - Fire undone: "The stove stays cold. Three noses, one blanket." / „A kályha hideg marad. Három
    orr, egy takaró.”
  - A consequence line may name the trade, with no blame: Lili: "Rose hips for supper, and a hole in
    the wall for a view." / Mira: "We chose the rose hips. Tonight we pay for them in socks." /
    Dani: "I'm wearing four!" / HU: Lili: „Csipkebogyó vacsorára, kilátásnak meg egy lyuk a falon.”
    / Mira: „A csipkebogyót választottuk. Ma éjjel zokniban fizetünk érte.” / Dani: „Rajtam négy
    van!”
- The night line reads `warmth`: ≤ 2 "They sleep in one heap under every coat." / „Egy kupacban
  alszanak, minden kabát alatt.”; 3 to 5 "The lodge creaks in the frost. Nobody's toes are warm,
  but nobody complains." / „A vadászlak recseg a fagyban. Senkinek sem meleg a lábujja, de senki sem
  panaszkodik.” (no stove in this line, so it also fits a night with the fire undone); ≥ 6
  "Dani kicks off his blanket in his sleep. The lodge is warm." / „Dani álmában lerúgja a takarót.
  Meleg van a vadászlakban.”
- **Stitch `cabin_cold` (the "find warmth" scene).** The first time a cabin night ends at `warmth`
  0, Lili finds two old feather quilts in the bench chest, and all of them sleep in one heap (Patch
  on their feet, if he is theirs): `warmth` +1. Once only (ink visit count). Lili: "Mama! Someone
  hid the good quilts!" / Dani: "We're a sandwich. I'm the filling!" / HU: Lili: „Anya! Valaki
  eldugta a jó dunyhákat!” / Dani: „Szendvics vagyunk. Én vagyok a töltelék!”
- A floor never blocks: morning always comes and the leave choice is offered as usual.
  `cabin_days` +1 each night.
- **Order of the night in the ink (#13).** The opening line (`night_cost` on the first night),
  the meal, the children's line by `hope`, the rose hips exchange (`night.rose_hips`, once, when
  forage was picked and the patch is undone), patch undone, fire undone, the dog line by `dog`, the
  night line by `warmth`, then `cabin_days` +1.
  - Children, `hope` ≤ 2 (quiet, with comfort in the same scene): "The children eat without a
    word." / Mira: "Tomorrow we make this place ours, one corner at a time." / "Lili leans on her
    shoulder. Dani holds on to her sleeve." / HU: „A gyerekek szó nélkül esznek.” / Mira: „Holnap
    belakjuk ezt a helyet, sarokról sarokra.” / „Lili a vállára hajtja a fejét. Dani a ruhaujjába
    kapaszkodik.” `hope` ≥ 3 (chatty): Dani: "Tomorrow I'm counting every spider in this house." /
    Lili: "Then you'll be up all week." / HU: Dani: „Holnap megszámolom az összes pókot a házban.” /
    Lili: „Akkor egész héten fent leszel.”
  - Dog: "ours": "Patch sleeps across the doorway, his nose on Dani's boot." / „Foltos keresztben
    alszik az ajtó előtt, orrát Dani csizmáján pihenteti.” "none": "Under the woodshed, the thin dog
    sighs in his sleep. Dani whispers goodnight to him." / „A fáskamra alatt nagyot sóhajt álmában a
    sovány kutya. Dani jó éjszakát suttog neki.”
- **End of part a (#13).** After the first night, `morning` shows one line and the story ends:
  "Morning comes softly to the lodge. Outside, the snow lies blue and still." / „Csendesen virrad a
  vadászlakban. Odakint kéken, mozdulatlanul fekszik a hó.” #34 replaces the END with the rest of
  the morning.

### 6. The leave choice (mornings after day 2 and day 3)

- a) "We go on to the manor on the map." / „Továbbmegyünk a térképen jelölt kúriához.”
- b) "One more day here." / „Még egy napot maradunk.” The extra day is an ordinary day: one more
  slot, then the night's usual costs (one more meal; `warmth` -1 while the stove is unlit and -1
  while the hole in the wall is open) and one step less kindling. There is no separate charge for
  choosing it. One more day is never strictly better than going on, and going on is never strictly
  better than staying.
- On the morning after day 4 they go: the woodbox is empty, and a lodge is no place for a whole
  winter. This is a reason in the story, not a timer.
- The kindling: what is left of the woodbox goes with them. After day 2: a full sack of dry
  kindling (the first manor fire gets `warmth` +1 and the easiest start). After day 3: a little
  kindling (an easier start only). After day 4: none. Phase 1 reads it ("There is no kindling left
  from the lodge. This fire starts the hard way." / „A vadászlakból nem maradt gyújtós. Ez a tűz
  nehezen gyullad be.”); #62 (M2) carries this rule, which the `leave_cost` hint promises.

### 7. The gate at dusk (`manor_gate`): last M1 beat

- `cabin_days`: 2 "Still tired, they climb the hill." / „Még fáradtan kapaszkodnak fel a dombra.”; 3
  "They climb the hill at a steady pace." / „Egyenletes léptekkel kapaszkodnak fel a dombra.”; 4
  "Rested, they almost race each other up the hill." / „Kipihenten szinte versenyt futnak fel a
  dombra.”
- The lodge map always matches the gate. If `trunk`: Lili holds up the luggage tag: "Lark Hill.
  Mama, we were coming here?" / Lili felmutatja a csomagcímkét: „Pacsirtadomb. Anya, mi ide
  tartottunk?”
- If `dog` = "ours": "Patch runs ahead and sits by the gate, as if he has always lived here." /
  „Foltos előreszalad, és leül a kapu mellé, mintha mindig is itt lakott volna.” If "none": "Behind
  them, two eyes shine in the bushes. One of them sits in a dark patch." / „Mögöttük két szem
  világít a bokrok közt. Az egyik egy sötét foltban ül.”
- Reaching the gate at `warmth` 0 is allowed; phase 1 reads it. End of M1.

### Choices in phase 0 and who reads them

| Choice                | Writes                                                                        | Read later by                                                                                      |
| --------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| P0-1 stay or explore  | `camp`, `trunk`, `food`, `memory`, `warmth`, `hope`, `trust`                  | Day 1 slots, slot menu, patch input, cabin nights, gate line, phase 1 morning, epilogue (`memory`) |
| Slot picks            | `mg_fire`, `mg_patch`, `trunk`, `food`, `memory`, `trust`, `hope`, `dog_care` | Cabin nights, gate, phase 1 morning, phase 2 root cellar (`dog_care`), epilogue (`memory`)         |
| First dog chance      | `dog`, `dog_care`, `food` or `hope`                                           | The gate lines over `manor_gate`, second chance (phase 1), every dog scene to the closing picture  |
| Leave or one more day | `cabin_days` (and the costs of the extra day)                                 | Gate line, kindling at the first manor fire (phase 1)                                              |

Choices whose state only a later phase reads: the leave choice (the kindling, phase 1), the loft and
the trunk (`memory`, epilogue), the first dog chance (phases 1 to 5).

## Minigame hooks

Two minigames exist in the outline. Each hook names its inputs, the three bands and a different
continuation per band. A poor band always continues the story. There is no skip and no dismiss
(owner, round 3): the player plays the round, and every round ends on its own with a band (a fixed
length or end condition, so no player is stuck in a round). The only state that is not a band is
"not chosen" (a cabin task left undone, `mg_fire` or `mg_patch` = ""), which is a slot choice, never
a skip. Timing numbers belong to the minigame issues.

**Result texts (both rounds, #21 and #165).** When a round ends, it shows one short text per band
(UI strings, `minigame.<id>.result.<band>`, EN and HU; ink never reads them). The text describes
only the thing on the screen, the fire or the patch. It names no person, no consequence and no
feeling, and it quotes no ink line. The ink line after "Continue" tells what the result means for
the family. The three texts of a round are clearly different, so a player who cannot see the picture
knows the result too.

### Fire (`# minigame: fire`)

- Inputs: the fuel and the start. Lodge: dry wood from the woodbox, an easy start. First manor
  night: `night_room` (kitchen: small stove, easier; hall: big draughty fireplace, harder), `burned`
  ("nothing": damp branches, the hardest start) and the kindling from `cabin_days`. Phase 4 (played
  as Lili): the woodshed store.
- The round (#21) is a close view of the open stove with Mira beside it. The player keeps the flame
  between two marks, and the wood catches in two steps; draughts from the door push the flame down
  and are shown before they hit. Only the lodge start is built: the round uses the look of Mira
  and no other input. It also receives `trunk`, as every round does, and ignores it. The numbers are
  in the issue and in src/minigames/fire/values.ts.
- Two ways to blow (owner decision of 2026-12-23), with no setting and no second button. The length
  of the first press chooses the way for the whole round, and a retry chooses again: held, Mira
  blows while the press is down and rests when it is released; short, one press starts and the next
  one stops. Both ways have the same flame and the same bands, and both work with touch, mouse and
  keyboard; a switch or a screen reader uses the short press. A puff from her mouth shows that she
  blows, two big drops at her head that she catches her breath: for a moment after every stop with
  short presses, or before the next start after quick short presses in the hold way.
- Who is in the round: only Mira, in every band. Lili, Dani and Patch are not drawn, because the
  lead-in names only Mira, and Lili's offer and her laugh come after the round, in the ink line.
  Mira is her existing drawing (D70), no new pose, in the held cast look. She is set low, her face
  at about the height of the stove door, and the lower edge of the picture cuts her off above the
  knees, so no standing legs contradict "Mira kneels by the cold stove." / „Mira letérdel a hideg
  kályha elé.” Nobody names her look. The phase 4 round, played as Lili, settles its own figure in
  its M2 issue.
- The round shows no hole in the wall, no patch and no time of day, because the fire can be lit
  before or after the patching, at midday, at dusk or in the morning.
- Result texts and end pictures of the round:
  - good: "The fire burns bright and merry." / „Vidáman lobog a tűz.” Flames fill the open door.
  - fair: "A small fire with a big appetite." / „Kicsi a tűz, de nagy az étvágya.” One small flame
    on a log.
  - poor: "More smoke than fire." / „Több a füst, mint a láng.” Embers, a cloud of smoke, three
    smudges of soot on Mira's face and a little smoke in her hair: comic, never distress.
- Lodge bands:
  - good: `warmth` +3, `hope` +1. "The stove catches at once and purrs like a small, happy bear." /
    „A kályha azonnal lángra kap, és úgy dorombol, mint egy kis, elégedett medve.”
  - fair: `warmth` +2, `trust` +1. "The fire holds, but only if someone feeds it." Lili: "I'll do
    it. You sit." / „A tűz kitart, de csak ha valaki eteti.” Lili: „Majd én. Te ülj le.”
  - poor: `warmth` +0, `hope` +1. "Smoke fills the room. Mira comes out with a sooty face, and Lili
    laughs until she hiccups." / „Füst tölti meg a szobát. Mira kormos arccal bukkan elő, Lili
    pedig addig nevet, amíg csuklani nem kezd.”
- The cabin picture after the lodge fire, from the first line of the band until the family leaves:
  good a big flame rising from inside the stove; fair one small flame; poor three dark red embers, a
  cloud of smoke puffs and soot around the door. For poor, the line tells the smoky minutes; the
  picture shows the stove afterwards, still smoking, and Mira's figure has a clean face.
- First manor night: good `warmth` +3, `hope` +1 (hot soup, a story by the flames); fair `warmth` +2
  (Mira stays up feeding it; next morning Lili makes the tea: `trust` +1, written once); poor
  `warmth` +0, `hope` +1 (lukewarm soup and bread, one heap of coats, Dani's cold feet get a name).
- Phase 4, played as Lili: good `warmth` +2, fair +1, poor +0, and `dog_care` +1 if Patch is theirs
  (she feeds him while she minds the stove).
- In total points poor (1) < fair (3) < good (4), so poor never beats fair. Poor gives a small
  comfort (`hope` +1), never a reward.

### Patch (`# minigame: patch`)

- Inputs: the target and the material. Lodge: the hole in the wall, with the cart tarp if `trunk`,
  otherwise an old sack nailed over a mat of pine boughs and moss (harder). Phase 2 first repair:
  the roof hole (`night_room` = "hall") or the window (`night_room` = "kitchen"). Phase 3: the
  chimney.
- The round (#165) is a close view of the hole with the material over it and six nail spots. The
  wind makes the material billow and fall flat again; the player strikes the lit nail while the
  material lies flat, and a strike while it billows bends the nail. The sack and the mat move as one
  piece, lower edge first, and lie flat for a shorter time, because the boughs under the cloth are
  springy. The issue covers only the lodge hole. The numbers are in the issue and in
  src/minigames/patch/values.ts.
- Who is in the round: only Mira, in every band, on the bench chest, on the room side of the wall.
  Lili, Dani and Patch are not drawn: Lili's help and Dani's Gerald come after the round, in the ink
  line. Mira is her existing drawing (D70), no new pose, in the held cast look, beside the view with
  her head at about the height of the hole. The lower edge cuts her off at about the hips, so her
  feet and the chest are not seen. The hammer is its own piece.
- The sack (owner decision of 2026-12-23): one large old sack, slit open, faded to the blue-grey of
  the tarp, with no print or letters. It lies over the mat from the start of the round, and the
  nails go through both. A seam and a few dark needles, twigs and wisps of pale moss at its edges
  tell it from the tarp; no fresh green. So the patch is cloth on both paths, and one cabin picture
  fits both. No line after the round names the material.
- The dark board strips are broken pieces of the old wall boards. They stand on the bench chest and
  lean against the wall from the start of the round, on both paths; only their upper ends are in
  view. In the end picture Mira has nailed them up. No line names them.
- The old sack stays on the wall. The sack of dry kindling after day 2 is another sack.
- Each playthrough names one hammer at most: the patch runs once, and the trunk contents line is not
  a full list.
- The round shows no stove, no warm light and no time of day, because the patch can come before or
  after the fire, at midday, at dusk or in the morning. Outside is plain grey daylight.
- Result texts and end pictures of the round, the same three builds as the cabin patch:
  - good: "The wind finds no way in." / „A szél nem talál rajta rést.” A neat frame with one
    straight diagonal brace.
  - fair: "The patch is up, with a little belly." / „Fent van a folt, csak egy kicsit pocakos.” Four
    crooked boards of different lengths over a belly; the hole is covered, no gap, no drip.
  - poor: "The patch hangs on in its own way." / „A folt a maga módján tartja magát.” Torn, folded
    cloth with a gap and one drip.
- Lodge bands:
  - good: `warmth` +2, `hope` +1. "The patch holds tight. Not a single snowflake gets in." / „A folt
    szorosan tart. Egyetlen hópehely sem jut be.”
  - fair: `warmth` +1, `trust` +1. "The patch sags a little. Mira and Lili hold it up together until
    it sets." / „A folt kicsit megereszkedik. Mira és Lili együtt tartják, amíg meg nem köt.” Mira
    on the bench chest holds the top of the patch; Lili stays on the floor and pushes the sag up
    with a long board, so no child climbs. The line tells the minutes until it has set; the picture
    shows the patch afterwards.
  - poor: `warmth` +0, `hope` +1. "The patch sags and drips. Dani names the drip Gerald." / „A folt
    megereszkedik és csöpög. Dani elnevezi a csöpögést Gézának.”
- Manor repairs: phase 2 first repair `manor` +1 / +2 / +3 for poor / fair / good, and `warmth` +1;
  phase 3 chimney `manor` +1 / +2 / +3. Each band has its own line (poor: it holds, crooked and
  proud; fair: it holds; good: it looks as if it was always there).

## Minigame and choice contract (story side)

- **Trigger point.** The `# minigame: <id>` tag is the last line of its beat. The one or two lead-in
  lines just before it read naturally when shown again (no "at last", "again" or "this time"). No
  variable is written between the tag and the band read; the band branch follows right after the
  tag.
- **Leaving during a minigame (AC 11a).** If the player force-closes the app or leaves the website
  during a minigame, the game continues at the trigger point when they come back: the story
  position just before the minigame starts, with the same inputs, and the round starts again.
  Nothing from the unfinished round is kept, and no penalty, message or guilt line follows. This is
  a restart, not a retry: in Normal the first completed round still counts as the one result.
  Once-only stitches (such as `cabin_cold`) count from the saved state, so a resume never plays them
  twice. No story line mentions leaving, resuming or retrying. The save checkpoint is a follow-up
  issue.
- **Which band is written.** The game writes the band of the round the player accepts, which is the
  last round played (in Normal, the only one). Nothing is written before the player accepts.
- **Ending a round.** After a band is shown, an Easy player picks "retry" or "continue"; a Normal
  player has "continue" only. "Continue" accepts the shown band and is not a skip, because the round
  was played to its end first; it is never offered before the round ends.
- **Settings during a round.** Opening settings does not pause-penalise, restart or change the
  running round; a mode change applies from the next minigame. If settings cannot be opened
  mid-round, the same rule holds.
- **Choices (AC 11b).** A story choice cannot be skipped, dismissed or auto-picked, and it never
  expires: no timer, no default after waiting, no "skip" or "decide later" option. A player who
  leaves the app on a choice comes back to the same choice.

## Viewpoint

Mira is the default viewpoint (owner Q14): choices are her words and deeds, and the children speak
to her. In a few short scenes the player acts as a child. Child scenes are short, in daylight or
indoors, never alone outdoors at night, never in danger, and never a separate storyline: each one
returns to Mira in the same beat. Their choices write only `hope`, `trust`, `memory` or `dog_care`
(Lili's phase 4 fire band also writes `warmth`). The switch is marked with `# pov: <id>` (proposed).

| Phase  | Scene                                                        | Viewpoint id |
| ------ | ------------------------------------------------------------ | ------------ |
| 0      | Explore the loft (the guest book)                            | `lili`       |
| 0      | Rest and play (with Patch, if he is theirs)                  | `dani`       |
| 2      | Dani's afternoon (a bed for Patch or a snow fort)            | `dani`       |
| 2      | The errand in the Millbrook shop (Mira across the street)    | `lili`       |
| 2 to 4 | "Make it right" b): Patch is the children's job this week    | `dani`       |
| 3      | The children's gift for Mira (with Dani)                     | `lili`       |
| 4      | Keeping house while Mira sits with Dani (`# minigame: fire`) | `lili`       |

Children call Mira "Mama" (EN) and „Anya” (HU).

## The dog

Owner Q8 b, FP1 a, FP2, FN5; D23.

- Adoption is optional. `dog` is "none" or "ours"; there is no "left". "None" is a full story with
  its own lines.
- Two chances: the first is the lodge's first evening (M1, Dani's crust, see Phase 0 beat 4). The
  second and last is the Lark Hill courtyard on the first morning of phase 1 (M2): Patch has
  followed them all the way. a) "Open the gate for him." / „Kinyitni neki a kaput.” `food` -1 (food
  cost rule), `dog` = "ours", `dog_care` = 3. b) "Not now." / „Most még nem.” `hope` -1. Dani: "He
  followed us all the way." / Mira: "He knows the way back, too. He's a clever dog." / Lili: "He's
  not leaving. He's just thinking it over." / HU: Dani: „Végig követett minket.” / Mira: „Visszafelé
  is tudja az utat. Okos kutya.” / Lili: „Nem megy el. Csak gondolkodik.” He trots back towards the
  wood. After this there is no further chance; in the epilogue a stray at the mill wags at them.
- M1 owns the first chance and the gate lines over `manor_gate`; M2 owns the second chance.
- Pictures (#104, owner decision of 2026-12-11): once `dog` is "ours", Patch is drawn with the
  family in the Phase 0 scene pictures, with `dog.svg` (sitting) and `dog_sleep.svg` (asleep, #114),
  one look each, from the line that names him: wherever the trio stands (the cabin, the trunk walk,
  rest and play outside, the goodbye and the valley path) and at the gate from "Patch runs ahead and
  sits by the gate ...". In the nights, from the supper line to the next morning tag (the hidden
  quilts and the first two lines of the last morning included), he lies asleep in front of the
  huddle, stretched towards the door and across their feet, so both night lines are true. He is not
  drawn with Mira or Lili alone, at the gate before his line, before his name, or in a round. When
  `dog` is "none" he is never drawn, the eyes in the gate bushes included: he is never shown left
  behind. The story carries him with a conditional entry at the end of a `cast` tag,
  `{dog == "ours": dog}` or, on the two supper lines, `{dog == "ours": dog_sleep}` (see Tags);
  TypeScript never reads `dog`. When only he joins or leaves, the family keeps its look. In M2 he is
  drawn with the family from the first night at Lark Hill if `dog` is "ours", otherwise from the
  second chance in the courtyard; later in the closing picture when "ours". A reload brings him back
  only when he was in the picture at that moment (#108).
- `dog_care` (0 to 10) writes only rewards for care: each reader adds a bonus on top of a neutral
  baseline (root cellar `food` +2 at ≥ 7; Patch by the bed `hope` +1 at ≥ 5; the storm bark at ≥ 7,
  where the baseline is `manor` -2 and a well Patch makes it -1). No low `dog_care` branch writes a
  loss to a main variable. There is no decay over time and no timer.
- Neglect only changes scenes (FP2). At `dog_care` ≤ 2, Patch is thin and quiet, shown gently, and
  in the same scene Mira notices and gets the "make it right" choice. The thin-and-quiet scene
  writes nothing:
  - "Patch lies by the door today, his nose on his paws. His coat looks thin." / Lili: "Mama, Patch
    is very quiet." / Mira: "I see it too. Let's all look after him a bit more." / HU: „Foltos ma az
    ajtó mellett fekszik, orrát a mancsán pihenteti. A bundája vékonynak tűnik.” / Lili: „Anya,
    Foltos nagyon csendes.” / Mira: „Én is látom. Vigyázzunk rá egy kicsit jobban, mindannyian.”
  - "Make it right": a) "Share supper with him, and give him the spot by the stove." / „Kapjon a
    vacsorából, és övé legyen a hely a kályha mellett.” (`food` -1, `dog_care` +3); b) "Make him the
    children's job this week." / „Ezen a héten ő legyen a gyerekek dolga.” (played as the children,
    `dog_care` +2). After both: "Patch thumps his tail on the floor." / Dani: "He's smiling. Dogs
    smile with their tails." / „Foltos a farkával dobol a padlón.” / Dani: „Mosolyog. A kutyák a
    farkukkal mosolyognak.”
- Patch never dies, is never hurt, never leaves, is never lost and never blocks the story. He is
  never shown hungry, starving, hurt, lost or left behind: when the family eats first, Patch is
  shown content ("Patch gets the pot to lick. He licks it until it shines." / Dani: "Look, he's
  doing the washing-up!" / „Foltos megkapja kinyalni a fazekat. Addig nyalja, amíg csillog.” / Dani:
  „Nézd, ő mosogat!”). There is no guilt prompt, and refusing him is never punished in words.

## Game modes (story side)

Owner Q12 and round 3; D21.

- **Easy:** unlimited retries and more forgiving timing. **Normal:** no retry and the base timing.
- The player picks the mode on the start screen of a new game, before the story (a UI element, not
  a story choice), and can change it at any time in the settings. A change applies from the next
  minigame that starts, never in the middle of a round. There is no lock.
- Ink never reads the mode. `game_mode` is a game setting stored with the save and read by the
  minigame runner; the story receives only the final band. Story text, choices and band effects are
  identical in both modes. Switching Easy to Normal or back changes nothing already written to ink
  variables and never rewinds the story.
- No story line mentions the mode, a retry or a switch. The mode is never tied to payment, never an
  ad reward and never nagged, and the game never suggests a mode switch after a poor result.
- UI strings live under `mode.*` in a follow-up issue (start-screen pick, settings selector, the
  "applies from the next minigame" note), EN and HU.

## Intro storyboard

Owner FP1 a: an animation if possible. Tag `# cutscene: intro_crash`, supported since #19: five
still pictures with simple motion play together with the five story lines, one picture per line. The
pictures never replace the lines; without them the lines are plain story lines. Maximum 45
seconds, transitions included. Part-by-part animation of the figures is a later issue.

| Beat | Picture                                                                                                                                                                                                                                                                                                                                                                                                      | Story line EN                                                                       | Story line HU                                                              |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 1    | A horse cart on a snowy road through the wood: old John on the seat, the family under the tarp with their heads out; the snow hump ahead looks like any drift                                                                                                                                                                                                                                                | Snow falls on a narrow road through the wood. A horse cart creaks along.            | Hó hull a keskeny erdei útra. Egy lovas szekér nyikorog előre.             |
| 2    | The wheel rides up a snow-covered hump with a rock under it; a cartoon tumble with John and the family on the cart, cut to white before the impact (the still shows the moment before the impact; the cut to white belongs to the intro player)                                                                                                                                                              | A rock waits under the snow. The cart tips, and everything goes white.              | A hó alatt egy szikla lapul. A szekér megbillen, és minden elfehéredik.    |
| 3    | The tipped cart at the hump; the carter on his feet, frozen in fear, his head turned toward the wolves; far off between the trees, wolves howl or stare out of the woods at him, flat silhouettes small by distance but plainly wolves (pointed ears, long snout, ruff). The family lies still in the snow next to the cart, stunned, not under the cart or the tarp, in the place where they wake in beat 5 | Far off, between the trees, wolves howl. The carter freezes.                        | Messze, a fák között farkasok üvöltenek. A kocsis megdermed.               |
| 4    | He unties the horse and rides away down the road in front of the cart toward the frame edge, a full-sized rider, looking back over his shoulder at the wolves; the pack comes out of the trees behind him and sets off after him, away from the cart and the family. The family still lies where it fell, next to the cart                                                                                   | He unties the horse and rides away. The pack runs after him, and the howling fades. | Kifogja a lovat, és elvágtat. A falka utána iramodik, az üvöltés elhalkul. |
| 5    | Mira still lies in the snow with her eyes open, cartoon stars round her head and no bump; the children are up first: Lili and Dani kneel awake beside her                                                                                                                                                                                                                                                    | Mira opens her eyes. Lili. Dani. She knows their names. She knows nothing else.     | Mira kinyitja a szemét. Lili. Dani. Tudja a nevüket. Mást semmit.          |

Reading time (seconds with the whole line visible, without the transitions) and motion intent:

| Beat | EN (s) | HU (s) | What the moment should feel like                       | Motion                                                                                                                           | Into the next beat                                                                                   |
| ---- | ------ | ------ | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 1    | 8      | 8      | An ordinary ride; nobody suspects the hump             | Slow settle into the frame: landscape comes down from the sky and treetops to the cart, portrait drifts the way the cart travels | Cut or short cross-fade, up to 0.3 s                                                                 |
| 2    | 8      | 8.5    | The jolt, held like a cartoon                          | One short shake at the start (about 0.4 s, dying away), then still; the text never shakes                                        | One cut to snow white when the beat is left, 0.9 s in all                                            |
| 3    | 7      | 7      | Everything stops: the carter freezes                   | None; the stillness is the effect                                                                                                | Cross-fade, up to 0.4 s                                                                              |
| 4    | 9.5    | 9.5    | Left behind: he goes, the camera stays with the family | Very slow widening from about 4 percent closer, centred on the cart and the family                                               | Slow dissolve to `cart_camp`, about 0.8 s: the cart stays in place, the rider and the pack fade away |
| 5    | 9      | 8.5    | Waking up; the first quiet breath                      | None; the dissolve is Mira's eyes opening                                                                                        | None: the picture stays over `cart_camp` until P0-1 is answered, then fades out, about 0.5 s         |

- The reading times add up to 41.5 s in both languages; the transitions, with the opening fade, add
  at most 2.9 s. The times are a design assumption for a calm reader (about 8 to 9 characters a
  second), not a measured value. If a line changes, its time is checked again.
- One white only, between beats 2 and 3, never a flicker. Line 2 stays readable until the white
  comes.
- Every move ends on the frame approved in #66, is over within 5 s, and then the picture rests.
- A line appears whole; it never types out, shakes or moves, and never waits for a slow picture.
- With reduced motion there is no white, no motion and no timer: line and picture change together
  and the line waits for the player.
- Line 5 is the hand-over to the story: it stays on screen over `cart_camp` after a full play and is
  the first story line after Skip.
- Picture 5 stays with the story after line 5 (owner feedback on #19, 2026-12-11: the family should
  stay in the picture). It rests without motion over `cart_camp` through the cart lines and while
  P0-1 is open, because every one of those lines finds Mira where she woke, with Lili and Dani
  right beside her. It is the same after a full play, after Skip, with reduced motion and after a
  reload that lands on P0-1, where the family is not drawn a second time. After a reload on any
  later line the family is there at once, without the hand-over (#108).
- Picture 5 leaves when the player answers P0-1: it fades out in about 0.5 s (a plain cut with
  reduced motion) while the first line of the answer shows at once, because in both branches Mira is
  up (she builds the shelter, or takes Dani's hand). When it is fully gone, the standing family
  fades in over the same `cart_camp` (0.3 s, a cut with reduced motion; #103). It is sequential,
  never both at once, so a lying and a standing Mira never overlap; both are worn at that moment on
  every path. Picture 5 never stays longer to wait for a late family picture: the backdrop shows
  alone and the family joins when ready. Picture 5 does not come back; from here the `cast` tags
  draw the family, so the trunk walk (days 2 to 4) shows `cart_camp` with them.
- While picture 5 stays, a screen reader gets its alt text in place of the `cart_camp` alt text,
  never both; the `cart_camp` alt text is back when the picture leaves; once the family is in, its
  cast sentence follows the place in that label (#103, #108; see Characters). If picture 5 is
  late, it joins while P0-1 is still open; if it fails, only the backdrop and its own alt text are
  there.

12+ limits: no blood, no injury shown (no bump drawn), no child lying unconscious on screen (in
beats 3 and 4 the family lies still, stunned by the tumble, not unconscious: no closed-eye face is
drawn, Mira lies face up with open, dazed eyes and no head is seen from behind, the children's faces
are turned away or show open, dazed eyes, and nothing lies over a face like a sheet), the
wolves only at a distance and never attacking anyone (flat silhouettes with no eyes and no teeth;
they stare by the turn of the head), and the camera never follows the horse, the carter or the pack.

## Miss Agnes, old John and the lodge

- **Miss Agnes (FN2 b, FN6 a).** Before the crash, Miss Agnes had hired Mira as Lark Hill's
  caretaker at one meeting in town, and the cart was taking the family there. She told Mira to go
  up in January and start, and said she would come at the thaw, once the roads open. She is elderly
  and lives in town; no post goes up to Lark Hill in winter, and she has no reason to worry. She is
  never seen and never writes before the thaw. At the thaw she arrives, recognises Mira and sees how
  the house was kept. She is not a threat: the endings are about what the family built, not about
  permission. She appears in all four endings (see Endings).
- **Old John (FN3 a).** A Millbrook carter who outran the wolves; he and the horse got home unhurt,
  and the pack lost interest at the river. He says so once, in his own words. That night he reached
  Millbrook, shaking, and raised the alarm at the inn. The first big snow closed the cart road that
  same night (the footpaths on the lodge map stayed passable). When the men got through to the cart
  days later, it was empty and snowed over, with no tracks. There is no stationmaster at the halt in
  winter, so Millbrook believed the family had walked back and taken the train home. Nobody thought
  of the old lodge (unused for twenty years) or of Lark Hill (a ruin nobody lives in in winter).
  Only old John did not quite believe it, and that is his shame: he ran, and then he couldn't find
  them. In phase 2 Millbrook sends Mira to him when she asks about a cart in the wood. He tells them
  they were searched for, where he picked them up (the railway halt) and where they asked to go
  (Lark Hill). He does not know why. Meeting him gives `memory` +1. Choice: a) forgive him:
  `village` +1, `carter_forgiven` = true; b) keep a distance: `trust` +1 (Lili sees Mira stand
  firm). Read in phase 4 (forgiven: he brings a cartload of firewood after the storm, `warmth` +2;
  otherwise the village helps without him) and in the epilogue. He is never hurt and never meets the
  wolves again on screen.
- **What Millbrook knows.** Miss Agnes hired Mira in town and told nobody in the village; the cart
  was booked at the halt and old John only heard "Lark Hill". On the first trip Millbrook says:
  "Lark Hill? Nobody's lived there in twenty years." / „Pacsirtadomb? Ott húsz éve nem lakik senki.”
  and "Old John's passengers went back to the train, they say." / „Azt mondják, János utasai
  visszamentek a vonathoz.” The next clue is phase 3 gossip at the shop and post office: "Old Miss
  Agnes, the last of the Lark Hill family, was looking for a caretaker last autumn. My sister saw
  the notice in the town paper. Nobody came, of course." / „Ágnes néni, a pacsirtadombi család
  utolsó tagja, ősszel gondnokot keresett. A húgom látta a hirdetést a városi újságban. Persze
  senki sem jelentkezett.” The family starts to guess; nobody confirms it until Miss Agnes does at
  the thaw. Everybody tells what they know, and nobody keeps the answer back.
- **The lodge (FN4 b).** The cabin is Lark Hill's old hunting lodge. A lark is carved over the door.
  An old estate map on the wall shows the lodge, the valley path and the manor two hours away, which
  is how the family knows where to go, with or without the trunk. In the loft, the guest book's last
  entry, years old, is in Miss Agnes's own hand. The lodge has no variable of its own. What the
  family can read (#13): the map has no legible name (the lodge with a small lark, the valley path,
  a big house two hours' walk away, the lettering faded); the guest book's last entry is a short
  thank-you signed only "A." (HU „Á.”), naming neither Lark Hill, a caretaker nor the family. The
  family does not know whose lodge it is; the carved lark on the door and on the map is the only
  link, never stated, and the narration says "the lodge" / „a vadászlak”. Before the gate, "Lark
  Hill" appears only on the luggage tag (Stay, or the walk back to the cart), so the name on the
  gate stays the reveal.
- **How the memory thread ends (FN1 b).** See Memory: the old life never fully returns; facts from
  outside and fragments from inside meet at the thaw, and `memory` sets how much they know.
- **The father (owner Q17 c).** There is no father thread. The question is never asked, and nobody
  deflects it. Dani's bedtime question is about a house ("Mama, did we have a house before?"), and
  Mira's answer stays with the three of them. Adults speak of the family only as "Mira and her
  children": old John's "a mother and two little ones", Millbrook's "the caretaker and her two",
  Miss Agnes's "you and the children". Nobody says widow, husband, father or Papa, and nobody
  guesses. No fragment points to a father; Mira's `memory` 4 to 5 gives her her own childhood farm,
  not a former married life.

## Phases 1 to 5 outline (M2 and later)

Outline only; each phase gets its own story issue. Writers and readers are final for the model
above.

### Phase 1: first night at Lark Hill

Places: `manor_gate`, `manor_hall`, `manor_kitchen`, `manor_library`, `courtyard`.

1. Arrival at dusk. The house: broken windows, a door that still opens. Reads `warmth` at 0 ("one
   heap under every coat" tonight).
2. The hall, choice 1, what Mira tells them: a) "We'll make this place our home." / „Ebből otthont
   csinálunk.” `hope` +2, `promised_home` = true. b) "It isn't ours. We stay until we find out who
   we are." / „Ez nem a miénk. Addig maradunk, amíg ki nem derül, kik vagyunk.” `trust` +2.
3. Where to sleep, choice 2: a) the kitchen, `warmth` +1, an easier fire; b) the hall, under the
   stars in the roof, `hope` +1, a harder fire, and the roof hole is the first repair. Writes
   `night_room`.
4. Fuel, choice 3: a) the library's mouldy books, `warmth` +1; b) the broken chairs in the hall,
   `warmth` +1; c) damp branches from the garden, `warmth` +0 and the hardest start, but nothing is
   lost. Writes `burned`.
5. The fire (`# minigame: fire`), with the kindling from the lodge. Supper is warmed on it.
6. Supper, choice 4: a) "A proper supper together tonight." `food` -1, `hope` +1, `dog_care` +1 if
   Patch is theirs; b) "Keep half for the morning." Nothing now; breakfast tomorrow.
7. Bedtime, as Mira. Dani: "Mama, did we have a house before?" If `burned` is not "books", she reads
   from a library book (`hope` +1). If it is "books", she makes up a story and a piece of her past
   slips out, a farm and a red cow (`memory` +1).
8. Morning (`courtyard`, then the base room). The second dog chance comes first, if `dog` = "none".
   Reads `warmth` (≤ 3: one heap under every coat; 4 to 5: Mira is tired; ≥ 6: a warm morning),
   `trust` (≥ 7: Lili asks "Are we staying?" straight out; below 7 she keeps the worry to herself),
   `food` (≥ 1: breakfast from what they kept), `mg_fire` ("fair": Lili makes the tea, `trust` +1)
   and `dog`.

### Phase 2: settling in

- Dani's afternoon (as Dani): a) a bed for Patch by the stove, `dog_care` +1 (offered only if Patch
  is theirs); b) a snow fort with Lili, `hope` +1. Without Patch the snow fort is the scene, not a
  choice.
- First repair (`# minigame: patch`, target from `night_room`).
- The Millbrook trip (`millbrook_square`): `village` +1, `food` +2. At `trust` ≥ 6 Lili does the
  errand in the shop (`village` +1); otherwise Lili and Dani sort the library at home (`hope` +1).
- The butcher's bone (only if Patch is theirs): a) into the soup, `food` +1, `dog_care` -1 (Patch
  gets the pot to lick); b) for Patch, `dog_care` +2.
- The root cellar (`root_cellar`): a well Patch (`dog_care` ≥ 7) digs it out, `food` +2.
- Old John: `memory` +1, then forgive him or keep a distance (see above).
- Second repair: a) the roof of the base room, `manor` +2, `warmth` +1; b) the henhouse with two
  hens from Millbrook (`courtyard`), `manor` +1, `food` +1; c) a day's work at the mill
  (`millbrook_mill`), `village` +2.
- "Make it right" if `dog_care` ≤ 2.

### Phase 3: midwinter feast

- The promise beat, only if `promised_home`: at `manor` ≤ 3 Lili asks, out of curiosity: "Was it
  true, what you said the first night?" a) "I hoped so, and I still do." `trust` +1, `hope` -1; b)
  "Of course it's true." `hope` +1, `trust` -2. Comfort follows in the same scene. At `manor` ≥ 4
  the promise looks kept: `trust` +1.
- The chimney (`# minigame: patch`).
- The feast (`manor_hall`): a) invite Millbrook, `village` +2, `food` -1, and Patch spends the
  evening with a bone in the woodshed because the guests' little ones are shy of dogs (`dog_care`
  -1); b) just the family, `hope` +1.
- The feast story: a) read from a library book (only if `burned` is not "books"), `hope` +1; b) tell
  one from memory, `memory` +1.
- The children's gift (as Lili, with Dani): a) they write down Dani's half-song, `memory` +1, `hope`
  +1; b) paper lanterns for the hall, `hope` +2.
- The gossip about Miss Agnes's notice (`millbrook_shop`).
- "Make it right" if `dog_care` ≤ 2.

### Phase 4: the long cold

- The opening reads `warmth`. At ≤ 3 Dani has a fever for 2 or 3 scenes; at ≥ 4 only a sniffle line.
  Recovery is certain in every case. Variables change only who helps: Millbrook comes at `village` ≥
  3 (`hope` +1); otherwise Mira's hands remember a lime-blossom tea (`memory` +1). Patch lies by the
  bed if he is theirs and `dog_care` ≥ 5 (`hope` +1). Mira: "February does this to little ones.
  You'll be right as rain soon, you'll see." / „A február már csak ilyen a kicsikkel. Hamar rendbe
  jössz, meglátod.”
- Lili keeps house while Mira sits with Dani (`# minigame: fire` as Lili), fever or sniffle.
- The storm: `manor` -2 (-1 if a well Patch barks before it, `dog_care` ≥ 7), `warmth` -1.
- Old John's firewood if `carter_forgiven`: `warmth` +2.
- After the storm: a) the roof (`manor_roof`), `manor` +2; b) help Millbrook with their damage,
  `village` +2, and they come up the next day and help in return, `manor` +1.
- The last sack (only if Patch is theirs): a) the family eats first, `food` +1, `dog_care` -2 (Patch
  is shown content); b) share it with Patch, `dog_care` +1.
- "Make it right" if `dog_care` ≤ 2.

### Phase 5: thaw

Miss Agnes arrives. The ending check (first match wins), the ending scene, the epilogue lines and
the closing picture (see Timeline and endings).

## Tags

Tag form is `# key: value`; values are lowercase English ids, identical in story/en and story/hu.
`scene`, `minigame`, `tutorial`, `cutscene` and `cast` are supported by the game
(docs/architecture.md). Every other tag is proposed, not promised: the story may carry it, the game
ignores it until an issue adds it. New tags are added only through this file.

| Tag                   | Values                                                                                                                                                                                                                                                                                                                | Status                               | Meaning for the game                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `# scene: <id>`       | The values in Places and scene values                                                                                                                                                                                                                                                                                 | Supported                            | The background to show from this line on                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `# minigame: <id>`    | `fire`, `patch`                                                                                                                                                                                                                                                                                                       | Supported                            | Start this minigame at its trigger point; the game writes `mg_<id>` with the band                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `# target: <id>`      | `wall_hole`, `roof_hole`, `window`, `chimney`                                                                                                                                                                                                                                                                         | Proposed, not promised               | Patch input where no variable carries it (`wall_hole` the lodge, `roof_hole` the phase 2 manor hall); the minigame issue settles the form                                                                                                                                                                                                                                                                                                                                                                         |
| `# tutorial: <id>`    | `slot_costs`, `band_result`, `night_cost`, `leave_cost`                                                                                                                                                                                                                                                               | Supported (#17)                      | Show this tutorial hint as a card (UI string); only inside the lodge tutorial                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `# pov: <id>`         | `mira`, `lili`, `dani`                                                                                                                                                                                                                                                                                                | Proposed, not promised               | Whose turn it is from this line on; the UI shows it                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `# speaker: <id>`     | `mira`, `lili`, `dani`, `dog`, `carter`, `heir`                                                                                                                                                                                                                                                                       | Proposed, not promised               | Who says this line; narration has no speaker tag. Ids are role-based and never translated                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `# cutscene: <id>`    | `intro_crash`                                                                                                                                                                                                                                                                                                         | Supported (#19)                      | Play the intro pictures with the five lines that start here, one picture for each line; only on a fresh new game. Picture 5 stays until P0-1 is answered (Intro storyboard)                                                                                                                                                                                                                                                                                                                                       |
| `# cast: <entry> ...` | `mira`, `lili`, `dani`, `dog` (standing; `dog` is Patch sitting); `family_huddle`, `family_walk` (all three); `mira_basket`, `lili_reading`, `lili_tag` (one character, next to the others); `dog_sleep` (Patch asleep); a conditional Patch entry at the end, `{dog == "ours": dog}` or `{dog == "ours": dog_sleep}` | Supported (#106; drawn from #107 on) | Who is drawn in the scene picture from this line on, each figure in the look read at this line. Holds until the next `cast` or `scene` tag, also through a reload (#108); a `scene` tag without `cast` clears it. One per line, last after `scene` and `pov`; never on a choice or on a line with `# minigame:`; no character twice (a `family_...` entry counts as all three; `dog` and `dog_sleep` are one dog); the conditional Patch entry is the only logic allowed. 33 lines carry it (the list is in #106) |
| `# chapter: <id>`     | `wood`, `first_night`, ...                                                                                                                                                                                                                                                                                            | Proposed, inert (P3 a)               | Chapter card and save point at a chapter start                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `# time: <id>`        | `dusk`, `night`, `dawn`, `day`                                                                                                                                                                                                                                                                                        | Proposed, inert (P3 a)               | Lighting of the background                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `# mood: <id>`        | `warm`, `hopeful`, `tense`, `sad`, `funny`, `calm`                                                                                                                                                                                                                                                                    | Proposed, inert (P3 a)               | Music and light hint                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

No tag ever shows story text to the player; the tutorial hints are UI strings with t() keys.

## Honesty check

docs/vision.md, Honesty rules (non-negotiable), quoted:

> - No match-3, no fake-ad gameplay, no misleading store pages or marketing.
> - No energy timers, no waiting to play, no paywalled story progress, no loot boxes.
> - No fake urgency, guilt prompts or "the children will freeze unless you pay".
> - A minigame never blocks the story: a poor result leads to a different story, not a wall.
> - Monetization, if any, is decided by the owner and stays fair (for example a premium price or a
>   one-time unlock after a free first chapter). Agents never add monetization on their own.

This file names the following only as prohibited. The narrative-designer self-checks every story
pull request against the whole list; the named checker reads every beat, tag, variable and choice
of the pull request (no text search).

| #   | Never                                                                                                                                                     | Checker               |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| 1   | A pay prompt, paywalled story progress, an energy or wait timer, a loot box, a countdown or fake urgency, match-3, fake-ad gameplay, misleading marketing | code-reviewer         |
| 2   | A game over: a poor result or a floor value continues the story, differently                                                                              | requirements-reviewer |
| 3   | A guilt prompt; the dog dying, leaving or blocking the story                                                                                              | requirements-reviewer |
| 4   | A blame line (definition below)                                                                                                                           | requirements-reviewer |
| 5   | A cost hint after the lodge tutorial                                                                                                                      | requirements-reviewer |
| 6   | A skip or dismiss for a minigame or a choice, or a timer on a choice                                                                                      | code-reviewer         |
| 7   | A mode nag, a mode tied to payment or an ad, or a "switch to Easy?" prompt after a poor result                                                            | code-reviewer         |
| 8   | A mode lock: the player may change the mode at any time                                                                                                   | code-reviewer         |
| 9   | A penalty, message or guilt line on return after the app was closed mid-minigame                                                                          | code-reviewer         |

**Blame, one definition (AC 17).** A blame line accuses or scolds the player ("you should have...",
"you let them down"), or presses them to undo a result ("fix it now"). A consequence line states
what happened in the story ("the fire had died by morning", "Dani did not speak at supper") and is
allowed and wanted, negative included, because choices must matter. Test: a consequence line is true
of the story world and carries no command or accusation toward the player. Mira is the player
(Q14), so a line where Mira blames herself, or a child accuses Mira, blames the player and fails the
test. Phrases that usually fail it, as examples only: "because you", "if only", "you should have",
"I should have", "if we had", and in Hungarian „miattad”, „bárcsak”, „kellett volna” in a blaming
sense. Not allowed: Lili: "We should have fixed the roof." / Mira: "This is my fault." Allowed: the
rose-hips line in Phase 0 beat 5.

Two limits go beyond the test and rest on owner answers (AC 17):

- **No illness line tied to a choice** (owner Q19 b). The fever has no cause in the text: no line
  ties it to an earlier choice, the cold rooms, the fire or anyone's care. It belongs to the season.
  Recovery is certain, and the fever starts only at the phase 4 opening at `warmth` 3 or less, a
  value built over many scenes, never by one click. Choices during it are about comfort, never about
  saving him.
- **Patch is never shown suffering** (FP2). A sad or hungry Patch is a calm scene, never pain,
  injury or distress.

The narrative rules behind the list (N1 to N7):

- **N1. No blame:** the definition above.
- **N2. Refusing Patch is never punished in words:** the cost is `hope` -1 because Dani is sad, and
  comfort follows in the same scene.
- **N3. Patch is never shown hungry, starving, hurt, lost or left behind** (see The dog).
- **N4. The fever has no cause in the text** (the first limit above).
- **N5. A child's sad line reaches the player.** A child may be sad to Mira about a feeling, and may
  name a consequence in the world ("The roof's still open, Mama. Can I have the middle?" / „Még
  mindig nyitva a tető, anya. Hadd aludjak középen!”), but never accuses anyone of a decision. The
  line never asks for something the player must buy, do or repeat, and comfort follows in the same
  scene. Sample: Dani: "I don't remember my old bed. I miss it anyway." / Mira: "Me too. Come here,
  we'll make this the warmest bed in the house. You're the hot-water bottle." / Dani: "I'm the
  hot-water bottle!" / HU: Dani: „Nem emlékszem a régi ágyamra. Mégis hiányzik.” / Mira: „Nekem
  is. Gyere, ebből csináljuk a ház legmelegebb ágyát. Te leszel a termofor.” / Dani: „Én vagyok a
  termofor!” No story line addresses the player outside the story.
- **N6. Costs are never time running out:** the `warmth` cost of an unlit stove or an open hole in
  the wall names its cause in the world. No countdown, no "hurry", no line about time running out.
- **N7. Cost hints and choices:** no cost hint, cost note in choice text or number preview after the
  tutorial. Every choice waits for the player: no timer, no default pick, no "skip" or "decide
  later". No story line mentions the game mode, a retry, or leaving and resuming a minigame.

- **Character look (#74).** The character look is a quiet picture state; no text, sound or cue
  names it, it never shows hunger, and every look is reachable again through play.

Residual risks and who reads for them: no skip in Normal could frustrate a struggling player
(mitigated by a mode change at any time and by every round ending on its own; code-reviewer); a
force-close restart can be used to try a Normal round again (the owner's choice; it costs the player
nothing they did not already have); the line between consequence and blame is a reading judgment
(narrative-designer writes, requirements-reviewer and code-reviewer read).

## Ink knot map

story/en/main.ink and story/hu/main.ink hold phase 0 from the crash to the first morning at the
lodge (#13, part a) and on to the Lark Hill gate (#34, part b: the later days, the leave choice and
the gate). One file per language, no INCLUDE; knots, stitches, variables, tags and choice order are
identical in both, only the text differs. The ink is the text source for the lines that vary by
`cabin_days`.

| Knot or stitch                                        | Beat | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `intro`                                               | 0    | `# scene: wood_road` and `# cutscene: intro_crash` on the first line, then the other four lines                                                                                                                                                                                                                                                                                                                                                                          |
| `cart`, `cart.stay`, `cart.explore`                   | 1    | `# scene: cart_camp`, choice P0-1 and its writers; each branch ends on the footpath (`# scene: wood_path`)                                                                                                                                                                                                                                                                                                                                                               |
| `lodge`                                               | 2    | Reads `camp` (midday or dusk), `# scene: cabin`; the wall cue (grey light and cold air through the hole in the wall, Dani's second window); writes nothing                                                                                                                                                                                                                                                                                                               |
| `day.first`                                           | 3    | `-> slot.menu(camp == "wood") ->`; for Stay a second `-> slot.menu(mg_fire == "" and mg_patch == "") ->`; then `dog_chance`. The pick count is the number of tunnel calls                                                                                                                                                                                                                                                                                                |
| `day.next`                                            | 3    | Days 2 to 4: `-> slot.menu(false) ->`, then `night`. One pick per day from the full menu; the dog chance does not come again                                                                                                                                                                                                                                                                                                                                             |
| `slot.menu(tasks_only)`                               | 3    | The prompt (the first time through `slot.costs_hint`), then sticky options with explicit conditions, in this order: fire and patch while their band is "", the trunk walk while `trunk` is false, forage and loft once each, rest and play always; all but fire and patch not when `tasks_only`                                                                                                                                                                          |
| `slot.costs_hint`                                     | 3    | The first prompt, with `# tutorial: slot_costs`                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `slot.fire`, `slot.patch`                             | 3    | The lead-in (writes nothing); the minigame tag ends its last line. The patch lead-in reads `trunk`: true, the tarp, a hammer and nails from the trunk; false, a mat of pine boughs and moss, with a hammer, nails and an old sack from the bench chest. It ends with Mira pulling the bench chest under the hole in the wall and climbing up on it (no roof, no ladder, no child climbing)                                                                               |
| `slot.fire_band`, `slot.patch_band`                   | 3    | The band switch with the lodge values, then `slot.band_hint` if not yet visited                                                                                                                                                                                                                                                                                                                                                                                          |
| `slot.band_hint`                                      | 3    | "Mira brushes off her hands.", with `# tutorial: band_result`                                                                                                                                                                                                                                                                                                                                                                                                            |
| `slot.trunk_walk`                                     | 3    | Days 2 to 4, Explore only: `# scene: cart_camp`, the Stay trunk lines (`food` +2, `memory` +1, the "Lark Hill" tag), `trunk` true, the trunk pulled home on the cart tarp, `# scene: cabin`. No line varies by `cabin_days`; one Patch line when `dog` is "ours"                                                                                                                                                                                                         |
| `slot.forage`, `slot.loft`                            | 3    | Their writers, with the scene and pov tags                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `slot.rest_play`                                      | 3    | `hope` +2, and `dog_care` +1 when `dog` is "ours"; offered every day. Dani's opening line and the closing line repeat; the game varies by `cabin_days` (0 the snowman, 1 sledging on the bench-chest lid, 2 Snow Pirates, else snow angels), each later game with a Patch line when "ours". The first line of each game carries `# scene: wood_path` and the closing line `# scene: cabin` (the games happen outside the lodge)                                          |
| `dog_chance`, `dog_chance.share`, `dog_chance.refuse` | 4    | The first dog chance                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `night`                                               | 5    | Every cabin night, in the order of Phase 0 section 5. Varies by `cabin_days`: the opening line (night 1 through `night.first_evening`, then one untagged line per later night), Mira's middle line in the quiet exchange (nights 2 to 4: "Tomorrow we find one more good thing. Then another.") and the chatty exchange (one per night). Every other line repeats unchanged; the night line by `warmth` gives way to `night.cabin_cold` the first time a night ends at 0 |
| `night.first_evening`                                 | 5    | The first evening's opening line, with `# tutorial: night_cost`; entered only if not yet visited                                                                                                                                                                                                                                                                                                                                                                         |
| `night.rose_hips`                                     | 5    | The rose hips exchange, once per game                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `night.cabin_cold`                                    | 5    | The first night that ends at `warmth` 0, once (visit count): the hidden quilts in place of the night line, `warmth` +1, Patch on their feet when "ours"                                                                                                                                                                                                                                                                                                                  |
| `morning`                                             | 5    | One line by `cabin_days`, then 1: `day.next`; 2 and 3: `leave.choice`; 4: `leave.forced`. No END                                                                                                                                                                                                                                                                                                                                                                         |
| `leave.choice`                                        | 6    | The prompt (the first time through `leave.cost_hint`, later an untagged line), then two sticky options: "We go on to the manor on the map." (`leave.kindling`) and "One more day here." (`leave.one_more_day`)                                                                                                                                                                                                                                                           |
| `leave.cost_hint`                                     | 6    | The first leave prompt, with `# tutorial: leave_cost`; it does not state the cost                                                                                                                                                                                                                                                                                                                                                                                        |
| `leave.one_more_day`                                  | 6    | Writes nothing; two lines by `cabin_days` (2 or 3), then `day.next`. The extra day costs one more night (a meal, and warmth while the stove is cold or the hole is open) and leaves less kindling (`leave.kindling` reads `cabin_days`)                                                                                                                                                                                                                                  |
| `leave.forced`                                        | 6    | After day 4, no choice: the empty woodbox and "A lodge is no place for a whole winter.", then `leave.kindling`. Read `cabin_days` only; the woodbox empties on every path (the fire minigame is getting the stove to burn and hold heat; without it the family still makes short cook fires, which no on-screen line mentions and no picture shows). With a lit stove the last wood is in it, so the empty box fits the fire in the picture                              |
| `leave.kindling`                                      | 6    | Text only, by `cabin_days`: 2 a full sack, 3 a small bundle, 4 none; then the map is rolled up and the door shut on `# scene: wood_path` (the lark watches them go), then `gate`. Read `cabin_days` only; the woodbox empties on every path                                                                                                                                                                                                                              |
| `gate`                                                | 7    | `# scene: wood_path` on the first line (the walk down the valley), then `# scene: manor_gate` at dusk; the arrival line by `cabin_days`, the tag line if `trunk`, the dog line by `dog`; the last line, then `-> END`, the only END in the story                                                                                                                                                                                                                         |
| `function change(ref value, amount, top)`             | all  | The only writer of numbers: clamps to 0 to top (10; `memory` 5; `cabin_days` 4)                                                                                                                                                                                                                                                                                                                                                                                          |
| `function food_cost()`                                | all  | The food cost rule                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

Cast tags (#103, #104): 33 lines carry `# cast:`, the list is in #106. Every scene change from P0-1
to the gate sets a cast; the cast also changes inside a scene for the luggage tag, the night at the
cart, the reading in the loft, supper, the mornings and Patch's two lines.

Writing rules for these files: numbers change only through `change()`; `mg_fire` and `mg_patch` are
written only by the game; a visit count is read only as visited or not; no sequences, cycles,
shuffles, `TURNS()`, `TURNS_SINCE()` or randomness; glue only at the end of a line; the minigame tag
ends the last lead-in line and the tutorial tags end a plain text line outside any choice or
conditional; the `cast` tag ends its line, after `scene` and `pov`, and its only logic is a trailing
`{dog == "ours": dog}` or `{dog == "ours": dog_sleep}`; every choice option stands alone (bracketed
choice text, spoken choices in quotes, menu items as noun phrases); dialogue carries the speaker's
name in the text, and `# speaker:` is not used. Once the lodge stove is lit (any band) it burns
until the family leaves, and every later cabin picture shows it: no later lodge line calls it cold
or out, and none promises a big fire, because after a poor band it is only embers that still smoke.

## Follow-up issues

Named here, not built here; board-keeper creates them after #11 is merged:

- M1 story: phase 0 in ink (EN, then HU), replacing the placeholder.
- Start-screen mode pick and settings selector, with `mode.*` keys EN and HU.
- Minigame runner contract: retry in Easy only, the accepted (last) round's band is written,
  "continue" appears only after a band is shown, no skip.
- Save checkpoint at the minigame trigger point (changes the save format; ADR candidate there).
- Tutorial hint UI: the `# tutorial:` tag and the four keys.
- Scene display and the `scene` values.
- Intro scene player and art (still-image fallback).
- M1 art: the family, Patch, the M1 places.
- Fire and patch minigames (timing numbers for Easy and Normal there).
- A possible story-check extension: every `# scene:`, `# minigame:` and `# tutorial:` value and
  every `VAR` in story/ has a row in this file (tester and product-ba decide).
- #82: Retune `LOOK_THRESHOLDS` with the M2 phase 1 to 5 writers (M2, blocked by #74): re-run the
  reach table, retune the constant, not the rule; the AC 19 guard passes.

## Open questions

No owner question is open for this file. Open for later chapters, not for this winter: see Memory
(the town they came from, why Mira took the post, her childhood farm). Any new named character, a
change to an ending or a character's fate goes to the owner (CLAUDE.md escalation triggers).

## Change log

All answers recorded verbatim on issue #11; rows D19 to D25 in docs/decisions.md.

- 2026-11-26, round 1: Q1 a (two children, a girl of 11 and a boy of 6), Q2 c (Mira), Q3 a (Lili and
  Dani), Q4 a (Lark Hill / Pacsirtadomb, Millbrook / Malompatak), Q5 a (1930s-feel countryside), Q6
  (the cart crash, the memory loss, the carter and the wolves; an intro animation), Q7 b
  (bittersweet), Q8 b (a dog to adopt and keep safe and well), Q9 c (no outsider on the first night;
  the village enters in phase 2), Q10 b (four endings), Q11 (five phases plus phase 0 in the wood
  and the lodge), Q12 (fire or patch at the lodge; retries by game mode), Q14 (the player is the
  mother, sometimes the children), Q15 c (an absent heir), Q16 c (31, farm-raised), Q17 c (no father
  thread), Q18 b (winter palette with one warm accent each), Q19 b (moderate 12+: a fever with
  certain recovery), P1 (Mira), P3 a (`chapter`, `time`, `mood` stay proposed).
- 2026-11-26, round 2: FP1 a (M1 is phase 0 with the intro, game modes and an optional dog), FP2
  (two dog chances; neglect only changes scenes), FN1 b (only fragments and facts come back), FN2 b
  (the heir hired Mira as caretaker), FN3 a (old John, a Millbrook carter, met in phase 2), FN4 b
  (the lodge belongs to Lark Hill), FN5 (Patch / Foltos; old John / János, János bácsi).
- 2026-11-27, round 3: FN6 a (Miss Agnes / Ágnes, Ágnes néni), FN7 a (the designs of Patch, old John
  and Miss Agnes), the game mode can be changed at any time in the settings, no skip or dismiss for
  minigames and choices, leaving the app mid-minigame resumes at the trigger point, cost hints only
  in the tutorial, consequence lines allowed and blame lines not.
- 2026-11-27: this file written (narrative-designer, #11).
- 2026-11-27: phase 0 day 1 in ink (#13): "Placeholder story" replaced by the ink knot map; what
  the family can read at the lodge (the lodge, Memory); the night order, the closing line and the
  tutorial tag lines in Phase 0.
- 2026-11-29: phase 0 part b in ink (#34): the Ink knot map extended with the later days, the leave
  choice and the gate; section 6's "One more day" sentence clarified; the luggage tag in "The
  lodge"; section 5's lines named as night 1's. No variable, writer or tag row changed.
- 2026-11-29: character tones (#20): the family hair #8E4B2C (shade #663620), the family blush
  #E8877A and old John's blush #C4604C, approved at #20 gate 1 (owner decisions 4 a, 5 a), in
  Characters with the hands, rim and height notes (6 a, 7 a, 8 b) and where M1 draws each
  character (2 a); "gate image" reworded to "the gate lines over `manor_gate`"; Patch's first
  picture in The dog. No variable, writer or tag row changed.
- 2026-11-29: tutorial hint card (#17): the four hint texts in section 3 changed (`slot_costs`,
  `night_cost` and `leave_cost` match the ink rules, `band_result` names its subject); the hints are
  promised and the `tutorial` tag row is Supported; the `warmth` row, section 6 and N6 name only the
  stove and the roof as the night's warmth cost; the `leave.one_more_day` row and its ink comment
  name the kindling cost; section 6 names #62 for the kindling rule. No variable or writer changed.
- 2026-11-30: M1 places art, bleak style (#65): in Places and scene values the `cart_camp`,
  `wood_path` and `wood_clearing` moods and the note on names drawn in a picture; in Which variable
  drives which visual the `hope` bullet (world light, details, the bands) and the milestone-end
  rule. No variable, writer or tag row changed.
- 2026-12-07: character looks (#74): in Characters the family tones follow docs/art-style.md
  ("Character looks (#74)"): skin and blush per look, worn #E1C2A8 and #D7A49D, gaunt #D9CCBF and
  #CFB4B0, mended #F0B98F and #EE9382; the #20 tones #E8B98F and #E8877A are no longer the family's
  (owner decision 5a at the Mira gate). Mira's scarf #D62828 in mended only, the muted #B3504D in
  worn and gaunt; Lili's green and Dani's hat in every look; old John's muffler muted (#BF7340) in
  the intro stills, no character looks for him. "Looks" meaning a character's drawing became
  "designs". In Which variable drives which visual the character look bullet (`LOOK_THRESHOLDS`)
  and how it composes with `manor`; the `warmth`, `hope` and `trust` rows name the character
  look in Read by; Reachability gets the round-start scores, shares and the review 11 result;
  Honesty check gets the character look line; Follow-up issues names #82. No ink variable, writer
  or tag changed.
- 2026-12-07: intro stills (#66): the Intro storyboard Picture column matches the five stills
  (old John on the seat in beats 1 and 2, the moment before the impact in beat 2, no family on
  screen in beats 3 and 4, the cart in the `cart_camp` pose, no bump in beat 5); the 12+ line
  says "no bump drawn"; the Premise loses "bumps", the cart "tips" and the wolves howl "far off
  between the trees"; Where characters are drawn in M1 (the family in beats 1, 2 and 5, old John
  in beats 1 to 4); Mira's Colours line names the worn look of the stills; old John gets a note on
  his softened account. Narration columns and ink unchanged. No variable, writer or tag row
  changed.
- 2026-12-07: intro stills round 4 (#66, owner answer at the style gate): storyboard row 3 shows the
  wolves staring out of the woods at the carter, small by distance but plainly wolves; row 4 has
  John and the horse a little smaller, not dwarfed, and John looking back once; the 12+ line adds
  that the wolves are flat silhouettes with no eyes and no teeth. Narration columns and ink
  unchanged. No variable, writer or tag row changed.
- 2026-12-07: intro stills, owner answer at the round 2 gate (#66): the family is on screen in
  beats 3 and 4, lying still where they wake in beat 5 ("no family on
  screen" is gone from storyboard rows 3 and 4); row 3 has the carter frozen in fear, his head
  turned toward the wolves; row 4 has John riding off in front of the cart, full-sized, looking
  back over his shoulder at the wolves, and the pack coming out of the trees behind him; the 12+
  line says how the lying family reads as stunned, not unconscious; Where characters are drawn in
  M1 puts the family in beats 1 to 5; old John's note names the family he rides past. Narration
  columns and ink unchanged. No variable, writer or tag row changed.
- 2026-12-07: intro stills, owner addition after round 3 (#66, comment 7491828932): in beats 3
  and 4 the family lies next to the cart, not under it or under the tarp (storyboard rows 3 and 4);
  in beat 5 the children are up first, Lili and Dani kneeling, Mira still lying (row 5); the 12+
  line says "nothing lies over a face like a sheet". Narration columns and ink unchanged. No
  variable, writer or tag row changed.
- 2026-12-07: intro stills round 6 (#66, owner question in comment 7497767168): in beats 3 and 4
  Mira lies face up with open, dazed eyes (the 12+ line no longer hides her face until beat 5);
  row 5 keeps the children up first while Mira still lies. Narration columns and ink unchanged:
  "Mira opens her eyes" reads as her coming round. No variable, writer or tag row changed.
- 2026-12-09: the lodge hole moves from the roof to the wall (#81, owner revisions of 2026-12-08 and
  2026-12-09): the lodge cue reads "Grey light seeps through the hole, and cold air pours in with
  it." and Dani's "The lodge has a second window!"; section 2, the `cabin` places row (`wall_hole`
  and the three `detail_patch_` groups by `mg_patch`), the `lodge`, `slot.patch` and
  `leave.one_more_day` knot rows, the `warmth` and `mg_patch` rows, the tutorial rows `slot_costs`
  and `night_cost`, the patch choice, the night line, Lili's line, section 6, N6, the patch inputs
  (with the fair band staging: Mira on the bench chest, Lili on the floor) and the `# target` values
  now name the hole in the wall; section 3 says "stove and patch tasks". Mira climbs on the bench
  chest, not onto the roof. The manor roofs, the phase 2 hall roof hole and the older entries stay.
  No character, variable or tag added.
- 2026-12-09: cart wording matches the tilted cart (#83): the `cart` knot and `slot.trunk_walk`
  say the cart leans crooked with its front wheel up on the rock (HU „ferdén áll”), not that it
  lies on its side; Lili and Dani are right beside Mira (named in EN and HU) rather than sitting
  up; the long cart and trunk_walk lines are split in two for the phone. Premise and Intro
  storyboard unchanged (done in #66). No character, variable or tag added.
- 2026-12-10: the Hungarian cart wording matches the tilted cart (#91): intro line 2 says
  „megbillen” instead of „felborul” (overturns), here in Intro storyboard beat 2 too, and the Stay
  line says „megdőlt szekérre” instead of „felborult szekérre”. The English story keeps "tips" and
  "tipped cart". No variable, writer or tag row changed.
- 2026-12-10: intro scene player (#19): `# cutscene: intro_crash` is supported; the five stills play
  with the five lines and never replace them. Intro storyboard has the reading times, the motion
  intent and the one-white rule. No story text, variable or tag value changed.
- 2026-12-11: the family stays in the picture (#19, owner feedback from the playtest): intro picture
  5 no longer fades out after line 5. It stays over `cart_camp` through the cart lines and P0-1 and
  leaves when P0-1 is answered, also after Skip, with reduced motion and after a reload on P0-1
  (Intro storyboard, Phase 0 beats 0 and 1, Characters, The dog, Tags). The transitions add at most
  2.9 s, without the end fade. No story text, variable or tag value changed, no new art or string.
- 2026-12-11, #103 and #104 (owner chat; BA decisions on #103, #104 and #106; tags and text
  delivered with #106): the family on every Phase 0 picture where it is logical (replaces #20
  decision 2 a), five poses, Patch in the pictures once ours, the family from behind at the gate;
  the hand-over after P0-1 sequential, picture 5 never waits; the `cast` tag on 33 lines with the
  conditional Patch entries `{dog == "ours": dog}` and, at supper, `{dog == "ours": dog_sleep}`
  (Patch asleep in the nights, #114, owner decision of 2026-12-11 evening); the look read when ink
  reaches the tagged line, kept when only Patch joins; look and light independent in the story
  pictures; `wood_path` also for rest and play and the goodbye. No story text or variable changed.
- 2026-12-21, #108: the family stays through a reload (same figures, pose and look, no fade), the
  hand-over from picture 5 is sequential in the game too, and a screen reader hears one sentence for
  the figures drawn (eight `scene.cast.*` strings, EN and HU). Changed here: Characters, Timeline,
  Phase 0 beat 1, The dog, Intro storyboard, Tags. No story text, variable or tag changed.
- 2026-12-22, #76: the world light and the detail groups by `hope` band. Changed here: the intro of
  Places and scene values (the M1 pictures are shown) and the `hope` bullet of Which variable drives
  which visual (the light answers from the first line of its step). No story text, variable or tag
  changed.
- 2026-12-22, #76 (owner answer, option D): the low light inside (`cabin`, `cabin_loft`) is the same
  room as steady with less light; foggy and washed-out is for outside only. Changed here: the `hope`
  bullet of Which variable drives which visual. No story text, variable or tag changed.
- 2026-12-23, #160: the supper line for `food` 0 says that the barley comes from the lodge's old
  stores, in EN and HU, and names nothing the cabin picture draws, so it fits every `hope` band.
  Changed here: the food cost rule, Reachability (Picture and text) and Phase 0, section 5. No
  choice, variable, cost or tag changed.
- 2026-12-23, #89: the cabin picture shows the patch by `mg_patch`, and all three patches are
  redrawn as one set (owner decision, version C): good a neat frame with one diagonal brace, fair
  four crooked boards over a belly, poor torn, folded cloth with a gap and a drip. Changed here:
  Phase 0, section 2, and the fair band in Minigame hooks, Patch. No story text, variable or tag
  changed.
- 2026-12-24, #166: the cabin picture shows the stove by `mg_fire`. All four states have the same
  round door (owner decision, direction C): cold and shut, poor embers with smoke and soot, fair one
  small flame, good a big flame. Changed here: the `cabin` row, the `mg_fire` row, Minigame
  hooks, Fire (the picture for each lodge band), the `leave.forced` row and the writing rules (a lit
  stove stays lit). No story text, variable or tag changed.
- 2026-12-31, #21: the fire round is built. Minigame hooks get the rule on result texts (both
  rounds), the two ways to blow, who is in the round (only Mira, her existing drawing set low, no
  new pose) and the result texts with their end pictures. A minigame round start no longer reads the
  character look: a round shows the held cast look. Changed here: Characters, Which variable drives
  which visual, Reachability (the numbers for rounds are scores at the round start, not the look on
  show) and Minigame hooks. No story text, variable or tag changed.
- 2026-12-31, #165: the lead-in lines of the patch. Both now name a hammer and nails, and without
  the trunk Mira nails an old sack over a mat of pine boughs and moss (owner decision and approved
  words, 2026-12-23, EN and HU), so the patch is cloth on both paths. Changed here: the `cabin`
  place row, the `trunk` row, Phase 0 section 3 (the patch row), Minigame hooks, Patch (the round,
  who is in it, the sack, the board strips, one hammer per playthrough, the result texts) and the
  `slot.patch` row. No choice, variable or tag changed.
