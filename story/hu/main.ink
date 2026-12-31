// Don't Give Up, 0. fázis (#13: az 1. nap, #34: a további napok): a balesettől a pacsirtadombi
// kapuig.
// A story/en angol szövegének teljes magyar változata: ugyanazok a knotok, stitchek, változók,
// tagek és választások. Minden szabály és író forrása: docs/narrative/story-bible.md.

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

// 0. ütem. A bevezető öt sora. Az átvezetővel (# cutscene: intro_crash) minden sorhoz egy kép
// tartozik; nélküle sima történetsorok.
=== intro ===
Hó hull a keskeny erdei útra. Egy lovas szekér nyikorog előre. # scene: wood_road # cutscene: intro_crash
A hó alatt egy szikla lapul. A szekér megbillen, és minden elfehéredik.
Messze, a fák között farkasok üvöltenek. A kocsis megdermed.
Kifogja a lovat, és elvágtat. A falka utána iramodik, az üvöltés elhalkul.
Mira kinyitja a szemét. Lili. Dani. Tudja a nevüket. Mást semmit.
-> cart

// 1. ütem. A P0-1 választás.
=== cart ===
A szekér ferdén áll a hóban, az első kereke fennakadt a sziklán. # scene: cart_camp
A kocsis eltűnt, és vele a ló is.
Lili és Dani ott vannak Mira mellett, csupa hó mindkettő, és pislognak. Senkinek sem esett baja.
A fény már kékbe fordul.
Lili: „Anya? Most mi lesz?”
+ [„A szekérnél maradunk. Valaki majd jön.”] -> stay
+ [„Sötétedés előtt fedelet keresünk.”] -> explore

= stay
~ camp = "cart"
Mira ráhúzza a ponyvát a megdőlt szekérre, és menedéket rak össze alatta. # cast: mira lili dani
~ trunk = true
~ change(food, 2, 10)
Az utazóládában takarókat, kenyeret, egy lámpást és egy üveg mézet találnak.
~ change(memory, 1, 5)
A fogantyún csomagcímke lóg. Lili felolvassa: „Pacsirtadomb.” # cast: mira lili_tag dani
Senki sem tudja, mit jelent. Mira azért zsebre teszi. # cast: mira lili dani
A lámpás fényénél mesélni kezd, és menet közben találja ki a mesét. Dani a közepén elalszik. # cast: family_huddle
~ change(warmth, -1, 10)
~ change(hope, -1, 10)
Nem jön vissza senki. Hosszú és hideg az éjszaka.
Messze valami egyszer felvonít, aztán újra csend van az erdőben. A gyerekek átalusszák.
Reggel egy ösvényen indulnak el a fák között. # scene: wood_path # cast: family_walk
-> lodge

= explore
~ camp = "wood"
Mira kézen fogja Danit. # cast: mira lili dani
Mira: „Lili, neked van a legjobb szemed. Te mutatod az utat.”
~ change(trust, 1, 10)
Keskeny ösvényen indulnak el a fenyők között. # scene: wood_path # cast: family_walk
Alkonyatkor Lili megáll, és előremutat. A fák között egy ajtó fölé pacsirtát faragtak.
Lili: „Anya, nézd! Egy ház!”
~ change(hope, 2, 10)
Fedél sötétedés előtt. Dani akkorát ujjong, hogy lehull a hó egy ágról.
-> lodge

// 2. ütem. A camp értéke szerint délben (cart) vagy alkonyatkor (wood) érkeznek.
=== lodge ===
{ camp == "cart":
    Délre egy kis vadászlakhoz érnek. Az ajtó fölé pacsirtát faragtak.
- else:
    Az utolsó fénynél nyikorogva kinyílik az ajtó.
}
Bent por, hideg kályha, egy lyuk a falon, egy fásláda és egy padláda. # scene: cabin # cast: mira lili dani
A lyukon szürke fény szűrődik be, és ömlik be rajta a hideg.
Dani: „Itt egy második ablak is van!”
A falon régi térkép lóg: rajta ez a vadászlak egy kis pacsirtával, egy völgybe vezető ösvény és egy nagy ház, nagyjából kétórányi járásra.
A térképen kifakult a felirat. A nevet senki sem tudja kiolvasni.
Mira gondolkodás nélkül megnézi a kályhát, a kéményt és a fásládát.
Mira: „A kezem emlékszik arra, amire én nem.”
-> day.first

