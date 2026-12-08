import { NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { getPayloadClient, getSiteSettings } from '../../../../../lib/payload'
import { getStripe, isStripeConfigured } from '../../../../../lib/stripe'
import { calculateShipping } from '../../../../../lib/shipping'
import { toCents } from '../../../../../lib/format'
import { mediaUrl } from '../../../../../lib/media'
import { codeNormalisieren, gutscheinGilt, gutscheinPruefen } from '../../../../../lib/gutschein'
import type { GutscheinDaten } from '../../../../../lib/gutschein'
import { warenkorbAusDatenbank } from '../../../../../lib/warenkorb'
import { angemeldeterHaendler } from '../../../../../lib/haendler-sitzung'
import {
  DROPSHIP_TITEL,
  abweichendeAnschrift,
  dropshipCent,
  haendlerSummen,
  istAusland,
  nettoCent,
  versandNetto,
  type Anschrift,
} from '../../../../../lib/haendlerpreis'

export const dynamic = 'force-dynamic'

type IncomingItem = { id: string | number; quantity: number }

/** Lieferanschrift aus der Anfrage — nur die Felder, die hier zählen. */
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
  if (!isStripeConfigured()) {
    return NextResponse.json(
      { error: 'Der Shop ist noch nicht mit Stripe verbunden. Bitte STRIPE_SECRET_KEY in der .env hinterlegen.' },
      { status: 503 },
    )
  }

  let body: { items?: IncomingItem[]; gutschein?: unknown; lieferung?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Ungültige Anfrage.' }, { status: 400 })
  }

  const incoming = (body.items ?? []).filter((item) => item && Number(item.quantity) > 0)
  if (incoming.length === 0) {
    return NextResponse.json({ error: 'Der Warenkorb ist leer.' }, { status: 400 })
  }

  const payload = await getPayloadClient()
  const settings = await getSiteSettings()
  const baseUrl = process.env.NEXT_PUBLIC_SERVER_URL || new URL(request.url).origin

  /* --- Händler oder Endkunde? --------------------------------------------
     Die Entscheidung fällt hier und nicht im Browser: Ob jemand Händlerpreise
     bekommt, steht in der Sitzung, nicht in der Anfrage. Ein mitgeschicktes
     Kennzeichen würde ignoriert. */
  const haendler = await angemeldeterHaendler()
  const steuersatz = Number(settings.taxRate ?? 19)

  /* Die Rechnung weist deutsche Umsatzsteuer aus. Für einen Händler im Ausland
     bräuchte es innergemeinschaftliche Lieferung oder Ausfuhr — beides ist
     hier nicht abgebildet. Marco hat am 08.10.2026 festgehalten, dass ins
     Ausland ohnehin direkt verkauft wird, nicht über den Shop. */
  if (haendler) {
    const land = (haendler as Record<string, any>).billingAddress?.country ?? 'DE'
    if (land !== 'DE') {
      return NextResponse.json(
        {
          error:
            'Für Rechnungsanschriften außerhalb Deutschlands können wir die Bestellung nicht über den Shop abwickeln. Ruf uns an, wir machen das direkt: +49 361 34948420.',
        },
        { status: 409 },
      )
    }
  }

  /* --- Lieferanschrift ----------------------------------------------------
     Nur Händler dürfen hier eine abweichende Anschrift mitgeben. Beim
     Endkunden erhebt Stripe sie wie bisher; ein mitgeschicktes Feld wird
     stillschweigend übergangen, damit niemand über den Umweg einer eigenen
     Anfrage an den Versand ins Ausland gelangt.

     LIEGT DIE LIEFERUNG IM AUSLAND, ist hier Schluss: Die Versandkosten stehen
     dann nicht fest, und eine Zahlung über einen unfertigen Betrag darf nicht
     entstehen. Dafür gibt es die Anfrageroute. */
  const lieferAnschrift = haendler ? anschriftAus(body.lieferung) : null
  if (lieferAnschrift && istAusland(lieferAnschrift)) {
    return NextResponse.json(
      {
        error:
          'Für eine Lieferung ins Ausland rechnen wir die Versandkosten von Hand aus. Bitte schick die Bestellung als Anfrage ab.',
      },
      { status: 409 },
    )
  }

  const rechnungsAnschrift = (haendler as Record<string, any> | null)?.billingAddress ?? null
  const dropship = Boolean(haendler) && abweichendeAnschrift(rechnungsAnschrift, lieferAnschrift)
  const zuschlagCent = dropshipCent(haendler, dropship, settings as Record<string, any>)

  // Preise IMMER serverseitig aus der Datenbank holen — Client-Angaben werden ignoriert.
  const products = await payload.find({
    collection: 'products',
    where: {
      id: { in: incoming.map((item) => item.id) },
      status: { equals: 'published' },
    },
    limit: 100,
    depth: 1,
  })

  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = []
  const haendlerPosten: Array<{ nettoCent: number; menge: number }> = []
  let subtotal = 0

  for (const entry of incoming) {
    const product = products.docs.find((doc) => String(doc.id) === String(entry.id))
    if (!product) continue
    if (product.availability === 'sold_out') {
      return NextResponse.json({ error: `„${product.title}“ ist derzeit nicht verfügbar.` }, { status: 409 })
    }

    const quantity = Math.min(Math.max(Math.round(Number(entry.quantity)), 1), 99)
    const image = mediaUrl(product.mainImage, 'card')

    /* Beim Händler steht der Nettopreis in der Position, beim Endkunden der
       Bruttopreis. Gerechnet wird in beiden Fällen aus der UVP in der
       Datenbank — was der Browser über Preise behauptet, wird nirgends
       gelesen. */
    const einzelCent = haendler
      ? nettoCent(product.price, haendler.discountPercent ?? 0, steuersatz)
      : toCents(product.price)
    subtotal += (einzelCent * quantity) / 100
    if (haendler) haendlerPosten.push({ nettoCent: einzelCent, menge: quantity })

    lineItems.push({
      quantity,
      price_data: {
        currency: 'eur',
        unit_amount: einzelCent,
        product_data: {
          name: product.title,
          description: product.subtitle || product.shortDescription || undefined,
          images: image && image.startsWith('http') ? [image] : image ? [`${baseUrl}${image}`] : undefined,
          metadata: { productId: String(product.id), sku: product.sku ?? '' },
        },
      },
    })
  }

  if (lineItems.length === 0) {
    return NextResponse.json({ error: 'Keiner der Artikel ist noch verfügbar.' }, { status: 409 })
  }

  /* --- Gutschein ----------------------------------------------------------
     NOCH EINMAL PRÜFEN, nicht dem Browser glauben: Aus dem Warenkorb kommt nur
     der Code. Betrag, Bedingungen und Gültigkeit entscheiden sich hier, mit den
     Preisen aus der Datenbank und derselben Funktion, die auch die Anzeige im
     Warenkorb gefüttert hat.

     Greift der Code inzwischen nicht mehr — abgelaufen, ausgeschöpft,
     Warenkorb geändert —, wird die Bestellung abgelehnt statt still ohne
     Rabatt durchgewunken. Sonst zahlte jemand mehr, als er eben noch gesehen
     hat. */
  const gutscheinCode = haendler ? null : codeNormalisieren(body.gutschein)
  let rabattCent = 0
  let versandfrei = false

  /* Ein Händler hat seinen Rabatt schon im Preis. Ein Code obendrauf wäre
     doppelt, und die Bedingungen der Codes rechnen mit Bruttopreisen, die der
     Händler gar nicht sieht. Lieber eine klare Absage als eine stille. */
  if (haendler && codeNormalisieren(body.gutschein)) {
    return NextResponse.json(
      { error: 'Gutscheincodes gelten nicht zusammen mit Händlerkonditionen. Dein Rabatt steckt bereits im Preis.' },
      { status: 409 },
    )
  }

  if (gutscheinCode) {
    const treffer = await payload.find({
      collection: 'coupons',
      where: { code: { equals: gutscheinCode } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    const gutschein = treffer.docs[0] as unknown as GutscheinDaten | undefined
    if (!gutschein) {
      return NextResponse.json({ error: 'Der hinterlegte Gutscheincode gilt nicht mehr.' }, { status: 409 })
    }
    const artikel = await warenkorbAusDatenbank(payload, incoming)
    const ergebnis = gutscheinPruefen(gutschein, artikel)
    if (!gutscheinGilt(ergebnis)) {
      return NextResponse.json({ error: ergebnis.grund }, { status: 409 })
    }
    rabattCent = ergebnis.rabattCent
    versandfrei = ergebnis.versandfrei
  }

  /* Versand: beim Endkunden brutto wie bisher, beim Händler netto — und mit
     derselben Freigrenze, nur ebenfalls netto gerechnet. */
  /* Der Warenwert für die Versand-Freigrenze: ohne den Zuschlag, der zu diesem
     Zeitpunkt noch nicht in der Liste steht. */
  const warenNettoCent = haendlerPosten.reduce((summe, posten) => summe + posten.nettoCent * posten.menge, 0)
  const versandCent = haendler
    ? versandNetto(
        warenNettoCent,
        { shippingCost: settings.shippingCost, freeShippingFrom: settings.freeShippingFrom },
        steuersatz,
      )
    : toCents(
        versandfrei
          ? 0
          : calculateShipping(subtotal, {
              shippingCost: settings.shippingCost,
              freeShippingFrom: settings.freeShippingFrom,
            }),
      )

  /* Die Umsatzsteuer als eigene Position. Sie deckt Ware UND Versand ab und
     wird EINMAL auf die Gesamtsumme gerechnet — Position für Position gerundet
     käme ein anderer Betrag heraus, als die Rechnung später ausweist.

     Dass sie als Position in der Sitzung steht und nicht über Stripes
     Steuerermittlung läuft, ist Absicht: So steht der Betrag, den wir selbst
     gerechnet haben, bis zur Abbuchung fest. Der Webhook erkennt die Zeile an
     `metadata.kind` und nimmt sie aus den Bestellpositionen heraus. */
  /* Der Zuschlag ist eine eigene Position, keine Zeile in den Summen: So
     erscheint er auf der Bezahlseite, in der Bestellung, auf der Rechnung und
     im Export, ohne dass eine dieser Stellen ihn gesondert kennen muss. */
  if (zuschlagCent > 0) {
    haendlerPosten.push({ nettoCent: zuschlagCent, menge: 1 })
    lineItems.push({
      quantity: 1,
      price_data: {
        currency: 'eur',
        unit_amount: zuschlagCent,
        product_data: {
          name: DROPSHIP_TITEL,
          description: 'Lieferung an eine abweichende Anschrift',
          metadata: { kind: 'dropship' },
        },
      },
    })
  }

  const summen = haendler ? haendlerSummen(haendlerPosten, versandCent, steuersatz) : null
  if (summen && summen.steuerCent > 0) {
    lineItems.push({
      quantity: 1,
      price_data: {
        currency: 'eur',
        unit_amount: summen.steuerCent,
        product_data: {
          name: `Umsatzsteuer ${steuersatz} %`,
          description: 'auf Warenwert und Versand',
          metadata: { kind: 'ust' },
        },
      },
    })
  }

  /* Stripe nimmt im Zahlungsmodus keine Sitzung über null Euro an. Ein Code,
     der zusammen mit dem Versand auf genau null führt, würde dort mit einer
     englischen Fehlermeldung abbrechen — hier gibt es stattdessen einen Satz,
     mit dem der Kunde etwas anfangen kann. */
  const zuZahlenCent = summen ? summen.bruttoCent : toCents(subtotal) - rabattCent + versandCent
  if (zuZahlenCent <= 0) {
    return NextResponse.json(
      { error: 'Mit diesem Gutschein bleibt kein zu zahlender Betrag übrig. Bitte wende dich an uns, wir legen die Bestellung von Hand an.' },
      { status: 409 },
    )
  }

  const tageMin = Number(settings.deliveryDaysMin ?? 0)
  const tageMax = Number(settings.deliveryDaysMax ?? 0)
  const lieferzeit =
    tageMin > 0 && tageMax >= tageMin
      ? {
          minimum: { unit: 'business_day' as const, value: tageMin },
          maximum: { unit: 'business_day' as const, value: tageMax },
        }
      : null

  const allowedCountries = (settings.shippingCountries ?? [])
    .map((country) => country.code?.toUpperCase())
    .filter((code): code is Stripe.Checkout.SessionCreateParams.ShippingAddressCollection.AllowedCountry =>
      Boolean(code && code.length === 2),
    )

  try {
    const stripe = getStripe()

    /* Der Rabatt geht als eigener Stripe-Gutschein in die Sitzung, nicht als
       negative Position: Nur so steht er auf der Bezahlseite, auf dem Beleg und
       im Payment Intent als Rabatt — und die Summen stimmen überall überein.

       IMMER ALS BETRAG, nie als Prozentsatz. Ein Prozentsatz würde bei Stripe
       auf alle Positionen wirken; bei einem Code, der nur für bestimmte
       Produkte gilt, wäre das zu viel. Gerechnet hat ohnehin schon diese Seite.

       Der Gutschein ist einmalig und verfällt nach einem Tag, damit im
       Stripe-Konto keine Halde entsteht und eine abgefangene Kennung nicht
       dauerhaft brauchbar bleibt. */
    const rabatt =
      rabattCent > 0
        ? await stripe.coupons.create({
            amount_off: rabattCent,
            currency: 'eur',
            duration: 'once',
            name: `Gutschein ${gutscheinCode}`,
            max_redemptions: 1,
            redeem_by: Math.floor(Date.now() / 1000) + 24 * 60 * 60,
            metadata: { code: gutscheinCode, source: 'bulltron-race' },
          })
        : null

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      locale: 'de',
      line_items: lineItems,
      success_url: `${baseUrl}/bestellung?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/warenkorb?abbruch=1`,
      billing_address_collection: haendler ? 'auto' : 'required',
      phone_number_collection: { enabled: !haendler },
      /* Beim Händler ist die Lieferanschrift bereits bekannt — entweder die
         hinterlegte oder die, die er an der Kasse eingetragen hat. Sie bei
         Stripe noch einmal abzufragen, hiesse sie ein zweites Mal eingeben zu
         lassen und zwei Fassungen derselben Angabe zu haben.

         Nur Deutschland beim Endkunden. Die Rechnung weist 19 Prozent deutsche
         Umsatzsteuer aus; eine Lieferung nach Österreich oder in die Schweiz
         bräuchte eine andere Besteuerung und läuft deshalb über die Anfrage. */
      ...(haendler
        ? {}
        : {
            shipping_address_collection: {
              allowed_countries: allowedCountries.length > 0 ? allowedCountries : ['DE'],
            },
          }),
      shipping_options: [
        {
          shipping_rate_data: {
            type: 'fixed_amount',
            display_name:
              versandCent === 0 ? 'Versandkostenfrei' : haendler ? 'Versand (netto)' : 'Versand',
            fixed_amount: { amount: versandCent, currency: 'eur' },
            /* Die Lieferzeit steht auf der Stripe-Bezahlseite und ist damit eine
               Zusage an den Kunden. Sie wird nur mitgeschickt, wenn sie im
               Backend gepflegt ist — sonst sagt die Seite dazu nichts. */
            ...(lieferzeit ? { delivery_estimate: lieferzeit } : {}),
          },
        },
      ],
      ...(rabatt ? { discounts: [{ coupon: rabatt.id }] } : {}),
      ...(haendler ? { customer_email: (haendler as Record<string, any>).email } : {}),
      metadata: {
        source: 'bulltron-race',
        itemCount: String(lineItems.reduce((sum, item) => sum + (item.quantity ?? 0), 0)),
        /* Der Webhook liest hieraus, dass es eine Händlerbestellung war. Ohne
           diese Angabe hielte er die Nettobeträge für Bruttobeträge und die
           Rechnung wiese zu wenig Steuer aus. */
        ...(haendler
          ? {
              dealerAccountId: String(haendler.id),
              priceMode: 'netto',
              discountPercent: String(haendler.discountPercent ?? 0),
              /* Die Lieferanschrift reist als kurze Zeichenkette mit: Stripe
                 erhebt sie bei Händlern nicht mehr, der Webhook braucht sie
                 aber für die Bestellung. Metadatenwerte dürfen 500 Zeichen
                 lang sein; eine Anschrift bleibt weit darunter. */
              ...(lieferAnschrift ? { shippingAddress: JSON.stringify(lieferAnschrift).slice(0, 480) } : {}),
              ...(dropship ? { dropship: '1', dropshipFee: String(zuschlagCent / 100) } : {}),
            }
          : {}),
        /* Der Webhook liest den Code von hier und zählt die Einlösung hoch.
           Er rechnet nicht noch einmal — gezahlt ist, was Stripe abgerechnet
           hat, und das steht in den Beträgen der Sitzung. */
        ...(gutscheinCode ? { couponCode: gutscheinCode } : {}),
      },
    })

    return NextResponse.json({ url: session.url, id: session.id })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unbekannter Fehler bei Stripe.'
    return NextResponse.json({ error: `Stripe: ${message}` }, { status: 502 })
  }
}
