/**
 * Legt das Rennteam Urban Racing Motorsport an — auf einer bereits laufenden
 * Instanz, ohne den Seed erneut auszuführen.
 *
 * Im Container ausführen:
 *   node_modules/.bin/payload run src/scripts/team-urban-racing-motorsport.ts
 *
 * MEHRFACH AUSFÜHRBAR: Gibt es den Eintrag schon, passiert nichts. So
 * überschreibt ein zweiter Lauf keine redaktionelle Arbeit.
 *
 * QUELLE: die Antwort aus dem Formular „Unsere Rennteams", Eingang
 * 10.11.2026 (Markus Bächle). Inhaltlich steht nichts im Eintrag, was nicht
 * im Bogen steht.
 *
 * STEHT AUF NICHT VERÖFFENTLICHT, aus einem Grund: Es liegt kein einziges
 * Bild vor. Das Team hat „Per E-Mail an info@bulltron-race.de" angekreuzt,
 * im Ordner 08_Teams gibt es keinen Ordner dazu. Alle sechs bereits
 * veröffentlichten Teams haben ein Hauptbild und eine Galerie — ohne Bild
 * wäre dies die erste Teamseite ohne Foto. Sobald die Bilder da sind: Haken
 * im Backend setzen.
 *
 * SCHWEIZER SCHREIBWEISE BLEIBT: Das Team sitzt in Wilchingen. „grosser" und
 * „anschliessen" stehen so im Bogen und werden nicht auf ß umgestellt.
 */
import { getPayload } from 'payload'
import config from '../payload.config'
import { doc, p } from '../seed/lexical'

const payload = await getPayload({ config })

const vorhanden = await payload.find({
  collection: 'teams',
  where: { teamName: { equals: 'Urban Racing Motorsport' } },
  limit: 1,
  overrideAccess: true,
})
if (vorhanden.docs.length > 0) {
  payload.logger.info('Urban Racing Motorsport steht bereits im Backend — es wird nichts geändert.')
  process.exit(0)
}

/* Die Batterie wird über die Artikelnummer gesucht, nicht über eine feste ID:
   Die IDs unterscheiden sich zwischen den Instanzen. */
const produkt = await payload.find({
  collection: 'products',
  where: { sku: { equals: 'LI12B1000-12-R' } },
  limit: 1,
  depth: 0,
  overrideAccess: true,
})
const race12 = produkt.docs[0]?.id as number | undefined
if (!race12) {
  payload.logger.error('Produkt LI12B1000-12-R (Race 12 Ah) nicht gefunden — abgebrochen, ohne etwas anzulegen.')
  process.exit(1)
}

/* Hinten anstellen: eins hinter dem höchsten vorhandenen Wert. */
const letztes = await payload.find({ collection: 'teams', sort: '-sortOrder', limit: 1, depth: 0, overrideAccess: true })
const sortOrder = ((letztes.docs[0]?.sortOrder as number | undefined) ?? 0) + 1

