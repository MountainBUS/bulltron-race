/**
 * Legt das Rennteam World of Pizza an — auf einer bereits laufenden Instanz,
 * ohne den Seed erneut auszuführen.
 *
 * Im Container ausführen:
 *   node_modules/.bin/payload run src/scripts/team-world-of-pizza.ts
 *
 * MEHRFACH AUSFÜHRBAR: Gibt es den Eintrag schon, passiert nichts. So
 * überschreibt ein zweiter Lauf keine redaktionelle Arbeit.
 *
 * QUELLE: die Antwort aus dem Formular „Unsere Rennteams", Eingang
 * 17.11.2026 (André Urban). Inhaltlich steht nichts im Eintrag, was nicht im
 * Bogen steht.
 *
 * DIE E-MAIL-ADRESSE STEHT ABSICHTLICH NICHT IM EINTRAG. Das Team hat bei der
 * Freigabe „Ja, nur mit Name" angekreuzt. Die Sammlung kennt dafür nur einen
 * Haken, der Name und E-Mail gemeinsam freigibt. Um die Einwilligung nicht zu
 * überschreiten, steht der Name im Feld und die Adresse ausschließlich in der
 * internen Notiz. Auf keinen Fall ins Feld „E-Mail des Ansprechpartners"
 * eintragen, solange der Haken „Ansprechpartner öffentlich zeigen" gesetzt
 * ist — sie stünde sonst auf der Website.
 *
 * STEHT AUF NICHT VERÖFFENTLICHT: Es liegt kein Bild vor, und die Vorstellung
 * des Teams ist im Bogen leer geblieben. Die Seite hätte damit weder Bild
 * noch Text.
 */
import { getPayload } from 'payload'
import config from '../payload.config'

const payload = await getPayload({ config })

const vorhanden = await payload.find({
  collection: 'teams',
  where: { teamName: { equals: 'World of Pizza' } },
  limit: 1,
  overrideAccess: true,
})
if (vorhanden.docs.length > 0) {
  payload.logger.info('World of Pizza steht bereits im Backend — es wird nichts geändert.')
  process.exit(0)
}

/* Im Bogen: „6Ah CCA650". Kapazität und Kaltstartstrom passen auf die
   Race 6 Ah. Es gibt sie in zwei Bauhöhen; der Bogen nennt keine, deshalb
   die seit Langem geführte mit 93 mm. Steht in der Notiz. */
const produkt = await payload.find({
  collection: 'products',
  where: { sku: { equals: 'LI6B650-12-R1' } },
  limit: 1,
  depth: 0,
  overrideAccess: true,
})
const race6 = produkt.docs[0]?.id as number | undefined
if (!race6) {
  payload.logger.error('Produkt LI6B650-12-R1 (Race 6 Ah, Bauhöhe 93 mm) nicht gefunden — abgebrochen, ohne etwas anzulegen.')
  process.exit(1)
}

/* Hinten anstellen: eins hinter dem höchsten vorhandenen Wert. */
const letztes = await payload.find({ collection: 'teams', sort: '-sortOrder', limit: 1, depth: 0, overrideAccess: true })
const sortOrder = ((letztes.docs[0]?.sortOrder as number | undefined) ?? 0) + 1

