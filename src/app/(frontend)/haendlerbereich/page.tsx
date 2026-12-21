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
import { HaendlerEintrag, type EintragDaten } from '../../../components/HaendlerEintrag'
import { IconDownload } from '../../../components/Icons'
import { DATEI_ARTEN } from '../../../collections/DealerFiles'
import { HaendlerUnterhaendler, type UnterhaendlerZeile } from '../../../components/HaendlerUnterhaendler'
import { istBezahlt } from '../../../lib/unterhaendler'
import { produktbilderSammeln } from '../../../lib/produktbilder'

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

  /* Der verknüpfte Eintrag auf der Händlerkarte. Ohne Verknüpfung entfällt
     der Abschnitt — und der Händler bekommt einen Satz, der sagt, woran es
     liegt, statt eines leeren Formulars. */
  const eintragId = typeof konto.dealer === 'object' ? (konto.dealer as any)?.id : konto.dealer
  const eintrag = eintragId
    ? ((await payload
        .findByID({ collection: 'dealers', id: eintragId, depth: 0, overrideAccess: true })
        .catch(() => null)) as Record<string, any> | null)
    : null

  /* Die Dateien für alle Händler. `overrideAccess` ist hier richtig: Die
     Leserechte der Sammlung greifen beim Abruf der Datei selbst — dass diese
     Seite überhaupt gerendert wird, setzt eine freigegebene Anmeldung voraus. */
  const dateien = await payload.find({
    collection: 'dealer-files',
    where: { published: { equals: true } },
    limit: 200,
    sort: ['kind', 'sortOrder', 'title'],
    depth: 0,
    overrideAccess: true,
  })

  /* Die Produktbilder entstehen aus dem Sortiment, nicht aus abgelegten
     Dateien: Ein neues Produkt mit Bild steht sofort hier, ohne dass jemand
     etwas nachpflegt. Umgewandelt wird erst beim Herunterladen. */
  const produktbilder = await produktbilderSammeln(payload)

  /* ---------------------------------------------------- Unterhändler ---
     Nur für Konten, die selbst keinem Händler unterstehen: Es gibt genau eine
     Ebene, siehe shop/api/haendler/unterhaendler/route.ts. */
  const istUnterhaendler = Boolean(konto.parentAccount)
  const cashbackSatz = Number(einstellungen.commissionPercent ?? 0)
  const jahr = new Date().getFullYear()

  let unterhaendler: UnterhaendlerZeile[] = []
  if (!istUnterhaendler && cashbackSatz > 0) {
    const konten = await payload.find({
      collection: 'dealer-accounts',
      where: { parentAccount: { equals: konto.id } },
      limit: 200,
      sort: 'companyName',
      depth: 0,
      overrideAccess: true,
    })

    /* Die aufgelaufene Provision des laufenden Jahres. Gerechnet wird aus den
       Beträgen, die an den Bestellungen festgeschrieben sind — nicht aus dem
       heutigen Satz. Nur bezahlte Bestellungen zählen. */
    const bestellungenJahr = await payload.find({
      collection: 'orders',
      where: {
        commissionParent: { equals: konto.id },
        createdAt: { greater_than_equal: `${jahr}-01-01T00:00:00.000Z` },
      },
      limit: 2000,
      depth: 0,
      overrideAccess: true,
    })

    const summe = new Map<number, { betrag: number; anzahl: number }>()
    for (const roh of bestellungenJahr.docs as Record<string, any>[]) {
      if (!istBezahlt(roh.status)) continue
      const wessen = typeof roh.dealerAccount === 'object' ? roh.dealerAccount?.id : roh.dealerAccount
      if (!wessen) continue
      const bisher = summe.get(Number(wessen)) ?? { betrag: 0, anzahl: 0 }
      summe.set(Number(wessen), {
        betrag: bisher.betrag + Number(roh.commissionAmount ?? 0),
        anzahl: bisher.anzahl + 1,
      })
    }

    unterhaendler = (konten.docs as Record<string, any>[]).map((k) => {
      const eintrag = summe.get(Number(k.id)) ?? { betrag: 0, anzahl: 0 }
      return {
        id: Number(k.id),
        companyName: String(k.companyName ?? ''),
        email: String(k.email ?? ''),
        approval: String(k.approval ?? 'angefragt'),
        commissionPercent: Number(k.commissionPercent ?? 0),
        jahrBetrag: euroAusCent(toCents(eintrag.betrag)),
        jahrBestellungen: eintrag.anzahl,
      }
    })
  }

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
          <span className="eyebrow">Downloads</span>
          <h2 className="h-md">Unterlagen für Händler</h2>
        </div>
        {dateien.docs.length === 0 ? (
          <p className="muted">Hier erscheinen Preisliste, Bilder und Unterlagen, sobald wir die ersten hinterlegt haben.</p>
        ) : (
          DATEI_ARTEN.filter((art) => dateien.docs.some((d: any) => d.kind === art.value)).map((art) => (
            <div key={art.value} className="download-gruppe">
              <h3 className="download-gruppe__titel">{art.label}</h3>
              <ul className="download-liste">
                {dateien.docs
                  .filter((d: any) => d.kind === art.value)
                  .map((datei: any) => (
                    <li key={datei.id}>
                      <a href={datei.url} download className="download-zeile">
                        <span className="download-zeile__symbol" aria-hidden="true">
                          <IconDownload />
                        </span>
                        <span className="download-zeile__text">
                          <span className="download-zeile__titel">{datei.title}</span>
                          {datei.description ? (
                            <span className="download-zeile__sub">{datei.description}</span>
                          ) : null}
                        </span>
                        <span className="download-zeile__meta">{dateigroesse(datei.filesize)}</span>
                      </a>
                    </li>
                  ))}
              </ul>
            </div>
          ))
        )}
      </section>

      <section style={{ marginTop: 'clamp(2.4rem, 5vw, 3.6rem)' }}>
        <div className="section-head">
          <span className="eyebrow">Produktbilder</span>
          <h2 className="h-md">Bilder zum Herunterladen</h2>
        </div>
        {produktbilder.length === 0 ? (
          <p className="muted">Sobald an den Produkten Bilder hinterlegt sind, stehen sie hier zum Laden bereit.</p>
        ) : (
          <>
            <p className="muted" style={{ maxWidth: '44rem', marginBottom: '1.2rem' }}>
              Jedes Bild gibt es als PNG mit freigestelltem Hintergrund — für eigene Hintergründe, Flyer und
              Messewände — und als JPEG auf Weiß für alles, was kein PNG mag.
            </p>
            <p style={{ marginBottom: '1.4rem' }}>
              <a href="/shop/api/haendler/produktbilder-zip" className="btn btn--sm" download>
                Alle Bilder als ZIP
              </a>
            </p>
            <ul className="download-liste">
              {produktbilder.map((bild) => (
                <li key={String(bild.id)}>
                  <div className="bildzeile">
                    <span className="download-zeile__symbol" aria-hidden="true">
                      <IconDownload />
                    </span>
                    <span className="download-zeile__text">
                      <span className="download-zeile__titel">{bild.name}</span>
                      <span className="download-zeile__sub">
                        {bild.produkte.join(' · ')}
                        {bild.breite && bild.hoehe ? ` — ${bild.breite} × ${bild.hoehe}` : ''}
                      </span>
                    </span>
                    <span className="bildzeile__formate">
                      <a
                        href={`/shop/api/haendler/produktbild?id=${encodeURIComponent(String(bild.id))}&format=png`}
                        download
                        className="bildzeile__format"
                      >
                        PNG
                      </a>
                      <a
                        href={`/shop/api/haendler/produktbild?id=${encodeURIComponent(String(bild.id))}&format=jpg`}
                        download
                        className="bildzeile__format"
                      >
                        JPEG
                      </a>
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {!istUnterhaendler && cashbackSatz > 0 ? (
        <section style={{ marginTop: 'clamp(2.4rem, 5vw, 3.6rem)' }}>
          <div className="section-head">
            <span className="eyebrow">Provision</span>
            <h2 className="h-md">Deine Unterhändler</h2>
          </div>
          <HaendlerUnterhaendler zeilen={unterhaendler} satz={cashbackSatz} jahr={jahr} />
          <p className="muted" style={{ marginTop: '1.4rem', maxWidth: '44rem', fontSize: '0.9rem' }}>
            Das Cashback wird einmal im Jahr abgerechnet und danach als Gutschrift ausgezahlt. Gezählt werden
            bezahlte Bestellungen; stornierte und erstattete fallen heraus. Jede Bestellung behält den Satz, der bei
            ihr galt — eine spätere Änderung wirkt erst ab der nächsten.
          </p>
        </section>
      ) : null}

      <section style={{ marginTop: 'clamp(2.4rem, 5vw, 3.6rem)' }}>
        <div className="section-head">
          <span className="eyebrow">Händlerkarte</span>
          <h2 className="h-md">Dein Eintrag auf der Karte</h2>
        </div>
        {eintrag ? (
          <HaendlerEintrag start={eintragDaten(eintrag)} />
        ) : (
          <p className="muted" style={{ maxWidth: '44rem' }}>
            Mit diesem Zugang ist noch kein Eintrag auf der Händlerkarte verknüpft. Melde dich kurz bei uns — dann
            stellen wir die Verbindung her, und du kannst deine Daten hier selbst pflegen.
          </p>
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

/** Den Datensatz in die Form bringen, die das Formular erwartet. */
const eintragDaten = (d: Record<string, any>): EintragDaten => ({
  name: d.name ?? '',
  contactPerson: d.contactPerson ?? '',
  street: d.street ?? '',
  postalCode: d.postalCode ?? '',
  city: d.city ?? '',
  country: d.country ?? 'DE',
  phone: d.phone ?? '',
  email: d.email ?? '',
  website: d.website ?? '',
  openingHours: d.openingHours ?? '',
  instagram: d.social?.instagram ?? '',
  facebook: d.social?.facebook ?? '',
  youtube: d.social?.youtube ?? '',
  tiktok: d.social?.tiktok ?? '',
  linkedin: d.social?.linkedin ?? '',
})

/** Dateigröße in der Einheit, die ein Mensch lesen mag. */
const dateigroesse = (bytes?: number | null): string => {
  if (typeof bytes !== 'number' || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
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
