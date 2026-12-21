import { NextResponse } from 'next/server'
import { getPayloadClient, getSiteSettings } from '../../../../../../lib/payload'
import { angemeldeterHaendler } from '../../../../../../lib/haendler-sitzung'
import {
  DROPSHIP_TITEL,
  abweichendeAnschrift,
  dropshipCent,
  haendlerSummen,
  istAusland,
  nettoCent,
  versandNetto,
  type Anschrift,
} from '../../../../../../lib/haendlerpreis'
import { bestellungVersenden } from '../../../../../../lib/mail'
import { rechnungZurBestellung } from '../../../../../../lib/rechnung-erzeugen'
import { provisionFelder } from '../../../../../../lib/unterhaendler'

export const dynamic = 'force-dynamic'

/**
 * Bestellung auf Rechnung — der zweite Zahlweg für Händler.
 *
 * HIER ENTSTEHT EINE BESTELLUNG OHNE STRIPE. Bisher galt: Bestellungen
 * entstehen ausschließlich im geprüften Stripe-Webhook. Das bleibt für den
 * Endkundenshop so. Für den Kauf auf Rechnung geht es nicht anders — es gibt
 * keine Zahlung, die bestätigt werden könnte. Dafür wird hier an fünf Stellen
 * geprüft, bevor etwas entsteht:
 *
 *   1. Ist ein Händlerkonto angemeldet und freigegeben?
 *   2. Ist für dieses Konto der Kauf auf Rechnung erlaubt?
 *   3. Ist eine IBAN hinterlegt? Ohne sie wüsste niemand, wohin er
 *      überweisen soll.
 *   4. Liegt die Rechnungsanschrift in Deutschland? Die Rechnung weist
 *      deutsche Umsatzsteuer aus.
 *   5. Sind die Rechnungsdaten vollständig?
 *
 * PREISE KOMMEN AUS DER DATENBANK. Geschickt wird nur, welches Produkt in
 * welcher Menge. Was der Browser über Preise behauptet, wird nirgends gelesen —
 * genau wie an der Stripe-Kasse.
 *
 * DIE BESTELLUNG STEHT AUF „OFFEN". Der Zahlungseingang wird von Hand
 * vermerkt: im Backend unter Bestellungen von „Offen" auf „Bezahlt".
 */

type EingangsPosten = { id: string | number; quantity: number }

