import type { Payload } from 'payload'
import { ausstellerAus } from './rechnung-erzeugen'
import { angebotPdf } from './angebot-pdf'
import { logoAnhang, mailVersandBereit } from './mail'
import { angebotHtml, angebotText, type MailAngebot } from './angebot-mail'
import { angebotAblegen } from './angebot-ablage'
import type { PdfEmpfaenger, PdfPosition } from './pdf-bausteine'

/**
 * Erzeugt das PDF eines Angebots und schickt es dem Kunden.
 *
 * NUMMERNKREIS. Eigener Kreis, nicht der der Rechnungen: Ein Angebot ist kein
 * Beleg und soll die Rechnungsnummern nicht fortzählen. Form `AN-JJJJ-NNNN`,
 * fortlaufend je Jahr. Gezählt wird über das Zahlenfeld `quoteSequence` und
 * nicht über die Nummer als Text — sonst stünde „AN-2026-10000" vor
 * „AN-2026-9999".
 *
 * DIE NUMMER WIRD BEIM ERSTEN VERSAND VERGEBEN und bleibt danach. Ein zweiter
 * Versand (etwa nach einer Korrektur) schickt dasselbe Angebot noch einmal,
 * unter derselben Nummer, und setzt das Versanddatum neu — damit beginnen
 * auch die drei und die sieben Tage von vorn.
 */

const jahrInBerlin = (zeitpunkt: Date): number =>
  Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric' }).format(zeitpunkt))

const angebotsnummer = (jahr: number, laufend: number): string =>
  `AN-${jahr}-${String(laufend).padStart(4, '0')}`

const naechsteNummer = async (payload: Payload, jahr: number): Promise<number> => {
  const letzte = await payload.find({
    collection: 'quotes',
    where: { quoteYear: { equals: jahr } },
    sort: '-quoteSequence',
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const hoechste = (letzte.docs[0] as Record<string, any> | undefined)?.quoteSequence
  return typeof hoechste === 'number' ? hoechste + 1 : 1
}

export const angebotVersenden = async (
  payload: Payload,
  angebotId: number | string,
): Promise<{ angebot: Record<string, any>; pdf: Buffer; versendet: boolean }> => {
  const angebot = (await payload.findByID({
    collection: 'quotes',
    id: angebotId,
    depth: 0,
    overrideAccess: true,
  })) as Record<string, any>

  const positionen = (angebot.items ?? []) as Record<string, any>[]
  if (positionen.length === 0) throw new Error('Dieses Angebot hat keine Position.')
  if (!angebot.email) throw new Error('Ohne E-Mail-Adresse des Kunden lässt sich nichts verschicken.')
  if (!mailVersandBereit()) throw new Error('Auf dieser Instanz ist kein Mailversand eingerichtet.')

  const einstellungen = (await payload.findGlobal({ slug: 'site-settings', depth: 0 })) as Record<string, any>
  const aussteller = ausstellerAus(einstellungen)

  const jetzt = new Date()
  const jahr = jahrInBerlin(jetzt)

  /* Nummer nur beim ersten Mal. Steht sie schon, bleibt sie. */
  let nummer: string = angebot.quoteNumber ?? ''
  let laufend: number = Number(angebot.quoteSequence ?? 0)
  let nummerJahr: number = Number(angebot.quoteYear ?? jahr)
  if (!nummer) {
    laufend = await naechsteNummer(payload, jahr)
    nummer = angebotsnummer(jahr, laufend)
    nummerJahr = jahr
  }

  const empfaenger: PdfEmpfaenger = {
    name: angebot.company || angebot.customerName,
    line1: angebot.street,
    postalCode: angebot.postalCode,
    city: angebot.city,
    country: angebot.country,
  }

  const items: PdfPosition[] = positionen.map((p) => ({
    title: String(p.title ?? 'Position'),
    sku: p.sku ?? null,
    quantity: Number(p.quantity ?? 1),
    unitPrice: Number(p.unitPrice ?? 0),
    lineTotal: Number(p.lineTotal ?? 0),
  }))

  const pdf = await angebotPdf(
    {
      quoteNumber: nummer,
      quoteDate: jetzt,
      validUntil: angebot.validUntil ? new Date(angebot.validUntil) : null,
      items,
      itemsGross: Number(angebot.itemsGross ?? 0),
      shipping: Number(angebot.shipping ?? 0),
      grossTotal: Number(angebot.grossTotal ?? 0),
      taxRate: Number(einstellungen.taxRate ?? 19),
      intro: angebot.intro,
      outro: angebot.outro,
    },
    aussteller,
    empfaenger,
  )

  const basis = (process.env.NEXT_PUBLIC_SERVER_URL || '').replace(/\/$/, '')
  const logo = await logoAnhang()

  const fuerDieMail: MailAngebot = {
    quoteNumber: nummer,
    company: angebot.company,
    customerName: angebot.customerName,
    email: angebot.email,
    phone: angebot.phone,
    street: angebot.street,
    postalCode: angebot.postalCode,
    city: angebot.city,
    country: angebot.country,
    items,
    itemsGross: Number(angebot.itemsGross ?? 0),
    shipping: Number(angebot.shipping ?? 0),
    grossTotal: Number(angebot.grossTotal ?? 0),
    validUntil: angebot.validUntil ? new Date(angebot.validUntil) : null,
    intro: angebot.intro,
    outro: angebot.outro,
  }

  await payload.sendEmail({
    to: String(angebot.email),
    subject: `Ihr Angebot ${nummer} von ${aussteller.companyName}`,
    text: angebotText(fuerDieMail, einstellungen, basis),
    html: angebotHtml(fuerDieMail, einstellungen, basis, logo),
    attachments: [
      { filename: `${nummer}.pdf`, content: pdf, contentType: 'application/pdf' },
      ...(logo ? [{ filename: logo.filename, content: logo.content, cid: logo.cid, contentType: logo.contentType }] : []),
    ],
  })

  /* Das verschickte PDF ablegen, damit die Erinnerung genau diese Fassung
     anhängt und nicht eine neu gerechnete. Scheitert die Ablage, ist das kein
     Grund, den Versand zu verwerfen — die Mail ist schon raus. */
  const dateiname = `${nummer}.pdf`
  try {
    await angebotAblegen(dateiname, pdf)
  } catch (fehler) {
    payload.logger.error({ err: fehler }, `Angebot ${nummer} konnte nicht abgelegt werden`)
  }

  /* Erst nach dem Versand schreiben: Scheitert die Mail, bleibt das Angebot
     im Entwurf und lässt sich ohne Umweg erneut versenden. Die Erinnerungen
     fangen bei null an — frühere Erinnerungen gehören zu einem Versand, den
     es nicht mehr gibt. */
  const aktualisiert = (await payload.update({
    collection: 'quotes',
    id: angebot.id,
    overrideAccess: true,
    data: {
      quoteNumber: nummer,
      quoteSequence: laufend,
      quoteYear: nummerJahr,
      status: 'versendet',
      sentAt: jetzt.toISOString(),
      pdfFile: dateiname,
      reminders: [],
    } as never,
  })) as Record<string, any>

  return { angebot: aktualisiert, pdf, versendet: true }
}
