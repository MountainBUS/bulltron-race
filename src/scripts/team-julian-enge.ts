/**
 * Legt das Rennteam Julian Enge an — auf einer bereits laufenden Instanz,
 * ohne den Seed erneut auszuführen.
 *
 * Im Container ausführen:
 *   node_modules/.bin/payload run src/scripts/team-julian-enge.ts
 *
 * MEHRFACH AUSFÜHRBAR: Gibt es den Eintrag schon, passiert nichts. So
 * überschreibt ein zweiter Lauf keine redaktionelle Arbeit.
 *
 * QUELLE: die Antwort aus dem Formular „Unsere Rennteams", Eingang
 * 15.11.2026 (Julian Enge). Inhaltlich steht nichts im Eintrag, was nicht im
 * Bogen steht.
 *
 * NAME: Im Feld „Name des Rennteams" steht „Julian Enge". Vorstellung, alle
 * Links und die E-Mail-Adresse laufen dagegen auf Enge Motorsport — und unter
 * diesem Namen steht der Betrieb bereits als Händler und Einbaupartner im
 * Backend. Der Eintrag heißt trotzdem so, wie der Bogen ihn nennt. Siehe
 * interne Notiz.
 *
 * STEHT AUF NICHT VERÖFFENTLICHT: Es liegt kein Bild vor, und die Fragen
 * „Warum Bulltron?" und „Erfahrungen im Rennbetrieb" sind leer geblieben —
 * also genau das, was eine Teamseite über die Batterie erzählen soll.
 */
import { getPayload } from 'payload'
import config from '../payload.config'
import { doc, p } from '../seed/lexical'

const payload = await getPayload({ config })

const vorhanden = await payload.find({
  collection: 'teams',
  where: { teamName: { equals: 'Julian Enge' } },
  limit: 1,
  overrideAccess: true,
})
if (vorhanden.docs.length > 0) {
  payload.logger.info('Julian Enge steht bereits im Backend — es wird nichts geändert.')
  process.exit(0)
}

/* Im Bogen: „27Ah BullTron Race Starter L2 LiFeP04 12,8V Akku". Eindeutig die
   Race 27 Ah L2 — sie ist das einzige Modell mit 27 Ah im Gehäuse L2. */
const produkt = await payload.find({
  collection: 'products',
  where: { sku: { equals: 'LI27B700-12-RL2' } },
  limit: 1,
  depth: 0,
  overrideAccess: true,
})
const race27L2 = produkt.docs[0]?.id as number | undefined
if (!race27L2) {
  payload.logger.error('Produkt LI27B700-12-RL2 (Race 27 Ah L2) nicht gefunden — abgebrochen, ohne etwas anzulegen.')
  process.exit(1)
}

/* Hinten anstellen: eins hinter dem höchsten vorhandenen Wert. */
const letztes = await payload.find({ collection: 'teams', sort: '-sortOrder', limit: 1, depth: 0, overrideAccess: true })
const sortOrder = ((letztes.docs[0]?.sortOrder as number | undefined) ?? 0) + 1