// 3. ütem. Az 1. nap: Explore után egy választás (tűz vagy folt), Stay után kettő, legalább az
// egyik feladat.
// A választások számát a tunnelhívások száma adja; változó nem tárolja.
=== day ===
= first
-> slot.menu(camp == "wood") ->
{ camp == "cart":
    -> slot.menu(mg_fire == "" and mg_patch == "") ->
}
-> dog_chance

// A 2-4. nap: egy választás a teljes menüből, aztán az éjszaka.
= next
-> slot.menu(false) ->
-> night

// A napi menü és a feladatai tunnelként. A tűz és a folt addig szerepel, amíg a sávja "";
// a séta a szekérhez, amíg a trunk hamis; a gyűjtögetés és a padlás egyszer-egyszer; a pihenés
// mindig.
=== slot ===
= menu(tasks_only)
{ costs_hint:
    Mira körülnéz. Mi legyen a következő?
- else:
    -> costs_hint ->
}
+ {mg_fire == ""} [A kályha begyújtása] -> fire
+ {mg_patch == ""} [A fal befoltozása] -> patch
+ {not tasks_only} {not trunk} [Séta vissza a szekérhez] -> trunk_walk
+ {not tasks_only} {not forage} [Gyűjtögetés az erdőben] -> forage
+ {not tasks_only} {not loft} [A padlás felfedezése] -> loft
+ {not tasks_only} [Pihenés és játék] -> rest_play

= costs_hint
Mira feltűri az ingujját. Hol kezdje? # tutorial: slot_costs
->->

// A felvezetés semmit sem ír, és újra megjelenítve is természetes; a tag az utolsó sor végén áll.
= fire
Mira letérdel a hideg kályha elé.
A fásládában száraz a fa. # minigame: fire
-> fire_band

= fire_band
{ mg_fire:
- "good":
    ~ change(warmth, 3, 10)
    ~ change(hope, 1, 10)
    A kályha azonnal lángra kap, és úgy dorombol, mint egy kis, elégedett medve.
- "fair":
    ~ change(warmth, 2, 10)
    ~ change(trust, 1, 10)
    A tűz kitart, de csak ha valaki eteti.
    Lili: „Majd én. Te ülj le.”
- "poor":
    ~ change(hope, 1, 10)
    Füst tölti meg a szobát. Mira kormos arccal bukkan elő, Lili pedig addig nevet, amíg csuklani nem kezd.
}
{ not band_hint:
    -> band_hint ->
}
->->

= patch
{ trunk:
    Mira előveszi az utazóládából a szekérponyvát, egy kalapácsot és néhány szöget.
- else:
    Mira fenyőágakat köt össze, és mohával tömi ki. A padládában talál egy kalapácsot, szögeket és egy régi zsákot, amit rászögezhet.
}
A padládát a lyuk alá húzza, és felmászik rá. # minigame: patch
-> patch_band

= patch_band
{ mg_patch:
- "good":
    ~ change(warmth, 2, 10)
    ~ change(hope, 1, 10)
    A folt szorosan tart. Egyetlen hópehely sem jut be.
- "fair":
    ~ change(warmth, 1, 10)
    ~ change(trust, 1, 10)
    A folt kicsit megereszkedik. Mira és Lili együtt tartják, amíg meg nem köt.
- "poor":
    ~ change(hope, 1, 10)
    A folt megereszkedik és csöpög. Dani elnevezi a csöpögést Gézának.
}
{ not band_hint:
    -> band_hint ->
}
->->

