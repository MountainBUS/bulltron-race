/**
 * Legt die PROTRACK GmbH als Händler an — auf einer bereits laufenden Instanz.
 *
 * Im Container ausführen:
 *   node_modules/.bin/payload run src/scripts/haendler-protrack.ts
 *
 * Mehrfach ausführbar: Gibt es den Eintrag schon, passiert nichts.
 *
 * QUELLEN:
 *   - Marcos Angaben vom 30.11.2026: Firmenname, Anschrift, Telefon, E-Mail.
 *   - protrackwheels.com, abgerufen am 30.11.2026: Impressum für Geschäfts-
 *     führer, Handelsregister, Umsatzsteuer-Identifikationsnummer und Telefax,
 *     Startseite für das Sortiment. Marcos Angaben haben sich dort bestätigt.
 *
 * KEINE LEISTUNGEN EINGETRAGEN: Die Seite nennt weder Werkstatt noch Einbau,
 * Beratung vor Ort oder Abholung, und auch keine Öffnungszeiten. Der Verkauf
 * läuft über einen eigenen Shop unter pro-track.de, der von der Startseite
 * verlinkt ist; ob darüber versandt oder abgeholt wird, steht nicht da.
 *
 * KEINE BATTERIEN AUF DER SEITE: PROTRACK ist eine Felgenmarke — ONE, ONE
 * forged, Y5, Y5 forged und FORCE. Batterien kommen auf dem Auftritt nicht
 * vor, Bulltron ebenso wenig. Das ist kein Hindernis für den Eintrag, aber
 * es heißt, dass die Kurzbeschreibung nichts über Batterien sagen kann.
 */
import { getPayload } from 'payload'
import config from '../payload.config'

const NAME = 'PROTRACK GmbH'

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

    street: 'Flurweg 8',
    postalCode: '97782',
    city: 'Gräfendorf',
    country: 'DE',

    contactPerson: 'Christoph Penisch',
    email: 'info@protrackwheels.com',
    phone: '+49 9357 9090570',
    website: 'https://www.protrackwheels.com',

    description:
      'Felgenmarke aus Unterfranken mit den Modellen ONE, ONE forged, Y5, Y5 forged und FORCE, für Motorsport und Straße.',

    internalNote: [
      'Angelegt am 30.11.2026 nach Marcos Angaben, gegengeprüft im Impressum auf protrackwheels.com.',
      '',
      'Geschäftsführer laut Impressum: Christoph Penisch. Handelsregister HRB 11456 beim Amtsgericht Würzburg, USt-IdNr. DE282186196.',
      'Telefax laut Impressum: +49 9357 9090579. Die Sammlung hat dafür kein Feld.',
      '',
      'KEINE BATTERIEN AUF DEM AUFTRITT: PROTRACK ist eine Felgenmarke. Weder Startseite noch Impressum erwähnen Batterien, und die Marke Bulltron kommt dort nicht vor. Der Eintrag steht deshalb ohne Aussage zu Batterien da.',
      '',
      'Verkauf läuft über einen eigenen Shop unter pro-track.de, von der Startseite verlinkt. Ob darüber versandt oder vor Ort abgeholt wird, steht nirgends.',
      '',
      'Die Startseite weist auf einen Messestand hin: Essen Motor Show, Halle 7, Stand E22. Ein Datum nennt sie an dieser Stelle nicht. Falls Bulltron dort ebenfalls ist, wäre das ein Fall für die Sammlung Veranstaltungen.',
      '',
      'Nachzufragen:',
      '- Öffnungszeiten und ob es einen Verkauf vor Ort gibt.',
      '- Welche Leistungen eingetragen werden sollen. Bisher ist kein Haken gesetzt, weil nichts davon belegt ist.',
      '- Logo für den Eintrag.',
      '- Ob der Eintrag so stehen bleiben soll: Auf der Händlerseite steht PROTRACK zwischen Werkstätten und Motorsportbetrieben, beschreibt sich aber als Felgenmarke. Eine Zeile dazu, was sie mit Bulltron verbindet, würde den Eintrag runder machen.',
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
  payload.logger.info(`Koordinaten aus der Postleitzahl 97782: ${koordinaten.lat}, ${koordinaten.lng}`)
} else {
  payload.logger.error(
    'Keine Koordinaten ermittelt — der Eintrag erscheint nicht in der Umkreissuche. Bitte im Backend von Hand setzen.',
  )
  process.exit(1)
}

process.exit(0)
