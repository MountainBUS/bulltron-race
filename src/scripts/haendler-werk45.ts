/**
 * Legt Werk45 als Händler an — auf einer bereits laufenden Instanz.
 *
 * Im Container ausführen:
 *   node_modules/.bin/payload run src/scripts/haendler-werk45.ts
 *
 * Mehrfach ausführbar: Gibt es den Eintrag schon, passiert nichts.
 *
 * QUELLE: werk45.shop, abgerufen am 02.12.2026 — Startseite für das Angebot
 * und die Leistungen, die Impressumsseite unter /Shop/Impressum/ für Firma,
 * Anschrift, Telefon, E-Mail und Handelsregister. Marco hat nur die Adresse
 * der Seite geliefert, alles Übrige steht dort.
 *
 * NAME: Der Eintrag heißt „Werk45", so wie der Auftritt. Im Impressum steht
 * als Firma die Xtreamsound GmbH; dass Werk45 deren Handelsname ist, sagt die
 * Seite nicht ausdrücklich, es ergibt sich nur daraus, dass es das Impressum
 * von werk45.shop ist. Siehe interne Notiz.
 *
 * NUR „HÄNDLER", NICHT „EINBAUPARTNER": Der Betrieb baut nachweislich ein,
 * aber das betrifft Car-Hifi und Innenausstattung. Ob er Bulltron-Batterien
 * einbaut, steht nirgends. Das ist ein Haken im Backend, sobald es feststeht.
 *
 * KEINE BATTERIEN AUF DEM AUFTRITT: Die Wörter Batterie und Akku kommen auf
 * den gelesenen Seiten nicht vor, Bulltron ebenso wenig. Die Kurzbeschreibung
 * sagt deshalb nichts dazu.
 */
import { getPayload } from 'payload'
import config from '../payload.config'

const NAME = 'Werk45'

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

    street: 'Grothusstraße 10',
    postalCode: '45881',
    city: 'Gelsenkirchen',
    country: 'DE',

    /* KEIN ANSPRECHPARTNER: Die Seite nennt keinen. Mike Dieter Rebbert steht
       dort als Geschäftsführer im Impressum — das ist eine Pflichtangabe und
       nicht dasselbe wie ein Ansprechpartner für Bulltron. Steht in der Notiz. */
    email: 'host@werk45.shop',
    phone: '+49 209 9477123',
    website: 'https://werk45.shop',

    /* Beide Leistungen stehen wörtlich auf der Startseite: „Fachgerechte
       Diagnose und Einbau" und die „hauseigene Sattlerei". Beratung, Abholung
       und Vor-Ort-Service werden dort nicht genannt und bleiben deshalb aus. */
    services: ['einbau', 'werkstatt'],

    /* KEINE ÖFFNUNGSZEITEN: Die Seite nennt Zeiten ausdrücklich für die
       Service-Hotline, nicht für den Betrieb. Das ist nicht dasselbe, und
       jemand könnte auf eine verschlossene Tür zufahren. In der Notiz. */

    description:
      'Car-Hifi-Betrieb in Gelsenkirchen mit eigener Werkstatt und hauseigener Sattlerei. Fahrzeugspezifische Autoradios, Navigation, Lautsprecher und Verstärker, dazu Sitzreparaturen und maßgefertigte Innenausstattungen für Wohnmobile.',

    internalNote: [
      'Angelegt am 02.12.2026. Marco hat die Adresse der Seite geliefert, alle Angaben stammen von werk45.shop — Startseite und Impressum unter /Shop/Impressum/.',
      '',
      'FIRMA UND NAME — BITTE KLÄREN: Im Impressum steht als Firma die Xtreamsound GmbH, Registergericht AG Gelsenkirchen, HRB8744, Geschäftsführer Mike Dieter Rebbert. Der Eintrag heißt trotzdem „Werk45", weil das der Auftritt ist, den der Kunde sieht. Dass Werk45 ein Handelsname der Xtreamsound GmbH ist, sagt die Seite nicht ausdrücklich — es ergibt sich nur daraus, dass es das Impressum von werk45.shop ist. Falls der Eintrag anders heißen soll, hier umbenennen.',
      '',
      'KEIN ANSPRECHPARTNER EINGETRAGEN: Die Seite nennt keinen. Mike Dieter Rebbert steht dort als Geschäftsführer, das ist eine Pflichtangabe im Impressum und nicht dasselbe wie ein Ansprechpartner für Bulltron. Ohne seine Zustimmung gehört der Name nicht als Ansprechpartner auf die Händlerseite.',
      '',
      'KEINE ÖFFNUNGSZEITEN EINGETRAGEN: Die Seite nennt „Mo-Fr, 08:30 - 17:00 Uhr" und „Samstag, 10 - 13 Uhr", bezeichnet das aber ausdrücklich als Zeiten der Service-Hotline. Ob der Betrieb dann auch offen hat, steht nirgends. Bitte nachfragen, dann eintragen.',
      '',
      'STATUS: Nur „Händler". Der Betrieb baut nachweislich ein — „Fachgerechte Diagnose und Einbau", „Wir verbauen diese Komponenten praxisgerecht" —, aber das betrifft Car-Hifi und Innenausstattung. Ob er Bulltron-Batterien einbaut, steht nirgends. Sobald das feststeht, ist „Einbaupartner" ein Haken in der Seitenleiste.',
      '',
      'KEINE BATTERIEN AUF DEM AUFTRITT: Die Wörter Batterie und Akku kommen auf den gelesenen Seiten nicht vor, die Marke Bulltron ebenso wenig. Das Sortiment der Shop-Navigation: Radio/Navigation, TikTok Aktionen, Wohnmobil, Harley-Davidson, Zubehör, Subwoofer, Verstärker/Endstufen, B-Ware. Der Eintrag steht deshalb ohne Aussage zu Batterien da.',
      '',
      'Weitere Angaben aus dem Impressum, für die die Sammlung kein Feld hat:',
      '- Registergericht AG Gelsenkirchen, Registernummer HRB8744',
      '- Eine Umsatzsteuer-Identifikationsnummer nennt das Impressum nicht.',
      '- Zahlungsarten im Shop: PayPal, Kredit- oder Debitkarte, SEPA-Lastschrift, iDEAL.',
      '',
      'Zur Kenntnis: Die Startseite nennt zwei Messen — Caravan Salon Düsseldorf 2025 und Essen Motor Show 2025. Beide liegen in der Vergangenheit. Falls Bulltron dort künftig ebenfalls ist, wäre das ein Fall für die Sammlung Veranstaltungen.',
      '',
      'Kein Logo und keine Links zu sozialen Netzwerken auf der Seite. Die Shop-Rubrik „TikTok Aktionen" ist eine Warengruppe, kein Kanal.',
      '',
      'Dritter Händler in Gelsenkirchen, neben Lars Richter und ML-Concept (beide 45888). Werk45 sitzt in 45881, die Umkreissuche setzt den Punkt also leicht versetzt.',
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
  payload.logger.info(`Koordinaten aus der Postleitzahl 45881: ${koordinaten.lat}, ${koordinaten.lng}`)
} else {
  payload.logger.error(
    'Keine Koordinaten ermittelt — der Eintrag erscheint nicht in der Umkreissuche. Bitte im Backend von Hand setzen.',
  )
  process.exit(1)
}

payload.logger.warn(
  'Nur Status „Händler", keine Öffnungszeiten, kein Ansprechpartner — jeweils mit Begründung in der internen Notiz.',
)
process.exit(0)
