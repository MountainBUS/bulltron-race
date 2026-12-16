import { NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { getPayloadClient, getSiteSettings } from '../../../../../lib/payload'
import { bestellungVersenden } from '../../../../../lib/mail'
import { rechnungZurBestellung } from '../../../../../lib/rechnung-erzeugen'
import { getStripe, isStripeConfigured } from '../../../../../lib/stripe'
import { provisionFelder } from '../../../../../lib/unterhaendler'
import { DROPSHIP_TITEL } from '../../../../../lib/haendlerpreis'

export const dynamic = 'force-dynamic'

/**
 * Stripe-Webhook. Nur hier entstehen Bestellungen — die Signatur wird geprüft,
 * bevor irgendetwas geschrieben wird.
 *
 * Lokal testen:  stripe listen --forward-to localhost:3000/shop/api/stripe-webhook
 */
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!isStripeConfigured() || !secret) {
    return NextResponse.json({ error: 'Stripe-Webhook ist nicht konfiguriert.' }, { status: 503 })
  }

  const signature = request.headers.get('stripe-signature')
  if (!signature) {
    return NextResponse.json({ error: 'Signatur fehlt.' }, { status: 400 })
  }

  const rawBody = await request.text()
  const stripe = getStripe()

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, secret)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unbekannt'
    return NextResponse.json({ error: `Signatur ungültig: ${message}` }, { status: 400 })
  }

  if (event.type !== 'checkout.session.completed' && event.type !== 'checkout.session.async_payment_succeeded') {
    return NextResponse.json({ received: true })
  }

  const session = event.data.object as Stripe.Checkout.Session
  const payload = await getPayloadClient()

  // Doppelte Webhook-Zustellungen dürfen keine zweite Bestellung erzeugen.
  const existing = await payload.find({
    collection: 'orders',
    where: { 'stripe.sessionId': { equals: session.id } },
    limit: 1,
    overrideAccess: true,
  })
  if (existing.docs.length > 0) {
    return NextResponse.json({ received: true, duplicate: true })
  }

  const lineItems = await stripe.checkout.sessions.listLineItems(session.id, { limit: 100, expand: ['data.price.product'] })

  /* --- Händlerbestellung? -------------------------------------------------
     Die Kassenroute legt die Kennung des Kontos in die Metadaten. Steht sie
     hier, waren die Positionen Nettobeträge und die Sitzung enthält zusätzlich
     eine Zeile für die Umsatzsteuer. Beides muss die Bestellung wissen —
     sonst hielte die Rechnung die Nettobeträge für Bruttobeträge. */
  const haendlerId = typeof session.metadata?.dealerAccountId === 'string' ? session.metadata.dealerAccountId : null
  const nettoBestellung = session.metadata?.priceMode === 'netto'

  const istSteuerzeile = (line: Stripe.LineItem): boolean =>
    (line.price?.product as Stripe.Product | undefined)?.metadata?.kind === 'ust'

  /* Der Dropshipping-Zuschlag bleibt als Position stehen — er gehört auf die
     Rechnung. Nur die Steuerzeile fällt heraus, weil sie keine Leistung ist,
     sondern die Steuer auf alles andere. */
  const dropship = session.metadata?.dropship === '1'
  const dropshipFee = Number(session.metadata?.dropshipFee ?? 0)

  /* Bei Händlern erhebt Stripe die Lieferanschrift nicht mehr; sie steht in
     den Metadaten, so wie die Kassenroute sie dort abgelegt hat. */
  let haendlerLieferung: Record<string, any> | null = null
  if (typeof session.metadata?.shippingAddress === 'string') {
    try {
      haendlerLieferung = JSON.parse(session.metadata.shippingAddress)
    } catch {
      haendlerLieferung = null
    }
  }

  const items = lineItems.data
    .filter((line) => !istSteuerzeile(line))
    .map((line) => {
      const product = line.price?.product as Stripe.Product | undefined
      const unitPrice = (line.price?.unit_amount ?? 0) / 100
      const quantity = line.quantity ?? 1
      return {
        product: product?.metadata?.productId ? Number(product.metadata.productId) : undefined,
        title: line.description ?? product?.name ?? 'Artikel',
        sku: product?.metadata?.sku || undefined,
        quantity,
        unitPrice,
        lineTotal: unitPrice * quantity,
      }
    })

  /* Die Summen kommen aus der Sitzung, nicht aus einer eigenen Rechnung:
     Gezahlt ist, was Stripe abgerechnet hat.

     `amount_subtotal` ist der Warenwert VOR Rabatt und ohne Versand. Vorher
     stand hier `total - shipping`; mit einem Gutschein wäre das die bereits
     verminderte Summe gewesen, und die Zwischensumme in der Bestellung hätte
     nicht mehr zur Preisliste gepasst. */
  const shipping = (session.total_details?.amount_shipping ?? 0) / 100
  const rabatt = (session.total_details?.amount_discount ?? 0) / 100
  /* `amount_subtotal` enthält bei einer Händlerbestellung auch die Zeile für
     die Umsatzsteuer. Als Zwischensumme taugt sie dann nicht — dort gehört der
     reine Warenwert netto hin, und der steht in den Positionen. */
  const subtotal = nettoBestellung
    ? items.reduce((summe, posten) => summe + posten.lineTotal, 0)
    : (session.amount_subtotal ?? 0) / 100
  const total = (session.amount_total ?? 0) / 100
  const gutscheinCode = typeof session.metadata?.couponCode === 'string' ? session.metadata.couponCode : null
  const address = session.collected_information?.shipping_details?.address ?? session.customer_details?.address
  /* Stripe erhebt beide Anschriften (`billing_address_collection: 'required'`).
     Die Rechnungsanschrift wurde bisher verworfen — auf der Rechnung muss aber
     sie stehen, nicht die Lieferadresse. */
  const rechnungsAnschrift = session.customer_details?.address
  const recipient = session.collected_information?.shipping_details?.name ?? session.customer_details?.name

  /* Die Rechnungsdaten des Händlers aus seinem Konto, nicht aus dem, was bei
     Stripe eingetippt wurde: Dort steht, was er bei uns hinterlegt hat, und
     genau das gehört nach Paragraf 14 UStG auf die Rechnung. Firma und
     Anschrift überschreiben deshalb, was aus der Sitzung käme. */
  let haendlerKonto: Record<string, any> | null = null
  if (haendlerId) {
    try {
      haendlerKonto = (await payload.findByID({
        collection: 'dealer-accounts',
        id: Number(haendlerId),
        depth: 0,
        overrideAccess: true,
      })) as Record<string, any>
    } catch {
      /* Konto inzwischen gelöscht: Die Bestellung entsteht trotzdem, nur ohne
         Verknüpfung. Eine bezahlte Bestellung zu verwerfen wäre schlimmer. */
      haendlerKonto = null
    }
  }

  const haendlerAnschrift = haendlerKonto?.billingAddress ?? null

  let bestellung: Record<string, any>
  try {
    bestellung = (await payload.create({
      collection: 'orders',
      overrideAccess: true,
      data: {
        orderNumber: `BR-${new Date().getFullYear()}-${session.id.slice(-8).toUpperCase()}`,
        status: session.payment_status === 'paid' ? 'paid' : 'processing',
        email: session.customer_details?.email ?? undefined,
        customerName: haendlerKonto?.companyName ?? recipient ?? undefined,
        phone: session.customer_details?.phone ?? undefined,
        shippingAddress: haendlerLieferung?.line1
          ? {
              name: haendlerLieferung.name ?? undefined,
              line1: haendlerLieferung.line1 ?? undefined,
              line2: haendlerLieferung.line2 ?? undefined,
              postalCode: haendlerLieferung.postalCode ?? undefined,
              city: haendlerLieferung.city ?? undefined,
              country: haendlerLieferung.country ?? 'DE',
            }
          : haendlerKonto
            ? {
                /* Ohne abweichende Anschrift geht die Ware an die hinterlegte
                   Rechnungsanschrift des Händlers. */
                line1: haendlerKonto.billingAddress?.line1 ?? undefined,
                line2: haendlerKonto.billingAddress?.line2 ?? undefined,
                postalCode: haendlerKonto.billingAddress?.postalCode ?? undefined,
                city: haendlerKonto.billingAddress?.city ?? undefined,
                country: haendlerKonto.billingAddress?.country ?? 'DE',
              }
            : address
              ? {
                  line1: address.line1 ?? undefined,
                  line2: address.line2 ?? undefined,
                  postalCode: address.postal_code ?? undefined,
                  city: address.city ?? undefined,
                  country: address.country ?? undefined,
                }
              : undefined,
        billingAddress: haendlerAnschrift
          ? {
              line1: haendlerAnschrift.line1 ?? undefined,
              line2: haendlerAnschrift.line2 ?? undefined,
              postalCode: haendlerAnschrift.postalCode ?? undefined,
              city: haendlerAnschrift.city ?? undefined,
              country: haendlerAnschrift.country ?? undefined,
            }
          : rechnungsAnschrift
            ? {
                line1: rechnungsAnschrift.line1 ?? undefined,
                line2: rechnungsAnschrift.line2 ?? undefined,
                postalCode: rechnungsAnschrift.postal_code ?? undefined,
                city: rechnungsAnschrift.city ?? undefined,
                country: rechnungsAnschrift.country ?? undefined,
              }
            : undefined,
        items,
        subtotal,
        discount: rabatt > 0 ? rabatt : undefined,
        shipping,
        total,
        couponCode: gutscheinCode ?? undefined,
        ...(haendlerKonto
          ? {
              dealerAccount: haendlerKonto.id,
              priceMode: 'netto',
              paymentMethod: 'stripe',
              discountPercent: Number(session.metadata?.discountPercent ?? haendlerKonto.discountPercent ?? 0),
              vatId: haendlerKonto.vatId ?? undefined,
              dropship,
              ...(dropship && dropshipFee > 0 ? { dropshipFee } : {}),
              /* Provision für den Händler, der dieses Konto als Unterhändler
                 führt. Die Grundlage wird hier eigens gerechnet und nicht aus
                 `subtotal` genommen: Dort steckt bei Stripe der
                 Dropshipping-Zuschlag als Position mit drin, beim Kauf auf
                 Rechnung nicht. Auf durchgereichte Kosten gibt es keine
                 Provision, und ein Gutschein mindert sie. */
              ...provisionFelder(
                haendlerKonto,
                items
                  .filter((posten) => posten.title !== DROPSHIP_TITEL)
                  .reduce((summe, posten) => summe + posten.lineTotal, 0) - rabatt,
              ),
            }
          : {}),
        stripe: {
          sessionId: session.id,
          paymentIntentId: typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id,
          paymentStatus: session.payment_status ?? undefined,
        },
      },
    })) as Record<string, any>
  } catch (error) {
    // Stripe wiederholt die Zustellung, wenn wir einen Fehler melden.
    const message = error instanceof Error ? error.message : 'unbekannt'
    return NextResponse.json({ error: `Bestellung konnte nicht gespeichert werden: ${message}` }, { status: 500 })
  }

  /* Die Einlösung zählen — erst jetzt, denn erst jetzt ist bezahlt.

     GEZÄHLT, NICHT HOCHGEZÄHLT: Der Stand wird aus den Bestellungen mit diesem
     Code ermittelt und dann gesetzt. Ein „lies den Wert, addiere eins, schreib
     zurück" verlöre bei zwei gleichzeitigen Bestellungen eine davon; die
     Zählung kann das nicht, weil die Bestellung vor dem Zählen schon in der
     Datenbank steht. Nebenbei stimmt der Stand damit auch dann wieder, wenn
     eine Bestellung von Hand gelöscht wird.

     Ohne Auswirkung auf die Antwort: Scheitert das Zählen, ist die Bestellung
     trotzdem erfasst. Ein Fehler hier würde Stripe zur erneuten Zustellung
     veranlassen, die dann an der Dublettensperre endet — der Stand wäre
     genauso falsch, nur mit mehr Rauschen. */
  if (gutscheinCode) {
    try {
      const gutscheine = await payload.find({
        collection: 'coupons',
        where: { code: { equals: gutscheinCode } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      const gutschein = gutscheine.docs[0]
      if (gutschein) {
        const eingeloest = await payload.count({
          collection: 'orders',
          where: { couponCode: { equals: gutscheinCode } },
          overrideAccess: true,
        })
        await payload.update({
          collection: 'coupons',
          id: gutschein.id,
          data: { redemptions: eingeloest.totalDocs } as never,
          overrideAccess: true,
        })
      } else {
        payload.logger.warn(`Gutschein ${gutscheinCode} wurde eingelöst, steht aber nicht mehr im Backend.`)
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unbekannt'
      payload.logger.error(`Einlösung von ${gutscheinCode} konnte nicht gezählt werden: ${message}`)
    }
  }

  /* Die Rechnung. Sie entsteht sofort mit der Bestellung, weil im Shop immer
     direkt bezahlt wird — Rechnungs- und Leistungsdatum fallen damit zusammen.

     Scheitert sie, bleibt die Bestellung bestehen und die Bestätigung geht
     ohne Anhang raus. Ein Fehler an dieser Stelle würde Stripe zur erneuten
     Zustellung veranlassen, die an der Dublettensperre endet — die Bestellung
     wäre erfasst, die Rechnung trotzdem nicht da, und niemand bekäme es mit.
     Stattdessen steht es im Protokoll, und die Rechnung lässt sich mit
     `src/scripts/rechnungen-nachziehen.ts` nachholen. Im Backend von Hand geht
     es nicht: Nummer, Jahr und laufende Nummer sind Pflicht und zugleich
     schreibgeschützt. */
  let rechnungsAnhang: { dateiname: string; inhalt: Buffer } | null = null
  try {
    const einstellungen = await getSiteSettings()
    const { rechnung, pdf } = await rechnungZurBestellung(payload, bestellung, einstellungen as Record<string, any>)
    rechnungsAnhang = { dateiname: `${rechnung.invoiceNumber}.pdf`, inhalt: pdf }
    payload.logger.info(`Rechnung ${rechnung.invoiceNumber} zur Bestellung ${bestellung.orderNumber} angelegt.`)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unbekannt'
    payload.logger.error(
      `Rechnung zur Bestellung ${bestellung.orderNumber} konnte nicht angelegt werden: ${message}`,
    )
  }

  /* Bestellbestätigung an den Kunden, Benachrichtigung an den Shop.
     Bewusst nach dem Speichern und bewusst ohne Auswirkung auf die Antwort:
     Scheitert der Mailversand, ist die Bestellung trotzdem erfasst. Würden wir
     hier einen Fehler melden, stellte Stripe erneut zu und liefe gegen die
     Dublettensperre — der Kunde bekäme davon nichts, der Shop nur Rauschen. */
  try {
    const settings = await getSiteSettings()
    await bestellungVersenden(payload, bestellung, settings as Record<string, any>, rechnungsAnhang)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unbekannt'
    payload.logger.error(`Mailversand zur Bestellung ${bestellung.orderNumber} fehlgeschlagen: ${message}`)
  }

  return NextResponse.json({ received: true })
}