= band_hint
Mira leporolja a kezét. # tutorial: band_result
->->

// Csak Explore után (a trunk hamis): ugyanaz a láda és ugyanaz a címke, mint Stay után, nappal.
= trunk_walk
Mindhárman együtt sétálnak vissza az ösvényen a szekérhez. # scene: cart_camp # cast: mira lili dani {dog == "ours": dog}
Nappal az erdő csak erdő.
A szekér ott áll ferdén, ahol hagyták, mélyen a friss hóban.
{ dog == "ours":
    Foltos hol előreszalad, hol visszafut hozzájuk.
}
~ change(food, 2, 10)
Az utazóládában takarókat, kenyeret, egy lámpást és egy üveg mézet találnak.
~ change(memory, 1, 5)
A fogantyún csomagcímke lóg. Lili felolvassa: „Pacsirtadomb.” # cast: mira lili_tag dani {dog == "ours": dog}
Senki sem tudja, mit jelent. Mira azért zsebre teszi. # cast: mira lili dani {dog == "ours": dog}
~ trunk = true
Az utazóládát a szekérponyvára kötik, és úgy húzzák haza, mint egy szánkót. Dani az első emelkedőig a tetején utazik.
Sötétedés előtt visszaérnek a vadászlakhoz. # scene: cabin # cast: mira lili dani {dog == "ours": dog}
->->

= forage
Mira kosarat vesz a karjára, és kimegy az erdőbe. # scene: wood_clearing # cast: mira_basket
Pirosan világít a csipkebogyó a hóban. Egy öreg tönk alatt egy mókus egész mogyorókincset rejtett el.
~ change(food, 2, 10)
Mira: „Bocs, mókus. A felét itt hagyjuk neked.”
Tele kosárral ér haza. # scene: cabin # cast: mira lili dani {dog == "ours": dog}
->->

= loft
Lili felmászik a létrán a padlásra. # scene: cabin_loft # pov: lili # cast: lili
Egy fénycsíkban por táncol. Alatta egy régi vendégkönyv hever.
Az utolsó bejegyzés évekkel ezelőtti: rövid köszönet a vadászlaknak, gondos, régimódi kézírással, alatta csak egy Á betű. # cast: lili_reading
Lili hangosan felolvassa: „Hó a fenyőkön, tűz a kályhában. Köszönöm, öreg vadászlak.”
~ change(memory, 1, 5)
~ change(trust, 1, 10)
Lili: „Anya, el tudom olvasni a folyóírást. Valaki egész oldalakat másoltatott le velem. Érzem az ujjaimban.”
Mira: „Akkor mindkettőnknek ügyes a keze.”
Lili a hóna alatt a könyvvel mászik le. # scene: cabin # pov: mira # cast: mira lili dani {dog == "ours": dog}
->->

// Ismételhető: a játék a cabin_days szerint változik, így egyik sem ismétlődik.
= rest_play
Dani: „A pihenés azt jelenti, hogy játszunk. Ezt mindenki tudja.” # pov: dani
{ cabin_days:
- 0:
    Hóembert építenek az ajtó mellé. Tobozorrot kap és nagyon komoly arcot. # scene: wood_path # cast: mira lili dani
    Dani: „Ő a vadászlak nagypapája. Ő vigyáz mindenre.”
- 1:
    A padláda fedelén csúsznak le a vadászlak mögötti lejtőn. # scene: wood_path # cast: mira lili dani {dog == "ours": dog}
    Dani: „Nyertem. Én hozom a szabályokat, úgyhogy mindig én nyerek.”
    { dog == "ours":
        Foltos végig üldözi a fedelet a lejtőn, lent pedig nagyon büszkén ugat.
    }
- 2:
    Dani kitalál egy játékot, Hókalózok a neve. Lili szabályokat talál ki hozzá. Dani mindet eltörli. # scene: wood_path # cast: mira lili dani {dog == "ours": dog}
    Lili: „Egy játékhoz szabályok kellenek.”
    Dani: „A kalózoknak nem.”
    { dog == "ours":
        Foltos a kalózhajó kutyája. Nagyon komolyan veszi a feladatát.
    }
- else:
    Hanyatt fekszenek a hóban, és hóangyalt csinálnak. Dani angyalának több karja lett, mert fészkelődött. # scene: wood_path # cast: mira lili dani {dog == "ours": dog}
    { dog == "ours":
        Foltos melléjük hemperedik, és kutyaangyalt csinál.
    }
}
~ change(hope, 2, 10)
{ dog == "ours":
    ~ change(dog_care, 1, 10)
}
Kipirult arccal jönnek be, és a vadászlak már nem tűnik olyan üresnek. # scene: cabin # pov: mira # cast: mira lili dani {dog == "ours": dog}
->->