/** Lieferanschrift aus der Anfrage. Ohne Strasse gilt sie als nicht gesetzt. */
const anschriftAus = (wert: unknown): (Anschrift & { name?: string }) | null => {
  const q = (wert ?? {}) as Record<string, unknown>
  const text = (v: unknown, max = 120) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined)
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
  const haendler = await angemeldeterHaendler()
  if (!haendler) {
    return NextResponse.json({ error: 'Nicht als Händler angemeldet.' }, { status: 401 })
  }
  /* Nur wenn ausdrücklich erlaubt. Ein Konto ohne gesetztes Feld kommt hier
     nicht durch — siehe die Begründung an der Sammlung. */
  if ((haendler as Record<string, any>).paymentOnAccount !== true) {
    return NextResponse.json(
      { error: 'Für dieses Konto ist der Kauf auf Rechnung nicht freigeschaltet. Bitte über Stripe bezahlen.' },
      { status: 403 },
    )
  }

  const payload = await getPayloadClient()
  const einstellungen = (await getSiteSettings()) as Record<string, any>

  if (!einstellungen.iban) {
    return NextResponse.json(
      {
        error:
          'Der Kauf auf Rechnung ist gerade nicht möglich, weil keine Bankverbindung hinterlegt ist. Bitte über Stripe bezahlen oder uns anrufen.',
      },
      { status: 503 },
    )
  }

  const konto = haendler as Record<string, any>
  const rechnungsAnschrift = konto.billingAddress ?? {}
  if (!rechnungsAnschrift.line1 || !rechnungsAnschrift.postalCode || !rechnungsAnschrift.city) {
    return NextResponse.json(
      { error: 'Bitte hinterlege zuerst deine vollständige Rechnungsanschrift im Händlerbereich.' },
      { status: 409 },
    )
  }
  if ((rechnungsAnschrift.country ?? 'DE') !== 'DE') {
    return NextResponse.json(
      {
        error:
          'Für Rechnungsanschriften außerhalb Deutschlands können wir die Bestellung nicht über den Shop abwickeln. Ruf uns an: +49 361 34948420.',
      },
      { status: 409 },
    )
  }

  let body: { items?: EingangsPosten[]; note?: unknown; lieferung?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Ungültige Anfrage.' }, { status: 400 })
  }

  const eingang = (body.items ?? []).filter((posten) => posten && Number(posten.quantity) > 0)
  if (eingang.length === 0) {
    return NextResponse.json({ error: 'Der Warenkorb ist leer.' }, { status: 400 })
  }

  const steuersatz = Number(einstellungen.taxRate ?? 19)
  const rabatt = Number(konto.discountPercent ?? 0)

  /* --- Lieferanschrift und Dropshipping ---------------------------------- */
  const eigeneLieferung = anschriftAus(body.lieferung)
  if (eigeneLieferung && istAusland(eigeneLieferung)) {
    return NextResponse.json(
      {
        error:
          'Für eine Lieferung ins Ausland rechnen wir die Versandkosten von Hand aus. Bitte schick die Bestellung als Anfrage ab.',
      },
      { status: 409 },
    )
  }
  const dropship = abweichendeAnschrift(rechnungsAnschrift, eigeneLieferung)
  const zuschlagCent = dropshipCent(konto, dropship, einstellungen)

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
    const einzelCent = nettoCent(produkt.price, rabatt, steuersatz)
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

  /* Die Freigrenze für den Versand bemisst sich am Warenwert, nicht am
     Zuschlag — deshalb wird der Versand vor dem Zuschlag ermittelt. */
  const warenNetto = posten.reduce((summe, p) => summe + p.nettoCent * p.menge, 0)
  const versandCent = versandNetto(
    warenNetto,
    { shippingCost: einstellungen.shippingCost, freeShippingFrom: einstellungen.freeShippingFrom },
    steuersatz,
  )

  /* Der Zuschlag ist eine eigene Position: So steht er auf der Rechnung, im
     Export und in der Bestellung, ohne dass eine dieser Stellen ihn kennen
     muss. */
  if (zuschlagCent > 0) {
    posten.push({ nettoCent: zuschlagCent, menge: 1 })
    positionen.push({
      title: DROPSHIP_TITEL,
      quantity: 1,
      unitPrice: zuschlagCent / 100,
      lineTotal: zuschlagCent / 100,
    })
  }

  const summen = haendlerSummen(posten, versandCent, steuersatz)

  /* Vorrang hat die Anschrift aus dieser Bestellung; ohne sie die hinterlegte
     Lieferanschrift, sonst die Rechnungsanschrift. */
  const lieferAnschrift = eigeneLieferung
    ? eigeneLieferung
    : konto.shippingSameAsBilling === false
      ? (konto.shippingAddress ?? {})
      : rechnungsAnschrift

  /* Die Bestellnummer folgt dem Muster des Shops, nur mit „R" für „auf
     Rechnung" statt des Stripe-Kürzels — so ist am Beleg sofort zu sehen,
     woher die Bestellung kommt. */
  const jetzt = new Date()
  const nummer = `BR-${jetzt.getFullYear()}-R${String(jetzt.getTime()).slice(-8)}`

  let bestellung: Record<string, any>
  try {
    bestellung = (await payload.create({
      collection: 'orders',
      overrideAccess: true,
      data: {
        orderNumber: nummer,
        status: 'open',
        dealerAccount: Number(konto.id),
        priceMode: 'netto',
        paymentMethod: 'invoice',
        discountPercent: rabatt,
        vatId: konto.vatId ?? undefined,
        dropship,
        ...(zuschlagCent > 0 ? { dropshipFee: zuschlagCent / 100 } : {}),
        email: konto.email,
        customerName: konto.companyName,
        phone: konto.phone ?? undefined,
        shippingAddress: {
          name: (lieferAnschrift as Record<string, any>).name ?? undefined,
          line1: lieferAnschrift.line1 ?? undefined,
          line2: lieferAnschrift.line2 ?? undefined,
          postalCode: lieferAnschrift.postalCode ?? undefined,
          city: lieferAnschrift.city ?? undefined,
          country: lieferAnschrift.country ?? 'DE',
        },
        billingAddress: {
          line1: rechnungsAnschrift.line1 ?? undefined,
          line2: rechnungsAnschrift.line2 ?? undefined,
          postalCode: rechnungsAnschrift.postalCode ?? undefined,
          city: rechnungsAnschrift.city ?? undefined,
          country: rechnungsAnschrift.country ?? 'DE',
        },
        items: positionen,
        /* Provision für den Händler, der dieses Konto als Unterhändler führt.
           Grundlage ist der reine Nettowarenwert — Versand und
           Dropshipping-Zuschlag stehen daneben und zählen nicht mit. */
        ...provisionFelder(konto, summen.warenNettoCent / 100),
        subtotal: summen.warenNettoCent / 100,
        shipping: summen.versandNettoCent / 100,
        total: summen.bruttoCent / 100,
        customerNote: typeof body.note === 'string' ? body.note.trim().slice(0, 1000) || undefined : undefined,
      } as never,
    })) as Record<string, any>
  } catch (fehler) {
    const meldung = fehler instanceof Error ? fehler.message : 'unbekannt'
    return NextResponse.json({ error: `Die Bestellung konnte nicht gespeichert werden: ${meldung}` }, { status: 500 })
  }

  /* Rechnung und Bestätigung. Scheitert eines von beidem, bleibt die
     Bestellung bestehen und es steht im Protokoll — so wie beim Webhook auch.
     Eine erfasste Bestellung zu verwerfen, weil eine Mail klemmt, wäre der
     schlechtere Tausch. */
  let anhang: { dateiname: string; inhalt: Buffer } | null = null
  try {
    const { rechnung, pdf } = await rechnungZurBestellung(payload, bestellung, einstellungen)
    anhang = { dateiname: `${rechnung.invoiceNumber}.pdf`, inhalt: pdf }
    payload.logger.info(`Rechnung ${rechnung.invoiceNumber} zur Händlerbestellung ${nummer} angelegt.`)
  } catch (fehler) {
    const meldung = fehler instanceof Error ? fehler.message : 'unbekannt'
    payload.logger.error(`Rechnung zur Händlerbestellung ${nummer} konnte nicht angelegt werden: ${meldung}`)
  }

  try {
    await bestellungVersenden(payload, bestellung as never, einstellungen, anhang)
  } catch (fehler) {
    const meldung = fehler instanceof Error ? fehler.message : 'unbekannt'
    payload.logger.error(`Mailversand zur Händlerbestellung ${nummer} fehlgeschlagen: ${meldung}`)
  }

  return NextResponse.json({ ok: true, orderNumber: nummer })
}
