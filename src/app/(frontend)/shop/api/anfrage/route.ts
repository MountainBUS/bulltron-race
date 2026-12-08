import { NextResponse } from 'next/server'
import { getPayloadClient, getSiteSettings } from '../../../../../lib/payload'
import { angemeldeterHaendler } from '../../../../../lib/haendler-sitzung'
import {
  DROPSHIP_TITEL,
  abweichendeAnschrift,
  dropshipCent,
  haendlerSummen,
  istAusland,
  nettoCent,
  type Anschrift,
} from '../../../../../lib/haendlerpreis'
import { mailVersandBereit } from '../../../../../lib/mail'
import { formatPrice, toCents } from '../../../../../lib/format'

export const dynamic = 'force-dynamic'

/**
 * Anfrage statt Bestellung: Lieferung ins Ausland.
 *
 * WARUM NICHT BEZAHLEN. Die Versandkosten hängen vom Land und vom Gewicht ab —
 * Batterien sind Gefahrgut, und ein Pauschalsatz wäre geraten. Marco am
 * 08.12.2026: „Versand ins Ausland auf Anfrage, da Kosten hier variieren."
 * Hier entsteht deshalb eine Bestellung mit Status „Anfrage", Versand null,
 * ohne Zahlung.
 *
 * UND OHNE RECHNUNG. Eine Rechnung ins Ausland braucht die richtige
 * Besteuerung — innergemeinschaftliche Lieferung, Ausfuhr oder deutsche
 * Umsatzsteuer, je nach Fall. Das entscheidet der Shop nicht. Marco stellt die
 * Rechnung von Hand, sobald Versand und Besteuerung feststehen. Deshalb ruft
 * diese Route `rechnungZurBestellung` bewusst NICHT auf.
 *
 * DIE BETRÄGE SIND EIN ZWISCHENSTAND. Warenwert ja, Versand nein, Steuer nein.
 * `total` steht deshalb auf dem Warenwert; was am Ende zu zahlen ist, ergibt
 * das Angebot.
 */

type EingangsPosten = { id: string | number; quantity: number }

const text = (wert: unknown, max = 120): string | undefined =>
  typeof wert === 'string' && wert.trim() ? wert.trim().slice(0, max) : undefined

const anschriftAus = (wert: unknown): (Anschrift & { name?: string }) | null => {
  const q = (wert ?? {}) as Record<string, unknown>
  const line1 = text(q.line1)
  if (!line1) return null
  return {
    name: text(q.name, 160),
    line1,
    line2: text(q.line2),
    postalCode: text(q.postalCode, 12),
    city: text(q.city, 80),
    country: ['DE', 'AT', 'CH', 'SE'].includes(String(q.country)) ? String(q.country) : 'DE',
  }
}

