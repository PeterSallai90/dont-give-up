var e={inkVersion:21,root:[[{"->":`intro`},[`done`,{"#f":5,"#n":`g-0`}],null],`done`,{intro:[`^Hó hull a keskeny erdei útra. Egy lovas szekér nyikorog előre. `,`#`,`^scene: wood_road `,`/#`,`#`,`^cutscene: intro_crash`,`/#`,`
`,`^A hó alatt egy szikla lapul. A szekér felborul, és minden elfehéredik.`,`
`,`^Messze, a fák között farkasok üvöltenek. A kocsis megdermed.`,`
`,`^Kifogja a lovat, és elvágtat. A falka utána iramodik, az üvöltés elhalkul.`,`
`,`^Mira kinyitja a szemét. Lili. Dani. Tudja a nevüket. Mást semmit.`,`
`,{"->":`cart`},{"#f":1}],cart:[[`^A szekér az oldalán fekszik a hóban. A kocsis eltűnt, és vele a ló is. `,`#`,`^scene: cart_camp`,`/#`,`
`,`^Lili és Dani felülnek mellette, csupa hó mindkettő, és pislognak. Senkinek sem esett baja.`,`
`,`^A fény már kékbe fordul.`,`
`,`^Lili: „Anya? Most mi lesz?”`,`
`,`ev`,`str`,`^„A szekérnél maradunk. Valaki majd jön.”`,`/str`,`/ev`,{"*":`.^.c-0`,flg:4},`ev`,`str`,`^„Sötétedés előtt fedelet keresünk.”`,`/str`,`/ev`,{"*":`.^.c-1`,flg:4},{"c-0":[`^ `,{"->":`cart.stay`},`
`,{"#f":5}],"c-1":[`^ `,{"->":`cart.explore`},`
`,{"#f":5}]}],{stay:[`ev`,`str`,`^cart`,`/str`,`/ev`,{"VAR=":`camp`,re:!0},`^Mira ráhúzza a ponyvát a felborult szekérre, és menedéket rak össze alatta.`,`
`,`ev`,!0,`/ev`,{"VAR=":`trunk`,re:!0},`ev`,{"^var":`food`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Az utazóládában takarókat, kenyeret, egy lámpást és egy üveg mézet találnak.`,`
`,`ev`,{"^var":`memory`,ci:-1},1,5,{"f()":`change`},`pop`,`/ev`,`
`,`^A fogantyún csomagcímke lóg. Lili felolvassa: „Pacsirtadomb.”`,`
`,`^Senki sem tudja, mit jelent. Mira azért zsebre teszi.`,`
`,`^A lámpás fényénél mesélni kezd, és menet közben találja ki a mesét. Dani a közepén elalszik.`,`
`,`ev`,{"^var":`warmth`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,`ev`,{"^var":`hope`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Nem jön vissza senki. Hosszú és hideg az éjszaka.`,`
`,`^Messze valami egyszer felvonít, aztán újra csend van az erdőben. A gyerekek átalusszák.`,`
`,`^Reggel egy ösvényen indulnak el a fák között. `,`#`,`^scene: wood_path`,`/#`,`
`,{"->":`lodge`},{"#f":1}],explore:[`ev`,`str`,`^wood`,`/str`,`/ev`,{"VAR=":`camp`,re:!0},`^Mira kézen fogja Danit.`,`
`,`^Mira: „Lili, neked van a legjobb szemed. Te mutatod az utat.”`,`
`,`ev`,{"^var":`trust`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Keskeny ösvényen indulnak el a fenyők között. `,`#`,`^scene: wood_path`,`/#`,`
`,`^Alkonyatkor Lili megáll, és előremutat. A fák között egy ajtó fölé pacsirtát faragtak.`,`
`,`^Lili: „Anya, nézd! Egy ház!”`,`
`,`ev`,{"^var":`hope`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Fedél sötétedés előtt. Dani akkorát ujjong, hogy lehull a hó egy ágról.`,`
`,{"->":`lodge`},{"#f":1}],"#f":1}],lodge:[`ev`,{"VAR?":`camp`},`str`,`^cart`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Délre egy kis vadászlakhoz érnek. Az ajtó fölé pacsirtát faragtak.`,`
`,{"->":`lodge.9`},null]}],[{"->":`.^.b`},{b:[`
`,`^Az utolsó fénynél nyikorogva kinyílik az ajtó.`,`
`,{"->":`lodge.9`},null]}],`nop`,`
`,`^Bent por, hideg kályha, egy lyuk a tetőn, egy fásláda és egy padláda. `,`#`,`^scene: cabin`,`/#`,`
`,`^A falon régi térkép lóg: rajta ez a vadászlak egy kis pacsirtával, egy völgybe vezető ösvény és egy nagy ház, nagyjából kétórányi járásra.`,`
`,`^A térképen kifakult a felirat. A nevet senki sem tudja kiolvasni.`,`
`,`^Mira gondolkodás nélkül megnézi a kályhát, a kéményt és a fásládát.`,`
`,`^Mira: „A kezem emlékszik arra, amire én nem.”`,`
`,{"->":`day.first`},{"#f":1}],day:[{"->":`.^.first`},{first:[`ev`,{"VAR?":`camp`},`str`,`^wood`,`/str`,`==`,`/ev`,{"->t->":`slot.menu`},`ev`,{"VAR?":`camp`},`str`,`^cart`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`ev`,{"VAR?":`mg_fire`},`str`,`^`,`/str`,`==`,{"VAR?":`mg_patch`},`str`,`^`,`/str`,`==`,`&&`,`/ev`,{"->t->":`slot.menu`},{"->":`.^.^.^.16`},null]}],`nop`,`
`,{"->":`dog_chance`},{"#f":1}],"#f":1}],slot:[{menu:[{"temp=":`tasks_only`},[`ev`,{"CNT?":`slot.costs_hint`},`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Mira körülnéz. Mi legyen a következő?`,`
`,{"->":`.^.^.^.5`},null]}],[{"->":`.^.b`},{b:[`
`,{"->t->":`slot.costs_hint`},{"->":`.^.^.^.5`},null]}],`nop`,`
`,`ev`,`str`,`^A kályha begyújtása`,`/str`,{"VAR?":`mg_fire`},`str`,`^`,`/str`,`==`,`/ev`,{"*":`.^.c-0`,flg:5},`ev`,`str`,`^A tetőlyuk befoltozása`,`/str`,{"VAR?":`mg_patch`},`str`,`^`,`/str`,`==`,`/ev`,{"*":`.^.c-1`,flg:5},`ev`,`str`,`^Gyűjtögetés az erdőben`,`/str`,{"VAR?":`tasks_only`},`!`,{"CNT?":`slot.forage`},`!`,`&&`,`/ev`,{"*":`.^.c-2`,flg:5},`ev`,`str`,`^A padlás felfedezése`,`/str`,{"VAR?":`tasks_only`},`!`,{"CNT?":`slot.loft`},`!`,`&&`,`/ev`,{"*":`.^.c-3`,flg:5},`ev`,`str`,`^Pihenés és játék`,`/str`,{"VAR?":`tasks_only`},`!`,{"CNT?":`slot.rest_play`},`!`,`&&`,`/ev`,{"*":`.^.c-4`,flg:5},{"c-0":[`^ `,{"->":`slot.fire`},`
`,{"#f":5}],"c-1":[`^ `,{"->":`slot.patch`},`
`,{"#f":5}],"c-2":[`^ `,{"->":`slot.forage`},`
`,{"#f":5}],"c-3":[`^ `,{"->":`slot.loft`},`
`,{"#f":5}],"c-4":[`^ `,{"->":`slot.rest_play`},`
`,{"#f":5}]}],{"#f":1}],costs_hint:[`^Mira feltűri az ingujját. Hol kezdje? `,`#`,`^tutorial: slot_costs`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],fire:[`^Mira letérdel a hideg kályha elé.`,`
`,`^A fásládában száraz a fa. `,`#`,`^minigame: fire`,`/#`,`
`,{"->":`slot.fire_band`},{"#f":1}],fire_band:[`ev`,{"VAR?":`mg_fire`},`/ev`,[`du`,`ev`,`str`,`^good`,`/str`,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`ev`,{"^var":`warmth`,ci:-1},3,10,{"f()":`change`},`pop`,`/ev`,`
`,`ev`,{"^var":`hope`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^A kályha azonnal lángra kap, és úgy dorombol, mint egy kis, elégedett medve.`,`
`,{"->":`.^.^.^.7`},null]}],[`du`,`ev`,`str`,`^fair`,`/str`,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`ev`,{"^var":`warmth`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`ev`,{"^var":`trust`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^A tűz kitart, de csak ha valaki eteti.`,`
`,`^Lili: „Majd én. Te ülj le.”`,`
`,{"->":`.^.^.^.7`},null]}],[`du`,`ev`,`str`,`^poor`,`/str`,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`ev`,{"^var":`hope`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Füst tölti meg a szobát. Mira kormos arccal bukkan elő, Lili pedig addig nevet, amíg csuklani nem kezd.`,`
`,{"->":`.^.^.^.7`},null]}],`pop`,`nop`,`
`,`ev`,{"CNT?":`slot.band_hint`},`!`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,{"->t->":`slot.band_hint`},{"->":`.^.^.^.14`},null]}],`nop`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],patch:[`ev`,{"VAR?":`trunk`},`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Mira előveszi az utazóládából a szekérponyvát és egy kalapácsot.`,`
`,{"->":`.^.^.^.5`},null]}],[{"->":`.^.b`},{b:[`
`,`^Mira fenyőágat és mohát gyűjt az ajtó előtt.`,`
`,{"->":`.^.^.^.5`},null]}],`nop`,`
`,`^Felmászik a tetőre. `,`#`,`^minigame: patch`,`/#`,`
`,{"->":`slot.patch_band`},{"#f":1}],patch_band:[`ev`,{"VAR?":`mg_patch`},`/ev`,[`du`,`ev`,`str`,`^good`,`/str`,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`ev`,{"^var":`warmth`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`ev`,{"^var":`hope`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^A folt szorosan tart. Egyetlen hópehely sem jut be.`,`
`,{"->":`.^.^.^.7`},null]}],[`du`,`ev`,`str`,`^fair`,`/str`,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`ev`,{"^var":`warmth`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`ev`,{"^var":`trust`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^A folt kicsit megereszkedik. Mira és Lili együtt tartják, amíg meg nem köt.`,`
`,{"->":`.^.^.^.7`},null]}],[`du`,`ev`,`str`,`^poor`,`/str`,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`ev`,{"^var":`hope`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^A folt megereszkedik és csöpög. Dani elnevezi a csöpögést Gézának.`,`
`,{"->":`.^.^.^.7`},null]}],`pop`,`nop`,`
`,`ev`,{"CNT?":`slot.band_hint`},`!`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,{"->t->":`slot.band_hint`},{"->":`.^.^.^.14`},null]}],`nop`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],band_hint:[`^Mira leporolja a kezét. `,`#`,`^tutorial: band_result`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],forage:[`^Mira kosarat vesz a karjára, és kimegy az erdőbe. `,`#`,`^scene: wood_clearing`,`/#`,`
`,`^Pirosan világít a csipkebogyó a hóban. Egy öreg tönk alatt egy mókus egész mogyorókincset rejtett el.`,`
`,`ev`,{"^var":`food`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Mira: „Bocs, mókus. A felét itt hagyjuk neked.”`,`
`,`^Tele kosárral ér haza. `,`#`,`^scene: cabin`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],loft:[`^Lili felmászik a létrán a padlásra. `,`#`,`^scene: cabin_loft `,`/#`,`#`,`^pov: lili`,`/#`,`
`,`^Egy fénycsíkban por táncol. Alatta egy régi vendégkönyv hever.`,`
`,`^Az utolsó bejegyzés évekkel ezelőtti: rövid köszönet a vadászlaknak, gondos, régimódi kézírással, alatta csak egy Á betű.`,`
`,`^Lili hangosan felolvassa: „Hó a fenyőkön, tűz a kályhában. Köszönöm, öreg vadászlak.”`,`
`,`ev`,{"^var":`memory`,ci:-1},1,5,{"f()":`change`},`pop`,`/ev`,`
`,`ev`,{"^var":`trust`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Lili: „Anya, el tudom olvasni a folyóírást. Valaki egész oldalakat másoltatott le velem. Érzem az ujjaimban.”`,`
`,`^Mira: „Akkor mindkettőnknek ügyes a keze.”`,`
`,`^Lili a hóna alatt a könyvvel mászik le. `,`#`,`^scene: cabin `,`/#`,`#`,`^pov: mira`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],rest_play:[`^Dani: „A pihenés azt jelenti, hogy játszunk. Ezt mindenki tudja.” `,`#`,`^pov: dani`,`/#`,`
`,`^Hóembert építenek az ajtó mellé. Tobozorrot kap és nagyon komoly arcot.`,`
`,`ev`,{"^var":`hope`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Dani: „Ő a vadászlak nagypapája. Ő vigyáz mindenre.”`,`
`,`^Kipirult arccal jönnek be, és a vadászlak már nem tűnik olyan üresnek. `,`#`,`^pov: mira`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],"#f":1}],dog_chance:[[`^Vacsora előtt fát hoznak a fáskamrából.`,`
`,`^Egy sovány kutya figyel a fáskamra alól. Az egyik szeme egy sötét foltban ül.`,`
`,`^Dani: „Anya, megkaphatja a kenyérhéjamat? Nagyon nézi.”`,`
`,`ev`,`str`,`^„Add oda neki a kenyérhéjadat, Dani.”`,`/str`,`/ev`,{"*":`.^.c-0`,flg:4},`ev`,`str`,`^„Tartsd meg a kenyérhéjadat, Dani. Ma este nekünk is kell a kenyér.”`,`/str`,`/ev`,{"*":`.^.c-1`,flg:4},{"c-0":[`^ `,{"->":`.^.^.^.share`},`
`,{"#f":5}],"c-1":[`^ `,{"->":`.^.^.^.refuse`},`
`,{"#f":5}]}],{share:[`ev`,{"f()":`food_cost`},`pop`,`/ev`,`
`,`ev`,`str`,`^ours`,`/str`,`/ev`,{"VAR=":`dog`,re:!0},`ev`,{"^var":`dog_care`,ci:-1},4,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Mira: „Jól van. Csak lassan, hogy meg ne ijedjen.”`,`
`,`^A kutya olyan udvariasan veszi el a kenyérhéjat, mint egy úriember.`,`
`,`^Dani: „Folt van a szemén, mint egy kalóznak. Ő lesz Foltos!”`,`
`,{"->":`night`},{"#f":1}],refuse:[`ev`,{"^var":`hope`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Mira: „Ma este még nem, kicsim. Előbb nézzük meg, mit találunk.”`,`
`,`^Dani: „Szia, kutya. Ne menj messzire.”`,`
`,`^A kutya összegömbölyödik a fáskamra alatt, épp olyan közel, hogy lássa őket.`,`
`,`^Lili: „Vigyáz ránk. Lett egy éjjeliőrünk, ráadásul ingyen.”`,`
`,`^Dani a ruhaujjába kuncog.`,`
`,{"->":`night`},{"#f":1}],"#f":1}],night:[`^Beesteledik a vadászlakban. `,`#`,`^tutorial: night_cost`,`/#`,`
`,`ev`,{"VAR?":`food`},0,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Vacsorára híg árpakása a polcon álló bödönből. Épp hogy jóllaknak.`,`
`,{"->":`night.12`},null]}],[{"->":`.^.b`},{b:[`
`,`^A padládán osztják el a vacsorát, lassan, hogy tovább tartson.`,`
`,{"->":`night.12`},null]}],`nop`,`
`,`ev`,{"f()":`food_cost`},`pop`,`/ev`,`
`,`ev`,{"VAR?":`hope`},2,`<=`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^A gyerekek szó nélkül esznek.`,`
`,`^Mira: „Holnap belakjuk ezt a helyet, sarokról sarokra.”`,`
`,`^Lili a vállára hajtja a fejét. Dani a ruhaujjába kapaszkodik.`,`
`,{"->":`night.26`},null]}],[{"->":`.^.b`},{b:[`
`,`^Dani: „Holnap megszámolom az összes pókot a házban.”`,`
`,`^Lili: „Akkor egész héten fent leszel.”`,`
`,{"->":`night.26`},null]}],`nop`,`
`,`ev`,{"CNT?":`slot.forage`},{"VAR?":`mg_patch`},`str`,`^`,`/str`,`==`,`&&`,{"CNT?":`.^.rose_hips`},`!`,`&&`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,{"->t->":`night.rose_hips`},{"->":`night.41`},null]}],`nop`,`
`,`ev`,{"VAR?":`mg_patch`},`str`,`^`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`ev`,{"^var":`warmth`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^A lyuk a tetőn egész éjjel fütyül. Kabátban alszanak.`,`
`,{"->":`night.51`},null]}],`nop`,`
`,`ev`,{"VAR?":`mg_fire`},`str`,`^`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`ev`,{"^var":`warmth`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^A kályha hideg marad. Három orr, egy takaró.`,`
`,{"->":`night.61`},null]}],`nop`,`
`,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Foltos keresztben alszik az ajtó előtt, orrát Dani csizmáján pihenteti.`,`
`,{"->":`night.72`},null]}],[{"->":`.^.b`},{b:[`
`,`^A fáskamra alatt nagyot sóhajt álmában a sovány kutya. Dani jó éjszakát suttog neki.`,`
`,{"->":`night.72`},null]}],`nop`,`
`,[`ev`,{"VAR?":`warmth`},2,`<=`,`/ev`,{"->":`.^.b`,c:!0},{b:[`
`,`^Egy kupacban alszanak, minden kabát alatt.`,`
`,{"->":`night.77`},null]}],[`ev`,{"VAR?":`warmth`},5,`<=`,`/ev`,{"->":`.^.b`,c:!0},{b:[`
`,`^A vadászlak recseg a fagyban. Senkinek sem meleg a lábujja, de senki sem panaszkodik.`,`
`,{"->":`night.77`},null]}],[{"->":`.^.b`},{b:[`
`,`^Dani álmában lerúgja a takarót. Meleg van a vadászlakban.`,`
`,{"->":`night.77`},null]}],`nop`,`
`,`ev`,{"^var":`cabin_days`,ci:-1},1,4,{"f()":`change`},`pop`,`/ev`,`
`,{"->":`morning`},{rose_hips:[`^Lili: „Csipkebogyó vacsorára, a plafon helyén meg egy lyuk.”`,`
`,`^Mira: „A csipkebogyót választottuk. Ma éjjel zokniban fizetünk érte.”`,`
`,`^Dani: „Rajtam négy van!”`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],"#f":1}],morning:[`^Csendesen virrad a vadászlakban. Odakint kéken, mozdulatlanul fekszik a hó.`,`
`,`end`,{"#f":1}],change:[{"temp=":`top`},{"temp=":`amount`},{"temp=":`value`},`ev`,0,{"VAR?":`top`},{"VAR?":`value`},{"VAR?":`amount`},`+`,`MIN`,`MAX`,`/ev`,{"temp=":`value`,re:!0},`
`,{"#f":1}],food_cost:[`ev`,{"VAR?":`food`},0,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`ev`,{"^var":`hope`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,{"->":`.^.^.^.7`},null]}],[{"->":`.^.b`},{b:[`
`,`ev`,{"^var":`food`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,{"->":`.^.^.^.7`},null]}],`nop`,`
`,{"#f":1}],"global decl":[`ev`,3,{"VAR=":`warmth`},1,{"VAR=":`food`},2,{"VAR=":`hope`},5,{"VAR=":`trust`},0,{"VAR=":`memory`},`str`,`^`,`/str`,{"VAR=":`camp`},!1,{"VAR=":`trunk`},0,{"VAR=":`cabin_days`},`str`,`^none`,`/str`,{"VAR=":`dog`},0,{"VAR=":`dog_care`},`str`,`^`,`/str`,{"VAR=":`mg_fire`},`str`,`^`,`/str`,{"VAR=":`mg_patch`},`/ev`,`end`,null],"#f":1}],listDefs:{}};export{e as default};
//# sourceMappingURL=story.hu-b-ursxD3.js.map