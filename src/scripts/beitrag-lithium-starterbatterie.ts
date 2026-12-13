/**
 * Legt den ersten Blogbeitrag an: „500 Gramm, 500 Ampere".
 *
 * Im Container ausführen:
 *   node_modules/.bin/payload run src/scripts/beitrag-lithium-starterbatterie.ts
 *
 * Mehrfach ausführbar: Gibt es den Beitrag schon, passiert nichts.
 *
 * ================== WOHER DIE ZAHLEN KOMMEN ==================
 * Jede Zahl im Text steht in src/seed/products.ts und stammt von dort aus den
 * Händler-Preislisten 08/2026 und 06/2026. Nichts ist geschätzt, gerundet oder
 * ergänzt. Die Einkaufspreise aus den Listen stehen nirgends im Text — es sind
 * ausschließlich die Brutto-UVP.
 *
 * DREI AUSSAGEN SIND HERSTELLERANGABEN, nicht von mir nachgemessen. Sie standen
 * bereits so auf dem Auftritt und sind im Text ausdrücklich als Angaben von
 * Bulltron gekennzeichnet:
 *   - bis 75 % höhere Zyklenlebensdauer als andere LiFePO4-Batterien
 *   - bis 45 % kleiner und bis 35 % leichter als andere LiFePO4-Batterien
 *   - Bleibatterie-Ersatz mit bis zu 10-facher Lebensdauer
 *
 * WAS BEWUSST NICHT IM TEXT STEHT:
 *   - „beste Zuverlässigkeit am Markt", „unschlagbarer Preis" und ähnliche
 *     Vergleiche. Dafür gibt es keinen Beleg, den ich prüfen könnte, und ein
 *     Vergleich mit dem Wettbewerb ohne Nachweis ist angreifbar. Der Text
 *     nennt stattdessen die eigenen Zahlen und lässt sie wirken.
 *   - Jede Garantieangabe. Die Garantie wird seit dem 05.10.2026 nicht mehr
 *     beworben, sie darf also auch hier nicht auftauchen.
 *   - „Keine App, kein Bluetooth". Dass die Datenblätter das nicht nennen,
 *     heißt nicht, dass es das nicht gibt. Wenn die Batterien bewusst ohne
 *     solche Zusätze gebaut sind, bitte Bescheid geben — dann kommt das als
 *     Satz dazu.
 *   - „+60 °C". Die Kachel auf der Startseite nennt „−20 °C bis +60 °C", in
 *     den Produktdaten steht die obere Grenze nicht. Hier stehen deshalb nur
 *     die belegten Werte.
 *
 * NEBENBEFUND, BITTE PRÜFEN: An drei Stellen sagt die Website, 1400 A sei der
 * höchste Startstrom im Programm — Kachel auf der Startseite („1400 A max.
 * Kaltstartstrom"), Hervorhebung der Rennsport-Kategorie („Der höchste
 * Startstrom im Programm") und USP-Kachel („Bis 1400 A"). In der Saat
 * (src/seed/products.ts) steht die 118 Ah mit 2000 A, im Livebestand nicht:
 * dort sind elf Batterien veröffentlicht, die stärkste mit 1400 A. Solange das
 * so ist, sind die drei Stellen richtig — und dieser Beitrag, der 2000 A und
 * 899 Euro nennt, ist es nicht. Nachgemessen am 13.12.2026 über
 * bulltron-race.de/produkte und die Sitemap.
 * =============================================================
 */
import { getPayload } from 'payload'
import config from '../payload.config'
import { doc, h, p, ps, text, fett, link, uls } from '../seed/lexical'

const SLUG = 'lithium-starterbatterie-motorsport'
const TITEL = '500 Gramm, 500 Ampere: Was eine Lithium-Starterbatterie im Motorsport leisten kann'

const payload = await getPayload({ config })

const vorhanden = await payload.find({
  collection: 'posts',
  where: { slug: { equals: SLUG } },
  limit: 1,
  overrideAccess: true,
})
if (vorhanden.docs.length > 0) {
  payload.logger.info(`Der Beitrag „${SLUG}" steht bereits im Backend — es wird nichts geändert.`)
  process.exit(0)
}

