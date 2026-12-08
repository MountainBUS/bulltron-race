import React from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { getStripe, isStripeConfigured } from '../../../lib/stripe'
import { formatPrice } from '../../../lib/format'
import { ClearCart } from '../../../components/ClearCart'
import { IconArrow, IconCheck } from '../../../components/Icons'
import { VerkaeuferHinweis } from '../../../components/VerkaeuferHinweis'
import { getPayloadClient, getSiteSettings } from '../../../lib/payload'

export const metadata: Metadata = {
  title: 'Bestellbestätigung',
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

export default async function OrderConfirmationPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string; bestellung?: string }>
}) {
  const { session_id: sessionId, bestellung: bestellnummer } = await searchParams
  const settings = await getSiteSettings()

  let email: string | null = null
  let total: number | null = null
  let paid = false
  /* Beim Kauf auf Rechnung gibt es keine Stripe-Sitzung: Dort steht die
     Bestellnummer in der Adresse, und die Bestellung wird direkt gelesen. */
  let aufRechnung = false
  let anfrage = false

  if (bestellnummer) {
    const payload = await getPayloadClient()
    const treffer = await payload.find({
      collection: 'orders',
      where: { orderNumber: { equals: bestellnummer } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    const b = treffer.docs[0] as Record<string, any> | undefined
    if (b) {
      email = b.email ?? null
      total = Number(b.total ?? 0)
      aufRechnung = b.paymentMethod === 'invoice'
      anfrage = b.status === 'enquiry'
      paid = b.status === 'paid'
    }
  } else if (sessionId && isStripeConfigured()) {
    try {
      const session = await getStripe().checkout.sessions.retrieve(sessionId)
      email = session.customer_details?.email ?? null
      total = (session.amount_total ?? 0) / 100
      paid = session.payment_status === 'paid'
    } catch {
      /* Ungültige oder abgelaufene Session — wir zeigen die neutrale Bestätigung. */
    }
  }

  return (
    <>
      <ClearCart />

      <section className="section">
        <div className="container" style={{ maxWidth: 760 }}>
          <div style={{ textAlign: 'center' }}>
            <div className="success-mark">
              <IconCheck size={42} />
            </div>

            <span className="eyebrow" style={{ justifyContent: 'center' }}>Schritt 3 von 3</span>
            <h1 className="h-lg">{anfrage ? 'Danke für deine Anfrage' : 'Danke für deine Bestellung'}</h1>
            <p className="lead" style={{ marginTop: '1rem' }}>
              {anfrage
                ? 'Deine Anfrage ist angekommen. Wir rechnen die Versandkosten ins Ausland aus und melden uns mit dem Gesamtpreis — abgebucht wurde nichts.'
                : aufRechnung
                ? 'Deine Bestellung ist eingegangen. Die Rechnung mit dem Zahlungsziel hast du per E-Mail bekommen.'
                : paid
                  ? 'Deine Zahlung ist bei uns eingegangen.'
                  : 'Deine Bestellung ist eingegangen. Sobald die Zahlung bestätigt ist, bekommst du eine Nachricht.'}{' '}
              {email ? (
                <>
                  Die Bestätigung geht an <strong style={{ color: 'var(--text)' }}>{email}</strong>.
                </>
              ) : null}
            </p>
          </div>

          {total ? (
            <div className="summary" style={{ position: 'static', marginTop: '2.5rem' }}>
              <h2>Zusammenfassung</h2>
              <div className="summary__row summary__row--total" style={{ marginTop: 0, borderTop: 0, paddingTop: 0 }}>
                <span>{anfrage ? 'Warenwert ohne Versand' : aufRechnung ? 'Rechnungsbetrag' : 'Bezahlt'}</span>
                <span className="mono-num">{formatPrice(total)}</span>
              </div>
              {bestellnummer ? (
                <p className="price-note" style={{ marginTop: '0.6rem' }}>
                  {anfrage ? 'Anfragenummer' : 'Bestellnummer'} {bestellnummer}
                </p>
              ) : null}
            </div>
          ) : null}

          <VerkaeuferHinweis
            titel={settings.sellerNotice?.title}
            text={settings.sellerNotice?.text}
            abstandOben
          />

          <div className="notice notice--info" style={{ marginTop: '2rem' }}>
            {anfrage
              ? 'Wir melden uns in der Regel am nächsten Werktag mit den Versandkosten und dem Gesamtpreis. Erst wenn du zusagst, wird daraus eine Bestellung.'
              : 'Wir versenden aus Deutschland. Die Sendungsnummer bekommst du per E-Mail, sobald das Paket unterwegs ist.'}
          </div>

          <div className="btn-row" style={{ marginTop: '2rem', justifyContent: 'center' }}>
            <Link href="/produkte" className="btn">
              Weiter stöbern
              <IconArrow />
            </Link>
            <a href="mailto:info@bulltron-race.de" className="btn btn--ghost">
              {anfrage ? 'Frage zur Anfrage' : 'Frage zur Bestellung'}
            </a>
          </div>
        </div>
      </section>
    </>
  )
}