// 4. ütem. Az első esély a kutyára.
=== dog_chance ===
Vacsora előtt fát hoznak a fáskamrából.
Egy sovány kutya figyel a fáskamra alól. Az egyik szeme egy sötét foltban ül.
Dani: „Anya, megkaphatja a kenyérhéjamat? Nagyon nézi.”
+ [„Add oda neki a kenyérhéjadat, Dani.”] -> share
+ [„Tartsd meg a kenyérhéjadat, Dani. Ma este nekünk is kell a kenyér.”] -> refuse

= share
~ food_cost()
~ dog = "ours"
~ change(dog_care, 4, 10)
Mira: „Jól van. Csak lassan, hogy meg ne ijedjen.”
A kutya olyan udvariasan veszi el a kenyérhéjat, mint egy úriember.
Dani: „Folt van a szemén, mint egy kalóznak. Ő lesz Foltos!” # cast: mira lili dani dog
-> night

= refuse
~ change(hope, -1, 10)
Mira: „Ma este még nem, kicsim. Előbb nézzük meg, mit találunk.”
Dani: „Szia, kutya. Ne menj messzire.”
A kutya összegömbölyödik a fáskamra alatt, épp olyan közel, hogy lássa őket.
Lili: „Vigyáz ránk. Lett egy éjjeliőrünk, ráadásul ingyen.”
Dani a ruhaujjába kuncog.
-> night

// 5. ütem. Minden éjszaka a vadászlakban: vacsora, a gyerekek a hope szerint, a kimaradt
// feladatok, a kutya, és az éjszaka sora a warmth szerint.
// Éjjel a cabin_days az eddig átaludt éjszakák száma (az első éjjel 0).
=== night ===
{
- not first_evening:
    -> first_evening ->
- cabin_days == 1:
    A fenyők között kékre vált a fény.
- cabin_days == 2:
    Puhán hull a hó, ahogy beesteledik.
- else:
    A fagy jégvirágot rajzol az ablakra.
}
{ food == 0:
    Vacsorára híg árpakása a vadászlak régi készletéből. Épp elég, hogy jóllakjanak. # cast: family_huddle {dog == "ours": dog_sleep}
- else:
    A padládán osztják el a vacsorát, lassan, hogy tovább tartson. # cast: family_huddle {dog == "ours": dog_sleep}
}
~ food_cost()
{ hope <= 2:
    A gyerekek szó nélkül esznek.
    { cabin_days == 0:
        Mira: „Holnap belakjuk ezt a helyet, sarokról sarokra.”
    - else:
        Mira: „Holnap találunk még egy jó dolgot. Aztán még egyet.”
    }
    Lili a vállára hajtja a fejét. Dani a ruhaujjába kapaszkodik.
- else:
    { cabin_days:
    - 0:
        Dani: „Holnap megszámolom az összes pókot a házban.”
        Lili: „Akkor egész héten fent leszel.”
    - 1:
        Dani: „Ha nagy leszek, építek egy házat, és minden szobában lesz kályha.”
        Lili: „És ki hordja be a fát?”
        Dani: „Te.”
    - 2:
        Lili: „Felírom, mi minden nyikorog ebben a vadászlakban.”
        Dani: „Engem is írj fel! Én is tudok nyikorogni: nyiiik!”
    - else:
        Dani elmesél egy viccet egy hóemberről, de elfelejti a végét. Azért mindenki nevet.
    }
}
{ slot.forage and mg_patch == "" and not rose_hips:
    -> rose_hips ->
}
{ mg_patch == "":
    ~ change(warmth, -1, 10)
    A fal lyukán egész éjjel fütyül a szél. Kabátban alszanak.
}
{ mg_fire == "":
    ~ change(warmth, -1, 10)
    A kályha hideg marad. Három orr, egy takaró.
}
{ dog == "ours":
    Foltos keresztben alszik az ajtó előtt, orrát Dani csizmáján pihenteti.
- else:
    A fáskamra alatt nagyot sóhajt álmában a sovány kutya. Dani jó éjszakát suttog neki.
}
{
- warmth == 0 and not cabin_cold:
    -> cabin_cold ->
- warmth <= 2:
    Egy kupacban alszanak, minden kabát alatt.
- warmth <= 5:
    A vadászlak recseg a fagyban. Senkinek sem meleg a lábujja, de senki sem panaszkodik.
- else:
    Dani álmában lerúgja a takarót. Meleg van a vadászlakban.
}
~ change(cabin_days, 1, 4)
-> morning

