/**
 * Legt ML-Concept als Händler an — auf einer bereits laufenden Instanz.
 *
 * Im Container ausführen:
 *   node_modules/.bin/payload run src/scripts/haendler-ml-concept.ts
 *
 * Mehrfach ausführbar: Gibt es den Eintrag schon, passiert nichts.
 *
 * QUELLEN:
 *   - Marcos Angaben vom 18.11.2026: Name, Anschrift, E-Mail.
 *   - ml-concept.de, abgerufen am 18.11.2026: „Impressum" für Firmierung,
 *     Inhaber, Telefon und Umsatzsteuer-Identifikationsnummer, Startseite für
 *     die Leistungen.
 *
 * ZWEI SCHREIBWEISEN KORRIGIERT, beide belegt über das Impressum:
 *   - Der Ort heißt Gelsenkirchen, in der Nachricht stand „Gelsenkichen".
 *   - Die Firma schreibt sich „ML-Concept" mit Bindestrich.
 * Beides ist im Backend in Sekunden zu ändern, falls es anders gewollt ist.
 *
 * KEINE ÖFFNUNGSZEITEN: Weder Startseite noch Kontaktseite nennen welche.
 * Das Feld bleibt leer, statt Zeiten zu erfinden.
 *
 * NUR BERATUNG UND WERKSTATT: Dass es eine Kfz-Werkstatt ist, steht auf der
 * Seite, ebenso die kostenfreie Beratung. Ob ML-Concept Bulltron-Batterien
 * auch einbaut oder zur Abholung vorhält, steht nirgends — die Batterien
 * kommen auf ihrer Seite überhaupt nicht vor. Die übrigen Haken gehören
 * deshalb nach Rücksprache gesetzt, nicht hier geraten.
 */
import { getPayload } from 'payload'
import config from '../payload.config'

const NAME = 'ML-Concept'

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

    street: 'Auf Böhlingshof 22',
    postalCode: '45888',
    city: 'Gelsenkirchen',
    country: 'DE',

    contactPerson: 'Mike Lipinski',
    email: 'info@ml-concept.de',
    phone: '+49 209 4082487',
    website: 'https://ml-concept.de',

    services: ['beratung', 'werkstatt'],

    description:
      'Kfz-Werkstatt in Gelsenkirchen mit Schwerpunkt auf Tuning und Umbauten: Fahrwerke, Felgen, Abgasanlagen, Software-Optimierung und Sonderabnahmen. Wohnmobile und Wohnwagen gehören ausdrücklich dazu.',

    internalNote: [
      'Angelegt am 18.11.2026 nach Marcos Angaben und den Daten auf ml-concept.de (Startseite, Kontakt, Impressum).',
      '',
      'Inhaber laut Impressum: Mike Lipinski. USt-IdNr. DE204075641.',
      '',
      'Von Marcos Nachricht abweichend, beide Male nach dem Impressum:',
      '- Ort: Gelsenkirchen (in der Nachricht stand „Gelsenkichen").',
      '- Firmenname: „ML-Concept" mit Bindestrich (in der Nachricht ohne).',
      '',
      'Nachzufragen:',
      '- Öffnungszeiten. Die Seite nennt keine, deshalb ist das Feld leer.',
      '- Bauen sie die Batterien ein, beraten sie dazu, kann man sie dort abholen? Eingetragen sind nur „Beratung" und „Werkstatt", beides von der Seite belegt. Bulltron kommt auf ihrem Auftritt bisher gar nicht vor.',
      '- Logo für den Eintrag.',
      '',
      'Soziale Netzwerke (die Sammlung hat dafür keine Felder): Facebook und Instagram sind von der Startseite aus verlinkt. Die Facebook-Seite läuft unter „ML Concept Camperworld" — möglicherweise ein zweiter Auftritt für den Wohnmobilbereich; falls der für uns der richtige ist, bitte sagen.',
      '',
      'Die Kurzbeschreibung ist meine Zusammenfassung der Leistungsübersicht, kein Zitat.',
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

/* Ohne Koordinaten fehlt der Eintrag in der Umkreissuche und auf der Karte. */
const koordinaten = gespeichert.coordinates ?? {}
if (typeof koordinaten.lat === 'number' && typeof koordinaten.lng === 'number') {
  payload.logger.info(`Koordinaten aus der Postleitzahl 45888: ${koordinaten.lat}, ${koordinaten.lng}`)
} else {
  payload.logger.error(
    'Keine Koordinaten ermittelt — der Eintrag erscheint nicht in der Umkreissuche. Bitte im Backend von Hand setzen.',
  )
  process.exit(1)
}

process.exit(0)
