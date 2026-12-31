var e={inkVersion:21,root:[[{"->":`intro`},[`done`,{"#f":5,"#n":`g-0`}],null],`done`,{intro:[`^Hó hull a keskeny erdei útra. Egy lovas szekér nyikorog előre. `,`#`,`^scene: wood_road `,`/#`,`#`,`^cutscene: intro_crash`,`/#`,`
`,`^A hó alatt egy szikla lapul. A szekér megbillen, és minden elfehéredik.`,`
`,`^Messze, a fák között farkasok üvöltenek. A kocsis megdermed.`,`
`,`^Kifogja a lovat, és elvágtat. A falka utána iramodik, az üvöltés elhalkul.`,`
`,`^Mira kinyitja a szemét. Lili. Dani. Tudja a nevüket. Mást semmit.`,`
`,{"->":`cart`},{"#f":1}],cart:[[`^A szekér ferdén áll a hóban, az első kereke fennakadt a sziklán. `,`#`,`^scene: cart_camp`,`/#`,`
`,`^A kocsis eltűnt, és vele a ló is.`,`
`,`^Lili és Dani ott vannak Mira mellett, csupa hó mindkettő, és pislognak. Senkinek sem esett baja.`,`
`,`^A fény már kékbe fordul.`,`
`,`^Lili: „Anya? Most mi lesz?”`,`
`,`ev`,`str`,`^„A szekérnél maradunk. Valaki majd jön.”`,`/str`,`/ev`,{"*":`.^.c-0`,flg:4},`ev`,`str`,`^„Sötétedés előtt fedelet keresünk.”`,`/str`,`/ev`,{"*":`.^.c-1`,flg:4},{"c-0":[`^ `,{"->":`cart.stay`},`
`,{"#f":5}],"c-1":[`^ `,{"->":`cart.explore`},`
`,{"#f":5}]}],{stay:[`ev`,`str`,`^cart`,`/str`,`/ev`,{"VAR=":`camp`,re:!0},`^Mira ráhúzza a ponyvát a megdőlt szekérre, és menedéket rak össze alatta. `,`#`,`^cast: mira lili dani`,`/#`,`
`,`ev`,!0,`/ev`,{"VAR=":`trunk`,re:!0},`ev`,{"^var":`food`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Az utazóládában takarókat, kenyeret, egy lámpást és egy üveg mézet találnak.`,`
`,`ev`,{"^var":`memory`,ci:-1},1,5,{"f()":`change`},`pop`,`/ev`,`
`,`^A fogantyún csomagcímke lóg. Lili felolvassa: „Pacsirtadomb.” `,`#`,`^cast: mira lili_tag dani`,`/#`,`
`,`^Senki sem tudja, mit jelent. Mira azért zsebre teszi. `,`#`,`^cast: mira lili dani`,`/#`,`
`,`^A lámpás fényénél mesélni kezd, és menet közben találja ki a mesét. Dani a közepén elalszik. `,`#`,`^cast: family_huddle`,`/#`,`
`,`ev`,{"^var":`warmth`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,`ev`,{"^var":`hope`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Nem jön vissza senki. Hosszú és hideg az éjszaka.`,`
`,`^Messze valami egyszer felvonít, aztán újra csend van az erdőben. A gyerekek átalusszák.`,`
`,`^Reggel egy ösvényen indulnak el a fák között. `,`#`,`^scene: wood_path `,`/#`,`#`,`^cast: family_walk`,`/#`,`
`,{"->":`lodge`},{"#f":1}],explore:[`ev`,`str`,`^wood`,`/str`,`/ev`,{"VAR=":`camp`,re:!0},`^Mira kézen fogja Danit. `,`#`,`^cast: mira lili dani`,`/#`,`
`,`^Mira: „Lili, neked van a legjobb szemed. Te mutatod az utat.”`,`
`,`ev`,{"^var":`trust`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Keskeny ösvényen indulnak el a fenyők között. `,`#`,`^scene: wood_path `,`/#`,`#`,`^cast: family_walk`,`/#`,`
`,`^Alkonyatkor Lili megáll, és előremutat. A fák között egy ajtó fölé pacsirtát faragtak.`,`
`,`^Lili: „Anya, nézd! Egy ház!”`,`
`,`ev`,{"^var":`hope`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Fedél sötétedés előtt. Dani akkorát ujjong, hogy lehull a hó egy ágról.`,`
`,{"->":`lodge`},{"#f":1}],"#f":1}],lodge:[`ev`,{"VAR?":`camp`},`str`,`^cart`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Délre egy kis vadászlakhoz érnek. Az ajtó fölé pacsirtát faragtak.`,`
`,{"->":`lodge.9`},null]}],[{"->":`.^.b`},{b:[`
`,`^Az utolsó fénynél nyikorogva kinyílik az ajtó.`,`
`,{"->":`lodge.9`},null]}],`nop`,`
`,`^Bent por, hideg kályha, egy lyuk a falon, egy fásláda és egy padláda. `,`#`,`^scene: cabin `,`/#`,`#`,`^cast: mira lili dani`,`/#`,`
`,`^A lyukon szürke fény szűrődik be, és ömlik be rajta a hideg.`,`
`,`^Dani: „Itt egy második ablak is van!”`,`
`,`^A falon régi térkép lóg: rajta ez a vadászlak egy kis pacsirtával, egy völgybe vezető ösvény és egy nagy ház, nagyjából kétórányi járásra.`,`
`,`^A térképen kifakult a felirat. A nevet senki sem tudja kiolvasni.`,`
`,`^Mira gondolkodás nélkül megnézi a kályhát, a kéményt és a fásládát.`,`
`,`^Mira: „A kezem emlékszik arra, amire én nem.”`,`
`,{"->":`day.first`},{"#f":1}],day:[{"->":`.^.first`},{first:[`ev`,{"VAR?":`camp`},`str`,`^wood`,`/str`,`==`,`/ev`,{"->t->":`slot.menu`},`ev`,{"VAR?":`camp`},`str`,`^cart`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`ev`,{"VAR?":`mg_fire`},`str`,`^`,`/str`,`==`,{"VAR?":`mg_patch`},`str`,`^`,`/str`,`==`,`&&`,`/ev`,{"->t->":`slot.menu`},{"->":`.^.^.^.16`},null]}],`nop`,`
`,{"->":`dog_chance`},{"#f":1}],next:[`ev`,!1,`/ev`,{"->t->":`slot.menu`},{"->":`night`},{"#f":1}],"#f":1}],slot:[{menu:[{"temp=":`tasks_only`},[`ev`,{"CNT?":`slot.costs_hint`},`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Mira körülnéz. Mi legyen a következő?`,`
`,{"->":`.^.^.^.5`},null]}],[{"->":`.^.b`},{b:[`
`,{"->t->":`slot.costs_hint`},{"->":`.^.^.^.5`},null]}],`nop`,`
`,`ev`,`str`,`^A kályha begyújtása`,`/str`,{"VAR?":`mg_fire`},`str`,`^`,`/str`,`==`,`/ev`,{"*":`.^.c-0`,flg:5},`ev`,`str`,`^A fal befoltozása`,`/str`,{"VAR?":`mg_patch`},`str`,`^`,`/str`,`==`,`/ev`,{"*":`.^.c-1`,flg:5},`ev`,`str`,`^Séta vissza a szekérhez`,`/str`,{"VAR?":`tasks_only`},`!`,{"VAR?":`trunk`},`!`,`&&`,`/ev`,{"*":`.^.c-2`,flg:5},`ev`,`str`,`^Gyűjtögetés az erdőben`,`/str`,{"VAR?":`tasks_only`},`!`,{"CNT?":`slot.forage`},`!`,`&&`,`/ev`,{"*":`.^.c-3`,flg:5},`ev`,`str`,`^A padlás felfedezése`,`/str`,{"VAR?":`tasks_only`},`!`,{"CNT?":`slot.loft`},`!`,`&&`,`/ev`,{"*":`.^.c-4`,flg:5},`ev`,`str`,`^Pihenés és játék`,`/str`,{"VAR?":`tasks_only`},`!`,`/ev`,{"*":`.^.c-5`,flg:5},{"c-0":[`^ `,{"->":`slot.fire`},`
`,{"#f":5}],"c-1":[`^ `,{"->":`slot.patch`},`
`,{"#f":5}],"c-2":[`^ `,{"->":`slot.trunk_walk`},`
`,{"#f":5}],"c-3":[`^ `,{"->":`slot.forage`},`
`,{"#f":5}],"c-4":[`^ `,{"->":`slot.loft`},`
`,{"#f":5}],"c-5":[`^ `,{"->":`slot.rest_play`},`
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
`,`^Mira előveszi az utazóládából a szekérponyvát, egy kalapácsot és néhány szöget.`,`
`,{"->":`.^.^.^.5`},null]}],[{"->":`.^.b`},{b:[`
`,`^Mira fenyőágakat köt össze, és mohával tömi ki. A padládában talál egy kalapácsot, szögeket és egy régi zsákot, amit rászögezhet.`,`
`,{"->":`.^.^.^.5`},null]}],`nop`,`
`,`^A padládát a lyuk alá húzza, és felmászik rá. `,`#`,`^minigame: patch`,`/#`,`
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
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],trunk_walk:[`^Mindhárman együtt sétálnak vissza az ösvényen a szekérhez. `,`#`,`^scene: cart_camp `,`/#`,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.14`},null]}],`nop`,`/#`,`
`,`^Nappal az erdő csak erdő.`,`
`,`^A szekér ott áll ferdén, ahol hagyták, mélyen a friss hóban.`,`
`,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Foltos hol előreszalad, hol visszafut hozzájuk.`,`
`,{"->":`.^.^.^.29`},null]}],`nop`,`
`,`ev`,{"^var":`food`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Az utazóládában takarókat, kenyeret, egy lámpást és egy üveg mézet találnak.`,`
`,`ev`,{"^var":`memory`,ci:-1},1,5,{"f()":`change`},`pop`,`/ev`,`
`,`^A fogantyún csomagcímke lóg. Lili felolvassa: „Pacsirtadomb.” `,`#`,`^cast: mira lili_tag dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.60`},null]}],`nop`,`/#`,`
`,`^Senki sem tudja, mit jelent. Mira azért zsebre teszi. `,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.74`},null]}],`nop`,`/#`,`
`,`ev`,!0,`/ev`,{"VAR=":`trunk`,re:!0},`^Az utazóládát a szekérponyvára kötik, és úgy húzzák haza, mint egy szánkót. Dani az első emelkedőig a tetején utazik.`,`
`,`^Sötétedés előtt visszaérnek a vadászlakhoz. `,`#`,`^scene: cabin `,`/#`,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.97`},null]}],`nop`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],forage:[`^Mira kosarat vesz a karjára, és kimegy az erdőbe. `,`#`,`^scene: wood_clearing `,`/#`,`#`,`^cast: mira_basket`,`/#`,`
`,`^Pirosan világít a csipkebogyó a hóban. Egy öreg tönk alatt egy mókus egész mogyorókincset rejtett el.`,`
`,`ev`,{"^var":`food`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Mira: „Bocs, mókus. A felét itt hagyjuk neked.”`,`
`,`^Tele kosárral ér haza. `,`#`,`^scene: cabin `,`/#`,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.34`},null]}],`nop`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],loft:[`^Lili felmászik a létrán a padlásra. `,`#`,`^scene: cabin_loft `,`/#`,`#`,`^pov: lili `,`/#`,`#`,`^cast: lili`,`/#`,`
`,`^Egy fénycsíkban por táncol. Alatta egy régi vendégkönyv hever.`,`
`,`^Az utolsó bejegyzés évekkel ezelőtti: rövid köszönet a vadászlaknak, gondos, régimódi kézírással, alatta csak egy Á betű. `,`#`,`^cast: lili_reading`,`/#`,`
`,`^Lili hangosan felolvassa: „Hó a fenyőkön, tűz a kályhában. Köszönöm, öreg vadászlak.”`,`
`,`ev`,{"^var":`memory`,ci:-1},1,5,{"f()":`change`},`pop`,`/ev`,`
`,`ev`,{"^var":`trust`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Lili: „Anya, el tudom olvasni a folyóírást. Valaki egész oldalakat másoltatott le velem. Érzem az ujjaimban.”`,`
`,`^Mira: „Akkor mindkettőnknek ügyes a keze.”`,`
`,`^Lili a hóna alatt a könyvvel mászik le. `,`#`,`^scene: cabin `,`/#`,`#`,`^pov: mira `,`/#`,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.57`},null]}],`nop`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],rest_play:[`^Dani: „A pihenés azt jelenti, hogy játszunk. Ezt mindenki tudja.” `,`#`,`^pov: dani`,`/#`,`
`,`ev`,{"VAR?":`cabin_days`},`/ev`,[`du`,`ev`,0,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^Hóembert építenek az ajtó mellé. Tobozorrot kap és nagyon komoly arcot. `,`#`,`^scene: wood_path `,`/#`,`#`,`^cast: mira lili dani`,`/#`,`
`,`^Dani: „Ő a vadászlak nagypapája. Ő vigyáz mindenre.”`,`
`,{"->":`.^.^.^.12`},null]}],[`du`,`ev`,1,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^A padláda fedelén csúsznak le a vadászlak mögötti lejtőn. `,`#`,`^scene: wood_path `,`/#`,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.16`},null]}],`nop`,`/#`,`
`,`^Dani: „Nyertem. Én hozom a szabályokat, úgyhogy mindig én nyerek.”`,`
`,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Foltos végig üldözi a fedelet a lejtőn, lent pedig nagyon büszkén ugat.`,`
`,{"->":`.^.^.^.29`},null]}],`nop`,`
`,{"->":`.^.^.^.12`},null]}],[`du`,`ev`,2,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^Dani kitalál egy játékot, Hókalózok a neve. Lili szabályokat talál ki hozzá. Dani mindet eltörli. `,`#`,`^scene: wood_path `,`/#`,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.16`},null]}],`nop`,`/#`,`
`,`^Lili: „Egy játékhoz szabályok kellenek.”`,`
`,`^Dani: „A kalózoknak nem.”`,`
`,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Foltos a kalózhajó kutyája. Nagyon komolyan veszi a feladatát.`,`
`,{"->":`.^.^.^.31`},null]}],`nop`,`
`,{"->":`.^.^.^.12`},null]}],[{"->":`.^.b`},{b:[`pop`,`
`,`^Hanyatt fekszenek a hóban, és hóangyalt csinálnak. Dani angyalának több karja lett, mert fészkelődött. `,`#`,`^scene: wood_path `,`/#`,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.16`},null]}],`nop`,`/#`,`
`,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Foltos melléjük hemperedik, és kutyaangyalt csinál.`,`
`,{"->":`.^.^.^.27`},null]}],`nop`,`
`,{"->":`.^.^.^.12`},null]}],`nop`,`
`,`ev`,{"^var":`hope`,ci:-1},2,10,{"f()":`change`},`pop`,`/ev`,`
`,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`ev`,{"^var":`dog_care`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,{"->":`.^.^.^.30`},null]}],`nop`,`
`,`^Kipirult arccal jönnek be, és a vadászlak már nem tűnik olyan üresnek. `,`#`,`^scene: cabin `,`/#`,`#`,`^pov: mira `,`/#`,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.49`},null]}],`nop`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],"#f":1}],dog_chance:[[`^Vacsora előtt fát hoznak a fáskamrából.`,`
`,`^Egy sovány kutya figyel a fáskamra alól. Az egyik szeme egy sötét foltban ül.`,`
`,`^Dani: „Anya, megkaphatja a kenyérhéjamat? Nagyon nézi.”`,`
`,`ev`,`str`,`^„Add oda neki a kenyérhéjadat, Dani.”`,`/str`,`/ev`,{"*":`.^.c-0`,flg:4},`ev`,`str`,`^„Tartsd meg a kenyérhéjadat, Dani. Ma este nekünk is kell a kenyér.”`,`/str`,`/ev`,{"*":`.^.c-1`,flg:4},{"c-0":[`^ `,{"->":`.^.^.^.share`},`
`,{"#f":5}],"c-1":[`^ `,{"->":`.^.^.^.refuse`},`
`,{"#f":5}]}],{share:[`ev`,{"f()":`food_cost`},`pop`,`/ev`,`
`,`ev`,`str`,`^ours`,`/str`,`/ev`,{"VAR=":`dog`,re:!0},`ev`,{"^var":`dog_care`,ci:-1},4,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Mira: „Jól van. Csak lassan, hogy meg ne ijedjen.”`,`
`,`^A kutya olyan udvariasan veszi el a kenyérhéjat, mint egy úriember.`,`
`,`^Dani: „Folt van a szemén, mint egy kalóznak. Ő lesz Foltos!” `,`#`,`^cast: mira lili dani dog`,`/#`,`
`,{"->":`night`},{"#f":1}],refuse:[`ev`,{"^var":`hope`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^Mira: „Ma este még nem, kicsim. Előbb nézzük meg, mit találunk.”`,`
`,`^Dani: „Szia, kutya. Ne menj messzire.”`,`
`,`^A kutya összegömbölyödik a fáskamra alatt, épp olyan közel, hogy lássa őket.`,`
`,`^Lili: „Vigyáz ránk. Lett egy éjjeliőrünk, ráadásul ingyen.”`,`
`,`^Dani a ruhaujjába kuncog.`,`
`,{"->":`night`},{"#f":1}],"#f":1}],night:[[`ev`,{"CNT?":`.^.^.first_evening`},`!`,`/ev`,{"->":`.^.b`,c:!0},{b:[`
`,{"->t->":`night.first_evening`},{"->":`night.4`},null]}],[`ev`,{"VAR?":`cabin_days`},1,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`
`,`^A fenyők között kékre vált a fény.`,`
`,{"->":`night.4`},null]}],[`ev`,{"VAR?":`cabin_days`},2,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`
`,`^Puhán hull a hó, ahogy beesteledik.`,`
`,{"->":`night.4`},null]}],[{"->":`.^.b`},{b:[`
`,`^A fagy jégvirágot rajzol az ablakra.`,`
`,{"->":`night.4`},null]}],`nop`,`
`,`ev`,{"VAR?":`food`},0,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Vacsorára híg árpakása a vadászlak régi készletéből. Épp elég, hogy jóllakjanak. `,`#`,`^cast: family_huddle `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog_sleep`,{"->":`.^.^.^.12`},null]}],`nop`,`/#`,`
`,{"->":`night.13`},null]}],[{"->":`.^.b`},{b:[`
`,`^A padládán osztják el a vacsorát, lassan, hogy tovább tartson. `,`#`,`^cast: family_huddle `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog_sleep`,{"->":`.^.^.^.12`},null]}],`nop`,`/#`,`
`,{"->":`night.13`},null]}],`nop`,`
`,`ev`,{"f()":`food_cost`},`pop`,`/ev`,`
`,`ev`,{"VAR?":`hope`},2,`<=`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^A gyerekek szó nélkül esznek.`,`
`,`ev`,{"VAR?":`cabin_days`},0,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Mira: „Holnap belakjuk ezt a helyet, sarokról sarokra.”`,`
`,{"->":`.^.^.^.10`},null]}],[{"->":`.^.b`},{b:[`
`,`^Mira: „Holnap találunk még egy jó dolgot. Aztán még egyet.”`,`
`,{"->":`.^.^.^.10`},null]}],`nop`,`
`,`^Lili a vállára hajtja a fejét. Dani a ruhaujjába kapaszkodik.`,`
`,{"->":`night.27`},null]}],[{"->":`.^.b`},{b:[`
`,`ev`,{"VAR?":`cabin_days`},`/ev`,[`du`,`ev`,0,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^Dani: „Holnap megszámolom az összes pókot a házban.”`,`
`,`^Lili: „Akkor egész héten fent leszel.”`,`
`,{"->":`.^.^.^.8`},null]}],[`du`,`ev`,1,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^Dani: „Ha nagy leszek, építek egy házat, és minden szobában lesz kályha.”`,`
`,`^Lili: „És ki hordja be a fát?”`,`
`,`^Dani: „Te.”`,`
`,{"->":`.^.^.^.8`},null]}],[`du`,`ev`,2,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^Lili: „Felírom, mi minden nyikorog ebben a vadászlakban.”`,`
`,`^Dani: „Engem is írj fel! Én is tudok nyikorogni: nyiiik!”`,`
`,{"->":`.^.^.^.8`},null]}],[{"->":`.^.b`},{b:[`pop`,`
`,`^Dani elmesél egy viccet egy hóemberről, de elfelejti a végét. Azért mindenki nevet.`,`
`,{"->":`.^.^.^.8`},null]}],`nop`,`
`,{"->":`night.27`},null]}],`nop`,`
`,`ev`,{"CNT?":`slot.forage`},{"VAR?":`mg_patch`},`str`,`^`,`/str`,`==`,`&&`,{"CNT?":`.^.rose_hips`},`!`,`&&`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,{"->t->":`night.rose_hips`},{"->":`night.42`},null]}],`nop`,`
`,`ev`,{"VAR?":`mg_patch`},`str`,`^`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`ev`,{"^var":`warmth`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^A fal lyukán egész éjjel fütyül a szél. Kabátban alszanak.`,`
`,{"->":`night.52`},null]}],`nop`,`
`,`ev`,{"VAR?":`mg_fire`},`str`,`^`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`ev`,{"^var":`warmth`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,`^A kályha hideg marad. Három orr, egy takaró.`,`
`,{"->":`night.62`},null]}],`nop`,`
`,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Foltos keresztben alszik az ajtó előtt, orrát Dani csizmáján pihenteti.`,`
`,{"->":`night.73`},null]}],[{"->":`.^.b`},{b:[`
`,`^A fáskamra alatt nagyot sóhajt álmában a sovány kutya. Dani jó éjszakát suttog neki.`,`
`,{"->":`night.73`},null]}],`nop`,`
`,[`ev`,{"VAR?":`warmth`},0,`==`,{"CNT?":`.^.^.cabin_cold`},`!`,`&&`,`/ev`,{"->":`.^.b`,c:!0},{b:[`
`,{"->t->":`night.cabin_cold`},{"->":`night.79`},null]}],[`ev`,{"VAR?":`warmth`},2,`<=`,`/ev`,{"->":`.^.b`,c:!0},{b:[`
`,`^Egy kupacban alszanak, minden kabát alatt.`,`
`,{"->":`night.79`},null]}],[`ev`,{"VAR?":`warmth`},5,`<=`,`/ev`,{"->":`.^.b`,c:!0},{b:[`
`,`^A vadászlak recseg a fagyban. Senkinek sem meleg a lábujja, de senki sem panaszkodik.`,`
`,{"->":`night.79`},null]}],[{"->":`.^.b`},{b:[`
`,`^Dani álmában lerúgja a takarót. Meleg van a vadászlakban.`,`
`,{"->":`night.79`},null]}],`nop`,`
`,`ev`,{"^var":`cabin_days`,ci:-1},1,4,{"f()":`change`},`pop`,`/ev`,`
`,{"->":`morning`},{first_evening:[`^Beesteledik a vadászlakban. `,`#`,`^tutorial: night_cost`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],rose_hips:[`^Lili: „Csipkebogyó vacsorára, kilátásnak meg egy lyuk a falon.”`,`
`,`^Mira: „A csipkebogyót választottuk. Ma éjjel zokniban fizetünk érte.”`,`
`,`^Dani: „Rajtam négy van!”`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],cabin_cold:[`^Lili zoknit keres a padládában, és felemel egy kotyogó deszkát.`,`
`,`^Lili: „Anya! Valaki eldugta a jó dunyhákat!”`,`
`,`^A deszka alatt két régi dunyha lapul.`,`
`,`ev`,{"^var":`warmth`,ci:-1},1,10,{"f()":`change`},`pop`,`/ev`,`
`,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Foltos otthagyja az ajtót, és a lábukra fekszik. Olyan meleg, mint egy kályha.`,`
`,{"->":`.^.^.^.22`},null]}],`nop`,`
`,`^Dani: „Szendvics vagyunk. Én vagyok a töltelék!”`,`
`,`^Egy meleg kupacban alszanak el.`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],"#f":1}],morning:[`ev`,{"VAR?":`cabin_days`},`/ev`,[`du`,`ev`,1,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^Csendesen virrad a vadászlakban. Odakint kéken, mozdulatlanul fekszik a hó. `,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.13`},null]}],`nop`,`/#`,`
`,{"->":`day.next`},{"->":`.^.^.^.7`},null]}],[`du`,`ev`,2,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^A tetőn egy varjú károg. Az ereszről csöpögnek a jégcsapok. `,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.13`},null]}],`nop`,`/#`,`
`,{"->":`leave.choice`},{"->":`.^.^.^.7`},null]}],[`du`,`ev`,3,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^Alacsony, szürke az ég. Hangtalanul szitál a hó. `,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.13`},null]}],`nop`,`/#`,`
`,{"->":`leave.choice`},{"->":`.^.^.^.7`},null]}],[{"->":`.^.b`},{b:[`pop`,`
`,`^Mira a gyerekek előtt ébred, és hallgatja a szuszogásukat.`,`
`,{"->":`leave.forced`},{"->":`.^.^.^.7`},null]}],`nop`,`
`,{"#f":1}],leave:[{"->":`.^.choice`},{choice:[[`ev`,{"CNT?":`leave.cost_hint`},`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Lili egy ujjal végigköveti a térképen a völgybe vezető ösvényt.`,`
`,{"->":`.^.^.^.5`},null]}],[{"->":`.^.b`},{b:[`
`,{"->t->":`leave.cost_hint`},{"->":`.^.^.^.5`},null]}],`nop`,`
`,`ev`,`str`,`^„Továbbmegyünk a térképen jelölt kúriához.”`,`/str`,`/ev`,{"*":`.^.c-0`,flg:4},`ev`,`str`,`^„Még egy napot maradunk.”`,`/str`,`/ev`,{"*":`.^.c-1`,flg:4},{"c-0":[`^ `,{"->":`leave.kindling`},`
`,{"#f":5}],"c-1":[`^ `,{"->":`leave.one_more_day`},`
`,{"#f":5}]}],{"#f":1}],cost_hint:[`^Mira a régi térkép elé áll, és a völgybe vezető ösvényt nézi. `,`#`,`^tutorial: leave_cost`,`/#`,`
`,`ev`,`void`,`/ev`,`->->`,{"#f":1}],one_more_day:[`ev`,{"VAR?":`cabin_days`},2,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Dani: „Még egy nap! Tudtam!”`,`
`,`^Lili: „Nem tudtad. Csak remélted.”`,`
`,{"->":`.^.^.^.7`},null]}],[{"->":`.^.b`},{b:[`
`,`^Mira: „Akkor még egy nap. Használjuk ki jól.”`,`
`,`^Lili már fel is tűrte az ingujját.`,`
`,{"->":`.^.^.^.7`},null]}],`nop`,`
`,{"->":`day.next`},{"#f":1}],forced:[`^Mira felemeli a fásláda fedelét. Csak kéreg és por maradt benne.`,`
`,`^Mira: „Egy vadászlak nem egész télre való. Ma elindulunk a térképen látott nagy házhoz.” `,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.13`},null]}],`nop`,`/#`,`
`,`^Dani: „Vihetek valamit?”`,`
`,`^Lili: „Te csak magadat vidd. Az épp elég.”`,`
`,{"->":`.^.^.kindling`},{"#f":1}],kindling:[`ev`,{"VAR?":`cabin_days`},`/ev`,[`du`,`ev`,2,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^Mira színültig tölt egy zsákot száraz gyújtóssal.`,`
`,{"->":`.^.^.^.6`},null]}],[`du`,`ev`,3,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^Mira egy kis köteg száraz gyújtóst köt össze.`,`
`,{"->":`.^.^.^.6`},null]}],[{"->":`.^.b`},{b:[`pop`,`
`,`^Nincs gyújtós, amit vihetnének. Könnyű a csomagjuk.`,`
`,{"->":`.^.^.^.6`},null]}],`nop`,`
`,`^Lili leveszi a falról a régi térképet, és összetekeri.`,`
`,`^Mira behúzza maga mögött a vadászlak ajtaját. A faragott pacsirta utánuk néz. `,`#`,`^scene: wood_path `,`/#`,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`.^.^.^.24`},null]}],`nop`,`/#`,`
`,{"->":`gate`},{"#f":1}],"#f":1}],gate:[`^A mély hóban hosszabb a völgybe vezető út, mint amilyennek a térképen látszott. `,`#`,`^scene: wood_path `,`/#`,`#`,`^cast: mira lili dani `,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`^ dog`,{"->":`gate.14`},null]}],`nop`,`/#`,`
`,`^Lili: „A térkép szerint két óra.”`,`
`,`^Dani: „Könnyű a térképnek, neki nincs rövid lába.”`,`
`,`^Alkonyodik, mire az ösvény kiér a fák közül. `,`#`,`^scene: manor_gate `,`/#`,`#`,`^cast: family_walk`,`/#`,`
`,`ev`,{"VAR?":`cabin_days`},`/ev`,[`du`,`ev`,2,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^Még fáradtan kapaszkodnak fel a dombra.`,`
`,{"->":`gate.35`},null]}],[`du`,`ev`,3,`==`,`/ev`,{"->":`.^.b`,c:!0},{b:[`pop`,`
`,`^Egyenletes léptekkel kapaszkodnak fel a dombra.`,`
`,{"->":`gate.35`},null]}],[{"->":`.^.b`},{b:[`pop`,`
`,`^Kipihenten szinte versenyt futnak fel a dombra.`,`
`,{"->":`gate.35`},null]}],`nop`,`
`,`^Fent egy vaskapu áll, mögötte egy nagy, sötét ház.`,`
`,`^Lili kiteríti a térképet. A domb, az ösvény, a ház: minden egyezik.`,`
`,`^A kapu fölött vasbetűkkel egy név áll: Pacsirtadomb.`,`
`,`ev`,{"VAR?":`trunk`},`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Lili felmutatja a csomagcímkét: „Pacsirtadomb. Anya, mi ide tartottunk?”`,`
`,`^Mira megszorítja a kezét: „Úgy látszik, igen. Akkor jó helyen vagyunk.”`,`
`,{"->":`gate.47`},null]}],`nop`,`
`,`ev`,{"VAR?":`dog`},`str`,`^ours`,`/str`,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`^Foltos előreszalad, és leül a kapu mellé, mintha mindig is itt lakott volna. `,`#`,`^cast: family_walk dog`,`/#`,`
`,{"->":`gate.58`},null]}],[{"->":`.^.b`},{b:[`
`,`^Mögöttük két szem világít a bokrok közt. Az egyik egy sötét foltban ül.`,`
`,{"->":`gate.58`},null]}],`nop`,`
`,`^Mira meglöki a kaput. Az felnyikordul, és kitárul.`,`
`,`end`,{"#f":1}],change:[{"temp=":`top`},{"temp=":`amount`},{"temp=":`value`},`ev`,0,{"VAR?":`top`},{"VAR?":`value`},{"VAR?":`amount`},`+`,`MIN`,`MAX`,`/ev`,{"temp=":`value`,re:!0},`
`,{"#f":1}],food_cost:[`ev`,{"VAR?":`food`},0,`==`,`/ev`,[{"->":`.^.b`,c:!0},{b:[`
`,`ev`,{"^var":`hope`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,{"->":`.^.^.^.7`},null]}],[{"->":`.^.b`},{b:[`
`,`ev`,{"^var":`food`,ci:-1},-1,10,{"f()":`change`},`pop`,`/ev`,`
`,{"->":`.^.^.^.7`},null]}],`nop`,`
`,{"#f":1}],"global decl":[`ev`,3,{"VAR=":`warmth`},1,{"VAR=":`food`},2,{"VAR=":`hope`},5,{"VAR=":`trust`},0,{"VAR=":`memory`},`str`,`^`,`/str`,{"VAR=":`camp`},!1,{"VAR=":`trunk`},0,{"VAR=":`cabin_days`},`str`,`^none`,`/str`,{"VAR=":`dog`},0,{"VAR=":`dog_care`},`str`,`^`,`/str`,{"VAR=":`mg_fire`},`str`,`^`,`/str`,{"VAR=":`mg_patch`},`/ev`,`end`,null],"#f":1}],listDefs:{}};export{e as default};
//# sourceMappingURL=story.hu-DYvVrKUg.js.map