= first_evening
Beesteledik a vadászlakban. # tutorial: night_cost
->->

= rose_hips
Lili: „Csipkebogyó vacsorára, kilátásnak meg egy lyuk a falon.”
Mira: „A csipkebogyót választottuk. Ma éjjel zokniban fizetünk érte.”
Dani: „Rajtam négy van!”
->->

// Az első éjszaka, amely warmth 0-n ér véget, egyszer (látogatásszám): a dunyhák az éjszaka sora
// helyett.
= cabin_cold
Lili zoknit keres a padládában, és felemel egy kotyogó deszkát.
Lili: „Anya! Valaki eldugta a jó dunyhákat!”
A deszka alatt két régi dunyha lapul.
~ change(warmth, 1, 10)
{ dog == "ours":
    Foltos otthagyja az ajtót, és a lábukra fekszik. Olyan meleg, mint egy kályha.
}
Dani: „Szendvics vagyunk. Én vagyok a töltelék!”
Egy meleg kupacban alszanak el.
->->

// Reggelenként egy sor a cabin_days szerint: utána a 2. nap, a 2. és 3. nap után a döntés, aztán az
// indulás.
=== morning ===
{ cabin_days:
- 1:
    Csendesen virrad a vadászlakban. Odakint kéken, mozdulatlanul fekszik a hó. # cast: mira lili dani {dog == "ours": dog}
    -> day.next
- 2:
    A tetőn egy varjú károg. Az ereszről csöpögnek a jégcsapok. # cast: mira lili dani {dog == "ours": dog}
    -> leave.choice
- 3:
    Alacsony, szürke az ég. Hangtalanul szitál a hó. # cast: mira lili dani {dog == "ours": dog}
    -> leave.choice
- else:
    Mira a gyerekek előtt ébred, és hallgatja a szuszogásukat.
    -> leave.forced
}

// 6. ütem. Az indulás kérdése: mindkét lehetőség mindig ott van, költség nélkül (a költség a
// tutorial tipp).
=== leave ===
= choice
{ cost_hint:
    Lili egy ujjal végigköveti a térképen a völgybe vezető ösvényt.
- else:
    -> cost_hint ->
}
+ [„Továbbmegyünk a térképen jelölt kúriához.”] -> kindling
+ [„Még egy napot maradunk.”] -> one_more_day

