/**
 * Legt fahrstil DeePartment als Händler an — auf einer bereits laufenden
 * Instanz.
 *
 * Im Container ausführen:
 *   node_modules/.bin/payload run src/scripts/haendler-fahrstil-deepartment.ts
 *
 * Mehrfach ausführbar: Gibt es den Eintrag schon, passiert nichts.
 *
 * QUELLEN:
 *   - Die E-Mail von Katja Gansberger an info@bulltron-race.de vom
 *     09.12.2026, 15:03 Uhr: Firmenname, Anschrift, UID. Darin die Bitte,
 *     „uns gerne bei euch als Händler listen zu lassen".
 *   - fahrstil.at und fahrstil.at/impressum, abgerufen am 12.12.2026, für
 *     Angebot, Telefon, Firmenbuchnummer und Geschäftsführung.
 *
 * ZUR ADRESSE DER SEITE: fahrstil-dpm.com — die Domain der E-Mail — leitet mit
 * 302 auf fahrstil.at weiter, wo derselbe Auftritt liegt. Eingetragen ist
 * fahrstil.at: Dort landet der Besucher tatsächlich, und der Eintrag hängt
 * dann nicht daran, dass die Weiterleitung bestehen bleibt.
 *
 * ================== ZWEI PUNKTE SIND OFFEN ==================
 * ANSCHRIFT, WIDERSPRUCH: Katja Gansberger nennt Baudißgasse 10, 1110 Wien;
 * die Fußzeile des Auftritts nennt dieselbe Adresse. Das Impressum führt
 * dagegen unter „headquarter" die Heiligenstädterstraße 215, 1190 Wien.
 * Eingetragen ist die Baudißgasse — das ist die Adresse, die der Betrieb
 * ausdrücklich für die Listung geschickt hat. Bitte einmal nachfragen, welche
 * auf die Karte soll.
 *
 * LEISTUNGEN BLEIBEN LEER: Belegt ist ein Onlineshop für Felgen, Fahrwerke,
 * Auspuffanlagen, Zubehör und Performance-Teile sowie die Montage von Reifen
 * auf Felgen. Das Wort Werkstatt steht auf dem Auftritt nicht, und ob dort
 * eingebaut, beraten oder abgeholt werden kann, sagt er nicht. Lieber keine
 * Angabe als eine geratene — die Haken lassen sich im Backend in zehn
 * Sekunden setzen, sobald es feststeht.
 * ============================================================
 *
 * NUR „HÄNDLER", NICHT „EINBAUPARTNER": So hat der Betrieb es selbst
 * formuliert, und für einen Einbau gibt es keinen Beleg.
 *
 * KEINE BATTERIEN AUF DEM AUFTRITT: Batterie, Akku, Lithium und Bulltron
 * kommen auf Startseite und Impressum nicht vor. Die Kurzbeschreibung sagt
 * deshalb nichts dazu.
 *
 * ÖSTERREICH: Der Eintrag erscheint auf der Karte wie jeder andere. Über den
 * Shop bestellen kann ein Händler mit Rechnungsanschrift außerhalb
 * Deutschlands aber nicht — dort greift die Sperre wegen der Besteuerung, und
 * es bleibt die Versandanfrage. Siehe die interne Notiz.
 */
import { getPayload } from 'payload'
import config from '../payload.config'

const NAME = 'fahrstil DeePartment'

const payload = await getPayload({ config })

const vorhanden = await payload.find({
  collection: 'dealers',
  where: { name: { equals: NAME } },
  limit: 1,
  overrideAccess: true,
})
if (vorhanden.docs.length > 0) {
  payload.logger.info(`„${NAME}" steht bereits im Backend — es wird nichts geändert.`)
  process.exit(0)
}

