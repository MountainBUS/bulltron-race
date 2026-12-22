/**
 * Rendert die Bestellbestätigung als HTML-Datei, damit sich das Aussehen ohne
 * Versand beurteilen lässt.
 *
 *   node_modules/.bin/tsx scripts/mail-vorschau.mts
 *
 * Schreibt je Mail eine .html und eine .txt nach `vorschau/`. Beide Fassungen
 * gehören angesehen: Ein Inhalt, der nur im HTML steht, fehlt jedem Client,
 * der reinen Text anzeigt.
 *
 * In der Mail sitzen die Bilder als Anhang mit Content-ID. Im Browser gibt es
 * keine Anhänge, deshalb ersetzt dieses Skript jede `cid:`-Adresse durch eine
 * eingebettete Data-URL. Der Rest ist unverändert derselbe Code wie im Versand.
 */
import fs from 'fs/promises'
import path from 'path'
import { kundenHtml, shopHtml, logoAnhang, bildAnhang } from '../src/lib/mail'
import { angebotHtml, angebotText, erinnerungHtml, erinnerungText, type MailAngebot } from '../src/lib/angebot-mail'
import { vorlageHtml, vorlageText, type Vorlage } from '../src/lib/mail-vorlage'
import { einladungsVorlage } from '../src/lib/haendler-einladung'
import {
  anfrageKundeVorlage,
  anfrageShopVorlage,
  anmeldungVorlage,
  dublettenVorlage,
  eintragVorlage,
  type AnfrageAngaben,
} from '../src/lib/mail-meldungen'

const assets = path.join(process.cwd(), 'src', 'seed', 'assets')

const bestellung = {
  orderNumber: 'BR-2026-4BSLNZCR',
  email: 'kundin@example.de',
  customerName: 'Marco Steinfeld',
  phone: '+49 162 1883407',
  shippingAddress: { line1: 'Söhrestraße 7', line2: null, postalCode: '34327', city: 'Körle', country: 'DE' },
  items: [
    { product: 1, title: 'Race 4 Ah', sku: 'LI4B500-12-R1', quantity: 2, unitPrice: 199, lineTotal: 398 },
    { product: 2, title: 'Race 12 Ah', sku: 'LI12B1000-12-R', quantity: 1, unitPrice: 349, lineTotal: 349 },
  ],
  subtotal: 747,
  shipping: 17.9,
  total: 764.9,
}

const einstellungen = {
  siteName: 'BULLTRON RACE',
  companyName: 'ProVerDa GmbH',
  street: 'An der Lache 40-42',
  postalCode: '99086',
  city: 'Erfurt',
  phone: '+49 361 34948420',
  email: 'info@bulltron-race.de',
  /* In der Gruppe `legal`, genau wie in den echten Einstellungen — stünden
     sie hier flach, prüfte die Vorschau etwas anderes als den Ernstfall. */
  legal: {
    priceNote: 'Alle Preise inkl. gesetzlicher MwSt., zzgl. Versandkosten.',
    termsUrl: '/agb',
    privacyUrl: '/datenschutz',
    imprintUrl: '/impressum',
  },
  sellerNotice: {
    title: 'Versand und Rechnung über die ProVerDa GmbH',
    text: 'Diesen Shop betreibt die ProVerDa GmbH. Sie ist Ihre Vertragspartnerin, übernimmt Versand und Distribution und stellt Ihnen die Rechnung. Die Batterien der Marke BULLTRON RACE werden von der BULLTRON GmbH verantwortet.',
  },
}

const logo = await logoAnhang()
const bilder = [
  await bildAnhang(path.join(assets, 'race-4ah.webp'), 'pos-0', 176, 176, 'contain'),
  await bildAnhang(path.join(assets, 'race-12ah.webp'), 'pos-1', 176, 176, 'contain'),
]

const einbetten = (html: string): string => {
  let ergebnis = html
  for (const anhang of [logo, ...bilder]) {
    if (!anhang) continue
    ergebnis = ergebnis.replaceAll(
      `cid:${anhang.cid}`,
      `data:${anhang.contentType};base64,${anhang.content.toString('base64')}`,
    )
  }
  return ergebnis
}

const basis = 'https://bulltron-race.de'
const ziel = path.join(process.cwd(), 'vorschau')
await fs.mkdir(ziel, { recursive: true })

await fs.writeFile(
  path.join(ziel, 'bestellbestaetigung.html'),
  einbetten(kundenHtml(bestellung, einstellungen, 'https://dev.bulltron-race.de', logo, bilder)),
)
await fs.writeFile(
  path.join(ziel, 'shop-benachrichtigung.html'),
  einbetten(shopHtml(bestellung, einstellungen, logo, bilder)),
)

/* ------------------------------------------------------------- Angebote */

