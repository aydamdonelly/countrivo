#!/usr/bin/env node
/*
 * The people of Country Draft in German, and what each of them was in one or two words.
 *
 *   node scripts/build-draft-german.mjs           writes src/data/draft-notes-de.json
 *   node scripts/build-draft-german.mjs --check   fails when that file is not what this table makes
 *
 * The table below is the source. One line per person of the three draft pools (the current one and the frozen
 * pools 3 and 4, which stay byte for byte as they are):
 *
 *   slug | the English note of the pool | role | Rolle | the note in German | the name in German, where it differs
 *
 * The English note is the key. A note that changes in a pool no longer matches its line here, the script
 * stops and names the person, and the German is written again against the new note. A person without a line
 * stops it too, so nobody reaches a board without a role. The game looks German up by person when a view is
 * made (src/lib/game-logic/country-draft/german.ts); boards, snapshots and saved runs keep their English.
 *
 * Roles say what somebody was, not which job fits: "General", "Singer", "Founder". Notes are sentence
 * fragments without a full stop, like the English ones, and start in lower case unless a noun leads.
 *
 * CORRECTED_EN holds the few English notes of a pool that state something wrong. A pool is frozen byte for byte and
 * a board keeps the note it was dealt with, so the correction is told when a view is made, like the German. At the
 * next pool version the note is corrected in src/data/figures.json and its line here goes.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(root, "src/data/draft-notes-de.json");
const POOLS = ["draft-pool.json", "draft-pool-v4.json", "draft-pool-v3.json"];

const TABLE = `
enver-hoxha | ruled Albania from 1944 to 1985 | Dictator | Diktator | regierte Albanien von 1944 bis 1985
skanderbeg | led Albanian resistance to the Ottomans | Commander | Feldherr | führte den albanischen Widerstand gegen die Osmanen
ismail-kadare | novelist of Albania under the dictatorship | Novelist | Schriftsteller | schrieb Romane über Albanien unter der Diktatur
juan-peron | three-time president of Argentina | President | Präsident | dreimal Präsident von Argentinien
eva-peron | first lady and labour campaigner | First lady | First Lady | First Lady und Kämpferin für die Arbeiter
raul-alfonsin | first president after military rule | President | Präsident | erster Präsident nach der Militärherrschaft
jose-de-san-martin | general who freed Argentina, Chile and Peru | General | General | General, der Argentinien, Chile und Peru befreite
astor-piazzolla | composer who remade the tango | Composer | Komponist | Komponist, der den Tango neu erfand
mercedes-sosa | singer of Latin American folk song | Singer | Sängerin | Stimme der lateinamerikanischen Volksmusik
ricardo-darin | actor of Argentine cinema | Actor | Schauspieler | Schauspieler des argentinischen Kinos
jorge-luis-borges | writer of labyrinthine short fiction | Writer | Schriftsteller | schrieb Erzählungen wie Labyrinthe
diego-maradona | footballer who won the 1986 World Cup | Footballer | Fußballer | Fußballer, der 1986 Weltmeister wurde
lionel-messi | footballer with eight Ballons d'Or | Footballer | Fußballer | Fußballer mit acht Ballons d’Or
gabriela-sabatini | tennis champion of the US Open | Tennis player | Tennisspielerin | Tennisspielerin, die die US Open gewann
alfredo-di-stefano | forward of the great Real Madrid side | Footballer | Fußballer | Stürmer der großen Mannschaft von Real Madrid
manu-ginobili | basketball guard with four NBA titles | Basketball player | Basketballer | Basketballer mit vier NBA-Titeln
robert-menzies | longest serving prime minister of Australia | Prime minister | Premierminister | am längsten amtierender Premierminister Australiens
gough-whitlam | prime minister dismissed in 1975 | Prime minister | Premierminister | Premierminister, der 1975 entlassen wurde
julia-gillard | first woman prime minister of Australia | Prime minister | Premierministerin | erste Premierministerin Australiens
john-monash | Australian general on the Western Front | General | General | australischer General an der Westfront
cate-blanchett | actor with two Academy Awards | Actor | Schauspielerin | Schauspielerin mit zwei Oscars
hannah-gadsby | stand-up comedian | Comedian | Stand-up-Comedy | steht mit Stand-up-Comedy auf der Bühne
don-bradman | batter with a Test average of 99.94 | Cricketer | Cricketspieler | Schlagmann mit einem Test-Schnitt von 99,94
cathy-freeman | sprinter who won gold in Sydney | Sprinter | Sprinterin | Sprinterin, die in Sydney Gold gewann
rod-laver | only player to win two calendar grand slams | Tennis player | Tennisspieler | gewann als Einziger zweimal alle vier Grand-Slam-Turniere in einem Jahr
ned-kelly | bushranger who wore iron armour | Outlaw | Gesetzloser | Buschräuber in eiserner Rüstung
maria-theresa | only woman to rule the Habsburg lands | Empress | Herrscherin | einzige Frau, die über die Habsburger Lande herrschte | Maria Theresia
joseph-haydn | shaped the symphony and the string quartet | Composer | Komponist | prägte die Sinfonie und das Streichquartett
sigmund-freud | founder of psychoanalysis | Psychoanalyst | Psychoanalytiker | Begründer der Psychoanalyse
niki-lauda | three-time Formula One world champion | Racing driver | Rennfahrer | dreimal Weltmeister der Formel 1
stromae | singer of Alors on danse and Papaoutai | Singer | Sänger | Sänger von Alors on danse und Papaoutai
jean-claude-van-damme | martial arts film actor | Action actor | Actionschauspieler | Schauspieler in Kampfsportfilmen
georges-lemaitre | proposed the expanding universe | Physicist | Physiker | schlug ein Weltall vor, das sich ausdehnt
andreas-vesalius | founder of modern anatomy | Anatomist | Anatom | Begründer der modernen Anatomie
adolphe-sax | inventor of the saxophone | Inventor | Erfinder | Erfinder des Saxophons
eddy-merckx | cyclist with five Tour de France wins | Cyclist | Radrennfahrer | Radrennfahrer mit fünf Siegen bei der Tour de France
kim-clijsters | tennis player and four-time major winner | Tennis player | Tennisspielerin | Tennisspielerin mit vier Grand-Slam-Titeln
kevin-de-bruyne | playmaker for Belgium and Manchester City | Footballer | Fußballer | Spielmacher für Belgien und Manchester City
getulio-vargas | president of Brazil across two eras | President | Präsident | Präsident Brasiliens in zwei Epochen
juscelino-kubitschek | president who built Brasilia | President | Präsident | Präsident, der Brasília bauen ließ
fernando-henrique-cardoso | president who stabilised Brazil's currency | President | Präsident | Präsident, der Brasiliens Währung stabilisierte
joao-gilberto | guitarist of bossa nova | Guitarist | Gitarrist | Gitarrist des Bossa Nova
gilberto-gil | singer and songwriter of tropicalia | Singer | Sänger | Sänger und Liedermacher der Tropicália
fernanda-montenegro | actor of Central Station | Actor | Schauspielerin | Schauspielerin aus Central Station
chico-anysio | comedian and creator of many characters | Comedian | Komiker | Komiker, der viele Figuren erfand
anitta | pop and funk singer of Envolver | Pop singer | Popsängerin | Pop- und Funksängerin von Envolver
clarice-lispector | novelist and short story writer | Writer | Schriftstellerin | schrieb Romane und Erzählungen
paulo-coelho | novelist of The Alchemist | Novelist | Schriftsteller | Autor von Der Alchimist
pele | footballer who won three World Cups | Footballer | Fußballer | Fußballer, der dreimal Weltmeister wurde
ayrton-senna | three-time Formula One world champion | Racing driver | Rennfahrer | dreimal Weltmeister der Formel 1
ronaldo | striker and two-time world player of the year | Footballer | Fußballer | Stürmer und dreimal Weltfußballer des Jahres
marta | footballer with six world player awards | Footballer | Fußballerin | Fußballerin, sechsmal Weltfußballerin des Jahres
lampiao | leader of the cangaco bandits | Bandit | Bandit | Anführer der Cangaço-Banditen
lester-b-pearson | prime minister and Nobel Peace laureate | Prime minister | Premierminister | Premierminister und Friedensnobelpreisträger
pierre-trudeau | prime minister who patriated the constitution | Prime minister | Premierminister | Premierminister, der Kanada eine eigene Verfassung gab
tommy-douglas | premier who brought in public health insurance | Politician | Politiker | Regierungschef einer Provinz, der die staatliche Krankenversicherung einführte
joni-mitchell | songwriter of Blue | Songwriter | Liedermacherin | Liedermacherin des Albums Blue
celine-dion | singer of stadium ballads | Singer | Sängerin | Sängerin großer Balladen
denis-villeneuve | director of Dune and Arrival | Film director | Regisseur | Regisseur von Dune und Arrival
mary-pickford | silent film star and studio founder | Film star | Filmstar | Stummfilmstar und Gründerin eines Filmstudios
jim-carrey | comic actor | Comic actor | Komiker | Schauspieler in Komödien
john-candy | comic actor | Comic actor | Komiker | Schauspieler in Komödien
chris-hadfield | astronaut who commanded the space station | Astronaut | Astronaut | Astronaut, der die Raumstation kommandierte
wayne-gretzky | ice hockey's all-time leading scorer | Ice hockey player | Eishockeyspieler | erfolgreichster Scorer der Eishockeygeschichte
henri-nestle | founded the food company Nestle | Founder | Unternehmer | gründete den Lebensmittelkonzern Nestlé
henry-dunant | founded the Red Cross | Founder | Gründer | gründete das Rote Kreuz
leonhard-euler | mathematician of unmatched output | Mathematician | Mathematiker | Mathematiker mit einem Werk ohnegleichen
carl-jung | founder of analytical psychology | Psychologist | Psychologe | Begründer der analytischen Psychologie | Carl Gustav Jung
roger-federer | tennis player with twenty major titles | Tennis player | Tennisspieler | Tennisspieler mit zwanzig Grand-Slam-Titeln
salvador-allende | president of Chile from 1970 to 1973 | President | Präsident | Präsident von Chile von 1970 bis 1973
bernardo-o-higgins | commander of Chilean independence forces | Commander | Feldherr | Befehlshaber im chilenischen Unabhängigkeitskrieg
violeta-parra | songwriter of Gracias a la Vida | Songwriter | Liedermacherin | schrieb das Lied Gracias a la Vida
pablo-neruda | poet and Nobel laureate | Poet | Dichter | Dichter und Nobelpreisträger
gabriela-mistral | poet and first Latin American woman laureate | Poet | Dichterin | Dichterin und erste Nobelpreisträgerin Lateinamerikas
qin-shi-huang | first emperor to unite China | Emperor | Kaiser | erster Kaiser, der China einte | Qin Shihuangdi
wu-zetian | only woman to rule China as emperor | Empress | Kaiserin | einzige Frau, die China als Kaiserin regierte
sun-yat-sen | founder of the Chinese republic | Founder of the republic | Republikgründer | Gründer der chinesischen Republik
zhou-enlai | first premier of the People's Republic | Premier | Ministerpräsident | erster Ministerpräsident der Volksrepublik
deng-xiaoping | leader who opened China's economy | Leader | Staatsführer | öffnete Chinas Wirtschaft
sun-tzu | strategist who wrote The Art of War | Strategist | Stratege | Stratege, der Die Kunst des Krieges schrieb | Sunzi
zhang-yimou | director of Raise the Red Lantern | Film director | Regisseur | Regisseur von Rote Laterne
gong-li | actor of Chinese cinema | Actor | Schauspielerin | Schauspielerin des chinesischen Kinos
cui-jian | father of Chinese rock | Rock musician | Rockmusiker | Vater des chinesischen Rock
cai-lun | credited with inventing paper | Inventor | Erfinder | gilt als Erfinder des Papiers
mo-yan | novelist and Nobel laureate | Novelist | Schriftsteller | Romanautor und Nobelpreisträger
du-fu | poet of the Tang dynasty | Poet | Dichter | Dichter der Tang-Zeit
yao-ming | basketball centre and All-Star | Basketball player | Basketballer | Center und All-Star im Basketball
li-na | first Asian player to win a tennis major | Tennis player | Tennisspielerin | gewann als erster Tennisprofi aus Asien ein Grand-Slam-Turnier im Einzel
francisco-de-paula-santander | founding vice president of Gran Colombia | Vice president | Vizepräsident | Vizepräsident von Großkolumbien unter Bolívar
shakira | singer and songwriter | Singer | Sängerin | Sängerin und Liedermacherin
gabriel-garcia-marquez | novelist and Nobel laureate | Novelist | Schriftsteller | Romanautor und Nobelpreisträger
nairo-quintana | climber and Giro d'Italia winner | Cyclist | Radrennfahrer | Bergfahrer und Sieger des Giro d’Italia
jose-marti | poet and leader of Cuban independence | Poet | Dichter | Dichter und Kopf der kubanischen Unabhängigkeit
celia-cruz | queen of salsa | Singer | Sängerin | Königin der Salsa
alejo-carpentier | novelist of the marvellous real | Novelist | Schriftsteller | Romanautor des wunderbar Wirklichen
javier-sotomayor | high jump world record holder | High jumper | Hochspringer | hält den Weltrekord im Hochsprung
vaclav-havel | playwright and first Czech president | Playwright | Dramatiker | Dramatiker und erster tschechischer Präsident
tomas-masaryk | founding president of Czechoslovakia | President | Präsident | erster Präsident der Tschechoslowakei
jan-zizka | Hussite commander who never lost a battle | Commander | Feldherr | Feldherr der Hussiten, der keine Schlacht verlor
gregor-mendel | monk whose pea plants founded genetics | Monk | Mönch | Mönch, dessen Erbsen die Genetik begründeten
franz-kafka | German-language novelist from Prague | Novelist | Schriftsteller | deutschsprachiger Schriftsteller aus Prag
milan-kundera | novelist of The Unbearable Lightness of Being | Novelist | Schriftsteller | Autor von Die unerträgliche Leichtigkeit des Seins
martina-navratilova | tennis player with 18 major singles titles | Tennis player | Tennisspielerin | Tennisspielerin mit 18 Grand-Slam-Titeln im Einzel
otto-von-bismarck | chancellor who unified Germany | Chancellor | Kanzler | Kanzler, der Deutschland einte
konrad-adenauer | first chancellor of West Germany | Chancellor | Kanzler | erster Kanzler der Bundesrepublik
willy-brandt | chancellor and Nobel Peace laureate | Chancellor | Kanzler | Kanzler und Friedensnobelpreisträger
angela-merkel | chancellor of Germany from 2005 to 2021 | Chancellor | Kanzlerin | Kanzlerin von 2005 bis 2021
frederick-the-great | king of Prussia and military reformer | King | König | König von Preußen und Reformer des Heeres | Friedrich der Große
helmuth-von-moltke-the-elder | Prussian chief of staff and strategist | Chief of staff | Generalstabschef | preußischer Generalstabschef und Stratege | Helmuth von Moltke der Ältere
arminius | Germanic chieftain who beat Rome in Teutoburg | Chieftain | Stammesfürst | germanischer Fürst, der Rom im Teutoburger Wald schlug
werner-von-siemens | founded the electrical firm Siemens | Founder | Unternehmer | gründete den Elektrokonzern Siemens
adolf-dassler | founded Adidas | Founder | Unternehmer | gründete Adidas
johann-sebastian-bach | composer of the Brandenburg concertos | Composer | Komponist | Komponist der Brandenburgischen Konzerte
richard-wagner | composer of the Ring cycle | Composer | Komponist | Komponist des Rings des Nibelungen
marlene-dietrich | actor and cabaret singer | Actor | Schauspielerin | Schauspielerin und Sängerin
albert-einstein | physicist who formulated relativity | Physicist | Physiker | Physiker, der die Relativitätstheorie aufstellte
max-planck | founder of quantum theory | Physicist | Physiker | Begründer der Quantentheorie
alexander-von-humboldt | naturalist who mapped the Americas | Naturalist | Naturforscher | Naturforscher, der Lateinamerika bereiste und vermaß
robert-koch | identified the bacteria of tuberculosis | Physician | Arzt | entdeckte den Erreger der Tuberkulose
emmy-noether | mathematician of abstract algebra | Mathematician | Mathematikerin | Mathematikerin der abstrakten Algebra
johann-wolfgang-von-goethe | poet and author of Faust | Poet | Dichter | Dichter und Autor des Faust
thomas-mann | novelist and Nobel laureate | Novelist | Schriftsteller | Romanautor und Nobelpreisträger
bertolt-brecht | playwright and theatre reformer | Playwright | Dramatiker | Dramatiker, der das Theater erneuerte
franz-beckenbauer | won the World Cup as player and as manager | Footballer | Fußballer | Weltmeister als Spieler und als Trainer
steffi-graf | tennis player who won the golden slam | Tennis player | Tennisspielerin | Tennisspielerin, die den Golden Slam gewann
michael-schumacher | seven-time Formula One world champion | Racing driver | Rennfahrer | siebenmal Weltmeister der Formel 1
margrethe-ii | queen of Denmark from 1972 to 2024 | Queen | Königin | Königin von Dänemark von 1972 bis 2024 | Margrethe II.
ole-kirk-christiansen | founded the LEGO toy company | Founder | Unternehmer | gründete den Spielzeughersteller LEGO
mads-mikkelsen | actor of Danish and international film | Actor | Schauspieler | Schauspieler in dänischen und internationalen Filmen
niels-bohr | modelled the structure of the atom | Physicist | Physiker | beschrieb den Aufbau des Atoms
tycho-brahe | astronomer of precise naked-eye observation | Astronomer | Astronom | Astronom, der mit bloßem Auge genau maß
hans-christian-andersen | writer of fairy tales | Writer | Schriftsteller | Märchendichter
caroline-wozniacki | tennis player and former world number one | Tennis player | Tennisspielerin | Tennisspielerin und frühere Nummer eins der Welt
gamal-abdel-nasser | president who nationalised the Suez Canal | President | Präsident | Präsident, der den Suezkanal verstaatlichte
anwar-sadat | president and Nobel Peace laureate | President | Präsident | Präsident und Friedensnobelpreisträger | Anwar as-Sadat
umm-kulthum | the most celebrated singer of the Arab world | Singer | Sängerin | die gefeiertste Sängerin der arabischen Welt
omar-sharif | actor of Doctor Zhivago | Actor | Schauspieler | Schauspieler aus Doktor Schiwago
youssef-chahine | director of Egyptian cinema | Film director | Regisseur | Regisseur des ägyptischen Kinos
faten-hamama | actor of Egyptian cinema | Actor | Schauspielerin | Schauspielerin des ägyptischen Kinos
ismail-yassine | comic actor of Egyptian cinema | Comic actor | Komiker | Komiker des ägyptischen Kinos
naguib-mahfouz | novelist and Nobel laureate | Novelist | Schriftsteller | Romanautor und Nobelpreisträger | Nagib Mahfuz
nawal-el-saadawi | novelist and physician | Writer | Schriftstellerin | Schriftstellerin und Ärztin
mohamed-salah | forward and African player of the year | Footballer | Fußballer | Stürmer und Afrikas Fußballer des Jahres
isabella-i-of-castile | queen who unified the Spanish crowns | Queen | Königin | Königin, die die spanischen Kronen vereinte | Isabella I. von Kastilien
philip-ii-of-spain | king of Spain at the height of its empire | King | König | König von Spanien auf dem Höhepunkt seines Weltreichs | Philipp II. von Spanien
adolfo-suarez | prime minister of the Spanish transition | Prime minister | Ministerpräsident | Ministerpräsident beim Übergang Spaniens zur Demokratie
tomas-de-torquemada | first grand inquisitor of Spain | Grand inquisitor | Großinquisitor | erster Großinquisitor Spaniens
francisco-franco | ruled Spain from 1939 until 1975 | Dictator | Diktator | regierte Spanien von 1939 bis 1975
el-cid | Castilian knight who took Valencia | Knight | Ritter | kastilischer Ritter, der Valencia eroberte
manuel-de-falla | composer of Spanish concert music | Composer | Komponist | Komponist spanischer Konzertmusik
rosalia | singer who reworked flamenco | Singer | Sängerin | Sängerin, die den Flamenco neu deutete | Rosalía
pedro-almodovar | director of Spanish melodrama | Film director | Regisseur | Regisseur spanischer Melodramen
penelope-cruz | actor and Academy Award winner | Actor | Schauspielerin | Schauspielerin und Oscarpreisträgerin
antonio-banderas | actor of Spanish and Hollywood film | Actor | Schauspieler | Schauspieler in spanischen Filmen und in Hollywood
santiago-ramon-y-cajal | founder of modern neuroscience | Neuroscientist | Hirnforscher | Begründer der modernen Hirnforschung
juan-sebastian-elcano | completed the first circumnavigation | Navigator | Seefahrer | vollendete die erste Weltumsegelung
miguel-de-cervantes | wrote Don Quixote | Writer | Schriftsteller | schrieb Don Quijote
federico-garcia-lorca | poet and playwright of Andalusia | Poet | Dichter | Dichter und Dramatiker Andalusiens
rafael-nadal | tennis player with fourteen French Opens | Tennis player | Tennisspieler | Tennisspieler mit vierzehn Siegen bei den French Open
miguel-indurain | cyclist with five Tour de France wins | Cyclist | Radrennfahrer | Radrennfahrer mit fünf Siegen bei der Tour de France
carlos-alcaraz | tennis player and Grand Slam champion | Tennis player | Tennisspieler | Tennisspieler und Grand-Slam-Sieger
charles-de-gaulle | led Free France, founded the Fifth Republic | General | General | führte das Freie Frankreich und gründete die Fünfte Republik
louis-xiv | the Sun King, reigned seventy-two years | King | König | der Sonnenkönig, regierte zweiundsiebzig Jahre | Ludwig XIV.
georges-clemenceau | prime minister at the end of the Great War | Prime minister | Ministerpräsident | Ministerpräsident am Ende des Ersten Weltkriegs
francois-mitterrand | president of France from 1981 to 1995 | President | Präsident | Präsident von Frankreich von 1981 bis 1995
jacques-chirac | president of France from 1995 to 2007 | President | Präsident | Präsident von Frankreich von 1995 bis 2007
maximilien-robespierre | drove the Terror of the French revolution | Revolutionary | Revolutionär | trieb die Schreckensherrschaft der Französischen Revolution voran
joan-of-arc | led French forces at the siege of Orleans | Military leader | Heerführerin | führte französische Truppen bei der Belagerung von Orléans | Jeanne d’Arc
charles-martel | Frankish commander at the battle of Tours | Commander | Feldherr | fränkischer Feldherr in der Schlacht von Tours | Karl Martell
coco-chanel | couturier who founded the Chanel house | Fashion designer | Modeschöpferin | Modeschöpferin, die das Haus Chanel gründete
bernard-arnault | chairman of the LVMH luxury group | Businessman | Unternehmer | Chef des Luxuskonzerns LVMH
edith-piaf | singer of La Vie en Rose | Singer | Sängerin | Sängerin von La Vie en Rose
claude-debussy | composer of Clair de Lune | Composer | Komponist | Komponist von Clair de Lune
maurice-ravel | composer of Bolero | Composer | Komponist | Komponist des Boléro
brigitte-bardot | film star of the French new wave era | Film star | Filmstar | Filmstar aus der Zeit der Nouvelle Vague
jean-luc-godard | director of Breathless | Film director | Regisseur | Regisseur von Außer Atem
catherine-deneuve | actor of French cinema | Actor | Schauspielerin | Schauspielerin des französischen Kinos
sarah-bernhardt | stage actor of the Belle Epoque | Stage actor | Schauspielerin | Bühnenstar der Belle Époque
bernard-pivot | host of the literary show Apostrophes | TV host | Moderator | Moderator der Literatursendung Apostrophes
omar-sy | actor of The Intouchables and Lupin | Actor | Schauspieler | Schauspieler aus Ziemlich beste Freunde und Lupin
marion-cotillard | actor and Academy Award winner | Actor | Schauspielerin | Schauspielerin und Oscarpreisträgerin
louis-pasteur | founded microbiology and pasteurisation | Chemist | Chemiker | begründete die Mikrobiologie und das Pasteurisieren
antoine-lavoisier | founder of modern chemistry | Chemist | Chemiker | Begründer der modernen Chemie
pierre-curie | physicist and Nobel laureate in radioactivity | Physicist | Physiker | Physiker und Nobelpreisträger für die Erforschung der Radioaktivität
jacques-cousteau | undersea explorer and film-maker | Ocean explorer | Meeresforscher | Meeresforscher und Filmemacher
thomas-pesquet | astronaut who flew to the space station | Astronaut | Astronaut | Astronaut, der zur Raumstation flog
victor-hugo | novelist of Les Miserables | Novelist | Schriftsteller | Autor von Die Elenden
albert-camus | novelist and Nobel laureate | Novelist | Schriftsteller | Romanautor und Nobelpreisträger
zinedine-zidane | footballer and later coach | Footballer | Fußballer | Fußballer und später Trainer
marie-jose-perec | sprinter with three Olympic golds | Sprinter | Sprinterin | Sprinterin mit drei olympischen Goldmedaillen
kylian-mbappe | striker and World Cup winner in 2018 | Footballer | Fußballer | Stürmer und Weltmeister von 2018
winston-churchill | wartime prime minister of the United Kingdom | Prime minister | Premierminister | britischer Premierminister im Krieg
elizabeth-i | Tudor queen of England and Ireland | Queen | Königin | Tudor-Königin von England und Irland | Elisabeth I.
elizabeth-ii | queen for seventy years, died in 2022 | Queen | Königin | siebzig Jahre Königin, gestorben 2022 | Elisabeth II.
emmeline-pankhurst | led the British suffragette movement | Suffragette | Frauenrechtlerin | führte die britischen Suffragetten an
bernard-montgomery | British field marshal at El Alamein | Field marshal | Feldmarschall | britischer Feldmarschall bei El Alamein
boudica | Iceni queen who revolted against Rome | Warrior queen | Kriegerkönigin | Königin der Icener, die sich gegen Rom erhob
robert-the-bruce | king of Scots, victor at Bannockburn | King | König | König der Schotten, Sieger von Bannockburn
richard-branson | founded the Virgin group | Founder | Unternehmer | gründete die Virgin-Gruppe
john-lennon | songwriter of the Beatles | Songwriter | Musiker | schrieb Lieder für die Beatles
paul-mccartney | songwriter of the Beatles | Songwriter | Musiker | schrieb Lieder für die Beatles
david-bowie | singer who reinvented himself repeatedly | Singer | Sänger | Sänger, der sich immer wieder neu erfand
elton-john | pianist and songwriter | Pianist | Pianist | Pianist und Liedermacher
adele | singer of 21 and 25 | Singer | Sängerin | Sängerin der Alben 21 und 25
alfred-hitchcock | director of Psycho and Vertigo | Film director | Regisseur | Regisseur von Psycho und Vertigo
judi-dench | actor of stage and screen | Actor | Schauspielerin | Schauspielerin auf der Bühne und im Film
idris-elba | actor and director | Actor | Schauspieler | Schauspieler und Regisseur
charlie-chaplin | silent comedian who created the Tramp | Comedian | Komiker | Stummfilmkomiker, der den Tramp erfand
stan-laurel | comedian of Laurel and Hardy | Comedian | Komiker | Komiker von Laurel und Hardy
eric-morecambe | comedian of Morecambe and Wise | Comedian | Komiker | Komiker des Duos Morecambe und Wise
rowan-atkinson | comedian who created Mr Bean | Comedian | Komiker | Komiker, der Mr. Bean erfand
ricky-gervais | comedian and writer of The Office | Comedian | Komiker | Komiker und Autor von The Office
david-attenborough | natural history broadcaster | Broadcaster | Naturfilmer | Naturfilmer im Fernsehen
graham-norton | chat show host | Chat show host | Talkmaster | moderiert eine Talkshow
christiane-amanpour | international news correspondent | Journalist | Journalistin | Auslandsreporterin im Fernsehen
ed-sheeran | singer and songwriter of Shape of You | Singer | Sänger | Sänger und Liedermacher von Shape of You
dua-lipa | pop singer of Levitating | Pop singer | Popsängerin | Popsängerin von Levitating
emma-watson | actor who played Hermione Granger | Actor | Schauspielerin | Schauspielerin, die Hermine Granger spielte
isaac-newton | set out the laws of motion and gravity | Physicist | Physiker | formulierte die Gesetze der Bewegung und der Schwerkraft
charles-darwin | proposed evolution by natural selection | Naturalist | Naturforscher | erklärte die Evolution durch natürliche Auslese
michael-faraday | discovered electromagnetic induction | Physicist | Physiker | entdeckte die elektromagnetische Induktion
ada-lovelace | wrote the first published algorithm | Mathematician | Mathematikerin | schrieb den ersten veröffentlichten Algorithmus
alan-turing | founded computer science, broke Enigma | Mathematician | Mathematiker | begründete die Informatik und knackte die Enigma
rosalind-franklin | her images revealed the shape of DNA | Chemist | Chemikerin | ihre Aufnahmen zeigten die Gestalt der DNA
ernest-shackleton | Antarctic explorer of the Endurance | Polar explorer | Polarforscher | Antarktisforscher auf der Endurance
stephen-hawking | theorist of black holes | Physicist | Physiker | Theoretiker der Schwarzen Löcher
tim-berners-lee | inventor of the World Wide Web | Inventor | Erfinder | Erfinder des World Wide Web
charles-dickens | novelist of Victorian London | Novelist | Schriftsteller | Romanautor des viktorianischen London
george-orwell | novelist of Animal Farm and 1984 | Novelist | Schriftsteller | Autor von Farm der Tiere und 1984
lewis-hamilton | seven-time Formula One world champion | Racing driver | Rennfahrer | siebenmal Weltmeister der Formel 1
mo-farah | distance runner with four Olympic golds | Runner | Läufer | Langstreckenläufer mit vier olympischen Goldmedaillen
blackbeard | pirate captain who blockaded Charleston | Pirate | Pirat | Piratenkapitän, der Charleston blockierte
bartholomew-roberts | the most prolific pirate of his era | Pirate | Pirat | der erfolgreichste Pirat seiner Zeit
henry-morgan | privateer who raided Panama | Privateer | Freibeuter | Freibeuter, der Panama überfiel
mary-read | pirate who sailed with Anne Bonny | Pirate | Piratin | Piratin, die mit Anne Bonny segelte
dick-turpin | highwayman hanged at York in 1739 | Highwayman | Straßenräuber | Straßenräuber, 1739 in York gehängt
rob-roy-macgregor | Scottish outlaw and cattle drover | Outlaw | Gesetzloser | schottischer Gesetzloser und Viehtreiber
kwame-nkrumah | first president of Ghana | President | Präsident | erster Präsident von Ghana
kofi-annan | secretary general of the United Nations | Diplomat | Diplomat | Generalsekretär der Vereinten Nationen
john-kufuor | president of Ghana from 2001 to 2009 | President | Präsident | Präsident von Ghana von 2001 bis 2009
sarkodie | rapper of Ghanaian hiplife | Rapper | Rapper | Rapper des ghanaischen Hiplife
abedi-pele | midfielder and African player of the year | Footballer | Fußballer | Mittelfeldspieler und Afrikas Fußballer des Jahres
michael-essien | midfielder for Chelsea and Ghana | Footballer | Fußballer | Mittelfeldspieler für Chelsea und Ghana
pericles | Athenian statesman of the golden age | Statesman | Staatsmann | Staatsmann im goldenen Zeitalter Athens | Perikles
cleisthenes | credited with founding Athenian democracy | Statesman | Staatsmann | gilt als Begründer der Demokratie in Athen | Kleisthenes
eleftherios-venizelos | prime minister who shaped modern Greece | Prime minister | Ministerpräsident | Ministerpräsident, der das moderne Griechenland prägte
alexander-the-great | Macedonian king who conquered to the Indus | Conqueror | Eroberer | makedonischer König, der bis zum Indus vordrang | Alexander der Große
leonidas-i | Spartan king who held the pass at Thermopylae | King of Sparta | König von Sparta | König von Sparta, der den Pass an den Thermopylen hielt | Leonidas I.
themistocles | Athenian who won the sea battle of Salamis | Commander | Feldherr | Athener, der die Seeschlacht von Salamis gewann | Themistokles
aristotle-onassis | Greek shipping magnate | Shipping magnate | Reeder | griechischer Reeder | Aristoteles Onassis
maria-callas | operatic soprano | Opera singer | Opernsängerin | Sopranistin der Oper
hippocrates | physician who gave medicine its oath | Physician | Arzt | Arzt, nach dem der Eid der Medizin heißt | Hippokrates
sappho | lyric poet of Lesbos | Poet | Dichterin | Lyrikerin von Lesbos
lajos-kossuth | leader of the 1848 Hungarian revolution | Revolutionary | Revolutionär | Anführer der ungarischen Revolution von 1848
imre-nagy | prime minister during the 1956 uprising | Prime minister | Ministerpräsident | Ministerpräsident während des Aufstands von 1956
franz-liszt | virtuoso pianist and composer | Pianist | Pianist | Klaviervirtuose und Komponist
bela-bartok | composer and collector of folk music | Composer | Komponist | Komponist und Sammler von Volksmusik
john-von-neumann | mathematician of computing and game theory | Mathematician | Mathematiker | Mathematiker der Computer und der Spieltheorie
ferenc-puskas | striker of the Mighty Magyars | Footballer | Fußballer | Stürmer der ungarischen Wunderelf
ashoka | Mauryan emperor who spread Buddhism | Emperor | Kaiser | Kaiser des Maurya-Reichs, der den Buddhismus verbreitete
mahatma-gandhi | led India's independence movement | Independence leader | Freiheitskämpfer | führte Indiens Unabhängigkeitsbewegung an
jawaharlal-nehru | first prime minister of India | Prime minister | Premierminister | erster Premierminister Indiens
b-r-ambedkar | chief architect of India's constitution | Jurist | Jurist | wichtigster Verfasser der indischen Verfassung
jamsetji-tata | founded the Tata industrial group | Industrialist | Industrieller | gründete den Tata-Konzern
lata-mangeshkar | playback singer of thousands of songs | Singer | Sängerin | sang Tausende Lieder für indische Filme
satyajit-ray | director of the Apu trilogy | Film director | Regisseur | Regisseur der Apu-Trilogie
amitabh-bachchan | actor of Hindi cinema | Actor | Schauspieler | Schauspieler des Hindi-Kinos
madhubala | actor of Mughal-e-Azam | Actor | Schauspielerin | Schauspielerin aus Mughal-e-Azam
shah-rukh-khan | actor of Hindi cinema | Actor | Schauspieler | Schauspieler des Hindi-Kinos
prannoy-roy | television journalist and network founder | Journalist | Journalist | Fernsehjournalist und Gründer eines Senders
c-v-raman | physicist and Nobel laureate in light scattering | Physicist | Physiker | Physiker und Nobelpreisträger für die Streuung des Lichts
jagadish-chandra-bose | physicist and plant scientist | Physicist | Physiker | Physiker und Pflanzenforscher
satyendra-nath-bose | physicist of quantum statistics | Physicist | Physiker | Physiker der Quantenstatistik
arundhati-roy | novelist of The God of Small Things | Novelist | Schriftstellerin | Autorin von Der Gott der kleinen Dinge
sachin-tendulkar | batter with one hundred international centuries | Cricketer | Cricketspieler | Schlagmann mit hundert internationalen Centuries
kapil-dev | captain of India's 1983 World Cup side | Cricketer | Cricketspieler | Kapitän der indischen Weltmeister von 1983
milkha-singh | sprinter known as the Flying Sikh | Sprinter | Sprinter | Sprinter, den man den fliegenden Sikh nannte
p-v-sindhu | badminton player and Olympic medallist | Badminton player | Badmintonspielerin | Badmintonspielerin mit olympischen Medaillen
viswanathan-anand | world chess champion | Chess player | Schachspieler | Schachweltmeister
neeraj-chopra | javelin thrower and Olympic champion | Javelin thrower | Speerwerfer | Speerwerfer und Olympiasieger
eamon-de-valera | long-serving Irish taoiseach and president | Head of government | Regierungschef | lange Regierungschef und Präsident Irlands
daniel-o-connell | campaigner for Catholic emancipation | Campaigner | Politiker | kämpfte für die Gleichstellung der Katholiken
mary-robinson | first woman president of Ireland | President | Präsidentin | erste Präsidentin Irlands
sinead-o-connor | singer of Nothing Compares 2 U | Singer | Sängerin | Sängerin von Nothing Compares 2 U
cillian-murphy | actor and Academy Award winner | Actor | Schauspieler | Schauspieler und Oscarpreisträger
james-joyce | novelist of Ulysses | Novelist | Schriftsteller | Autor des Ulysses
oscar-wilde | playwright and wit | Playwright | Dramatiker | Dramatiker mit scharfem Witz
w-b-yeats | poet and Nobel laureate | Poet | Dichter | Dichter und Nobelpreisträger
anne-bonny | pirate active in the Caribbean | Pirate | Piratin | Piratin in der Karibik
cyrus-the-great | founder of the Achaemenid empire | King | König | Gründer des Achämenidenreichs | Kyros der Große
mohammad-mosaddegh | premier who nationalised Iranian oil | Premier | Premierminister | Premierminister, der Irans Öl verstaatlichte
abbas-kiarostami | director of Taste of Cherry | Film director | Regisseur | Regisseur von Der Geschmack der Kirsche
asghar-farhadi | director of A Separation | Film director | Regisseur | Regisseur von Nader und Simin
hafez | Persian lyric poet of Shiraz | Poet | Dichter | persischer Lyriker aus Schiras | Hafis
omar-khayyam | poet and mathematician of the Rubaiyat | Poet | Dichter | Dichter und Mathematiker der Rubaiyat | Omar Chayyam
augustus | first Roman emperor | Emperor | Kaiser | erster römischer Kaiser
alcide-de-gasperi | first premier of the Italian republic | Premier | Ministerpräsident | erster Ministerpräsident der italienischen Republik
sandro-pertini | partisan and president of Italy | President | Präsident | Partisan und Präsident Italiens
victor-emmanuel-ii | first king of a united Italy | King | König | erster König des geeinten Italien | Viktor Emanuel II.
benito-mussolini | founder of Italian fascism, ruled to 1943 | Dictator | Diktator | Begründer des italienischen Faschismus, herrschte bis 1943
julius-caesar | Roman general who crossed the Rubicon | General | Feldherr | römischer Feldherr, der den Rubikon überschritt | Julius Cäsar
scipio-africanus | Roman general who won the battle of Zama | General | Feldherr | römischer Feldherr, der die Schlacht von Zama gewann
enzo-ferrari | founded the Ferrari marque | Founder | Unternehmer | gründete die Marke Ferrari
guccio-gucci | founded the Gucci fashion house | Founder | Unternehmer | gründete das Modehaus Gucci
cosimo-de-medici | Florentine banker and patron of artists | Banker | Bankier | Bankier aus Florenz und Förderer der Künstler | Cosimo de’ Medici
miuccia-prada | designer who leads the Prada group | Fashion designer | Modeschöpferin | Modeschöpferin an der Spitze des Prada-Konzerns
antonio-vivaldi | composer of the Four Seasons | Composer | Komponist | Komponist der Vier Jahreszeiten
luciano-pavarotti | operatic tenor | Opera singer | Opernsänger | Tenor der Oper
federico-fellini | director of La Dolce Vita | Film director | Regisseur | Regisseur von La Dolce Vita
sophia-loren | actor and Academy Award winner | Actor | Schauspielerin | Schauspielerin und Oscarpreisträgerin
toto | comic actor of Neapolitan theatre and film | Comic actor | Komiker | Komiker des neapolitanischen Theaters und Films
galileo-galilei | turned the telescope on the planets | Astronomer | Astronom | richtete das Fernrohr auf die Planeten
leonardo-da-vinci | painter, engineer and anatomist | Painter and inventor | Maler und Erfinder | Maler, Ingenieur und Anatom
enrico-fermi | built the first nuclear reactor | Physicist | Physiker | baute den ersten Kernreaktor
marco-polo | Venetian traveller to the court of the Khan | Traveller | Reisender | Venezianer, der an den Hof des Khans reiste
guglielmo-marconi | pioneer of long-distance radio | Radio pioneer | Funkpionier | Pionier des Funks über weite Strecken
rita-levi-montalcini | neurologist and Nobel laureate | Neurologist | Neurologin | Neurologin und Nobelpreisträgerin
dante-alighieri | poet of the Divine Comedy | Poet | Dichter | Dichter der Göttlichen Komödie
italo-calvino | novelist of Invisible Cities | Novelist | Schriftsteller | Autor von Die unsichtbaren Städte
roberto-baggio | footballer and Ballon d'Or winner | Footballer | Fußballer | Fußballer und Gewinner des Ballon d’Or
valentino-rossi | nine-time motorcycle world champion | Motorcycle racer | Motorradrennfahrer | neunmal Motorrad-Weltmeister
paolo-maldini | defender of Milan and Italy | Footballer | Fußballer | Verteidiger für Milan und Italien
salvatore-giuliano | Sicilian bandit of the 1940s | Bandit | Bandit | sizilianischer Bandit der 1940er-Jahre
marcus-garvey | founder of a global Pan-African movement | Activist | Aktivist | Gründer einer weltweiten panafrikanischen Bewegung
michael-manley | prime minister of Jamaica in the 1970s and 80s | Prime minister | Premierminister | Premierminister Jamaikas in den 1970er- und 80er-Jahren
bob-marley | singer who carried reggae worldwide | Singer | Sänger | Sänger, der den Reggae in die Welt trug
sean-paul | dancehall singer of Temperature | Singer | Sänger | Dancehall-Sänger von Temperature
usain-bolt | sprinter and world record holder | Sprinter | Sprinter | Sprinter und Weltrekordhalter
shelly-ann-fraser-pryce | sprinter with three Olympic golds | Sprinter | Sprinterin | Sprinterin mit drei olympischen Goldmedaillen
tokugawa-ieyasu | first shogun of the Tokugawa period | Shogun | Shogun | erster Shogun der Tokugawa-Zeit
emperor-meiji | emperor of Japan's modernisation era | Emperor | Kaiser | Kaiser in der Zeit, als Japan modern wurde | Kaiser Meiji
shigeru-yoshida | postwar prime minister of Japan | Prime minister | Premierminister | Premierminister Japans nach dem Krieg
shinzo-abe | longest serving prime minister of Japan | Prime minister | Premierminister | am längsten amtierender Premierminister Japans
junichiro-koizumi | prime minister of Japan from 2001 to 2006 | Prime minister | Premierminister | Premierminister Japans von 2001 bis 2006
oda-nobunaga | warlord who began Japan's unification | Warlord | Kriegsherr | Kriegsherr, der Japans Einigung begann
soichiro-honda | founded Honda | Founder | Unternehmer | gründete Honda
akio-morita | co-founded Sony | Founder | Unternehmer | gründete Sony mit
konosuke-matsushita | founded the firm now called Panasonic | Founder | Unternehmer | gründete die Firma, die heute Panasonic heißt
sakichi-toyoda | loom inventor whose firm became Toyota | Inventor | Erfinder | erfand Webstühle, aus seiner Firma wurde Toyota
joe-hisaishi | composer of animated film scores | Composer | Komponist | Komponist der Musik zu Animationsfilmen
akira-kurosawa | director of Seven Samurai | Film director | Regisseur | Regisseur von Die sieben Samurai
toshiro-mifune | actor of samurai cinema | Actor | Schauspieler | Schauspieler der Samuraifilme
hayao-miyazaki | animator and director of Spirited Away | Animator | Trickfilmer | Zeichner und Regisseur von Chihiros Reise ins Zauberland
murasaki-shikibu | wrote The Tale of Genji | Writer | Schriftstellerin | schrieb Die Geschichte vom Prinzen Genji
matsuo-basho | master of the haiku | Poet | Dichter | Meister des Haiku
haruki-murakami | novelist of Norwegian Wood | Novelist | Schriftsteller | Autor von Naokos Lächeln
yasunari-kawabata | novelist and Nobel laureate | Novelist | Schriftsteller | Romanautor und Nobelpreisträger
shohei-ohtani | baseball player who pitches and bats | Baseball player | Baseballspieler | Baseballspieler, der wirft und schlägt
naomi-osaka | tennis player with four major titles | Tennis player | Tennisspielerin | Tennisspielerin mit vier Grand-Slam-Titeln
yuzuru-hanyu | figure skater with two Olympic golds | Figure skater | Eiskunstläufer | Eiskunstläufer mit zwei olympischen Goldmedaillen
jomo-kenyatta | first president of Kenya | President | Präsident | erster Präsident von Kenia
wangari-maathai | tree-planting campaigner and Nobel laureate | Environmentalist | Umweltschützerin | pflanzte Bäume und bekam den Friedensnobelpreis
eliud-kipchoge | marathon runner and Olympic champion | Marathon runner | Marathonläufer | Marathonläufer und Olympiasieger
kim-dae-jung | president and Nobel Peace laureate | President | Präsident | Präsident und Friedensnobelpreisträger
ban-ki-moon | secretary general of the United Nations | Diplomat | Diplomat | Generalsekretär der Vereinten Nationen
lee-byung-chul | founded Samsung | Founder | Unternehmer | gründete Samsung
bong-joon-ho | director of Parasite | Film director | Regisseur | Regisseur von Parasite
park-chan-wook | director of Oldboy | Film director | Regisseur | Regisseur von Oldboy
psy | singer of Gangnam Style | Singer | Sänger | Sänger von Gangnam Style
han-kang | novelist and Nobel laureate | Novelist | Schriftstellerin | Romanautorin und Nobelpreisträgerin
son-heung-min | forward and captain of South Korea | Footballer | Fußballer | Stürmer und Kapitän Südkoreas
kim-yuna | figure skater and Olympic champion | Figure skater | Eiskunstläuferin | Eiskunstläuferin und Olympiasiegerin
mohammed-v-of-morocco | first king of independent Morocco | King | König | erster König des unabhängigen Marokko | Mohammed V. von Marokko
ibn-battuta | traveller who crossed the medieval world | Traveller | Reisender | bereiste die Welt des Mittelalters
hicham-el-guerrouj | middle distance world record holder | Runner | Läufer | Weltrekordhalter auf der Mittelstrecke
nawal-el-moutawakel | first Muslim woman to win Olympic gold | Hurdler | Hürdenläuferin | erste muslimische Frau mit olympischem Gold
benito-juarez | reforming president of nineteenth century Mexico | President | Präsident | Reformpräsident Mexikos im 19. Jahrhundert
lazaro-cardenas | president who nationalised Mexican oil | President | Präsident | Präsident, der Mexikos Öl verstaatlichte
porfirio-diaz | held the Mexican presidency for three decades | President | Präsident | hielt sich drei Jahrzehnte im mexikanischen Präsidentenamt
emiliano-zapata | commander of the southern revolutionary army | Revolutionary | Revolutionär | Befehlshaber der Revolutionsarmee des Südens
pancho-villa | revolutionary general of northern Mexico | Revolutionary general | Revolutionsgeneral | General der Revolution im Norden Mexikos
carlos-slim | Mexican telecoms magnate | Businessman | Unternehmer | mexikanischer Telekom-Unternehmer
juan-gabriel | singer and songwriter | Singer | Sänger | Sänger und Liedermacher
guillermo-del-toro | director of Pan's Labyrinth | Film director | Regisseur | Regisseur von Pans Labyrinth
alfonso-cuaron | director of Roma and Gravity | Film director | Regisseur | Regisseur von Roma und Gravity
maria-felix | star of the golden age of Mexican cinema | Film star | Filmstar | Star der goldenen Zeit des mexikanischen Kinos
jacobo-zabludovsky | long-running Mexican news anchor | News anchor | Nachrichtensprecher | über Jahrzehnte Nachrichtensprecher in Mexiko
octavio-paz | poet and Nobel laureate | Poet | Dichter | Dichter und Nobelpreisträger
juan-rulfo | novelist of Pedro Paramo | Novelist | Schriftsteller | Autor von Pedro Páramo
hugo-sanchez | striker and five-time Spanish league top scorer | Footballer | Fußballer | Stürmer und fünfmal Torschützenkönig in Spanien
julio-cesar-chavez | boxer with a long unbeaten run | Boxer | Boxer | Boxer, der lange ungeschlagen blieb
ana-guevara | 400 metres world champion | Runner | Läuferin | Weltmeisterin über 400 Meter
nnamdi-azikiwe | first president of Nigeria | President | Präsident | erster Präsident von Nigeria
obafemi-awolowo | premier of Nigeria's Western Region | Politician | Politiker | Regierungschef der Westregion Nigerias
olusegun-obasanjo | president of Nigeria from 1999 to 2007 | President | Präsident | Präsident von Nigeria von 1999 bis 2007
aliko-dangote | founded the Dangote cement group | Industrialist | Industrieller | gründete den Zementkonzern Dangote
ngozi-okonjo-iweala | finance minister and head of the WTO | Economist | Ökonomin | Finanzministerin und Chefin der Welthandelsorganisation
fela-kuti | created Afrobeat | Musician | Musiker | erfand den Afrobeat
burna-boy | Afrobeats singer | Singer | Sänger | Afrobeats-Sänger
wizkid | Afrobeats singer of Essence | Singer | Sänger | Afrobeats-Sänger von Essence
chinua-achebe | novelist of Things Fall Apart | Novelist | Schriftsteller | Autor von Alles zerfällt
wole-soyinka | playwright and Nobel laureate | Playwright | Dramatiker | Dramatiker und Nobelpreisträger
chimamanda-ngozi-adichie | novelist of Half of a Yellow Sun | Novelist | Schriftstellerin | Autorin von Die Hälfte der Sonne
william-the-silent | led the Dutch revolt against Spain | Statesman | Staatsmann | führte den Aufstand der Niederländer gegen Spanien an | Wilhelm von Oranien
antonie-van-leeuwenhoek | first to see microbes through a lens | Naturalist | Naturforscher | sah als Erster Mikroben durch eine Linse
johan-cruyff | footballer and coach of total football | Footballer | Fußballer | Fußballer und Trainer des totalen Fußballs
gro-harlem-brundtland | prime minister of Norway and head of the WHO | Prime minister | Ministerpräsidentin | Ministerpräsidentin Norwegens und Chefin der Weltgesundheitsorganisation
edvard-grieg | composer of the Peer Gynt suites | Composer | Komponist | Komponist der Peer-Gynt-Suiten
kygo | DJ and producer of tropical house | DJ | DJ | DJ und Produzent von Tropical House
roald-amundsen | first to reach the South Pole | Polar explorer | Polarforscher | erreichte als Erster den Südpol
fridtjof-nansen | polar explorer and relief organiser | Polar explorer | Polarforscher | Polarforscher und Organisator von Hilfe für Flüchtlinge
thor-heyerdahl | crossed the Pacific on the Kon-Tiki raft | Explorer | Forschungsreisender | überquerte den Pazifik auf dem Floß Kon-Tiki
henrik-ibsen | playwright of A Doll's House | Playwright | Dramatiker | Dramatiker von Nora oder Ein Puppenheim
magnus-carlsen | world chess champion | Chess player | Schachspieler | Schachweltmeister
erling-haaland | striker and record Premier League scorer | Footballer | Fußballer | Stürmer mit dem Torrekord einer Premier-League-Saison
michael-joseph-savage | prime minister who built the welfare state | Prime minister | Premierminister | Premierminister, der den Sozialstaat aufbaute
jacinda-ardern | prime minister of New Zealand until 2023 | Prime minister | Premierministerin | Premierministerin Neuseelands bis 2023
lorde | songwriter of Pure Heroine | Songwriter | Liedermacherin | Liedermacherin des Albums Pure Heroine
peter-jackson | director of The Lord of the Rings | Film director | Regisseur | Regisseur von Der Herr der Ringe
taika-waititi | director of Jojo Rabbit and Thor: Ragnarok | Film director | Regisseur | Regisseur von Jojo Rabbit und Thor: Tag der Entscheidung
ernest-rutherford | split the atom and named its nucleus | Physicist | Physiker | entdeckte den Atomkern und gab dem Proton den Namen
edmund-hillary | first to summit Everest with Tenzing | Mountaineer | Bergsteiger | stand mit Tenzing als Erster auf dem Everest
richie-mccaw | captain of two Rugby World Cup winning sides | Rugby player | Rugbyspieler | Kapitän von zwei Rugby-Weltmeistermannschaften
muhammad-ali-jinnah | founder of Pakistan | Founder of the state | Staatsgründer | Gründer Pakistans
benazir-bhutto | first woman to lead a Muslim-majority state | Prime minister | Premierministerin | erste Frau an der Spitze eines mehrheitlich muslimischen Staates
nusrat-fateh-ali-khan | qawwali singer | Singer | Sänger | Qawwali-Sänger
jahangir-khan | squash player unbeaten for five years | Squash player | Squashspieler | Squashspieler, fünf Jahre ungeschlagen
wasim-akram | fast bowler with over 900 wickets | Cricketer | Cricketspieler | schneller Werfer mit über 900 Wickets
ferdinand-marcos | ruled the Philippines under martial law | Dictator | Diktator | regierte die Philippinen unter Kriegsrecht
lino-brocka | director of Philippine cinema | Film director | Regisseur | Regisseur des philippinischen Kinos
jose-rizal | novelist and national hero | Novelist | Schriftsteller | Romanautor und Nationalheld
manny-pacquiao | boxing world champion at eight weights | Boxer | Boxer | Boxweltmeister in acht Gewichtsklassen
jozef-pi-sudski | marshal and head of state of Poland | Marshal | Marschall | Marschall und Staatschef Polens
lech-wa-esa | Solidarity founder and president of Poland | Union leader | Gewerkschafter | Gründer von Solidarność und Präsident Polens
casimir-iii-the-great | king who codified Polish law | King | König | König, der das polnische Recht aufschreiben ließ | Kasimir der Große
tadeusz-kosciuszko | engineer and general in Poland and America | General | General | Ingenieur und General in Polen und Amerika
frederic-chopin | composer for the piano | Composer | Komponist | Komponist für das Klavier
krzysztof-kieslowski | director of the Three Colours films | Film director | Regisseur | Regisseur der Drei-Farben-Filme
nicolaus-copernicus | placed the Sun at the centre | Astronomer | Astronom | setzte die Sonne in die Mitte | Nikolaus Kopernikus
marie-curie | Polish-French physicist, two Nobel prizes | Physicist | Physikerin | polnisch-französische Physikerin mit zwei Nobelpreisen
wis-awa-szymborska | poet and Nobel laureate | Poet | Dichterin | Dichterin und Nobelpreisträgerin
mario-soares | prime minister and president of Portugal | President | Präsident | Ministerpräsident und Präsident Portugals
antonio-de-oliveira-salazar | ruled Portugal's Estado Novo for decades | Dictator | Diktator | herrschte jahrzehntelang über Portugals Estado Novo
amalia-rodrigues | the voice of Portuguese fado | Singer | Sängerin | die Stimme des portugiesischen Fado
vasco-da-gama | sailed the sea route to India | Navigator | Seefahrer | fand den Seeweg nach Indien
ferdinand-magellan | led the first circumnavigation voyage | Navigator | Seefahrer | führte die erste Fahrt um die Welt an
cristiano-ronaldo | footballer and record international scorer | Footballer | Fußballer | Fußballer und Rekordtorschütze der Länderspiele
eusebio | striker of the 1966 World Cup | Footballer | Fußballer | Stürmer der Weltmeisterschaft 1966
peter-the-great | tsar who founded Saint Petersburg | Tsar | Zar | Zar, der Sankt Petersburg gründete | Peter der Große
catherine-the-great | empress who expanded the Russian empire | Empress | Zarin | Zarin, die das Russische Reich vergrößerte | Katharina die Große
alexander-ii-of-russia | tsar who emancipated the serfs | Tsar | Zar | Zar, der die Leibeigenen befreite | Alexander II. von Russland
vladimir-lenin | led the 1917 revolution and the early USSR | Revolutionary | Revolutionär | führte die Revolution von 1917 und die frühe Sowjetunion | Wladimir Lenin
mikhail-gorbachev | last leader of the Soviet Union | Head of state | Staatschef | letzter Staatschef der Sowjetunion | Michail Gorbatschow
ivan-the-terrible | first tsar of Russia, feared for his purges | Tsar | Zar | erster Zar Russlands, gefürchtet für seine Säuberungen | Iwan der Schreckliche
joseph-stalin | ruled the Soviet Union from 1924 to 1953 | Dictator | Diktator | herrschte von 1924 bis 1953 über die Sowjetunion | Josef Stalin
alexander-suvorov | Russian field marshal, undefeated in the field | Field marshal | Feldmarschall | russischer Feldmarschall, im Feld unbesiegt | Alexander Suworow
mikhail-kutuzov | field marshal against Napoleon in 1812 | Field marshal | Feldmarschall | Feldmarschall gegen Napoleon im Jahr 1812 | Michail Kutusow
alexander-nevsky | prince who beat the Teutonic knights on ice | Prince | Fürst | Fürst, der die Ordensritter auf dem Eis schlug | Alexander Newski
sergei-rachmaninoff | pianist and composer | Pianist | Pianist | Pianist und Komponist | Sergei Rachmaninow
dmitri-shostakovich | symphonist of the Soviet century | Composer | Komponist | Sinfoniker des sowjetischen Jahrhunderts | Dmitri Schostakowitsch
sergei-eisenstein | director of Battleship Potemkin | Film director | Regisseur | Regisseur von Panzerkreuzer Potemkin
andrei-tarkovsky | director of Solaris and Stalker | Film director | Regisseur | Regisseur von Solaris und Stalker | Andrei Tarkowski
konstantin-stanislavski | actor who founded a system of training | Actor | Schauspieler | Schauspieler, der eine Lehre der Schauspielkunst begründete | Konstantin Stanislawski
anna-politkovskaya | reporter on the Chechen wars | Reporter | Reporterin | berichtete über die Tschetschenienkriege | Anna Politkowskaja
dmitri-mendeleev | drew up the periodic table | Chemist | Chemiker | stellte das Periodensystem auf | Dmitri Mendelejew
ivan-pavlov | physiologist of conditioned reflexes | Physiologist | Physiologe | erforschte die bedingten Reflexe | Iwan Pawlow
konstantin-tsiolkovsky | theorist of spaceflight | Rocket theorist | Raumfahrtpionier | Vordenker der Raumfahrt | Konstantin Ziolkowski
yuri-gagarin | first person in space | Cosmonaut | Kosmonaut | erster Mensch im Weltraum | Juri Gagarin
valentina-tereshkova | first woman in space | Cosmonaut | Kosmonautin | erste Frau im Weltraum | Walentina Tereschkowa
leo-tolstoy | novelist of War and Peace | Novelist | Schriftsteller | Autor von Krieg und Frieden | Leo Tolstoi
fyodor-dostoevsky | novelist of Crime and Punishment | Novelist | Schriftsteller | Autor von Schuld und Sühne | Fjodor Dostojewski
anton-chekhov | short story writer and playwright | Writer | Schriftsteller | schrieb Erzählungen und Theaterstücke | Anton Tschechow
alexander-pushkin | founder of modern Russian poetry | Poet | Dichter | Begründer der modernen russischen Dichtung | Alexander Puschkin
anna-akhmatova | poet of Requiem | Poet | Dichterin | Dichterin des Requiems | Anna Achmatowa
lev-yashin | goalkeeper and only keeper to win the Ballon d'Or | Goalkeeper | Torwart | einziger Torwart, der den Ballon d’Or gewann | Lew Jaschin
leopold-sedar-senghor | first president of Senegal and a poet | President | Präsident | erster Präsident des Senegal und Dichter
youssou-n-dour | singer of mbalax | Singer | Sänger | Sänger des Mbalax
ousmane-sembene | novelist and father of African cinema | Film director | Regisseur | Schriftsteller und Vater des afrikanischen Kinos
mariama-ba | novelist of So Long a Letter | Novelist | Schriftstellerin | Autorin von Ein so langer Brief
sadio-mane | forward and African player of the year | Footballer | Fußballer | Stürmer und Afrikas Fußballer des Jahres
dag-hammarskjold | secretary general of the United Nations | Diplomat | Diplomat | Generalsekretär der Vereinten Nationen
gustavus-adolphus | king and commander in the Thirty Years War | King | König | König und Feldherr im Dreißigjährigen Krieg | Gustav II. Adolf
ingvar-kamprad | founded IKEA | Founder | Unternehmer | gründete IKEA
avicii | producer and dance music DJ | DJ | DJ | Produzent und DJ für Tanzmusik
ingmar-bergman | director of The Seventh Seal | Film director | Regisseur | Regisseur von Das siebente Siegel
greta-garbo | film star of the silent and early sound era | Film star | Filmstar | Filmstar der Stummfilmzeit und des frühen Tonfilms
ingrid-bergman | actor of Casablanca | Actor | Schauspielerin | Hauptdarstellerin im Film Casablanca
astrid-lindgren | created Pippi Longstocking | Writer | Schriftstellerin | erfand Pippi Langstrumpf
bjorn-borg | tennis player with five straight Wimbledons | Tennis player | Tennisspieler | Tennisspieler mit fünf Wimbledonsiegen in Folge
mustafa-kemal-ataturk | founder of the Turkish republic | Founder of the state | Staatsgründer | Gründer der türkischen Republik
suleiman-the-magnificent | longest reigning Ottoman sultan | Sultan | Sultan | am längsten herrschender osmanischer Sultan | Süleyman der Prächtige
mehmed-ii | sultan who took Constantinople in 1453 | Sultan | Sultan | Sultan, der 1453 Konstantinopel eroberte | Mehmed II.
hayreddin-barbarossa | Ottoman admiral of the sixteenth century | Admiral | Admiral | osmanischer Admiral des 16. Jahrhunderts | Khair ad-Din Barbarossa
sezen-aksu | songwriter of modern Turkish pop | Songwriter | Liedermacherin | Liedermacherin des modernen türkischen Pop
nuri-bilge-ceylan | director of Winter Sleep | Film director | Regisseur | Regisseur von Winterschlaf
yaroslav-the-wise | grand prince of Kyiv and lawgiver | Grand prince | Großfürst | Großfürst von Kiew und Gesetzgeber | Jaroslaw der Weise
bohdan-khmelnytsky | Cossack hetman of the 1648 uprising | Cossack leader | Kosakenführer | Hetman der Kosaken im Aufstand von 1648 | Bohdan Chmelnyzkyj
taras-shevchenko | poet and painter, national bard | Poet | Dichter | Dichter und Maler, Nationaldichter der Ukraine | Taras Schewtschenko
andriy-shevchenko | striker and Ballon d'Or winner | Footballer | Fußballer | Stürmer und Gewinner des Ballon d’Or | Andrij Schewtschenko
oleksandr-usyk | undisputed heavyweight boxing champion | Boxer | Boxer | unumstrittener Boxweltmeister im Schwergewicht
george-washington | first president of the United States | President | Präsident | erster Präsident der Vereinigten Staaten
abraham-lincoln | 16th president, led the Union in the Civil War | President | Präsident | 16. Präsident, führte die Nordstaaten im Bürgerkrieg
franklin-d-roosevelt | four-term president through depression and war | President | Präsident | Präsident in vier Amtszeiten durch Wirtschaftskrise und Krieg
barack-obama | 44th president of the United States | President | Präsident | 44. Präsident der Vereinigten Staaten
martin-luther-king-jr | led the American civil rights movement | Civil rights leader | Bürgerrechtler | führte die amerikanische Bürgerrechtsbewegung an
dwight-d-eisenhower | supreme allied commander in Europe in 1944 | General | General | Oberbefehlshaber der Alliierten in Europa im Jahr 1944
ulysses-s-grant | Union commander, later president | General | General | Befehlshaber der Nordstaaten, später Präsident
douglas-macarthur | American general in the Pacific and Korea | General | General | amerikanischer General im Pazifik und in Korea
john-d-rockefeller | oil magnate who built Standard Oil | Oil magnate | Ölmagnat | Ölmagnat, der Standard Oil aufbaute
andrew-carnegie | steel magnate who funded public libraries | Steel magnate | Stahlmagnat | Stahlmagnat, der öffentliche Bibliotheken stiftete
walt-disney | founded the animation studio in his name | Founder | Unternehmer | gründete das Trickfilmstudio, das seinen Namen trägt
steve-jobs | co-founded Apple | Founder | Unternehmer | gründete Apple mit
warren-buffett | investor who runs Berkshire Hathaway | Investor | Investor | Investor an der Spitze von Berkshire Hathaway
bill-gates | co-founder of Microsoft | Founder | Unternehmer | Mitgründer von Microsoft
duke-ellington | bandleader and composer | Bandleader | Bandleader | Bandleader und Komponist
aretha-franklin | soul singer of Respect | Soul singer | Soulsängerin | Soulsängerin von Respect
johnny-cash | country singer in black | Country singer | Countrysänger | Countrysänger in Schwarz
bob-dylan | songwriter and Nobel laureate | Songwriter | Liedermacher | Liedermacher und Nobelpreisträger
jimi-hendrix | guitarist who rewired the instrument | Guitarist | Gitarrist | Gitarrist, der sein Instrument neu erfand
michael-jackson | singer of Thriller | Singer | Sänger | Sänger von Thriller
dolly-parton | country songwriter and singer | Country singer | Countrysängerin | Countrysängerin und Liedermacherin
beyonce | singer and stadium performer | Singer | Sängerin | Sängerin, die Stadien füllt | Beyoncé
marilyn-monroe | film star of the 1950s | Film star | Filmstar | Filmstar der 1950er-Jahre
orson-welles | director and star of Citizen Kane | Film director | Regisseur | Regisseur und Hauptdarsteller von Citizen Kane
katharine-hepburn | actor with four Academy Awards | Actor | Schauspielerin | Schauspielerin mit vier Oscars
sidney-poitier | first Black man to win the acting Oscar | Actor | Schauspieler | erster Schwarzer mit dem Oscar als bester Hauptdarsteller
lucille-ball | comic actor and studio head | Comic actor | Komikerin | Komikerin und Chefin eines Studios
groucho-marx | comedian of the Marx Brothers | Comedian | Komiker | Komiker der Marx Brothers
buster-keaton | silent comedian and stunt performer | Comedian | Komiker | Stummfilmkomiker, der seine Stunts selbst machte
richard-pryor | stand-up comedian | Comedian | Komiker | Stand-up-Komiker
robin-williams | comedian and actor | Comedian | Komiker | Komiker und Schauspieler
joan-rivers | stand-up comedian and host | Comedian | Komikerin | Stand-up-Komikerin und Moderatorin
jerry-seinfeld | stand-up comedian | Comedian | Komiker | Stand-up-Komiker
eddie-murphy | comedian and actor | Comedian | Komiker | Komiker und Schauspieler
edward-r-murrow | radio and television reporter | Reporter | Reporter | Reporter im Radio und im Fernsehen
barbara-walters | news anchor and interviewer | News anchor | Moderatorin | Nachrichtenmoderatorin und Interviewerin
oprah-winfrey | talk show host and producer | Talk show host | Talkmasterin | Talkmasterin und Produzentin
david-letterman | late night talk show host | Talk show host | Talkmaster | Talkmaster im Spätprogramm
nellie-bly | reporter who went undercover and around the world | Reporter | Reporterin | Reporterin, die verdeckt recherchierte und um die Welt reiste
martha-gellhorn | war correspondent for six decades | War correspondent | Kriegsreporterin | sechs Jahrzehnte Kriegsreporterin
taylor-swift | singer and songwriter of the Eras Tour | Singer | Sängerin | Sängerin und Liedermacherin der Eras Tour
benjamin-franklin | printer and experimenter with electricity | Inventor | Erfinder | Drucker, der mit Elektrizität experimentierte
thomas-edison | prolific inventor of the electric age | Inventor | Erfinder | Erfinder mit unzähligen Patenten im Zeitalter des Stroms
katherine-johnson | NASA mathematician of the Apollo era | Mathematician | Mathematikerin | Mathematikerin der NASA zur Zeit von Apollo
neil-armstrong | first person to walk on the Moon | Astronaut | Astronaut | erster Mensch auf dem Mond
grace-hopper | computing pioneer and naval officer | Computer scientist | Informatikerin | Pionierin der Informatik und Marineoffizierin
jonas-salk | developed the first polio vaccine | Physician | Arzt | entwickelte den ersten Impfstoff gegen Kinderlähmung
barbara-mcclintock | geneticist who found jumping genes | Geneticist | Genetikerin | Genetikerin, die springende Gene entdeckte
carl-sagan | astronomer and science broadcaster | Astronomer | Astronom | Astronom, der Wissenschaft im Fernsehen erklärte
mark-twain | novelist of the Mississippi river | Novelist | Schriftsteller | Romanautor des Mississippi
ernest-hemingway | novelist of spare declarative prose | Novelist | Schriftsteller | Romanautor der knappen, klaren Sätze
edgar-allan-poe | poet and inventor of the detective story | Writer | Schriftsteller | Dichter und Erfinder der Detektivgeschichte
jesse-owens | won four golds at the 1936 Olympics | Athlete | Leichtathlet | gewann vier Goldmedaillen bei Olympia 1936
michael-jordan | basketball champion with six titles | Basketball player | Basketballer | Basketballer mit sechs Meistertiteln
serena-williams | tennis player with 23 major singles titles | Tennis player | Tennisspielerin | Tennisspielerin mit 23 Grand-Slam-Titeln im Einzel
michael-phelps | swimmer with 23 Olympic golds | Swimmer | Schwimmer | Schwimmer mit 23 olympischen Goldmedaillen
simone-biles | gymnast and multiple Olympic champion | Gymnast | Turnerin | Turnerin und mehrfache Olympiasiegerin
lebron-james | basketball forward and NBA scoring leader | Basketball player | Basketballer | Basketballer mit den meisten Punkten der NBA-Geschichte
jesse-james | outlaw who robbed banks and trains | Outlaw | Gesetzloser | Gesetzloser, der Banken und Züge überfiel
billy-the-kid | gunfighter of the American southwest | Gunfighter | Revolverheld | Revolverheld im Südwesten der USA
butch-cassidy | leader of the Wild Bunch | Outlaw | Gesetzloser | Anführer der Bande Wild Bunch
al-capone | Chicago racketeer of the Prohibition years | Gangster | Gangster | Gangsterboss in Chicago zur Zeit der Prohibition
john-dillinger | bank robber of the 1930s | Bank robber | Bankräuber | Bankräuber der 1930er-Jahre
belle-starr | outlaw of the Indian Territory | Outlaw | Gesetzlose | Gesetzlose im Indianerterritorium
jean-lafitte | privateer of the Gulf of Mexico | Privateer | Freibeuter | Freibeuter im Golf von Mexiko
nelson-mandela | first president of democratic South Africa | President | Präsident | erster Präsident des demokratischen Südafrika
desmond-tutu | archbishop and anti-apartheid campaigner | Archbishop | Erzbischof | Erzbischof und Kämpfer gegen die Apartheid
steve-biko | founder of the Black Consciousness Movement | Activist | Aktivist | Gründer der Black-Consciousness-Bewegung
shaka | Zulu king who reorganised the army | King of the Zulu | Zulukönig | Zulukönig, der das Heer neu ordnete
miriam-makeba | singer known as Mama Africa | Singer | Sängerin | Sängerin, die man Mama Africa nannte
hugh-masekela | trumpeter and songwriter | Trumpeter | Trompeter | Trompeter und Liedermacher
john-kani | actor and playwright | Actor | Schauspieler | Schauspieler und Dramatiker
j-m-coetzee | novelist and Nobel laureate | Novelist | Schriftsteller | Romanautor und Nobelpreisträger
siya-kolisi | captain of two Rugby World Cup winning sides | Rugby player | Rugbyspieler | Kapitän von zwei Rugby-Weltmeistermannschaften
caster-semenya | middle distance Olympic champion | Runner | Läuferin | Olympiasiegerin auf der Mittelstrecke
strive-masiyiwa | founded the Econet telecoms group | Founder | Unternehmer | gründete den Telekomkonzern Econet
thomas-mapfumo | created chimurenga music | Musician | Musiker | erfand die Chimurenga-Musik
tsitsi-dangarembga | novelist of Nervous Conditions | Novelist | Schriftstellerin | Autorin von Nervous Conditions
kirsty-coventry | swimmer with seven Olympic medals | Swimmer | Schwimmerin | Schwimmerin mit sieben olympischen Medaillen
david-ben-gurion | first prime minister of Israel | Prime minister | Ministerpräsident | erster Ministerpräsident Israels
golda-meir | prime minister of Israel in the 1970s | Prime minister | Ministerpräsidentin | Ministerpräsidentin Israels in den 1970er-Jahren
yitzhak-rabin | prime minister and Nobel Peace laureate | Prime minister | Ministerpräsident | Ministerpräsident und Friedensnobelpreisträger | Jitzchak Rabin
ofra-haza | singer of Yemenite-Israeli song | Singer | Sängerin | Sängerin jemenitisch-israelischer Lieder
amos-oz | novelist and essayist | Novelist | Schriftsteller | Romanautor und Essayist
`;

/** slug -> the English note as it is told now, up to 52 letters like a note of the pool. */
const CORRECTED_EN = {
  // FIFA World Player of the Year in 1996, 1997 and 2002; the Ballon d'Or twice.
  ronaldo: "striker and three-time world player of the year",
  // The record is the 36 goals of the season 2022/23; the most goals of all time are Alan Shearer's.
  "erling-haaland": "striker, most goals in a Premier League season",
  // Vice president from 1821 to 1827, and not the first to hold the office.
  "francisco-de-paula-santander": "vice president of Gran Colombia under Bolívar",
  // He found the nucleus (1911) and named the proton (1920); the atom was first split under his direction, by others.
  "ernest-rutherford": "discovered the atomic nucleus and named the proton",
};

