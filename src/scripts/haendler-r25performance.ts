/**
 * Legt R25Performance als Händler an — auf einer bereits laufenden Instanz.
 *
 * Im Container ausführen:
 *   node_modules/.bin/payload run src/scripts/haendler-r25performance.ts
 *
 * Mehrfach ausführbar: Gibt es den Eintrag schon, passiert nichts.
 *
 * QUELLE: Marcos Angaben vom 26.11.2026 — Name, Ansprechpartner, Anschrift,
 * Telefon, E-Mail und die beiden Leistungen. Nichts davon ist ergänzt.
 *
 * DERSELBE BETRIEB IST SCHON RENNTEAM. R25Performance steht seit dem
 * 28.10.2026 unter /teams — gleicher Ansprechpartner, gleiche E-Mail,
 * gleicher Ort. Das sind zwei Sammlungen und zwei Seiten: Als Team zeigt der
 * Eintrag Fahrzeug, Ergebnisse und Termine, als Händler Anschrift, Leistungen
 * und die Umkreissuche. Hier wird nur der Händlereintrag angelegt, der
 * Teameintrag bleibt unberührt.
 *
 * NEU GEGENÜBER DEM TEAMEINTRAG sind die Straße und die Telefonnummer — der
 * Fragebogen hatte beides nicht. Ob sie auch am Team nachgetragen werden
 * sollen, entscheidet Marco; dieses Skript fasst das Team nicht an.
 *
 * TELEFONNUMMER gruppiert. Marco hat „+49 15142653085" geschrieben; das ist
 * dieselbe Nummer, nur ohne Trennung zwischen Vorwahl und Anschluss.
 */
import { getPayload } from 'payload'
import config from '../payload.config'

const NAME = 'R25Performance'

const payload = await getPayload({ config })

const vorhanden = await payload.find({
  collection: 'dealers',
  where: { name: { equals: NAME } },
  limit: 1,
  overrideAccess: true,
})
if (vorhanden.docs.length > 0) {
  payload.logger.info(`„${NAME}" steht bereits als Händler im Backend — es wird nichts geändert.`)
  process.exit(0)
}

const haendler = await payload.create({
  collection: 'dealers',
  overrideAccess: true,
  data: {
    name: NAME,
    published: true,
    status: ['haendler'],

    street: 'Im Wang 15',
    postalCode: '87634',
    city: 'Obergünzburg',
    country: 'DE',

    contactPerson: 'Ronne Kerst',
    email: 'ronnekerst@freenet.de',
    phone: '+49 151 42653085',

    /* Beide von Marco ausdrücklich genannt, nicht abgeleitet. */
    services: ['beratung', 'werkstatt'],

    internalNote: [
      'Angelegt am 26.11.2026 nach Marcos Angaben. Keine Angabe ist aus dem Netz ergänzt.',
      '',
      'DERSELBE BETRIEB IST AUCH RENNTEAM: R25Performance steht seit dem 28.10.2026 unter /teams, mit demselben Ansprechpartner und derselben E-Mail. Die beiden Einträge sind getrennt und sollen es bleiben — der eine zeigt Fahrzeug, Ergebnisse und Termine, der andere Anschrift und Leistungen.',
      '',
      'Neu gegenüber dem Teameintrag und dort noch nicht hinterlegt:',
      '- Straße: Im Wang 15',
      '- Telefon: +49 151 42653085',
      'Beides könnte am Team nachgetragen werden; dieses Skript fasst den Teameintrag nicht an.',
      '',
      'Nachzufragen:',
      '- Öffnungszeiten. Nicht genannt, deshalb ist das Feld leer.',
      '- Webseite. Nicht genannt. Am Team sind Instagram und Facebook von Ronne Kerst hinterlegt.',
      '- Logo für den Eintrag. Das Teamlogo liegt bereits in der Mediathek und ließe sich wiederverwenden.',
      '- Keine Kurzbeschreibung eingetragen: Was der Betrieb als Händler anbietet, steht nirgends. Die Vorstellung vom Teamfragebogen beschreibt das Rennteam, nicht den Betrieb.',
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
  payload.logger.info(`Koordinaten aus der Postleitzahl 87634: ${koordinaten.lat}, ${koordinaten.lng}`)
} else {
  payload.logger.error(
    'Keine Koordinaten ermittelt — der Eintrag erscheint nicht in der Umkreissuche. Bitte im Backend von Hand setzen.',
  )
  process.exit(1)
}

process.exit(0)