const angebot: MailAngebot = {
  quoteNumber: 'AN-2026-0007',
  company: 'Schmechel Race Tech GmbH',
  customerName: 'Tobias Schmechel',
  email: 'tobias@example.de',
  phone: '+49 511 9988776',
  street: 'Rennbahnstraße 12',
  postalCode: '30539',
  city: 'Hannover',
  country: 'DE',
  items: [
    { title: 'Race 4 Ah', sku: 'LI4B500-12-R1', quantity: 4, unitPrice: 169.15, lineTotal: 676.6 },
    { title: 'Race 6 Ah', sku: 'LI6B750-12-R', quantity: 2, unitPrice: 199, lineTotal: 398 },
    { title: 'Race 12 Ah', sku: 'LI12B1000-12-R', quantity: 1, unitPrice: 399, lineTotal: 399 },
  ],
  itemsGross: 1473.6,
  shipping: 17.9,
  grossTotal: 1491.5,
  validUntil: new Date('2027-01-15T12:00:00Z'),
  sentAt: new Date('2026-12-13T09:00:00Z'),
  intro: null,
  outro: null,
  internalNote: 'Hat nach Mengenrabatt ab 10 Stück gefragt. Rückruf vereinbart.',
}

await fs.writeFile(path.join(ziel, 'angebot.html'), einbetten(angebotHtml(angebot, einstellungen, basis, logo)))
await fs.writeFile(path.join(ziel, 'angebot.txt'), angebotText(angebot, einstellungen, basis))
await fs.writeFile(
  path.join(ziel, 'erinnerung.html'),
  einbetten(erinnerungHtml(angebot, einstellungen, basis, logo, 3)),
)
await fs.writeFile(path.join(ziel, 'erinnerung.txt'), erinnerungText(angebot, basis, 3))

/* --------------------------------------------------- Vorlagen-Mails */

const vorlagen: Array<{ datei: string; vorlage: Vorlage }> = []

vorlagen.push({
  datei: 'einladung',
  vorlage: einladungsVorlage({
    firma: 'Schmechel Race Tech GmbH',
    link: `${basis}/haendlerbereich/passwort?token=b3dcf1a9e4c27f0a8d6b5e3c1f9a7d42`,
    art: 'einladung',
  }),
})

vorlagen.push({
  datei: 'passwort-vergessen',
  vorlage: einladungsVorlage({
    firma: 'Schmechel Race Tech GmbH',
    link: `${basis}/haendlerbereich/passwort?token=b3dcf1a9e4c27f0a8d6b5e3c1f9a7d42`,
    art: 'vergessen',
  }),
})

const anfrage: AnfrageAngaben = {
  nummer: 'BR-2026-7KQMZD',
  name: 'Lukas Berger',
  email: 'lukas@example.at',
  telefon: '+43 664 1234567',
  anmerkung: 'Wenn möglich bis Freitag, wir haben am Samstag ein Rennen.',
  land: 'AT',
  anschrift: ['Lukas Berger', 'Ringstraße 18', '4020 Linz', 'AT'],
  positionen: [
    { title: 'Race 4 Ah', sku: 'LI4B500-12-R1', quantity: 2, unitPrice: 199, lineTotal: 398 },
    { title: 'Race 6 Ah', sku: 'LI6B750-12-R', quantity: 1, unitPrice: 249, lineTotal: 249 },
  ],
  warenwert: '647,00 €',
  haendler: null,
  shopName: 'BULLTRON RACE',
}

vorlagen.push({ datei: 'anfrage-shop', vorlage: anfrageShopVorlage(anfrage) })
vorlagen.push({ datei: 'anfrage-kunde', vorlage: anfrageKundeVorlage(anfrage) })

vorlagen.push({
  datei: 'haendleranmeldung',
  vorlage: anmeldungVorlage({
    firma: 'Werk45 GmbH',
    email: 'kontakt@werk45.example',
    ansprechpartner: 'Jan Hoffmann',
    telefon: '+49 221 5550123',
    ustId: 'DE123456789',
    webseite: 'https://werk45.example',
    nachricht: 'Wir bauen Rennfahrzeuge auf und brauchen die Batterien regelmäßig.',
    anschrift: ['Industriestraße 45', '50733 Köln', 'DE'],
  }),
})

vorlagen.push({
  datei: 'eintrag-geaendert',
  vorlage: eintragVorlage({
    name: 'Schmechel Race Tech',
    firma: 'Schmechel Race Tech GmbH',
    aenderungen: [
      'Telefon: +49 511 9988776 (vorher +49 511 9988000)',
      'Webseite: https://schmechel-race.example (vorher nicht gesetzt)',
      'Instagram: https://instagram.com/schmechelracetech (vorher nicht gesetzt)',
    ],
  }),
})

vorlagen.push({
  datei: 'dublettenmeldung',
  vorlage: dublettenVorlage({
    headline: 'Werk45 GmbH wurde als Unterhändler angelegt, obwohl es diesen Betrieb schon gibt.',
    grund: 'Übereinstimmende USt-IdNr.',
    wert: 'DE123456789',
  }),
})

for (const { datei, vorlage } of vorlagen) {
  await fs.writeFile(path.join(ziel, `${datei}.html`), einbetten(vorlageHtml(vorlage, einstellungen, basis, logo)))
  await fs.writeFile(path.join(ziel, `${datei}.txt`), vorlageText(vorlage, einstellungen, basis))
}

const groesse = [logo, ...bilder].reduce((summe, a) => summe + (a?.content.length ?? 0), 0)
console.log(`Vorschau geschrieben: ${vorlagen.length + 4} Mails. Anhänge der Bestellbestätigung: ${Math.round(groesse / 1024)} KB`)