/* ---------------------------------------------------------- Titelbild ---- */

/* Kein neues Bild erfinden: Gesucht wird das Streckenfoto, das schon in der
   Mediathek liegt. Fehlt es, bleibt das Feld leer und die Beitragsseite zeigt
   den Markenhintergrund. */
const bilder = await payload.find({
  collection: 'media',
  where: { filename: { like: 'hero-rennstrecke' } },
  limit: 1,
  overrideAccess: true,
})
const titelbild = (bilder.docs[0]?.id as number | undefined) ?? null

/* ---------------------------------------------- Verknüpfte Produkte ------ */

/* Je Baureihe eine Ausführung, damit die Kacheln am Fuß das ganze Programm
   abbilden und nicht vier Gehäusevarianten derselben Batterie. Fehlt eine,
   wird sie übersprungen statt den Lauf abzubrechen. */
const GEWUENSCHT = [
  'bulltron-race-4ah-12v',
  'bulltron-race-6ah-12v',
  'bulltron-race-12ah-12v',
  'bulltron-race-27ah-12v',
  'bulltron-race-55ah-12v',
  'bulltron-race-118ah-lifepo4',
]
/* Im Fliesstext verlinkte Batterien. Fehlt eine davon im Shop, liefe der Link
   auf eine 404 — und der Text nennt zu dieser Batterie Zahlen, die es dann
   nicht zu kaufen gibt. Deshalb bricht der Lauf hier ab, statt den Beitrag mit
   totem Link zu veroeffentlichen. */
const IM_TEXT_VERLINKT = ['bulltron-race-27ah-12v', 'bulltron-race-118ah-lifepo4']

/* Nur veroeffentlichte Batterien zaehlen. Ein Entwurf waere im Backend zwar
   vorhanden, die Produktseite dazu aber nicht erreichbar — siehe den Filter
   status: 'published' in lib/payload.ts. */
const produkte = await payload.find({
  collection: 'products',
  where: { slug: { in: [...GEWUENSCHT, ...IM_TEXT_VERLINKT] }, status: { equals: 'published' } },
  limit: 20,
  depth: 0,
  overrideAccess: true,
})
const nachSlug = new Map<string, number>(produkte.docs.map((d: any) => [d.slug as string, d.id as number]))
const verknuepft = GEWUENSCHT.map((s) => nachSlug.get(s)).filter((id): id is number => id != null)
const fehlend = GEWUENSCHT.filter((s) => !nachSlug.has(s))

const toteLinks = IM_TEXT_VERLINKT.filter((s) => !nachSlug.has(s))
if (toteLinks.length > 0) {
  console.error('')
  console.error('ABBRUCH: Der Beitrag verlinkt Batterien, die in diesem Shop nicht veroeffentlicht sind.')
  for (const s of toteLinks) console.error(`  fehlt: /produkte/${s}`)
  console.error('')
  console.error('Der Text nennt zu diesen Batterien auch Zahlen — Startstrom, Gewicht, Preis.')
  console.error('Veroeffentlicht stuenden auf der Seite ein toter Link und eine Angabe zu einer')
  console.error('Batterie, die niemand kaufen kann. Deshalb wurde nichts angelegt.')
  console.error('')
  console.error('Zwei Wege:')
  console.error('  1. Die fehlenden Batterien im Backend anlegen und veroeffentlichen.')
  console.error('  2. Den Beitrag auf das tatsaechliche Sortiment umschreiben lassen.')
  console.error('')
  process.exit(1)
}

/** Ein Listenpunkt „Name — Werte", der Name verlinkt auf die Produktseite. */
const punkt = (name: string, slug: string, werte: string): Array<ReturnType<typeof text>> => [
  link(name, `/produkte/${slug}`),
  text(` — ${werte}`),
]

/* --------------------------------------------------------------- Text ---- */