= cost_hint
Mira a régi térkép elé áll, és a völgybe vezető ösvényt nézi. # tutorial: leave_cost
->->

// Semmit sem ír. A plusz nap egy újabb éjszakába kerül (egy adag étel, és meleg, amíg a kályha
// hideg vagy a lyuk nyitva van), és kevesebb gyújtós marad (a leave.kindling a cabin_days
// értékét olvassa).
= one_more_day
{ cabin_days == 2:
    Dani: „Még egy nap! Tudtam!”
    Lili: „Nem tudtad. Csak remélted.”
- else:
    Mira: „Akkor még egy nap. Használjuk ki jól.”
    Lili már fel is tűrte az ingujját.
}
-> day.next

// A 4. nap után: ok a történetben, nem időzítő. Csak a cabin_days-t olvassa; a fásláda minden úton
// kiürül.
= forced
Mira felemeli a fásláda fedelét. Csak kéreg és por maradt benne.
Mira: „Egy vadászlak nem egész télre való. Ma elindulunk a térképen látott nagy házhoz.” # cast: mira lili dani {dog == "ours": dog}
Dani: „Vihetek valamit?”
Lili: „Te csak magadat vidd. Az épp elég.”
-> kindling

// Csak szöveg; az 1. fázis a cabin_days szerint olvassa az első tüzet a kúriában.
= kindling
{ cabin_days:
- 2:
    Mira színültig tölt egy zsákot száraz gyújtóssal.
- 3:
    Mira egy kis köteg száraz gyújtóst köt össze.
- else:
    Nincs gyújtós, amit vihetnének. Könnyű a csomagjuk.
}
Lili leveszi a falról a régi térképet, és összetekeri.
Mira behúzza maga mögött a vadászlak ajtaját. A faragott pacsirta utánuk néz. # scene: wood_path # cast: mira lili dani {dog == "ours": dog}
-> gate

// 7. ütem. A kapu alkonyatkor, az M1 vége: a történet egyetlen vége.
=== gate ===
A mély hóban hosszabb a völgybe vezető út, mint amilyennek a térképen látszott. # scene: wood_path # cast: mira lili dani {dog == "ours": dog}
Lili: „A térkép szerint két óra.”
Dani: „Könnyű a térképnek, neki nincs rövid lába.”
Alkonyodik, mire az ösvény kiér a fák közül. # scene: manor_gate # cast: family_walk
{ cabin_days:
- 2:
    Még fáradtan kapaszkodnak fel a dombra.
- 3:
    Egyenletes léptekkel kapaszkodnak fel a dombra.
- else:
    Kipihenten szinte versenyt futnak fel a dombra.
}
Fent egy vaskapu áll, mögötte egy nagy, sötét ház.
Lili kiteríti a térképet. A domb, az ösvény, a ház: minden egyezik.
A kapu fölött vasbetűkkel egy név áll: Pacsirtadomb.
{ trunk:
    Lili felmutatja a csomagcímkét: „Pacsirtadomb. Anya, mi ide tartottunk?”
    Mira megszorítja a kezét: „Úgy látszik, igen. Akkor jó helyen vagyunk.”
}
{ dog == "ours":
    Foltos előreszalad, és leül a kapu mellé, mintha mindig is itt lakott volna. # cast: family_walk dog
- else:
    Mögöttük két szem világít a bokrok közt. Az egyik egy sötét foltban ül.
}
Mira meglöki a kaput. Az felnyikordul, és kitárul.
-> END

// A számok egyetlen írója: 0 és top közé szorít. Önálló (az AC 9 teszt külön fordítja).
=== function change(ref value, amount, top) ===
~ value = MAX(0, MIN(top, value + amount))

// Az étel ára: ha a food 0, a költség hope -1 lesz (a híg árpakása), és senki sem marad éhen.
=== function food_cost() ===
{ food == 0:
    ~ change(hope, -1, 10)
- else:
    ~ change(food, -1, 10)
}