export async function POST(request: Request) {
  let body: { items?: EingangsPosten[]; lieferung?: unknown; name?: unknown; email?: unknown; phone?: unknown; note?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Ungültige Anfrage.' }, { status: 400 })
  }

  const lieferung = anschriftAus(body.lieferung)
  if (!lieferung || !lieferung.postalCode || !lieferung.city) {
    return NextResponse.json(
      { error: 'Bitte gib die vollständige Lieferanschrift an: Straße, Postleitzahl und Ort.' },
      { status: 400 },
    )
  }
  if (!istAusland(lieferung)) {
    return NextResponse.json(
      { error: 'Für Lieferungen innerhalb Deutschlands kannst du direkt bestellen — der Versand steht dort fest.' },
      { status: 409 },
    )
  }

  const eingang = (body.items ?? []).filter((posten) => posten && Number(posten.quantity) > 0)
  if (eingang.length === 0) {
    return NextResponse.json({ error: 'Der Warenkorb ist leer.' }, { status: 400 })
  }

  const payload = await getPayloadClient()
  const einstellungen = (await getSiteSettings()) as Record<string, any>
  const steuersatz = Number(einstellungen.taxRate ?? 19)
  const haendler = await angemeldeterHaendler()
  const konto = haendler as Record<string, any> | null

  /* Wer bekommt die Antwort? Beim Händler stehen Name und Adresse im Konto,
     beim Endkunden kommen sie aus dem Formular. */
  const name = konto?.companyName ?? text(body.name, 160)
  const email = konto?.email ?? text(body.email, 160)?.toLowerCase()
  if (!name || !email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json(
      { error: 'Bitte gib Name und E-Mail an, damit wir dir das Angebot schicken können.' },
      { status: 400 },
    )
  }

  const rabatt = Number(konto?.discountPercent ?? 0)
  const rechnungsAnschrift = konto?.billingAddress ?? null

  const produkte = await payload.find({
    collection: 'products',
    where: { id: { in: eingang.map((posten) => posten.id) }, status: { equals: 'published' } },
    limit: 100,
    depth: 0,
    overrideAccess: true,
  })

  const positionen: Array<{
    product?: number
    title: string
    sku?: string
    quantity: number
    unitPrice: number
    lineTotal: number
  }> = []
  const posten: Array<{ nettoCent: number; menge: number }> = []

  for (const eintrag of eingang) {
    const produkt = produkte.docs.find((doc) => String(doc.id) === String(eintrag.id)) as Record<string, any> | undefined
    if (!produkt) continue
    if (produkt.availability === 'sold_out') {
      return NextResponse.json({ error: `„${produkt.title}" ist derzeit nicht verfügbar.` }, { status: 409 })
    }
    const menge = Math.min(Math.max(Math.round(Number(eintrag.quantity)), 1), 99)
    /* Händler sehen netto, Endkunden brutto — wie überall sonst auch. */
    const einzelCent = konto ? nettoCent(produkt.price, rabatt, steuersatz) : toCents(produkt.price)
    posten.push({ nettoCent: einzelCent, menge })
    positionen.push({
      product: Number(produkt.id),
      title: produkt.title,
      sku: produkt.sku || undefined,
      quantity: menge,
      unitPrice: einzelCent / 100,
      lineTotal: (einzelCent * menge) / 100,
    })
  }

  if (positionen.length === 0) {
    return NextResponse.json({ error: 'Keiner der Artikel ist noch verfügbar.' }, { status: 409 })
  }

  /* Dropshipping gilt auch bei einer Anfrage: Wenn ein Händler an die Adresse
     seines Kunden liefern lässt, fällt der Zuschlag an. Er steht gleich mit im
     Angebot, damit es keine Überraschung gibt. */
  const dropship = Boolean(konto) && abweichendeAnschrift(rechnungsAnschrift, lieferung)
  const zuschlagCent = dropshipCent(konto, dropship, einstellungen)
  if (zuschlagCent > 0) {
    posten.push({ nettoCent: zuschlagCent, menge: 1 })
    positionen.push({
      title: DROPSHIP_TITEL,
      quantity: 1,
      unitPrice: zuschlagCent / 100,
      lineTotal: zuschlagCent / 100,
    })
  }

  /* Versand bleibt null — darum geht es ja. Beim Händler wird die Steuer schon
     einmal ausgewiesen, beim Endkunden steckt sie im Preis. */
  const warenwertCent = posten.reduce((summe, p) => summe + p.nettoCent * p.menge, 0)
  const summen = konto ? haendlerSummen(posten, 0, steuersatz) : null

  const jetzt = new Date()
  const nummer = `BR-${jetzt.getFullYear()}-A${String(jetzt.getTime()).slice(-8)}`

  let bestellung: Record<string, any>
  try {
    bestellung = (await payload.create({
      collection: 'orders',
      overrideAccess: true,
      data: {
        orderNumber: nummer,
        status: 'enquiry',
        paymentMethod: 'enquiry',
        shippingOnRequest: true,
        ...(konto
          ? {
              dealerAccount: Number(konto.id),
              priceMode: 'netto',
              discountPercent: rabatt,
              vatId: konto.vatId ?? undefined,
              dropship,
              ...(zuschlagCent > 0 ? { dropshipFee: zuschlagCent / 100 } : {}),
            }
          : {}),
        email,
        customerName: name,
        phone: text(body.phone, 60),
        shippingAddress: {
          name: lieferung.name ?? undefined,
          line1: lieferung.line1 ?? undefined,
          line2: lieferung.line2 ?? undefined,
          postalCode: lieferung.postalCode ?? undefined,
          city: lieferung.city ?? undefined,
          country: lieferung.country ?? undefined,
        },
        ...(rechnungsAnschrift
          ? {
              billingAddress: {
                line1: rechnungsAnschrift.line1 ?? undefined,
                line2: rechnungsAnschrift.line2 ?? undefined,
                postalCode: rechnungsAnschrift.postalCode ?? undefined,
                city: rechnungsAnschrift.city ?? undefined,
                country: rechnungsAnschrift.country ?? undefined,
              },
            }
          : {}),
        items: positionen,
        subtotal: warenwertCent / 100,
        shipping: 0,
        total: (summen ? summen.bruttoCent : warenwertCent) / 100,
        customerNote: text(body.note, 1000),
      } as never,
    })) as Record<string, any>
  } catch (fehler) {
    const meldung = fehler instanceof Error ? fehler.message : 'unbekannt'
    return NextResponse.json({ error: `Die Anfrage konnte nicht gespeichert werden: ${meldung}` }, { status: 500 })
  }

  /* --- Benachrichtigungen -------------------------------------------------
     Keine Bestellbestätigung mit Rechnung — es ist keine Bestellung. Zwei
     schlichte Mails: eine an den Shop zum Bearbeiten, eine an den Anfragenden
     als Eingangsbestätigung. Scheitern sie, steht die Anfrage trotzdem im
     Backend; das Protokoll hält es fest. */
  if (mailVersandBereit()) {
    const zeilen = positionen.map((p) => `${p.quantity} × ${p.title} — ${formatPrice(p.lineTotal)}`)
    const anschriftText = [
      lieferung.name,
      lieferung.line1,
      lieferung.line2,
      `${lieferung.postalCode} ${lieferung.city}`,
      lieferung.country,
    ]
      .filter(Boolean)
      .join('\n')

    try {
      if (einstellungen.email) {
        await payload.sendEmail({
          to: einstellungen.email,
          subject: `Versandanfrage Ausland: ${nummer}`,
          text: [
            `${name} fragt eine Lieferung nach ${lieferung.country} an.`,
            konto ? `Händlerkonto: ${konto.companyName} (${rabatt} % Rabatt, Preise netto)` : 'Endkunde, Preise brutto',
            '',
            'Lieferanschrift:',
            anschriftText,
            '',
            'Positionen:',
            ...zeilen,
            '',
            `Warenwert ${konto ? 'netto' : 'brutto'}: ${formatPrice(warenwertCent / 100)}`,
            'Versand: noch offen',
            text(body.phone, 60) ? `Telefon: ${text(body.phone, 60)}` : '',
            text(body.note, 1000) ? `Anmerkung: ${text(body.note, 1000)}` : '',
            '',
            `Im Backend unter Bestellungen: ${nummer}. Versand und Besteuerung von Hand ergänzen, dann die Rechnung stellen.`,
          ]
            .filter((zeile) => zeile !== '')
            .join('\n'),
        })
      }
    } catch (fehler) {
      payload.logger.error({ fehler }, `Shop-Benachrichtigung zur Anfrage ${nummer} fehlgeschlagen.`)
    }

    try {
      await payload.sendEmail({
        to: email,
        subject: `Deine Anfrage ${nummer} ist angekommen`,
        text: [
          `Hallo ${name},`,
          '',
          'danke für deine Anfrage. Weil die Versandkosten ins Ausland vom Land und vom Gewicht abhängen — Batterien sind Gefahrgut — rechnen wir sie von Hand aus und melden uns mit dem Gesamtpreis.',
          '',
          'Es wurde nichts abgebucht und es ist noch nichts verbindlich bestellt.',
          '',
          `Anfragenummer: ${nummer}`,
          '',
          'Deine Positionen:',
          ...zeilen,
          '',
          'Lieferanschrift:',
          anschriftText,
          '',
          'Viele Grüße',
          einstellungen.siteName || 'BULLTRON RACE',
        ].join('\n'),
      })
    } catch (fehler) {
      payload.logger.error({ fehler }, `Eingangsbestätigung zur Anfrage ${nummer} fehlgeschlagen.`)
    }
  } else {
    payload.logger.warn(
      `Anfrage ${nummer}: kein SMTP-Zugang hinterlegt, es wurde keine Benachrichtigung verschickt. Die Anfrage steht im Backend.`,
    )
  }

  payload.logger.info(`Versandanfrage ${nummer} nach ${lieferung.country} aufgenommen.`)
  return NextResponse.json({ ok: true, orderNumber: nummer })
}
