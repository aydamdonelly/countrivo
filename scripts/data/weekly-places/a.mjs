/*
 * This week's place, weeks 1 to 6. Every text is written for Countrivo; the facts and where each one was checked are
 * listed in the working notes of the lane (sources.md). `at` is the coordinate that counts (Wikipedia), `second` the
 * same place by OpenStreetMap; `spread` and `offshore` widen the two checks of the build script, in km. `spot` is the
 * radius in km within which a pin counts as on the spot (25 where it is not given): an atoll, a park or a lake is wider
 * than a point. `banned` lists what no clue may say: other names of the place and whatever names it by itself.
 */
export const PLACES_A = [
  {
    kind: 'island', countries: ['KIR'], spot: 35, at: [1.87, -157.4], second: [1.872, -157.3842], spread: 5,
    name: { en: 'Kiritimati', de: 'Kiritimati' },
    banned: ['Christmas Island', 'Weihnachtsinsel', 'Line Islands', 'Kiribati'],
    clues: {
      en: [
        'Its villages are called London, Paris, Poland and Banana. Paris is the one where nobody lives any more.',
        'A British captain landed here on 24 December 1777 and named the island after the day. Today’s name is the same word, spelled the local way.',
        'In 1995 its country moved the International Date Line around it. Since then its clocks run on UTC+14, ahead of everybody else’s.',
        'It is a coral atoll in the middle of the Pacific, just north of the equator and almost exactly south of Hawaii.',
      ],
      de: [
        'Seine Dörfer heißen London, Paris, Poland und Banana. In Paris wohnt allerdings niemand mehr.',
        'Ein britischer Kapitän landete hier am 24. Dezember 1777 und benannte die Insel nach dem Tag. Der heutige Name ist dasselbe Wort in der Schreibweise der Einheimischen.',
        '1995 verlegte sein Staat die Datumsgrenze um die Insel herum. Seitdem gilt hier UTC+14, die Uhren gehen früher als überall sonst.',
        'Es ist ein Korallenatoll mitten im Pazifik, knapp nördlich des Äquators und fast genau südlich von Hawaii.',
      ],
    },
    title: { en: 'First into the new year', de: 'Als Erste im neuen Jahr' },
    story: {
      en: 'Kiritimati is how you write Christmas in Gilbertese, where “ti” is spoken like an s. James Cook landed on Christmas Eve 1777 and left the name behind. For most of the twentieth century the atoll lay on the other side of the date line from its own capital, so the two shared only four working days a week. In 1995 Kiribati bent the line far to the east. Kiritimati, more than 2,400 km beyond the 180th meridian, ended up in the earliest time zone on Earth and is now among the first inhabited places to begin every new year. It also holds over 70 per cent of the country’s land.',
      de: 'Kiritimati ist das Wort Christmas, geschrieben auf Gilbertesisch: Dort spricht man „ti“ wie ein s. James Cook landete an Heiligabend 1777 und ließ den Namen zurück. Fast das ganze 20. Jahrhundert lag das Atoll auf der anderen Seite der Datumsgrenze als die eigene Hauptstadt, gemeinsam hatte man nur vier Arbeitstage pro Woche. 1995 bog Kiribati die Linie weit nach Osten. Kiritimati, mehr als 2.400 km hinter dem 180. Längengrad, landete in der frühesten Zeitzone der Erde und gehört seitdem zu den ersten bewohnten Orten, an denen ein neues Jahr beginnt. Über 70 Prozent der Landfläche des Staates liegen auf diesem einen Atoll.',
    },
    source: ['Wikipedia: Kiritimati', 'https://en.wikipedia.org/wiki/Kiritimati'],
  },
  {
    kind: 'ruins', countries: ['GBR'], at: [59.0487, -3.3417], second: [59.0487, -3.3418],
    name: { en: 'Skara Brae', de: 'Skara Brae' },
    banned: ['Skaill', 'Orkney', 'Orkneys'],
    clues: {
      en: [
        'A winter storm in 1850 tore the grass off a dune here. Underneath lay stone houses without roofs.',
        'Almost every house follows the same plan: a hearth in the middle, a bed on either side and a stone dresser facing the door.',
        'People lived here from about 3180 BC. The village is older than the great pyramids of Giza.',
        'It lies on a bay on the largest island of an archipelago just off the northern tip of Scotland.',
      ],
      de: [
        'Ein Wintersturm riss hier 1850 das Gras von einer Düne. Darunter lagen Häuser aus Stein, ohne Dach.',
        'Fast jedes Haus ist gleich eingerichtet: die Feuerstelle in der Mitte, links und rechts ein Bett und gegenüber der Tür ein Regal aus Stein.',
        'Hier wohnten Menschen ab etwa 3180 vor Christus. Das Dorf ist älter als die großen Pyramiden von Gizeh.',
        'Es liegt an einer Bucht auf der größten Insel eines Archipels gleich vor der Nordspitze Schottlands.',
      ],
    },
    title: { en: 'A village under a dune', de: 'Ein Dorf unter einer Düne' },
    story: {
      en: 'Skara Brae was lived in for some six hundred years, from about 3180 to 2500 BC, and then the sand closed over it. That is why so much survived. Europe’s most complete Neolithic village still has its stone beds, dressers and hearths, because on Orkney, where trees are scarce, furniture was built from slabs of stone. Seven of the houses share one plan, and covered passages link them. In 1850 a storm stripped the dune and villagers saw the outlines of houses. A second storm in 1924 washed part of one away, and only then was the site secured and properly excavated.',
      de: 'Rund sechshundert Jahre lang war Skara Brae bewohnt, von etwa 3180 bis 2500 vor Christus. Dann deckte der Sand es zu, und deshalb ist so viel erhalten. Im vollständigsten Steinzeitdorf Europas stehen noch Betten, Regale und Feuerstellen, denn auf den fast baumlosen Orkneys baute man Möbel aus Steinplatten. Sieben Häuser haben denselben Grundriss, überdachte Gänge verbinden sie. 1850 legte ein Sturm die Düne frei, und die Leute aus der Gegend sahen die Umrisse von Häusern. Ein zweiter Sturm spülte 1924 einen Teil eines Hauses fort. Erst danach wurde der Ort gesichert und gründlich ausgegraben.',
    },
    source: ['UNESCO World Heritage Centre: Heart of Neolithic Orkney', 'https://whc.unesco.org/en/list/514'],
  },
  {
    kind: 'bridge', countries: ['BWA', 'ZMB'], at: [-17.7911, 25.2625], second: [-17.791, 25.2625],
    name: { en: 'Kazungula Bridge', de: 'Kazungula-Brücke' },
    banned: ['Kazungula'],
    clues: {
      en: [
        'Until May 2021 everything that crossed here went by pontoon ferry. Now there are 923 metres of road and a single railway track.',
        'The bridge joins two countries whose shared border is about 135 metres long, and all of it is water.',
        'The bridge bends on purpose. A straight one would have crossed water that belongs to two other countries.',
        'It crosses the Zambezi in southern Africa, upstream of the Victoria Falls.',
      ],
      de: [
        'Bis Mai 2021 ging hier alles über eine Pontonfähre. Jetzt sind es 923 Meter Straße und ein einzelnes Bahngleis.',
        'Die Brücke verbindet zwei Länder, deren gemeinsame Grenze etwa 135 Meter lang ist und vollständig im Wasser liegt.',
        'Die Brücke macht mit Absicht einen Bogen. Eine gerade Brücke hätte Wasser gekreuzt, das zwei anderen Ländern gehört.',
        'Sie führt im südlichen Afrika über den Sambesi, oberhalb der Victoriafälle.',
      ],
    },
    title: { en: 'The bridge that swerves', de: 'Die Brücke, die ausweicht' },
    story: {
      en: 'Four countries almost touch at Kazungula: Botswana, Zambia, Zimbabwe and Namibia. Botswana and Zambia meet for only about 135 metres, in the middle of the Zambezi. For decades the only direct way across was a pontoon ferry. The bridge that replaced it in May 2021 is 923 metres long and curved, so that it stays inside that short stretch and keeps clear of the waters of Zimbabwe and Namibia on either side. Building it took seven years. Between its two road lanes runs a single railway track that, for now, connects to nothing: the line it belongs to is still a plan.',
      de: 'Bei Kazungula berühren sich beinahe vier Länder: Botswana, Sambia, Simbabwe und Namibia. Botswana und Sambia treffen sich nur auf etwa 135 Metern, mitten im Sambesi. Jahrzehntelang kam man hier nur mit einer Pontonfähre direkt hinüber. Die Brücke, die sie im Mai 2021 abgelöst hat, ist 923 Meter lang und gebogen. So bleibt sie in diesem kurzen Stück und hält Abstand zu den Gewässern von Simbabwe und Namibia links und rechts. Sieben Jahre wurde an ihr gebaut. Zwischen den beiden Fahrspuren liegt ein einzelnes Bahngleis, das bisher nirgends anschließt: Die Strecke, zu der es gehört, ist noch ein Plan.',
    },
    source: ['Wikipedia: Kazungula Bridge', 'https://en.wikipedia.org/wiki/Kazungula_Bridge'],
  },
  {
    kind: 'rock', countries: ['LKA'], at: [7.9569, 80.7597], second: [7.9567, 80.7599],
    name: { en: 'Sigiriya', de: 'Sigiriya' },
    banned: ['Lion Rock', 'Löwenfelsen', 'Sinhagiri', 'Dambulla'],
    clues: {
      en: [
        'A king built his palace on top of a rock about 180 metres high and ruled from there for eighteen years.',
        'The way up led through the mouth of an enormous lion. Its paws are still there, the head fell down long ago.',
        'One wall was plastered and polished until it shone. Visitors have been scratching verses into it since the 8th century.',
        'The rock rises from a plain in the middle of Sri Lanka, north of the highlands of the island.',
      ],
      de: [
        'Ein König baute seinen Palast auf einen etwa 180 Meter hohen Felsen und regierte von dort achtzehn Jahre lang.',
        'Der Aufgang führte durch das Maul eines riesigen Löwen. Die Pranken stehen noch, der Kopf ist längst heruntergefallen.',
        'Eine Wand wurde verputzt und poliert, bis sie glänzte. Seit dem 8. Jahrhundert ritzen Besucher Verse hinein.',
        'Der Felsen ragt aus einer Ebene mitten in Sri Lanka, nördlich des Hochlands der Insel.',
      ],
    },
    title: { en: 'Eighteen years on a rock', de: 'Achtzehn Jahre auf einem Felsen' },
    story: {
      en: 'According to the old chronicle of Sri Lanka, King Kashyapa chose this rock for his new capital in 477. He put the palace on the flat summit, laid out gardens at its foot and had the rock face painted with frescoes. Halfway up, the stairs passed through a gateway in the shape of a lion, and that gave the place its name: Sinhagiri, Lion Rock. When Kashyapa died in 495 the capital was abandoned, and Buddhist monks used the site until the 14th century. The Mirror Wall still carries lines that visitors wrote more than a thousand years ago, some of them about the painted women above.',
      de: 'Nach der alten Chronik Sri Lankas wählte König Kashyapa diesen Felsen im Jahr 477 für seine neue Hauptstadt. Den Palast setzte er auf den flachen Gipfel, am Fuß ließ er Gärten anlegen und die Felswand mit Fresken bemalen. Auf halber Höhe führte die Treppe durch ein Tor in Gestalt eines Löwen, und davon hat der Ort seinen Namen: Sinhagiri, Löwenfelsen. Als Kashyapa 495 starb, wurde die Hauptstadt aufgegeben. Buddhistische Mönche nutzten den Ort noch bis ins 14. Jahrhundert. An der Spiegelwand stehen Zeilen, die Besucher vor mehr als tausend Jahren geschrieben haben, einige davon über die gemalten Frauen darüber.',
    },
    source: ['UNESCO World Heritage Centre: Ancient City of Sigiriya', 'https://whc.unesco.org/en/list/202'],
  },
  {
    kind: 'island', countries: ['NIC'], at: [11.5, -85.6], second: [11.4984, -85.6255], spread: 5, offshore: 25,
    name: { en: 'Ometepe', de: 'Ometepe' },
    banned: ['Lake Nicaragua', 'Nicaraguasee', 'Cocibolca'],
    clues: {
      en: [
        'Its name means “two mountains” in the Nawat language, and that describes it completely.',
        'Both mountains are volcanoes. A low strip of land joins them, so from above the island looks like a figure eight.',
        'The taller volcano reaches 1,610 metres, which makes this the highest island in any lake on Earth.',
        'It lies in a great lake of Central America that is close to the Pacific but drains into the Caribbean.',
      ],
      de: [
        'Sein Name bedeutet in der Sprache Nawat „zwei Berge“, und damit ist eigentlich alles gesagt.',
        'Beide Berge sind Vulkane. Ein flacher Streifen Land verbindet sie, von oben sieht die Insel aus wie eine Acht.',
        'Der höhere Vulkan ist 1.610 Meter hoch. Keine Insel in einem See ragt irgendwo auf der Erde höher auf.',
        'Sie liegt in einem großen See Mittelamerikas, der nah am Pazifik liegt, aber in die Karibik abfließt.',
      ],
    },
    title: { en: 'Two volcanoes in a lake', de: 'Zwei Vulkane in einem See' },
    story: {
      en: 'Concepción, the northern cone, is 1,610 metres high and has been active again since 1880, after a long sleep. Maderas, the southern one, is lower and quiet. Between them lies the isthmus that ties the two into a single island of 276 square kilometres. People have lived here for a very long time: the slopes of Maderas are covered in petroglyphs, and later peoples carved statues from basalt. The lake around the island holds another surprise. Bull sharks live in it. They were long thought to be trapped there, until tagging showed that they swim up the San Juan River from the Caribbean, rapids included.',
      de: 'Der Concepción, der nördliche Kegel, ist 1.610 Meter hoch und seit 1880 wieder aktiv, nach langer Ruhe. Der Maderas im Süden ist niedriger und still. Dazwischen liegt die Landenge, die beide zu einer einzigen Insel von 276 Quadratkilometern macht. Menschen leben hier seit sehr langer Zeit: Die Hänge des Maderas sind voller Felsbilder, spätere Völker schlugen Statuen aus Basalt. Der See ringsum hat noch eine Überraschung. In ihm leben Bullenhaie. Lange dachte man, sie seien dort eingeschlossen. Dann zeigten markierte Tiere, dass sie aus der Karibik den Río San Juan heraufschwimmen, die Stromschnellen eingeschlossen.',
    },
    source: ['Wikipedia: Ometepe', 'https://en.wikipedia.org/wiki/Ometepe'],
  },
  {
    kind: 'border', countries: ['BEL', 'NLD'], at: [51.4425, 4.93], second: [51.4384, 4.9317], offshore: 12,
    name: { en: 'Baarle', de: 'Baarle' },
    banned: ['Baarle-Hertog', 'Baarle-Nassau', 'Breda'],
    clues: {
      en: [
        'In this village the country a house belongs to depends on where its front door is.',
        'The border runs through gardens, shops and cafés and is marked on the pavement.',
        'Twenty-two pieces of one country lie inside the other here, and seven pieces of the second lie inside those.',
        'The two countries are Belgium and the Netherlands. The village lies a few kilometres from the border they share everywhere else.',
      ],
      de: [
        'In diesem Dorf entscheidet die Haustür, zu welchem Land ein Haus gehört.',
        'Die Grenze läuft durch Gärten, Läden und Cafés und ist auf dem Pflaster markiert.',
        'Zweiundzwanzig Stücke des einen Landes liegen hier im anderen, und sieben Stücke des zweiten liegen wiederum in diesen.',
        'Die beiden Länder sind Belgien und die Niederlande. Das Dorf liegt ein paar Kilometer neben der Grenze, die sie sonst überall teilen.',
      ],
    },
    title: { en: 'A border through the living room', de: 'Eine Grenze durchs Wohnzimmer' },
    story: {
      en: 'Baarle is one village and two municipalities: Baarle-Hertog is Belgian, Baarle-Nassau is Dutch. The Belgian part consists of 22 exclaves surrounded by the Netherlands, and inside them lie seven Dutch enclaves. The puzzle goes back to medieval deals between the Lords of Breda and the Dukes of Brabant, who swapped and sold land plot by plot. Where the line cuts through a building, the front door rule applies: a house has its address in the country its front door opens onto. The last gap was closed only in 1995, when a meadow that had belonged to neither side was finally assigned.',
      de: 'Baarle ist ein Dorf und zwei Gemeinden: Baarle-Hertog ist belgisch, Baarle-Nassau niederländisch. Der belgische Teil besteht aus 22 Exklaven mitten in den Niederlanden, und in ihnen liegen sieben niederländische Enklaven. Das Durcheinander stammt aus dem Mittelalter. Die Herren von Breda und die Herzöge von Brabant tauschten und verkauften Land Stück für Stück. Wo die Linie durch ein Gebäude läuft, gilt die Haustürregel: Ein Haus hat seine Adresse in dem Land, in dem seine Haustür liegt. Die letzte Lücke wurde erst 1995 geschlossen. Damals wurde eine Wiese zugeteilt, die bis dahin zu keiner Seite gehört hatte.',
    },
    source: ['Wikipedia: Baarle', 'https://en.wikipedia.org/wiki/Baarle'],
  },
];
