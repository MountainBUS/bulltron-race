/**
 * Legt RTM-Motorsport als Händler an — auf einer bereits laufenden Instanz.
 *
 * Im Container ausführen:
 *   node_modules/.bin/payload run src/scripts/haendler-rtm-motorsport.ts
 *
 * Mehrfach ausführbar: Gibt es den Eintrag schon, passiert nichts.
 *
 * QUELLEN:
 *   - Marcos Nachricht vom 14.12.2026: Name, Anschrift ohne Postleitzahl,
 *     Telefon, E-Mail und der Instagram-Auftritt.
 *   - rtm-motorsport.com und rtm-motorsport.com/impressum.html, abgerufen am
 *     14.12.2026: Postleitzahl, Inhaber, Umsatzsteuer-ID, Leistungen und
 *     Öffnungszeiten.
 *
 * POSTLEITZAHL: Marcos Nachricht nennt nur „Kirchheim bei München". Das
 * Impressum schreibt 85551. Nicht geraten — nachgelesen.
 *
 * TELEFON: Marco und das Impressum schreiben „089 / 411 55 107". Eingetragen
 * ist +49 89 41155107, weil die übrigen Einträge durchgehend die
 * internationale Schreibweise führen und die Nummer auf dem Handy anklickbar
 * sein soll.
 *
 * LEISTUNGEN, UND WORAUF SIE SICH STÜTZEN:
 *   - Werkstatt: Der Betrieb bezeichnet sich selbst als „freie Porsche
 *     Werkstatt" in Kirchheim bei München, seit 2010.
 *   - Einbau: Die Leistungsliste führt Wartung und Service,
 *     Motorinstandsetzung, Fahrwerk und Bremsen (Servicepartner von KW
 *     automotive), Unfallinstandsetzung und Leistungssteigerung. Das sind
 *     Arbeiten, bei denen Teile verbaut werden.
 *   - Beratung, Abholung und Vor-Ort-Service bleiben aus: Dazu steht auf dem
 *     Auftritt nichts. Die Haken lassen sich im Backend in zehn Sekunden
 *     setzen, sobald es feststeht.
 *
 * NUR „HÄNDLER": Den Status „Einbaupartner" gibt es in der Sammlung, und für
 * eine Werkstatt läge er nahe. Marco hat ihn nicht genannt, also wird er auch
 * nicht gesetzt — das ist eine Zusage an Kunden, keine Beschreibung.
 *
 * KEINE BATTERIEN AUF DEM AUFTRITT: Batterie, Lithium und Bulltron kommen auf
 * Startseite und Impressum nicht vor. Die Kurzbeschreibung sagt deshalb nichts
 * dazu.
 */
import { getPayload } from 'payload'
import config from '../payload.config'

const NAME = 'RTM-Motorsport'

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

    street: 'Dorfstraße 6a',
    postalCode: '85551',
    city: 'Kirchheim bei München',
    country: 'DE',

    /* Laut Impressum Inhaber des Betriebs. Marco hat keinen Ansprechpartner
       genannt; einen Namen aus dem Impressum zu übernehmen ist belegt, einen
       zu erfinden wäre es nicht. */
    contactPerson: 'Rouven Tomaschko',
    email: 'info@rtm-motorsport.com',
    phone: '+49 89 41155107',
    website: 'https://www.rtm-motorsport.com',

    openingHours: ['Mo–Do 8:00–17:00 Uhr', 'Fr 8:00–16:00 Uhr', 'Sa nach Vereinbarung', 'So und feiertags geschlossen'].join('\n'),

    services: ['werkstatt', 'einbau'],

    description:
      'Freie Porsche-Werkstatt in Kirchheim bei München, seit 2010 auf die Marke spezialisiert. Wartung und Service, Motorinstandsetzung, Fahrwerk und Bremsen als Servicepartner von KW automotive, Unfallinstandsetzung, Oldtimerrestauration und Leistungssteigerung. Dazu Motorsportbetreuung und die Vermietung von Porsche-GT3-Cup-Fahrzeugen.',

    internalNote: [
      'Angelegt am 14.12.2026 nach Marcos Nachricht, gegengeprüft auf rtm-motorsport.com und im Impressum unter rtm-motorsport.com/impressum.html.',
      '',
      'POSTLEITZAHL: Marcos Nachricht nennt nur „Kirchheim bei München". 85551 stammt aus dem Impressum, nicht aus einer Schätzung.',
      '',
      'FIRMIERUNG: Das Impressum schreibt „RTM-Motorsport" ohne Rechtsform. Inhaber ist Rouven Tomaschko, Kraftfahrzeugtechniker-Meister (Meisterprüfung am 01.10.2004), zuständige Kammer ist die Handwerkskammer für München und Oberbayern. Eine Handelsregisternummer nennt das Impressum nicht.',
      '',
      'UMSATZSTEUER-ID: DE270176691, im Impressum nach § 27a UStG angegeben. Die Sammlung hat kein Feld dafür; sobald der Betrieb ein Händlerkonto anlegt, gehört sie dort hinein.',
      '',
      'LEISTUNGEN: Werkstatt ist gesetzt, weil der Betrieb sich selbst als freie Porsche-Werkstatt bezeichnet. Einbau ist gesetzt, weil die Leistungsliste Motorinstandsetzung, Fahrwerk und Bremsen, Unfallinstandsetzung und Leistungssteigerung führt — Arbeiten, bei denen Teile verbaut werden. Beratung, Abholung und Vor-Ort-Service stehen auf aus: dazu sagt der Auftritt nichts.',
      '',
      'STATUS: Nur „Händler". Der Status „Einbaupartner" existiert in der Sammlung und läge bei einer Werkstatt nahe, ist aber eine Zusage an Kunden. Marco hat ihn nicht genannt, deshalb bleibt er aus.',
      '',
      'TELEFON: Marco und das Impressum schreiben „089 / 411 55 107". Eingetragen ist +49 89 41155107 — dieselbe Nummer in der Schreibweise, die alle übrigen Einträge führen.',
      '',
      'INSTAGRAM: @rtmmotorsport, https://www.instagram.com/rtmmotorsport/ — von Marco genannt und auf dem Auftritt verlinkt. Die Sammlung hat kein Feld für soziale Netzwerke.',
      '',
      'WEITERES AUF DEM AUFTRITT, nicht übernommen: Vermietung von Porsche 997.1 und 991.1 GT3 Cup, das Mitgliedschaftsprogramm „RTM Heritage Circle", Fahrzeugaufbereitung, TÜV und H-Kennzeichen. Als Partner genannt sind Biospeed-Cleaner und PTC Automotive — nicht geprüft.',
      '',
      'KEINE BATTERIEN AUF DEM AUFTRITT: Batterie, Lithium und Bulltron kommen auf Startseite und Impressum nicht vor. Die Kurzbeschreibung sagt deshalb nichts dazu.',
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
  payload.logger.info(`Koordinaten aus der Postleitzahl 85551 (DE): ${koordinaten.lat}, ${koordinaten.lng}`)
} else {
  payload.logger.error(
    'Keine Koordinaten ermittelt — der Eintrag erscheint nicht in der Umkreissuche. Bitte im Backend von Hand setzen.',
  )
  process.exit(1)
}

payload.logger.warn(
  'Zu prüfen: Beratung, Abholung und Vor-Ort-Service stehen auf aus, und der Status ist nur „Händler", nicht „Einbaupartner". Begründung in der internen Notiz.',
)
process.exit(0)