/** The slug of a person, exactly as src/lib/game-logic/country-draft/roster.ts makes it. */
function figureSlug(name) {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

const problems = [];
const rows = new Map();
for (const line of TABLE.split("\n")) {
  if (!line.trim()) continue;
  const cells = line.split(" | ").map((cell) => cell.trim());
  if (cells.length < 5 || cells.length > 6 || cells.some((cell) => !cell)) { problems.push(`not a line of five or six cells: ${line}`); continue; }
  const [slug, en, role, roleDe, de, nameDe] = cells;
  if (rows.has(slug)) problems.push(`twice in the table: ${slug}`);
  for (const text of [role, roleDe, de, nameDe ?? ""]) {
    if (/[!\u2014\u2013]/.test(text)) problems.push(`exclamation mark or dash in ${slug}: ${text}`);
    if (/\.$/.test(text) && text !== nameDe) problems.push(`full stop at the end in ${slug}: ${text}`);
  }
  if (role.length > 24 || roleDe.length > 24) problems.push(`role longer than 24 letters: ${slug}`);
  rows.set(slug, { en, ...(CORRECTED_EN[slug] ? { enNow: CORRECTED_EN[slug] } : {}), role, roleDe, de, ...(nameDe ? { nameDe } : {}) });
}
for (const [slug, text] of Object.entries(CORRECTED_EN)) {
  if (!rows.has(slug)) problems.push(`corrected, but not in the table: ${slug}`);
  else if (rows.get(slug).en === text) problems.push(`the correction equals the note of the pool: ${slug}`);
  if (text.length > 52 || /[!\u2014\u2013]|\.$/.test(text)) problems.push(`corrected note too long or with a dash, an exclamation mark or a full stop: ${slug}`);
}

const out = {};
for (const file of POOLS) {
  const pool = JSON.parse(readFileSync(join(root, "src/data", file), "utf8"));
  for (const country of pool.p) for (const [, people] of country.g) for (const [name, , note] of people) {
    const slug = figureSlug(name), row = rows.get(slug);
    if (!row) { problems.push(`missing: ${slug} (${name}, ${country.n}: "${note}")`); continue; }
    if (row.en !== note) { problems.push(`changed: ${slug}, the pool ${file} now says "${note}", the table "${row.en}"`); continue; }
    if (row.nameDe === name) problems.push(`German name equals the name: ${slug}`);
    out[slug] ??= row;
  }
}
for (const slug of rows.keys()) if (!out[slug] && !problems.some((line) => line.includes(slug))) problems.push(`in the table, in no pool: ${slug}`);

if (problems.length) {
  console.error(`build-draft-german: ${problems.length} to fix\n` + [...new Set(problems)].map((line) => `  ${line}`).join("\n"));
  process.exit(1);
}

// One person per line, so a change reads as one line in a diff.
const json = "{\n" + Object.entries(out).map(([slug, row]) => `${JSON.stringify(slug)}:${JSON.stringify(row)}`).join(",\n") + "\n}\n";
if (process.argv.includes("--check")) {
  if (readFileSync(OUT, "utf8") !== json) { console.error("build-draft-german: src/data/draft-notes-de.json is not what the table makes. Run the script without --check."); process.exit(1); }
  console.log(`build-draft-german: ${Object.keys(out).length} people, file is current`);
} else {
  writeFileSync(OUT, json);
  console.log(`build-draft-german: wrote ${Object.keys(out).length} people`);
}