const team = await payload.create({
  collection: 'teams',
  overrideAccess: true,
  data: {
    teamName: 'World of Pizza',
    /* Absichtlich aus — siehe Kopf der Datei und interne Notiz. */
    published: false,
    sortOrder,

    drivers: [{ name: 'André Urban' }],
    location: 'Brandenburg',
    series: 'German Timeattack Masters',

    /* KEINE VORSTELLUNG: Das Feld „Kurze Vorstellung" ist im Bogen leer. */

    /* Freigabe laut Bogen: „Ja, nur mit Name". Deshalb der Name im Feld, der
       Haken an — und die E-Mail-Adresse bewusst nicht eingetragen. */
    contactName: 'André Urban',
    contactPublic: true,

    /* Eine Webseite des Teams nennt der Bogen nicht. www.world-of-pizza.de
       stand unter „Weitere Links" und steht deshalb hier, nicht im Feld
       „Webseite des Teams". */
    social: [{ label: 'World of Pizza', url: 'www.world-of-pizza.de' }],

    vehicles: [
      {
        driver: 'André Urban',
        manufacturer: 'Mitsubishi',
        model: 'Lancer Evolution IX',
        year: '2006',
        engine: '4G63T, 2,0 l Turbo, 400 PS',
        /* Besonderheiten oder Umbauten: im Bogen leer. */
        battery: race6,
        since: '06/2026',
        /* „Warum Bulltron": im Bogen leer. */
        experience: 'Macht genau das, was sie soll.',
      },
    ],

    /* Ergebnisse der aktuellen Saison: im Bogen leer. */

    pastAchievements: [
      { year: '2014', title: 'GTAM Club 4WD — 3. Platz' },
      { year: '2016', title: 'GTAM Club 4WD — Vizemeister' },
      { year: '2018', title: 'GTAM Club 4WD — Vizemeister' },
      { year: '2018', title: 'EATM Club 4WD — Vizemeister' },
      { year: '2019', title: 'EATM Club 4WD — 3. Platz' },
      { year: '2021', title: 'GTAM Club 4WD — 3. Platz' },
      { year: '2022', title: 'EATM Club 4WD — Vizemeister' },
      { year: '2023', title: 'GTAM Club 4WD — Vizemeister' },
    ],

    upcoming: [
      {
        date: '2027-04-10',
        event: 'German Timeattack Masters',
        track: 'Hockenheimring',
        url: 'www.timeattack.de',
      },
    ],

    internalNote: [
      'Angelegt aus dem Formular „Unsere Rennteams", Eingang 17.11.2026.',
      '',
      'E-MAIL DES ANSPRECHPARTNERS: anur@arcor.de',
      'Sie steht absichtlich nur hier und nicht im Feld „E-Mail des Ansprechpartners". Das Team hat bei der Freigabe „Ja, NUR MIT NAME" angekreuzt. Die Sammlung hat dafür nur einen gemeinsamen Haken für Name und E-Mail. Solange „Ansprechpartner öffentlich zeigen" an ist, würde eine eingetragene Adresse auf der Website erscheinen — das wäre mehr, als das Team erlaubt hat.',
      '',
      'STEHT AUF NICHT VERÖFFENTLICHT. Vor dem Freischalten zu klären:',
      '',
      '1. KEINE VORSTELLUNG. Das Feld „Kurze Vorstellung" ist leer geblieben. Zusammen mit den fehlenden Bildern hätte die Seite weder Bild noch Text — nur Fahrzeugdaten und eine Erfolgsliste.',
      '',
      '2. BILDER FEHLEN, und zwar alle. Laut Formular kommen sie per E-Mail an info@bulltron-race.de; im Ordner 08_Teams gibt es bisher keinen Ordner dazu. „Wer ist auf welchem Foto?" und „Bildnachweise" sind leer. Die Nutzungsrechte hat das Team bestätigt.',
      '',
      'Weiter offen oder zur Kenntnis:',
      '- BAUHÖHE DER BATTERIE: Im Bogen steht „6Ah CCA650". Kapazität und Kaltstartstrom passen auf die Race 6 Ah, die es in zwei Bauhöhen gibt (93 mm und 105 mm). Verknüpft ist die mit 93 mm, weil die 105-mm-Fassung erst mit der Preisliste 06/2026 dazugekommen ist und noch nicht veröffentlicht ist. Bitte beim Team bestätigen lassen.',
      '- „Warum habt ihr euch für Bulltron entschieden?" ist leer geblieben. Die Erfahrungen im Rennbetrieb sind mit einem Satz beantwortet und stehen so im Eintrag.',
      '- Keine Ergebnisse der laufenden Saison angegeben, keine Besonderheiten oder Umbauten am Fahrzeug.',
      '- Kein Teamlogo, keine Teamwebseite. www.world-of-pizza.de stand unter „Weitere Links" und ist dort eingetragen.',
      '- TEAMNAME: „World of Pizza" ist der Name des Unternehmens hinter dem Team. So steht er im Bogen.',
      '',
      'Am Text geändert, sonst nichts:',
      '- „4G63T, 2,0l Turbo, 400PS" → Leerzeichen vor den Einheiten',
      '- Die Erfolgsliste stand als eine Zeile je Jahr im Bogen („GTAM 2014 Club 4WD - 3.Platz") und ist hier in Jahr und Erfolg aufgeteilt.',
    ].join('\n'),
  } as never,
})

payload.logger.info(
  `Team „World of Pizza" angelegt (ID ${team.id}): ein Fahrer, ein Fahrzeug mit verknüpfter Race 6 Ah, acht Erfolge, ein Termin, ein Link, keine Bilder.`,
)
payload.logger.warn(
  'NICHT VERÖFFENTLICHT: keine Bilder und keine Vorstellung. Die E-Mail des Ansprechpartners steht nur in der internen Notiz — das Team hat nur den Namen freigegeben.',
)
process.exit(0)
