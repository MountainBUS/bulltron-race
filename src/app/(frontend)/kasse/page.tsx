import React from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { getSiteSettings } from '../../../lib/payload'
import { preisSicht } from '../../../lib/haendler-anzeige'
import { angemeldeterHaendler } from '../../../lib/haendler-sitzung'
import { CheckoutForm } from '../../../components/CheckoutForm'
import { VerkaeuferHinweis } from '../../../components/VerkaeuferHinweis'

// Inhalte kommen aus dem Backend und sollen ohne Rebuild sichtbar werden.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Kasse',
  robots: { index: false, follow: false },
}

export default async function CheckoutPage() {
  const settings = await getSiteSettings()
  const { haendler, steuersatz } = await preisSicht()
  /* Die Rechnungsanschrift steht nur am Konto, nicht in der Preissicht. Die
     Kasse zeigt sie an und vergleicht die Lieferanschrift dagegen. */
  const konto = haendler ? ((await angemeldeterHaendler()) as Record<string, any> | null) : null

  /* Der Kauf auf Rechnung setzt beides voraus: die Erlaubnis am Konto UND eine
     hinterlegte Bankverbindung. Ohne Konto wüsste der Händler nicht, wohin er
     überweisen soll — dann wird der Zahlweg gar nicht erst angeboten. */
  const einstellungen = settings as Record<string, any>
  const aufRechnungMoeglich = Boolean(
    haendler?.paymentOnAccount && einstellungen.bankAccountHolder && einstellungen.iban,
  )

  return (
    <>
      <div className="container">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link href="/">Start</Link>
          <span>/</span>
          <Link href="/warenkorb">Warenkorb</Link>
          <span>/</span>
          <span style={{ color: 'var(--text-soft)' }}>Kasse</span>
        </nav>
      </div>

      <section className="section section--tight">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">Schritt 2 von 3</span>
            <h1 className="h-lg">Bestellung prüfen</h1>
          </div>

          <VerkaeuferHinweis titel={settings.sellerNotice?.title} text={settings.sellerNotice?.text} />

          <CheckoutForm
            shippingCost={settings.shippingCost ?? 0}
            freeShippingFrom={settings.freeShippingFrom ?? 0}
            priceNote={settings.legal?.priceNote}
            termsUrl={settings.legal?.termsUrl ?? '/agb'}
            privacyUrl={settings.legal?.privacyUrl ?? '/datenschutz'}
            haendler={haendler}
            steuersatz={steuersatz}
            aufRechnungMoeglich={aufRechnungMoeglich}
            zahlungszielTage={Number(einstellungen.paymentTermDays ?? 14)}
            dropshipFee={Number(einstellungen.dropshipFee ?? 0)}
            rechnungsAnschrift={konto?.billingAddress ?? null}
          />
        </div>
      </section>
    </>
  )
}
