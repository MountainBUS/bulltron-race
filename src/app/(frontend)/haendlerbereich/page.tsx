import React from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { getPayloadClient, getSiteSettings } from '../../../lib/payload'
import { angemeldetesKonto } from '../../../lib/haendler-sitzung'
import { euroAusCent } from '../../../lib/haendlerpreis'
import { toCents } from '../../../lib/format'
import { HaendlerAbmelden, HaendlerAnmeldung } from '../../../components/HaendlerAnmeldung'
import { HaendlerStammdaten } from '../../../components/HaendlerStammdaten'
import { LEERE_ANSCHRIFT, type Anschrift } from '../../../components/HaendlerFelder'

// Die Seite hängt an der Sitzung und darf nie aus dem Zwischenspeicher kommen.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Händlerbereich',
  description: 'Anmeldung für Händler: Nettopreise, eigene Konditionen und Bestellungen auf Rechnung.',
  robots: { index: false, follow: false },
}

const STATUS_TEXT: Record<string, string> = {
  angefragt:
    'Deine Anmeldung liegt uns vor. Wir prüfen sie von Hand und melden uns per E-Mail, sobald der Zugang freigeschaltet ist.',
  abgelehnt: 'Dieser Zugang wurde nicht freigegeben. Wenn das ein Versehen ist, ruf uns an — wir klären das.',
  gesperrt: 'Dieser Zugang ist derzeit gesperrt. Bitte wende dich an uns.',
}

/** Eine Anschrift aus dem Datensatz in die Form, die das Formular erwartet. */
const anschrift = (wert: unknown): Anschrift => {
  const q = (wert ?? {}) as Record<string, unknown>
  return {
    line1: String(q.line1 ?? ''),
    line2: String(q.line2 ?? ''),
    postalCode: String(q.postalCode ?? ''),
    city: String(q.city ?? ''),
    country: typeof q.country === 'string' && q.country ? q.country : 'DE',
  }
}

const datum = (wert?: string | null): string =>
  wert ? new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: 'Europe/Berlin' }).format(new Date(wert)) : ''

const BESTELLSTATUS: Record<string, string> = {
  open: 'Offen',
  paid: 'Bezahlt',
  processing: 'In Bearbeitung',
  shipped: 'Versendet',
  cancelled: 'Storniert',
  refunded: 'Erstattet',
}