const inhalt = doc([
  p(
    'Eine Starterbatterie im Rennbetrieb muss zwei Dinge können: den heißen Motor nach dem Boxenstopp zuverlässig wieder anwerfen und dabei so wenig wiegen wie möglich. Alles andere ist Beiwerk. Genau darauf ist die Bulltron Race ausgelegt — und weil das eine Behauptung ist, die jeder aufstellt, stehen hier die Zahlen aus dem Datenblatt statt der üblichen Adjektive.',
  ),

  h('h2', 'Das Gewicht: 0,5 bis 9,9 Kilogramm'),
  p(
    'Die Baureihe beginnt bei einem halben Kilo und endet bei knapp zehn. Das sind die Gewichte der einzelnen Baugrößen, jeweils mit dem Kaltstartstrom daneben:',
  ),
  uls([
    punkt('Race 4 Ah', 'bulltron-race-4ah-12v', '0,5 kg, 500 A'),
    punkt('Race 6 Ah', 'bulltron-race-6ah-12v', '0,7 kg, 650 A'),
    punkt('Race 12 Ah', 'bulltron-race-12ah-12v', '1,3 kg, 1000 A'),
    punkt('Race 27 Ah', 'bulltron-race-27ah-12v', '3,0 kg im Metall-Gehäuse, 3,5 kg in L1 bis L3, jeweils 700 A'),
    punkt('Race 55 Ah', 'bulltron-race-55ah-12v', '6,5 kg in L1 bis L3, 6,8 kg in L5, 1400 A'),
    punkt('Race 118 Ah', 'bulltron-race-118ah-lifepo4', '9,2 kg in L3, 9,9 kg in L5, 2000 A'),
  ]),
  p(
    'Bulltron gibt die Baureihe mit bis zu 35 Prozent weniger Gewicht und bis zu 45 Prozent weniger Bauraum gegenüber anderen LiFePO4-Batterien an. Gegenüber einer Blei-Säure-Batterie nennt der Hersteller bis zur zehnfachen Lebensdauer.',
  ),

  h('h2', 'Der Startstrom: 500 bis 2000 Ampere'),
  p(
    'Der Kaltstartstrom entscheidet, ob der Anlasser durchdreht — nicht die Kapazität. Beides läuft in dieser Baureihe bewusst nicht parallel, und das ist der wichtigste Punkt bei der Auswahl: Die 12 Ah liefert 1000 Ampere, die deutlich größere 27 Ah nur 700. Wer kurz und kräftig Strom braucht, ist mit der 12 Ah besser bedient; wer über eine ganze Veranstaltung auch das Bordnetz versorgt, braucht die Kapazität der 27 oder 55 Ah.',
  ),
  ps(
    text('Den höchsten Startstrom im Programm hat die '),
    link('Race 118 Ah', '/produkte/bulltron-race-118ah-lifepo4'),
    text(' mit 2000 Ampere. Sie wiegt dabei 9,2 Kilogramm — ein Wert, den eine Bleibatterie dieser Leistungsklasse nicht erreicht.'),
  ),

  h('h2', 'Die Bauform: gemessen wird das Batteriefach'),
  p(
    'Die großen Ausführungen kommen in den genormten Längen, die in einem Pkw-Batteriefach erwartet werden. Breite und Höhe sind dabei immer gleich — 175 mal 189 Millimeter —, nur die Länge ändert sich:',
  ),
  uls([
    [text('L1: 207 mm')],
    [text('L2: 244 mm')],
    [text('L3: 279 mm')],
    [text('L5: 355 mm')],
  ]),
  ps(
    text('Dazu kommt die '),
    link('27 Ah im Metall-Gehäuse', '/produkte/bulltron-race-27ah-12v'),
    text(
      ' mit 175 x 125 x 129 Millimetern — deutlich kompakter als jedes L-Maß, bei gleicher Elektrik. Die kleinen Ausführungen für Motorrad und Quad messen 113 x 70 Millimeter (4 Ah) beziehungsweise 150 x 87 Millimeter (6 und 12 Ah), die 4er und die 6er gibt es zusätzlich mit 105 Millimetern Bauhöhe, wenn das Fach höher ist.',
    ),
  ),
  p(
    'Innerhalb einer Baureihe ist die Technik identisch: gleiche Kapazität, gleicher Startstrom, gleicher Balancer. Der Unterschied liegt allein im Gehäuse. Also ausmessen und das Maß nehmen, das hineinpasst — mehr ist dabei nicht zu entscheiden.',
  ),

  h('h2', 'Was in der Batterie steckt'),
  uls([
    [fett('12,8 V LiFePO4'), text(' — passt an jedes 12-Volt-Bordnetz.')],
    [
      fett('Aktiver Balancer'),
      text(' — 1 Ampere bei den Ausführungen bis 27 Ah, 5 Ampere bei der 55 und der 118 Ah.'),
    ],
    [fett('Laden bis −20 °C, Entladen bis −30 °C'), text(' — auch nach der Winterpause startbereit.')],
    [
      fett('Kein Spezialladegerät'),
      text(' — ein handelsübliches Ladegerät genügt, ein besonderes Lithium-Gerät ist nicht erforderlich.'),
    ],
    [fett('Entwickelt und konfektioniert in Lüneburg'), text('.')],
  ]),
  p(
    'Zur Haltbarkeit gibt Bulltron bis zu 75 Prozent mehr Ladezyklen an als bei anderen LiFePO4-Batterien. Das Datenblatt ist damit kurz — Kapazität, Startstrom, Balancer, Temperaturbereich, Maße. Genau das ist der Punkt: Im Rennbetrieb zählt, dass der Motor anspringt, und dafür braucht es keine Zusatzfunktionen, sondern Zellen, einen Balancer und ein Gehäuse, das passt.',
  ),

  h('h2', 'Der Preis'),
  p(
    'Die unverbindlichen Preisempfehlungen reichen von 199 Euro für die 4 Ah bis 899 Euro für die 118 Ah. Dazwischen: 249 Euro (6 Ah), 399 Euro (12 Ah sowie die 27 Ah in L1 bis L3), 499 Euro (27 Ah im Metall-Gehäuse) und 599 Euro (55 Ah). Alle Preise inklusive Mehrwertsteuer, zuzüglich Versand.',
  ),
  p(
    'Zwei Dinge dazu, damit es beim Vergleichen keine Überraschung gibt: Innerhalb einer Baureihe kostet jede Gehäuselänge dasselbe — L1, L2, L3 und L5 sind preisgleich. Die Ausnahme ist die 27 Ah: Das kompakte Metall-Gehäuse kostet 100 Euro mehr als die L-Ausführungen, bei identischer Elektrik. Wer den Platz hat, nimmt also das größere Gehäuse und zahlt weniger.',
  ),

  h('h2', 'Welche passt zu meinem Fahrzeug?'),
  ps(
    link('Motorradbatterien', '/motorradbatterien'),
    text(
      ' — die 4, 6 und 12 Ah. Für Motorrad, Quad und kleine Hubräume. Wenn es vor allem um Startstrom bei minimalem Gewicht geht, ist die 12 Ah mit 1000 Ampere bei 1,3 Kilogramm der stärkste Wert in dieser Gruppe.',
    ),
  ),
  ps(
    link('Motorsportbatterien', '/motorsportbatterien'),
    text(
      ' — die 27 Ah, im Metall-Gehäuse oder in L1 bis L3. Für Fahrzeuge, die zwischen Boxenstopp und Startaufstellung keine Zweifel vertragen.',
    ),
  ),
  ps(
    link('Rennsportbatterien', '/rennsportbatterien'),
    text(
      ' — die 55 und die 118 Ah. Für Fahrzeuge, die neben dem Anlasser auch das Bordnetz über eine ganze Veranstaltung versorgen.',
    ),
  ),

  h('h2', 'Noch unsicher?'),
  ps(
    text('Dann ist ein Anruf schneller als jede Tabelle: '),
    fett('+49 361 34948420'),
    text('. Wir sagen dir, welche Ausführung in dein Fach passt und welcher Startstrom zu deinem Motor gehört. Wer es sich ansehen oder einbauen lassen will, findet unter '),
    link('Händler und Einbaupartner', '/haendler'),
    text(' einen Betrieb in der Nähe.'),
  ),
])

