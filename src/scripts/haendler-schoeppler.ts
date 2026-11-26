/**
 * Legt das Autohaus Schöppler als Händler an — auf einer bereits laufenden
 * Instanz.
 *
 * Im Container ausführen:
 *   node_modules/.bin/payload run src/scripts/haendler-schoeppler.ts
 *
 * Mehrfach ausführbar: Gibt es den Eintrag schon, passiert nichts.
 *
 * QUELLEN:
 *   - Briefkopf des Betriebs, von Marco am 26.11.2026 geschickt (ein Schreiben
 *     an Bulltron vom 13.11.2026): Name, Thomas Schöppler, Anschrift, Telefon
 *     und Telefax.
 *   - Firmenverzeichnis der Stadt Bad Mergentheim und das Branchenverzeichnis
 *     golocal, beide am 26.11.2026 abgerufen: bestätigen Name, Anschrift und
 *     Telefonnummer wörtlich.
 *
 * WEDER E-MAIL NOCH WEBSEITE: Der Briefkopf nennt keine, und beide
 * Verzeichnisse führen auch keine. Ein eigener Auftritt ist nicht auffindbar.
 * Die Felder bleiben leer — eine Adresse zu raten wäre schlimmer als keine.
 *
 * KEINE ÖFFNUNGSZEITEN: golocal zeigt zwar welche, kennzeichnet sie aber als
 * ungeprüfte Nutzermeldung. Solche Zeiten gehören nicht auf die Seite eines
 * Herstellers — wer danach hinfährt und vor verschlossener Tür steht, ärgert
 * sich über Bulltron, nicht über golocal.
 *
 * NUR „WERKSTATT" BEI DEN LEISTUNGEN, und auch das mit Vorbehalt: Das
 * Firmenverzeichnis der Stadt führt den Betrieb unter „Autoreparaturen,
 * Lackierung", golocal unter „Autohäuser, Autowerkstätten". Das sind
 * Einordnungen der Verzeichnisse, keine Angaben des Betriebs. Ob Schöppler
 * zu Bulltron-Batterien berät, sie einbaut oder vorrätig hält, steht
 * nirgends.
 *
 * TELEFON UND TELEFAX in internationaler Schreibweise. Auf dem Briefkopf steht
 * „07931/7511" — innerhalb Deutschlands richtig, von außen nicht. Für die
 * Faxnummer hat die Sammlung kein Feld; sie steht in der internen Notiz.
 */
import { getPayload } from 'payload'
import config from '../payload.config'

const NAME = 'Autohaus Schöppler'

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

    street: 'Max-Eyth-Straße 7',
    postalCode: '97980',
    city: 'Bad Mergentheim',
    country: 'DE',

    contactPerson: 'Thomas Schöppler',
    phone: '+49 7931 7511',

    services: ['werkstatt'],

    internalNote: [
      'Angelegt am 26.11.2026 nach dem Briefkopf des Betriebs (Schreiben an Bulltron vom 13.11.2026, von Marco geschickt).',
      '',
      'Gegengeprüft am 26.11.2026 im Firmenverzeichnis der Stadt Bad Mergentheim und bei golocal. Beide bestätigen Name, Anschrift und Telefonnummer wörtlich.',
      '',
      'Telefax laut Briefkopf: 07931/990012. Die Sammlung hat dafür kein Feld.',
      '',
      'Nicht eingetragen, weil nirgends zu finden:',
      '- E-Mail-Adresse. Weder auf dem Briefkopf noch in den beiden Verzeichnissen. Ein eigener Internetauftritt ist nicht auffindbar.',
      '- Webseite, aus demselben Grund.',
      '- Öffnungszeiten. golocal zeigt welche (Mo-Fr 09:00-12:00 und 13:00-18:00, Sa 09:00-13:00), kennzeichnet sie aber ausdrücklich als ungeprüfte Nutzermeldung. Ungeprüfte Zeiten gehören nicht auf unsere Seite.',
      '',
      'Nachzufragen:',
      '- E-Mail-Adresse und Öffnungszeiten direkt beim Betrieb. Telefon steht ja.',
      '- Welche Leistungen rund um die Batterien angeboten werden. Eingetragen ist nur „Werkstatt", und selbst das stammt aus den Kategorien der Verzeichnisse („Autoreparaturen, Lackierung" bei der Stadt, „Autohäuser, Autowerkstätten" bei golocal), nicht vom Betrieb selbst.',
      '- Logo für den Eintrag.',
      '- Keine Kurzbeschreibung: Der Betrieb beschreibt sich nirgends selbst, und die Kategorien der Verzeichnisse sind keine Grundlage für einen Text in unserem Namen.',
      '',
      'Die Straße schreibt der Briefkopf an einer Stelle „Max-Eyth-Straße 7", an anderer „Max-Eyth-Strasse 7". Eingetragen ist die Schreibweise mit ß, so führt sie auch die Stadt.',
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
  payload.logger.info(`Koordinaten aus der Postleitzahl 97980: ${koordinaten.lat}, ${koordinaten.lng}`)
} else {
  payload.logger.error(
    'Keine Koordinaten ermittelt — der Eintrag erscheint nicht in der Umkreissuche. Bitte im Backend von Hand setzen.',
  )
  process.exit(1)
}

process.exit(0)