const haendler = await payload.create({
  collection: 'dealers',
  overrideAccess: true,
  data: {
    name: NAME,
    published: true,
    status: ['haendler'],

    street: 'Baudißgasse 10',
    postalCode: '1110',
    city: 'Wien',
    country: 'AT',

    /* Katja Gansberger hat die Anfrage geschrieben und die Firmendaten
       geschickt. Geschäftsführer laut Impressum ist Gerald Russ — siehe
       interne Notiz. */
    contactPerson: 'Katja Gansberger',
    email: 'office@fahrstil-dpm.com',
    phone: '+43 664 4413341',
    website: 'https://fahrstil.at',

    /* Bewusst leer, solange nicht feststeht, was vor Ort möglich ist. */
    services: [],

    description:
      'Shop für Autotuning aus Wien: Felgen, Fahrwerke, Auspuffanlagen, Performance-Teile und Zubehör. Reifen werden auf Wunsch montiert und gewuchtet. Fahrzeugsuche und B2B-Programm über den eigenen Onlineshop.',

    internalNote: [
      'Angelegt am 12.12.2026 nach der E-Mail von Katja Gansberger vom 09.12.2026 an info@bulltron-race.de, gegengeprüft auf fahrstil.at.',
      '',
      'ANSCHRIFT — BITTE NACHFRAGEN: Die E-Mail und die Fußzeile des Auftritts nennen Baudißgasse 10, 1110 Wien. Das Impressum führt unter „headquarter" dagegen Heiligenstädterstraße 215, 1190 Wien. Eingetragen ist die Baudißgasse, weil der Betrieb sie ausdrücklich für die Listung geschickt hat. Welche soll auf die Karte?',
      '',
      'LEISTUNGEN NICHT GESETZT: Belegt ist ein Onlineshop (Felgen, Fahrwerk, Auspuff, Zubehör, Performance, Merchandise) und die Montage von Reifen auf Felgen samt Wuchten. Das Wort Werkstatt steht nirgends auf dem Auftritt; ob beraten, eingebaut oder abgeholt werden kann, ist nicht belegt. Die Haken gehören gesetzt, sobald es feststeht.',
      '',
      'FIRMIERUNG: Das Impressum schreibt „Fahrstil Deepartment e.U", die Fußzeile und die E-Mail „fahrstil DeePartment e.U.". Der Eintrag folgt der Schreibweise aus der E-Mail. Firmenbuchnummer FN 420013 t, Firmenbuchgericht Handelsgericht Wien.',
      '',
      'UID: ATU72838539 — in der E-Mail genannt und im Impressum bestätigt. Die Sammlung hat kein Feld dafür; sobald der Betrieb ein Händlerkonto anlegt, gehört sie dort hinein.',
      '',
      'GESCHÄFTSFÜHRUNG: Das Impressum nennt unter „CEO" Gerald Russ. Ansprechpartner im Eintrag ist Katja Gansberger, weil sie die Anfrage geschrieben hat.',
      '',
      'ADRESSE DER SEITE: fahrstil-dpm.com leitet mit 302 auf fahrstil.at weiter. Eingetragen ist fahrstil.at, die E-Mail-Adresse bleibt office@fahrstil-dpm.com.',
      '',
      'ÖFFNUNGSZEITEN: Auf Startseite und Impressum nicht angegeben. Deshalb leer.',
      '',
      'SOZIALE NETZWERKE, falls sie einmal gebraucht werden: Instagram https://www.instagram.com/fahrstil_deepartment_/ , Facebook https://de-de.facebook.com/fahrstildpm , YouTube UCOBDrSx6I_PAAhLa9UmEqmA. Die Sammlung hat dafür keine Felder.',
      '',
      'KEINE BATTERIEN AUF DEM AUFTRITT: Batterie, Akku, Lithium und Bulltron kommen auf Startseite und Impressum nicht vor. Die Kurzbeschreibung sagt deshalb nichts dazu.',
      '',
      'ÖSTERREICH: Über den Shop bestellen kann dieser Betrieb nicht — eine Rechnungsanschrift außerhalb Deutschlands ist für bezahlte Bestellungen gesperrt, weil die Rechnung deutsche Umsatzsteuer ausweist. Ihm bleibt die Versandanfrage oder der direkte Weg. Sobald innergemeinschaftliche Lieferung abgebildet ist, ändert sich das.',
      '',
      'Kein Logo übernommen. Die Kurzbeschreibung ist meine Zusammenfassung des Auftritts, kein Zitat.',
    ].join('\n'),
  } as never,
})

const gespeichert = (await payload.findByID({
  collection: 'dealers',
  id: haendler.id,
  depth: 0,
  overrideAccess: true,
})) as Record<string, any>

payload.logger.info(`Händler „${NAME}" angelegt (ID ${haendler.id}, Slug ${gespeichert.slug}).`)

const koordinaten = gespeichert.coordinates ?? {}
if (typeof koordinaten.lat === 'number' && typeof koordinaten.lng === 'number') {
  payload.logger.info(`Koordinaten aus der Postleitzahl 1110 (AT): ${koordinaten.lat}, ${koordinaten.lng}`)
  payload.logger.warn(
    'Die Tabelle führt für alle Wiener Postleitzahlen denselben Punkt (Stadtmitte). Der Marker sitzt deshalb nicht in Simmering. Für eine genauere Lage im Backend „Koordinaten von Hand setzen" ankreuzen.',
  )
} else {
  payload.logger.error(
    'Keine Koordinaten ermittelt — der Eintrag erscheint nicht in der Umkreissuche. Bitte im Backend von Hand setzen.',
  )
  process.exit(1)
}

payload.logger.warn(
  'Offen: Welche Anschrift gilt (Baudißgasse 10 / 1110 oder Heiligenstädterstraße 215 / 1190)? Und welche Leistungen vor Ort möglich sind — die Haken stehen alle auf aus. Beides steht in der internen Notiz.',
)
process.exit(0)