/* ------------------------------------------------------------ Anlegen ---- */

const beitrag = await payload.create({
  collection: 'posts',
  overrideAccess: true,
  data: {
    title: TITEL,
    slug: SLUG,
    published: true,
    publishedAt: new Date().toISOString().slice(0, 10),
    kind: 'ratgeber',
    excerpt:
      'Fünfzehn Ausführungen, 500 bis 2000 Ampere Kaltstartstrom, 0,5 bis 9,9 Kilogramm. Welche Bulltron Race zu deinem Fahrzeug passt — und woran du es festmachst.',
    mainImage: titelbild,
    content: inhalt,
    relatedProducts: verknuepft,
    seo: {
      title: 'Lithium-Starterbatterie im Motorsport: Zahlen statt Versprechen',
      description:
        'Gewicht, Startstrom, Bauform und Preis der Bulltron Race im Überblick: 0,5 bis 9,9 kg, 500 bis 2000 A, 199 bis 899 Euro. Mit Auswahlhilfe nach Fahrzeug.',
    },
    internalNote: [
      'Angelegt am 04.12.2026 per Skript src/scripts/beitrag-lithium-starterbatterie.ts.',
      '',
      'ALLE ZAHLEN stammen aus src/seed/products.ts, also aus den Preislisten 08/2026 und 06/2026. Nichts geschätzt, nichts gerundet. Einkaufspreise kommen im Text nicht vor.',
      '',
      'DREI HERSTELLERANGABEN sind im Text als solche gekennzeichnet (75 % Zyklen, 35 % leichter / 45 % kleiner, zehnfache Lebensdauer gegenüber Blei). Sie standen bereits auf dem Auftritt.',
      '',
      'BEWUSST NICHT IM TEXT: Vergleiche wie „beste Zuverlässigkeit am Markt" oder „unschlagbarer Preis" — dafür fehlt der Beleg, und ein unbelegter Wettbewerbsvergleich ist angreifbar. Ebenfalls nicht: jede Garantieangabe (wird seit 05.10.2026 nicht mehr beworben) und „keine App / kein Bluetooth" (steht in keinem Datenblatt, also nicht belegbar).',
      '',
      'HINWEIS: Dieser Beitrag nennt 2000 A und 899 Euro für die 118 Ah. Die ist im Livebestand nicht veröffentlicht — dort endet das Programm bei 1400 A und 599 Euro. Entweder die 118 Ah anlegen oder den Text umschreiben.',
      '',
      'Der Beitrag steht auf „veröffentlicht". Soll er erst nach einer Durchsicht sichtbar sein, den Haken in der Seitenleiste entfernen.',
    ].join('\n'),
  } as never,
})

payload.logger.info(`Beitrag angelegt (ID ${beitrag.id}, Pfad /blog/${SLUG}).`)
payload.logger.info(`Verknüpfte Produkte: ${verknuepft.length} von ${GEWUENSCHT.length}.`)
if (!titelbild) {
  payload.logger.warn(
    'Kein Titelbild gefunden („hero-rennstrecke"). Die Beitragsseite zeigt dann den Markenhintergrund — im Backend kann jederzeit ein Bild gesetzt werden.',
  )
}
if (fehlend.length > 0) {
  payload.logger.warn(`Diese Produkte fehlen im Backend und sind nicht verknüpft: ${fehlend.join(', ')}`)
}
payload.logger.info(
  'Alle im Text verlinkten Batterien sind in diesem Bestand veröffentlicht — die 118 Ah mit 2000 A und 899 Euro eingeschlossen. Fehlte eine, wäre der Lauf vorher abgebrochen.',
)
process.exit(0)
