/**
 * Legt BOES Motorsport als Händler an — auf einer bereits laufenden Instanz.
 *
 * Im Container ausführen:
 *   node_modules/.bin/payload run src/scripts/haendler-boes-motorsport.ts
 *
 * Mehrfach ausführbar: Gibt es den Eintrag schon, passiert nichts.
 *
 * QUELLEN:
 *   - Die Visitenkarte, die Marco am 03.12.2026 geschickt hat: Horst Boes,
 *     Inhaber und Geschäftsführer, Anschrift, Festnetz, Mobil, E-Mail.
 *   - boes-motorsport.de, abgerufen am 03.12.2026, für Leistungen,
 *     Öffnungszeiten und die Angaben aus dem Impressum. Marcos Karte hat sich
 *     dort bestätigt.
 *
 * ZUR ADRESSE DER SEITE: boes-motorsport.de leitet mit 302 auf boes.shop
 * weiter, wo derselbe Auftritt liegt. Eingetragen ist boes-motorsport.de —
 * das ist die Adresse auf der Karte und die Domain der E-Mail. Die
 * Weiterleitung funktioniert.
 *
 * NUR „HÄNDLER", NICHT „EINBAUPARTNER": Marco hat ausdrücklich von einem
 * Händler gesprochen. Der Betrieb hat zwar eine eigene Werkstatt und baut
 * nachweislich an — ob er Bulltron-Batterien einbaut, steht nirgends. Das ist
 * ein Haken im Backend, sobald es feststeht.
 *
 * KEINE BATTERIEN AUF DEM AUFTRITT: Weder Startseite noch Impressum nennen
 * Batterien, Akkus oder die Marke Bulltron. Die Kurzbeschreibung sagt
 * deshalb nichts dazu.
 */
import { getPayload } from 'payload'
import config from '../payload.config'

const NAME = 'BOES Motorsport'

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

    street: 'Raiffeisenring 8',
    postalCode: '56746',
    city: 'Kempenich',
    country: 'DE',

    /* Horst Boes steht auf der Visitenkarte als Inhaber und Geschäftsführer.
       Eine Visitenkarte wird genau dafür ausgegeben — anders als eine reine
       Pflichtangabe im Impressum. */
    contactPerson: 'Horst Boes',
    email: 'info@boes-motorsport.de',
    /* Das Festnetz, wie im Impressum. Die Mobilnummer von der Karte steht in
       der Notiz: Die Sammlung hat nur ein Telefonfeld. */
    phone: '+49 2655 941235',
    website: 'https://boes-motorsport.de',

    /* Beides steht auf der Startseite: eine eigene Werkstatt („NINA —
       Werkstattleitung") und Arbeiten am Fahrzeug, darunter wörtlich
       „fahrwerk montage und setup". Beratung, Abholung und Vor-Ort-Service
       werden nicht genannt und bleiben deshalb aus. */
    services: ['werkstatt', 'einbau'],

    openingHours: ['Mo. – Fr. 09:00 – 16:00 Uhr', 'Feiertage geschlossen'].join('\n'),

    description:
      'Motorsportbetrieb in Kempenich, wenige Kilometer vom Nürburgring. Eigene Werkstatt für Achsvermessung, Fahrwerksmontage und -abstimmung, Bremsanlagen, Abgassysteme sowie Reifen und Räder, dazu ein eigener Onlineshop. Unterstützung an Trackdays und Fahrzeugtransport gehören zum Angebot.',

    internalNote: [
      'Angelegt am 03.12.2026 nach Marcos Visitenkarte, gegengeprüft auf boes-motorsport.de.',
      '',
      'MOBILNUMMER VON DER KARTE: +49 171 4819900. Die Sammlung hat nur ein Telefonfeld, dort steht das Festnetz aus dem Impressum. Falls die Mobilnummer die wichtigere ist, einfach tauschen.',
      '',
      'TELEFAX laut Impressum: 0 26 55 / 94 15 88. Dafür hat die Sammlung kein Feld.',
      '',
      'FIRMIERUNG — ZUR KENNTNIS: Das Impressum nennt unter „Verantwortlich" nur „boes-motorsport", ohne Rechtsform. Handelsregister steht keins dort. Umsatzsteuer-Identifikationsnummer: DE 173288979. Inhaber laut Impressum: Horst Boes. Der Eintrag heißt „BOES Motorsport" — das ist dieselbe Bezeichnung in normaler Schreibweise, die Seite schreibt im Fuß „© 2026 by BOES". Falls eine andere Schreibweise gewünscht ist, hier umbenennen.',
      '',
      'ADRESSE DER SEITE: boes-motorsport.de leitet mit 302 auf boes.shop weiter, dort liegt derselbe Auftritt. Eingetragen ist boes-motorsport.de, also die Adresse von der Karte und die Domain der E-Mail.',
      '',
      'ÖFFNUNGSZEITEN: Übernommen sind „Mo. – Fr. 09:00 – 16:00 Uhr" und „Feiertage geschlossen". Die Startseite führt daneben die Zeile „Sa. + So. Dez. – Jan. geschlossen" — unklar, ob damit gemeint ist, dass an Wochenenden nur im Dezember und Januar geschlossen ist oder generell. Deshalb nicht übernommen, bitte nachfragen.',
      '',
      'STATUS: Nur „Händler", so wie Marco es genannt hat. Der Betrieb hat eine eigene Werkstatt und baut nachweislich an, aber ob er Bulltron-Batterien einbaut, steht nirgends. Sobald das feststeht, ist „Einbaupartner" ein Haken in der Seitenleiste.',
      '',
      'KEINE BATTERIEN AUF DEM AUFTRITT: Weder Startseite noch Impressum nennen Batterien, Akkus oder die Marke Bulltron. Im Partnerstreifen der Startseite liegt eine Bilddatei namens „lithium-next.png"; ein sichtbarer Text dazu fehlt, daraus lässt sich nichts ableiten. Der Eintrag steht deshalb ohne Aussage zu Batterien da.',
      '',
      'Die Startseite wirbt mit „Support für Fahrzeuge mit alternativen Antriebskonzepten". Das ist der nächstliegende Anknüpfungspunkt zu Bulltron, falls eine Zeile dazu auf die Händlerseite soll.',
      '',
      'Auf der Karte sind zwei QR-Codes, einer mit Weltkugel und einer mit Instagram-Zeichen. Den Instagram-Kanal konnte ich nicht ermitteln: Auf der Seite ist der Instagram-Knopf mit „#" verlinkt, also ohne Ziel. Facebook dagegen: https://www.facebook.com/boes.motorsport. Falls der Instagram-Kanal auf den Eintrag soll, bitte den QR-Code auf der Karte auslesen.',
      '',
      'Kein Logo übernommen.',
      '',
      'Die Kurzbeschreibung ist meine Zusammenfassung der Startseite, kein Zitat.',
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
  payload.logger.info(`Koordinaten aus der Postleitzahl 56746: ${koordinaten.lat}, ${koordinaten.lng}`)
} else {
  payload.logger.error(
    'Keine Koordinaten ermittelt — der Eintrag erscheint nicht in der Umkreissuche. Bitte im Backend von Hand setzen.',
  )
  process.exit(1)
}

payload.logger.warn(
  'Nur Status „Händler", Mobilnummer und Telefax nur in der Notiz, Wochenend-Öffnungszeiten offen — jeweils mit Begründung in der internen Notiz.',
)
process.exit(0)