const team = await payload.create({
  collection: 'teams',
  overrideAccess: true,
  data: {
    teamName: 'Julian Enge',
    /* Absichtlich aus — siehe Kopf der Datei und interne Notiz. */
    published: false,
    sortOrder,

    /* „Name/n der Fahrer": Julian Enge. Hermann Läuferts steht im Bogen als
       Fahrer des eingetragenen Fahrzeugs und deshalb dort, nicht hier. */
    drivers: [{ name: 'Julian Enge' }],
    location: 'Oberhausen',
    series:
      'Internat. Rundstrecken-Meisterschaften — Porsche Racing, Porsche Sports Cup, PCHC, P9 Challenge, Tourenwagen Legenden, ADPCR',

    intro: doc([
      p(
        'Enge Motorsport, eine auf Porsche Straßen- und Rennfahrzeuge spezialisierte Werkstatt und Rennteam. Gründer und Eigentümer Julian Enge seit 20 Jahren im aktiven Motorsport unterwegs. In der Werkstatt, an der Rennstrecke und auch selbst am Steuer eines Porsche Cup Rennfahrzeugs. Porsche ist unsere Leidenschaft, unsere Passion. Präzision bis in jedes kleine Detail unser Anspruch.',
      ),
    ]),

    /* Im Formular angekreuzt: „Ja, mit Name und E-Mail-Adresse". */
    contactName: 'Julian Enge',
    contactEmail: 'info@enge-motorsport.de',
    contactPublic: true,

    /* Alle Adressen stehen im Bogen ohne Protokoll; der Haken in der Sammlung
       ergänzt https:// beim Speichern. */
    website: 'www.enge-motorsport.de',
    social: [
      { label: 'Instagram', url: 'www.instagram.com/enge_motorsport' },
      { label: 'YouTube', url: 'www.youtube.com/@enge-motorsport' },
      { label: 'Facebook', url: 'www.facebook.com/enge-motorsport.de' },
    ],

    vehicles: [
      {
        driver: 'Hermann Läuferts',
        manufacturer: 'Porsche',
        model: 'GT3 Cup (991)',
        year: '2014',
        engine: 'M97/78, 3,8 l, 460 PS',
        modifications: 'Orig. Porsche GT3 Cup Fahrzeug ab Werk (Porsche Motorsport)',
        battery: race27L2,
        since: '09/2026',
        /* KEIN „Warum Bulltron" und KEINE Erfahrungen: beide Felder sind im
           Bogen leer. Nicht auf Verdacht füllen. */
      },
    ],

    /* Ergebnisse, Erfolge und kommende Termine: im Bogen alle drei leer. */

    internalNote: [
      'Angelegt aus dem Formular „Unsere Rennteams", Eingang 15.11.2026.',
      '',
      'STEHT AUF NICHT VERÖFFENTLICHT. Vor dem Freischalten zu klären:',
      '',
      '1. BILDER FEHLEN, und zwar alle. Der ganze Bildteil des Bogens ist leer: kein Download-Link, keine Angabe, wie die Bilder kommen, keine Bildnachweise. Die Nutzungsrechte hat das Team bestätigt. Im Ordner 08_Teams gibt es bisher keinen Ordner dazu.',
      '',
      '2. KEINE AUSSAGE ZUR BATTERIE. „Warum habt ihr euch für Bulltron entschieden?" und „Welche Erfahrungen habt ihr bisher im Rennbetrieb gemacht?" sind beide leer. Das Modell selbst ist eindeutig verknüpft (Race 27 Ah L2, seit 09/2026), aber die Seite erzählt bisher nichts dazu. Bitte nachfassen — das ist der Kern einer Teamseite.',
      '',
      'Weiter offen oder zur Kenntnis:',
      '- NAME: Das Feld „Name des Rennteams" sagt „Julian Enge". Vorstellung, Webseite, Instagram, YouTube, Facebook und die E-Mail-Adresse laufen alle auf Enge Motorsport, und unter diesem Namen steht der Betrieb bereits als Händler und Einbaupartner im Backend (Oberhausen). Der Eintrag heißt so, wie der Bogen ihn nennt. Falls die Teamseite „Enge Motorsport" heißen soll, hier umbenennen — der Link zur Seite ändert sich dann mit.',
      '- FAHRER: Als Fahrer des Porsche nennt der Bogen Hermann Läuferts, unter „Name/n der Fahrer" steht Julian Enge. Beide stehen so im Eintrag: Julian Enge als Fahrer des Teams, Hermann Läuferts am Fahrzeug.',
      '- STANDORT: Im Bogen „46149 Oberhausen". Eingetragen ist „Oberhausen", wie bei den übrigen Teams auch, die nur den Ort nennen.',
      '- Keine Ergebnisse, keine Erfolge aus vergangenen Jahren, keine kommenden Termine angegeben.',
      '- Kein Teamlogo angegeben.',
      '',
      'Am Text geändert, sonst nichts:',
      '- „Präzision bis in jedes kleine Detail unserer Anspruch" → „unser Anspruch"',
      '- „M97/78, 3,8l, 460PS" → Leerzeichen vor den Einheiten',
      '- „orig." am Satzanfang groß',
      '- „Internat. Rundstrecken Meisterschaften" → „Rundstrecken-Meisterschaften"',
    ].join('\n'),
  } as never,
})

payload.logger.info(
  `Team „Julian Enge" angelegt (ID ${team.id}): ein Fahrer, ein Fahrzeug mit verknüpfter Race 27 Ah L2, vier Links, keine Bilder.`,
)
payload.logger.warn(
  'NICHT VERÖFFENTLICHT: keine Bilder, und „Warum Bulltron" sowie die Erfahrungen fehlen. Alles in der internen Notiz.',
)
process.exit(0)