const team = await payload.create({
  collection: 'teams',
  overrideAccess: true,
  data: {
    teamName: 'Urban Racing Motorsport',
    /* Absichtlich aus — siehe Kopf der Datei und interne Notiz. */
    published: false,
    sortOrder,

    /* „Name/n der Fahrer" nennt nur Markus Bächle. Manuel Gubler steht im
       Bogen als Fahrer des zweiten Fahrzeugs und in den Ergebnissen — beide
       stehen deshalb hier, die Herkunft jeweils in der Notiz. Eine Rolle
       („Teamchef" o. ä.) nennt der Bogen bei keinem der beiden. */
    drivers: [{ name: 'Markus Bächle' }, { name: 'Manuel Gubler' }],
    location: 'Wilchingen',
    series: 'German Time Attack',

    intro: doc([
      p(
        'Mein Name ist Markus, meine ersten Kontakte mit dem Rennsport hatte ich bereits mit 8 Jahren. Es begann alles auf der Kartbahn mit meinem Dad.',
      ),
    ]),

    /* Im Formular angekreuzt: „Ja, mit Name und E-Mail-Adresse". */
    contactName: 'Markus Bächle',
    contactEmail: 'm.baechle@urbanracingmotorsport.com',
    contactPublic: true,

    website: 'https://www.urbanracingmotorsport.com/',

    /* Die Weitergabe-Kennungen aus den Apps (?rpxt=, ?utm_source=qr, ?_r=,
       ?_t=, ?si=) sind entfernt, die Adressen selbst unverändert. Der letzte
       Kanal stand im Bogen unter „Kanäle der Fahrer" — welcher Fahrer, sagt
       der Bogen nicht, deshalb die neutrale Beschriftung. */
    social: [
      { label: 'Instagram', url: 'https://www.instagram.com/urban_racing_motorsport' },
      { label: 'TikTok', url: 'https://www.tiktok.com/@markusbchle3' },
      { label: 'YouTube', url: 'https://youtube.com/@urbanracingmotorsport' },
      { label: 'Instagram (Fahrer)', url: 'https://www.instagram.com/r_evolution12' },
    ],

    vehicles: [
      {
        driver: 'Markus Bächle',
        manufacturer: 'Cupra',
        model: 'Leon TCR',
        year: '2016',
        engine: 'EA888, 2,0 l Turbo 350 PS',
        modifications: [
          'Es handelt sich um ein originales Werksfahrzeug von CUPRA Motorsport, das wir wieder auf der Rennstrecke einsetzen dürfen.',
          '',
          'Da sich das Fahrzeug erst seit 2026 in unserem Besitz befindet, wurden bisher nur wenige Modifikationen vorgenommen. In nächster Zeit sind jedoch noch einige Anpassungen und Optimierungen geplant.',
          '',
          'Wir freuen uns darauf, das Fahrzeug Schritt für Schritt weiterzuentwickeln.',
        ].join('\n'),
        /* Im Bogen: „Race 12 Ah 1000 A". Das ist eindeutig die Race 12 Ah,
           sie ist das einzige Modell mit 12 Ah und 1000 A. */
        battery: race12,
        since: '08/2026',
        reason:
          'Das geringe Gewicht und die überzeugende Leistung der Batterie haben uns von Anfang an begeistert. Wir sind stets offen dafür, neue Technologien und innovative Produkte auszuprobieren. Besonders spannend finden wir es, wenn die Produkte direkt in Deutschland entwickelt und produziert werden und wir unsere Erfahrungen aktiv in den Entwicklungsprozess einbringen können. Für uns ist das eine ideale Kombination aus Innovation, Qualität und gemeinsamer Weiterentwicklung.',
        experience:
          'Das Startverhalten des Motors hat sich durch die BullTron Race Batterie deutlich verbessert. Ein weiterer grosser Vorteil ist, dass wir beim Download der Logdaten kein zusätzliches Ladegerät mehr am Fahrzeug anschliessen müssen. Die BullTron Race liefert genügend Leistung.',
      },
      {
        driver: 'Manuel Gubler',
        manufacturer: 'Mitsubishi',
        model: 'Lancer Evo X',
        year: '2012',
        engine: '4b11, 2,0 l Turbo, ca. 380 PS',
        modifications: [
          'Am EVO wurden bereits zahlreiche Verbesserungen und Anpassungen vorgenommen. Diese reichen vom Fahrwerk über den Motor bis hin zur Auspuffanlage, die umfassend optimiert wurden. Auch die Sicherheit kam nicht zu kurz: Im Innenraum wurde ein Überrollbügel verbaut. Zusätzlich haben wir auf RECARO-Sitze gewechselt, um insbesondere in schnellen Kurven einen besseren Seitenhalt zu gewährleisten.',
          '',
          'Darüber hinaus wurden noch viele weitere Änderungen und Optimierungen am Fahrzeug vorgenommen. Alle einzelnen Details aufzulisten, würde hier allerdings den Rahmen sprengen. Eines ist sicher: Der EVO wurde Schritt für Schritt weiterentwickelt, um sowohl bei der Performance als auch bei der Sicherheit das Maximum herauszuholen.',
        ].join('\n'),
        /* KEINE BATTERIE: Im Bogen steht beim zweiten Fahrzeug „Coming soon".
           Das ist kein Modell, also wird auch keins eingetragen — weder
           verknüpft noch als Freitext. */
      },
    ],

    /* Saison 2026. Die beiden Fahrer stehen in jeder Zeile dabei, weil sie in
       verschiedenen Klassen starten. */
    results: [
      { date: '2026-04-11', event: 'German Time Attack, Hockenheim', placement: 'Platz 4 Klasse Extreme (Markus Bächle)' },
      { date: '2026-04-11', event: 'German Time Attack, Hockenheim', placement: 'Platz 5 Klasse Club 4WD (Manuel Gubler)' },
      { date: '2026-06-07', event: 'German Time Attack, Oschersleben', placement: 'Platz 4 Klasse Extreme (Markus Bächle)' },
      { date: '2026-06-07', event: 'German Time Attack, Oschersleben', placement: 'P5 Klasse Club 4WD (Manuel Gubler)' },
      { date: '2026-08-02', event: 'German Time Attack, Lausitzring', placement: 'Platz 2 Klasse Extreme (Markus Bächle)' },
      { date: '2026-08-23', event: 'German Time Attack, Salzburgring', placement: 'Platz 4 Klasse Extreme (Markus Bächle)' },
      { date: '2026-10-11', event: 'German Time Attack, Nürburgring', placement: 'Platz 4 Klasse Extreme (Markus Bächle)' },
      { date: '2026-10-11', event: 'German Time Attack, Nürburgring', placement: 'Platz 6 Klasse Club 4WD (Manuel Gubler)' },
      /* Ohne Datum: Das ist der Stand der Meisterschaft, kein einzelnes
         Rennen. Das Datumsfeld ist bei Ergebnissen nicht Pflicht. */
      { event: 'German Time Attack, Gesamtwertung Klasse Extreme', placement: 'Platz 3 (Markus Bächle)' },
    ],

    pastAchievements: [
      { year: '2025', title: 'German Time Attack, Round 5 Assen — 3. Platz (Markus Bächle)' },
      { year: '2024', title: 'German Time Attack, Round 2 Oschersleben — 3. Platz (Markus Bächle)' },
      { year: '2023', title: 'German Time Attack, Round 4 Assen — 3. Platz (Markus Bächle)' },
      { year: '2023', title: 'German Time Attack, Round 5 Nürburgring — 2. Platz (Markus Bächle)' },
      { year: '2022', title: 'German Time Attack, Nürburgring (10.07.) — P3 (Manuel Gubler)' },
      { year: '2022', title: 'German Time Attack, Lausitzring (08.08.) — P3 (Manuel Gubler)' },
      { year: '2023', title: 'German Time Attack, Oschersleben (07.05.) — P3 (Manuel Gubler)' },
      { year: '2023', title: 'German Time Attack, Nürburgring (22.10.) — P3 (Manuel Gubler)' },
      { year: '2023', title: 'Meisterschaft Gesamtwertung Club 4WD — Platz 3 (Manuel Gubler)' },
    ],

    /* Einen Link zur Veranstaltung hat das Team nicht angegeben. */
    upcoming: [{ date: '2027-03-20', event: 'Testtag', track: 'Anneau du Rhin (Frankreich)' }],

    internalNote: [
      'Angelegt aus dem Formular „Unsere Rennteams", Eingang 10.11.2026.',
      '',
      'STEHT AUF NICHT VERÖFFENTLICHT. Vor dem Freischalten zu klären:',
      '',
      '1. BILDER FEHLEN, und zwar alle. Laut Formular kommen sie per E-Mail an info@bulltron-race.de; im Ordner 08_Teams gibt es bisher keinen Ordner dazu. Die Fragen „Wer ist auf welchem Foto?" und „Bildnachweise" sind leer geblieben. Die Nutzungsrechte hat das Team im Formular bestätigt.',
      '',
      '2. ZWEITES FAHRZEUG OHNE BATTERIE. Beim Mitsubishi Lancer Evo X steht im Bogen „Coming soon" statt eines Modells, die drei Folgefragen (seit wann, warum, Erfahrungen) sind leer. Beim Fahrzeug steht deshalb keine Batterie — weder verknüpft noch als Freitext. Bitte nachfassen, sobald das Modell feststeht.',
      '',
      'Weiter offen oder zur Kenntnis:',
      '- FAHRER: „Name/n der Fahrer" nennt nur Markus Bächle. Manuel Gubler steht im Bogen als Fahrer des zweiten Fahrzeugs und in acht Ergebniszeilen. Er ist deshalb als zweiter Fahrer eingetragen. Falls er nicht zum Team gehört, hier wieder herausnehmen.',
      '- STANDORT: Im Bogen steht „Wilchingen" ohne Land. Das Team schreibt Schweizer Hochdeutsch, die Angabe passt zu Wilchingen im Kanton Schaffhausen — eingetragen ist trotzdem nur, was im Bogen steht. Falls das Land auf die Seite soll, bitte ergänzen.',
      '- KANAL DES FAHRERS: Im Feld „Kanäle der Fahrer" steht https://www.instagram.com/r_evolution12. Zu welchem der beiden Fahrer er gehört, sagt der Bogen nicht, deshalb ist er neutral als „Instagram (Fahrer)" beschriftet.',
      '- KOMMENDER TERMIN: 20.03.2027 ist laut Bogen ein Testtag, kein Rennen. Steht so da. Ein Link zur Veranstaltung fehlt.',
      '- Kein Teamlogo angegeben.',
      '',
      'Schweizer Schreibweise beibehalten: „grosser Vorteil" und „anschliessen müssen" in den Erfahrungen. Das ist korrektes Schweizer Hochdeutsch und keine Nachlässigkeit.',
      '',
      'Am Text geändert, sonst nichts:',
      '- „meine erste Kontakte" → „meine ersten Kontakte"',
      '- „Es began alles" → „Es begann alles"',
      '- „Lautsitzring" → „Lausitzring" (Ergebnis vom 02.08.2026)',
      '',
      'In den Adressen der sozialen Netzwerke sind die Weitergabe-Kennungen der Apps entfernt (?rpxt=, ?utm_source=qr, ?_r=, ?_t=, ?si=). Die Adressen selbst sind unverändert.',
    ].join('\n'),
  } as never,
})

payload.logger.info(
  `Team „Urban Racing Motorsport" angelegt (ID ${team.id}): zwei Fahrer, zwei Fahrzeuge, neun Saisonergebnisse, neun Erfolge, ein Termin, vier Links, keine Bilder.`,
)
payload.logger.warn('NICHT VERÖFFENTLICHT: Es liegt kein einziges Bild vor. Alles Weitere in der internen Notiz.')
process.exit(0)