export default async function HaendlerbereichPage() {
  const konto = await angemeldetesKonto()

  /* ------------------------------------------------- nicht angemeldet ---- */
  if (!konto) {
    return (
      <Rahmen eyebrow="Händler" titel="Händlerbereich" lead="Melde dich an, um deine Konditionen und Nettopreise zu sehen.">
        <HaendlerAnmeldung />
      </Rahmen>
    )
  }

  /* ----------------------------------------- angemeldet, nicht frei ------ */
  if (konto.approval !== 'freigegeben') {
    return (
      <Rahmen eyebrow="Händler" titel="Freigabe steht aus" lead={konto.companyName}>
        <div className="notice notice--info" style={{ maxWidth: '40rem' }}>
          {STATUS_TEXT[konto.approval ?? 'angefragt'] ?? STATUS_TEXT.angefragt}
        </div>
        <div style={{ marginTop: '1.6rem' }}>
          <HaendlerAbmelden />
        </div>
      </Rahmen>
    )
  }

  /* ------------------------------------------------------- freigegeben -- */
  const payload = await getPayloadClient()
  const einstellungen = (await getSiteSettings()) as Record<string, any>
  const bestellungen = await payload.find({
    collection: 'orders',
    where: { dealerAccount: { equals: konto.id } },
    limit: 25,
    sort: '-createdAt',
    depth: 0,
    overrideAccess: true,
  })

  /* Zum Überweisen genügt die IBAN; der Kontoinhaber ist im Zweifel die
     Firma, die die Rechnung stellt. Daran den Zahlweg zu knüpfen, hätte ihn
     nur unnötig verborgen. */
  const bankVorhanden = Boolean(einstellungen.iban)
  const aufRechnung = konto.paymentOnAccount !== false && bankVorhanden

  return (
    <Rahmen eyebrow="Händler" titel={konto.companyName} lead="Deine Konditionen, deine Daten, deine Bestellungen.">
      <div className="konto-karten">
        <div className="konto-karte">
          <p className="konto-karte__label">Dein Rabatt</p>
          <p className="konto-karte__wert">{Number(konto.discountPercent ?? 0)} %</p>
          <p className="konto-karte__sub">auf die unverbindliche Preisempfehlung</p>
        </div>
        <div className="konto-karte">
          <p className="konto-karte__label">Preise im Shop</p>
          <p className="konto-karte__wert">netto</p>
          <p className="konto-karte__sub">zzgl. {Number(einstellungen.taxRate ?? 19)} % Umsatzsteuer</p>
        </div>
        <div className="konto-karte">
          <p className="konto-karte__label">Zahlweg</p>
          <p className="konto-karte__wert">{aufRechnung ? 'frei wählbar' : 'Stripe'}</p>
          <p className="konto-karte__sub">
            {aufRechnung
              ? `Sofort über Stripe oder auf Rechnung mit ${Number(einstellungen.paymentTermDays ?? 14)} Tagen Zahlungsziel`
              : 'Sofortzahlung über Stripe'}
          </p>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.8rem', flexWrap: 'wrap', marginTop: '1.6rem' }}>
        <Link href="/produkte" className="btn">
          Zum Sortiment
        </Link>
        <HaendlerAbmelden />
      </div>

      <section style={{ marginTop: 'clamp(2.4rem, 5vw, 3.6rem)' }}>
        <div className="section-head">
          <span className="eyebrow">Übersicht</span>
          <h2 className="h-md">Deine Bestellungen</h2>
        </div>
        {bestellungen.docs.length === 0 ? (
          <p className="muted">Hier erscheinen deine Bestellungen, sobald die erste eingegangen ist.</p>
        ) : (
          <div className="konto-tabelle__huelle">
            <table className="konto-tabelle">
              <thead>
                <tr>
                  <th scope="col">Bestellung</th>
                  <th scope="col">Datum</th>
                  <th scope="col">Zahlweg</th>
                  <th scope="col">Status</th>
                  <th scope="col">Betrag</th>
                </tr>
              </thead>
              <tbody>
                {bestellungen.docs.map((bestellung) => {
                  const b = bestellung as Record<string, any>
                  return (
                    <tr key={b.id}>
                      <td>{b.orderNumber ?? `#${b.id}`}</td>
                      <td>{datum(b.createdAt)}</td>
                      <td>{b.paymentMethod === 'invoice' ? 'Auf Rechnung' : 'Stripe'}</td>
                      <td>{BESTELLSTATUS[b.status] ?? b.status}</td>
                      <td className="mono-num">{euroAusCent(toCents(Number(b.total ?? 0)))}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section style={{ marginTop: 'clamp(2.4rem, 5vw, 3.6rem)' }}>
        <div className="section-head">
          <span className="eyebrow">Stammdaten</span>
          <h2 className="h-md">Daten für die Rechnung</h2>
        </div>
        <HaendlerStammdaten
          start={{
            companyName: konto.companyName ?? '',
            contactPerson: konto.contactPerson ?? '',
            phone: konto.phone ?? '',
            vatId: konto.vatId ?? '',
            website: konto.website ?? '',
            billingAddress: anschrift(konto.billingAddress) ?? LEERE_ANSCHRIFT,
            shippingSameAsBilling: konto.shippingSameAsBilling !== false,
            shippingAddress: anschrift(konto.shippingAddress),
          }}
        />
      </section>
    </Rahmen>
  )
}

/** Kopf und Container, für alle drei Zustände gleich. */
const Rahmen = ({
  eyebrow,
  titel,
  lead,
  children,
}: {
  eyebrow: string
  titel: string
  lead?: string
  children: React.ReactNode
}) => (
  <>
    <section className="page-hero">
      <div className="stripes" />
      <div className="glow glow--primary" style={{ width: 420, height: 420, top: '-30%', right: '4%' }} />
      <div className="container">
        <div className="page-hero__inner">
          <div className="page-hero__text">
            <span className="eyebrow">{eyebrow}</span>
            <h1 className="h-lg">{titel}</h1>
            {lead ? (
              <p className="lead" style={{ marginTop: '1.1rem' }}>
                {lead}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </section>

    <section className="section">
      <div className="container">{children}</div>
    </section>
  </>
)
