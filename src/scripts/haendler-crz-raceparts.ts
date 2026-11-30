/**
 * Legt CRZ-Raceparts als Händler an — auf einer bereits laufenden Instanz.
 *
 * Im Container ausführen:
 *   node_modules/.bin/payload run src/scripts/haendler-crz-raceparts.ts
 *
 * Mehrfach ausführbar: Gibt es den Eintrag schon, passiert nichts.
 *
 * QUELLEN:
 *   - Marcos Angaben vom 30.11.2026: Name, Anschrift, E-Mail, Mobilnummer,
 *     Webadresse.
 *   - crz-raceparts.de, abgerufen am 30.11.2026: Impressum für die Firmierung
 *     und die Umsatzsteuer-Identifikationsnummer, Startseite für das
 *     Sortiment. Alle Angaben von Marco haben sich dort wörtlich bestätigt,
 *     einschließlich der ungewöhnlichen Schreibweise „Auf den Höfften".
 *
 * FIRMENNAME IST „CRZ-Raceparts". Marco hatte den Betrieb unter dem Namen des
 * Inhabers geschickt; im Impressum stehen beide Zeilen untereinander —
 * Christian Rziczny als Person, CRZ-Raceparts als Firma. Für den Eintrag ist
 * die Firma der Name, die Person der Ansprechpartner.
 *
 * KEINE LEISTUNGEN EINGETRAGEN: Die Seite ist ein Versandhandel. Von
 * Werkstatt, Einbau, Beratung vor Ort oder Abholung steht dort nichts, und
 * Öffnungszeiten nennt sie auch nicht. Für „Versand" hat die Sammlung kein
 * Feld. Lieber keine Haken als falsche — was zutrifft, gehört nach
 * Rücksprache gesetzt.
 *
 * TELEFONNUMMER in internationaler Schreibweise. Impressum und Marco nennen
 * „0160/97270188", das ist dieselbe Nummer.
 */
import { getPayload } from 'payload'
import config from '../payload.config'

const NAME = 'CRZ-Raceparts'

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

    street: 'Auf den Höfften 7',
    postalCode: '49434',
    city: 'Neuenkirchen-Vörden',
    country: 'DE',

    contactPerson: 'Christian Rziczny',
    email: 'info@crz-raceparts.de',
    phone: '+49 160 97270188',
    website: 'https://www.crz-raceparts.de',

    description:
      'Onlineshop für Motorsport- und Rallyeteile: Fahrzeugtechnik und Fahrzeugausrüstung, Teamausrüstung, Boxenausstattung, Zubehör und Reifen.',

    internalNote: [
      'Angelegt am 30.11.2026 nach Marcos Angaben, gegengeprüft im Impressum auf crz-raceparts.de.',
      '',
      'Firmierung laut Impressum: Christian Rziczny, CRZ-Raceparts. USt-IdNr. DE815201493.',
      'Telefax laut Impressum: 05495/994591. Die Sammlung hat dafür kein Feld.',
      '',
      'KOMMERZIELL INTERESSANT: Der Shop führt bereits Lithium-Rennbatterien eines Mitbewerbers — Lithiumax RACE7+, RACE9+, RACE10+ und RACE+GT zwischen 599 und 949 Euro, dazu Batteriehalterungen, Batteriekabel, Polklemmen und ein passendes Ladegerät. Die Suche nach „bulltron" im Shop ergibt derzeit null Treffer. Das Sortiment passt also genau, die Marke fehlt dort noch.',
      '',
      'Nachzufragen:',
      '- Öffnungszeiten, und ob es überhaupt einen Verkauf vor Ort gibt. Die Seite ist ein reiner Versandhandel, die Kontaktseite trägt noch den Platzhaltertext des Shopify-Themes.',
      '- Welche Leistungen eingetragen werden sollen. Bisher ist kein Haken gesetzt: Werkstatt, Einbau, Beratung vor Ort und Abholung sind nirgends belegt, und für „Versand" gibt es kein Feld.',
      '- Logo für den Eintrag.',
      '',
      'Die Kurzbeschreibung ist meine Zusammenfassung der Sortimentsnavigation, kein Zitat.',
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
  payload.logger.info(`Koordinaten aus der Postleitzahl 49434: ${koordinaten.lat}, ${koordinaten.lng}`)
} else {
  payload.logger.error(
    'Keine Koordinaten ermittelt — der Eintrag erscheint nicht in der Umkreissuche. Bitte im Backend von Hand setzen.',
  )
  process.exit(1)
}

process.exit(0)
