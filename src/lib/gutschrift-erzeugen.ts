import type { Payload } from 'payload'
import { rechnungAnlegen } from './rechnung'
import { ausstellerAus } from './rechnung-erzeugen'
import { gutschriftPdf, type GutschriftZeile } from './gutschrift-pdf'
import type { PdfEmpfaenger } from './pdf-bausteine'

/**
 * Erzeugt die Gutschrift zu einer Jahresabrechnung.
 *
 * NUR EINMAL JE ABRECHNUNG. Gibt es schon eine, bricht der Aufruf ab und nennt
 * die vorhandene Nummer — eine zweite Gutschrift über denselben Betrag wäre
 * eine doppelte Auszahlung auf dem Papier.
 *
 * NUR AUS EINER FESTGESCHRIEBENEN ABRECHNUNG. Ein Entwurf wird bei jedem Lauf
 * des Abrechnungsskripts neu gerechnet; eine Gutschrift darüber wäre morgen
 * schon falsch.
 *
 * NUR FÜR HÄNDLER IN DEUTSCHLAND. Die Gutschrift weist deutsche Umsatzsteuer
 * aus. Bei einem Händler im Ausland ist die Leistung anders zu behandeln —
 * innergemeinschaftliche Leistung mit Steuerschuldnerschaft des
 * Leistungsempfängers, oder bei der Schweiz gar nicht steuerbar. Welche
 * Behandlung richtig ist, entscheidet die Steuerberatung und nicht dieser
 * Code; deshalb bricht der Aufruf ab und sagt es.
 *
 * NUMMERNKREIS. Dieselbe Reihe wie die Rechnungen. Ein fortlaufender
 * Nummernkreis ist einfacher zu prüfen als zwei, und am Datensatz steht die
 * Art.
 */

const jahrInBerlin = (zeitpunkt: Date): number =>
  Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric' }).format(zeitpunkt))

export const gutschriftZurAbrechnung = async (
  payload: Payload,
  abrechnungId: number | string,
): Promise<{ gutschrift: Record<string, any>; pdf: Buffer }> => {
  const abrechnung = (await payload.findByID({
    collection: 'commission-statements',
    id: abrechnungId,
    depth: 0,
    overrideAccess: true,
  })) as Record<string, any>

  if (abrechnung.status === 'entwurf') {
    throw new Error(
      'Diese Abrechnung ist noch ein Entwurf und wird bei jedem Lauf neu gerechnet. ' +
        'Erst festschreiben, dann die Gutschrift erzeugen.',
    )
  }

  const schon = await payload.find({
    collection: 'invoices',
    where: { commissionStatement: { equals: abrechnung.id }, kind: { equals: 'credit' } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  if (schon.docs[0]) {
    const vorhanden = schon.docs[0] as Record<string, any>
    throw new Error(`Zu dieser Abrechnung besteht bereits die Gutschrift ${vorhanden.invoiceNumber}.`)
  }

  const kontoId = typeof abrechnung.dealerAccount === 'object' ? abrechnung.dealerAccount?.id : abrechnung.dealerAccount
  const konto = (await payload.findByID({
    collection: 'dealer-accounts',
    id: kontoId,
    depth: 0,
    overrideAccess: true,
  })) as Record<string, any>

  const land = String(konto.billingAddress?.country ?? 'DE').toUpperCase()
  if (land !== 'DE') {
    throw new Error(
      `${konto.companyName} hat seine Rechnungsanschrift in ${land}. Für Händler außerhalb Deutschlands ist die ` +
        'steuerliche Behandlung des Cashbacks hier nicht hinterlegt (innergemeinschaftliche Leistung, ' +
        'Steuerschuldnerschaft des Leistungsempfängers). Diese Gutschrift gehört von Hand erstellt.',
    )
  }

  const einstellungen = (await payload.findGlobal({ slug: 'site-settings', depth: 0 })) as Record<string, any>
  const aussteller = ausstellerAus(einstellungen)

  const empfaenger: PdfEmpfaenger = {
    name: konto.companyName,
    /* Die USt-IdNr. des HÄNDLERS: Er ist bei einer Gutschrift der
       Leistungserbringer, und seine Nummer gehört auf das Dokument. */
    vatId: konto.vatId ?? null,
    line1: konto.billingAddress?.line1,
    line2: konto.billingAddress?.line2,
    postalCode: konto.billingAddress?.postalCode,
    city: konto.billingAddress?.city,
    country: land,
  }

  const zeilen: GutschriftZeile[] = ((abrechnung.lines ?? []) as Record<string, any>[]).map((l) => ({
    subName: String(l.subName ?? ''),
    orderCount: Number(l.orderCount ?? 0),
    base: Number(l.base ?? 0),
    percent: Number(l.percent ?? 0),
    amount: Number(l.amount ?? 0),
  }))

  /* Gerechnet wird in Cent, einmal gerundet. Die Summe der Zeilen ist der
     Nettobetrag; Steuer und Bruttobetrag kommen darauf. */
  const nettoCent = zeilen.reduce((summe, z) => summe + Math.round(z.amount * 100), 0)
  const steuersatz = Number(einstellungen.taxRate ?? 19)
  const steuerCent = Math.round((nettoCent * steuersatz) / 100)

  if (nettoCent <= 0) {
    throw new Error('Diese Abrechnung hat keinen Betrag. Es wurde keine Gutschrift erzeugt.')
  }

  const jetzt = new Date()
  let pdfPuffer: Buffer | null = null

  const gutschrift = await rechnungAnlegen(payload, jahrInBerlin(jetzt), async (nummer) => {
    const pdf = await gutschriftPdf(
      {
        creditNumber: nummer,
        creditDate: jetzt,
        year: Number(abrechnung.year),
        zeilen,
        netTotal: nettoCent / 100,
        taxRate: steuersatz,
        taxTotal: steuerCent / 100,
        grossTotal: (nettoCent + steuerCent) / 100,
      },
      aussteller,
      empfaenger,
    )
    pdfPuffer = pdf
    return {
      pdf,
      daten: {
        kind: 'credit',
        priceMode: 'netto',
        invoiceDate: jetzt.toISOString(),
        paidAt: null,
        commissionStatement: abrechnung.id,
        dealerAccount: kontoId,
        customerName: konto.companyName,
        email: konto.email,
        vatId: konto.vatId ?? null,
        address: {
          line1: konto.billingAddress?.line1,
          line2: konto.billingAddress?.line2,
          postalCode: konto.billingAddress?.postalCode,
          city: konto.billingAddress?.city,
          country: land,
        },
        items: zeilen.map((z) => ({
          title: `${z.subName} — ${z.orderCount} Bestellungen, ${z.percent} % auf ${z.base.toFixed(2)} EUR`,
          quantity: 1,
          unitPrice: z.amount,
          lineTotal: z.amount,
        })),
        itemsGross: nettoCent / 100,
        discountGross: 0,
        shippingGross: 0,
        netTotal: nettoCent / 100,
        taxRate: steuersatz,
        taxTotal: steuerCent / 100,
        grossTotal: (nettoCent + steuerCent) / 100,
      },
    }
  })

  /* Die Nummer am Abrechnungsdatensatz, damit sie dort sichtbar ist, ohne die
     Rechnungen durchsuchen zu müssen. */
  await payload.update({
    collection: 'commission-statements',
    id: abrechnung.id,
    data: { creditNumber: gutschrift.invoiceNumber } as never,
    overrideAccess: true,
  })

  return { gutschrift, pdf: pdfPuffer as unknown as Buffer }
}
