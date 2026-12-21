import React from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { haendlerZugang, BESTELLSTATUS, STATUS_TEXT, datumKurz } from '../../../lib/haendler-zugang'
import { cashbackStand } from '../../../lib/haendler-cashback'
import { euroAusCent } from '../../../lib/haendlerpreis'
import { toCents } from '../../../lib/format'
import { HaendlerAbmelden, HaendlerAnmeldung } from '../../../components/HaendlerAnmeldung'
import { HaendlerRahmen, HaendlerVorschalt, navigationsPunkte } from '../../../components/HaendlerRahmen'
import { IconArrow } from '../../../components/Icons'

// Die Seite hängt an der Sitzung und darf nie aus dem Zwischenspeicher kommen.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Händlerbereich',
  description: 'Anmeldung für Händler: Nettopreise, eigene Konditionen und Bestellungen auf Rechnung.',
  robots: { index: false, follow: false },
}

/**
 * Die Startseite des Händlerbereichs: ein Überblick, keine Inhaltsseite.
 *
 * AUFBAU. Oben das Cashback des laufenden Jahres als grosse Zahl — die
 * Angabe, die sich am häufigsten ändert und die niemand sonst ausrechnen
 * kann. Darunter die Bereiche als Kacheln und die jüngsten Bestellungen.
 *
 * KEIN LEERER KASTEN. Wer keine Unterhändler hat, bekommt dort kein
 * „0,00 €" ohne Zusammenhang, sondern den Hinweis, wie Cashback entsteht.
 * Ein Unterhändler selbst kann keine anlegen — bei ihm stehen stattdessen
 * seine Konditionen.
 */
export default async function HaendlerbereichPage() {
  const zugang = await haendlerZugang()

  if (zugang.art === 'anmeldung') {
    return (
      <HaendlerVorschalt titel="Händlerbereich" lead="Melde dich an, um deine Konditionen und Nettopreise zu sehen.">
        <HaendlerAnmeldung />
      </HaendlerVorschalt>
    )
  }

  if (zugang.art === 'gesperrt') {
    return (
      <HaendlerVorschalt titel="Freigabe steht aus" lead={String(zugang.konto.companyName ?? '')}>
        <div className="notice notice--info" style={{ maxWidth: '40rem' }}>
          {STATUS_TEXT[String(zugang.konto.approval ?? 'angefragt')] ?? STATUS_TEXT.angefragt}
        </div>
        <div style={{ marginTop: '1.6rem' }}>
          <HaendlerAbmelden />
        </div>
      </HaendlerVorschalt>
    )
  }

  const { konto, einstellungen, payload, istUnterhaendler, cashbackSatz } = zugang
  const zeigeUnterhaendler = !istUnterhaendler && cashbackSatz > 0

  const bestellungen = await payload.find({
    collection: 'orders',
    where: { dealerAccount: { equals: konto.id } },
    limit: 3,
    sort: '-createdAt',
    depth: 0,
    overrideAccess: true,
  })

  const stand = zeigeUnterhaendler ? await cashbackStand(payload, konto.id) : null

  const rabatt = Number(konto.discountPercent ?? 0)
  const bankVorhanden = Boolean(einstellungen.iban)
  const aufRechnung = konto.paymentOnAccount !== false && bankVorhanden

  /* Die Zahlungsmittel stehen schon im Zahlungshinweis des Fusses und werden
     dort gepflegt. Sie hier noch einmal in den Code zu schreiben hiesse: Wer
     Klarna abschaltet, ändert den Fuss und übersieht diese Karte. Der Teil
     hinter dem Gedankenstrich ist die Aufzählung; fehlt er, steht hier die
     allgemeine Formulierung. */
  const zahlungshinweis = String(einstellungen.paymentNote ?? '')
  const nachStrich = zahlungshinweis.split(/\s[—–-]\s/)[1]?.trim()
  const zahlungsmittel = nachStrich && nachStrich.length > 0 ? nachStrich : 'die gängigen Zahlungsmittel'

  /* Die Kacheln sind dieselben Punkte wie in der Navigation, ohne die
     Startseite selbst — zwei Listen wären eine Liste zu viel. */
  const beschreibung: Record<string, string> = {
    bestellungen: 'Bestellhistorie und Status einsehen',
    unterlagen: 'Preisliste und Unterlagen herunterladen',
    produktbilder: 'Bilder als PNG und JPEG laden',
    unterhaendler: 'Zugänge anlegen und Cashback verfolgen',
    eintrag: 'Deinen Eintrag auf der Karte pflegen',
    stammdaten: 'Daten für die Rechnung ändern',
  }
  const kacheln = navigationsPunkte(zeigeUnterhaendler).filter((p) => p.id !== 'start')

  return (
    <HaendlerRahmen
      aktiv="start"
      firma={String(konto.companyName ?? '')}
      kennung={String(konto.email ?? '')}
      titel="Startseite"
      zeigeUnterhaendler={zeigeUnterhaendler}
    >
      {/* ------------------------------------------------- Kennzahl oben --- */}
      {stand ? (
        <div className="haendler-kennzahl">
          <div className="haendler-kennzahl__kopf">
            <p className="haendler-kennzahl__label">Cashback {stand.jahr}</p>
            {stand.unterhaendler.length > 0 ? (
              <Link href="/haendlerbereich/unterhaendler" className="btn btn--sm btn--ghost">
                Unterhändler
              </Link>
            ) : null}
          </div>
          <p className="haendler-kennzahl__wert">{stand.summe}</p>
          <p className="haendler-kennzahl__sub">
            {stand.unterhaendler.length === 0
              ? `Noch keine Unterhändler. Wer welche anlegt, bekommt ${cashbackSatz} % auf deren Nettoeinkauf — einmal im Jahr als Gutschrift.`
              : `${cashbackSatz} % auf den Nettoeinkauf von ${stand.unterhaendler.length} ${
                  stand.unterhaendler.length === 1 ? 'Unterhändler' : 'Unterhändlern'
                }, aus ${stand.anzahlBestellungen} bezahlten ${
                  stand.anzahlBestellungen === 1 ? 'Bestellung' : 'Bestellungen'
                }. Auszahlung einmal im Jahr als Gutschrift.`}
          </p>
        </div>
      ) : (
        <div className="haendler-kennzahl">
          <div className="haendler-kennzahl__kopf">
            <p className="haendler-kennzahl__label">Dein Rabatt</p>
          </div>
          <p className="haendler-kennzahl__wert">{rabatt} %</p>
          <p className="haendler-kennzahl__sub">
            auf die unverbindliche Preisempfehlung. Preise im Shop netto, zzgl.{' '}
            {Number(einstellungen.taxRate ?? 19)} % Umsatzsteuer.
          </p>
        </div>
      )}

      {/* --------------------------------------------------- Konditionen ---
          Steht der Rabatt schon oben als grosse Zahl, entfällt die Karte:
          Dieselbe Angabe zweimal untereinander liest niemand zweimal. */}
      <div className="konto-karten" style={{ marginTop: '1.4rem' }}>
        {stand ? (
          <div className="konto-karte">
            <p className="konto-karte__label">Dein Rabatt</p>
            <p className="konto-karte__wert">{rabatt} %</p>
            <p className="konto-karte__sub">auf die unverbindliche Preisempfehlung</p>
          </div>
        ) : null}
        <div className="konto-karte">
          <p className="konto-karte__label">Preise im Shop</p>
          <p className="konto-karte__wert">netto</p>
          <p className="konto-karte__sub">zzgl. {Number(einstellungen.taxRate ?? 19)} % Umsatzsteuer</p>
        </div>
        <div className="konto-karte">
          <p className="konto-karte__label">Zahlweg</p>
          <p className="konto-karte__wert">{aufRechnung ? 'Stripe oder Rechnung' : 'Stripe'}</p>
          <p className="konto-karte__sub">
            Die Zahlung läuft über Stripe; dort stehen {zahlungsmittel} zur Verfügung.
            {aufRechnung
              ? ` Als Händler kannst du zusätzlich auf Rechnung bestellen, mit ${Number(
                  einstellungen.paymentTermDays ?? 14,
                )} Tagen Zahlungsziel.`
              : ''}
          </p>
        </div>
      </div>

      {/* ------------------------------------------------------ Kacheln --- */}
      <div className="haendler-kacheln">
        {kacheln.map((k) => (
          <Link key={k.id} href={k.pfad} className="haendler-kachel">
            <span className="haendler-kachel__symbol" aria-hidden="true">
              {k.symbol}
            </span>
            <span className="haendler-kachel__text">
              <span className="haendler-kachel__titel">{k.text}</span>
              <span className="haendler-kachel__sub">{beschreibung[k.id] ?? ''}</span>
            </span>
            <span className="haendler-kachel__pfeil" aria-hidden="true">
              <IconArrow />
            </span>
          </Link>
        ))}
      </div>

      {/* ------------------------------------------ Letzte Bestellungen --- */}
      <section style={{ marginTop: 'clamp(2.2rem, 4vw, 3rem)' }}>
        <div className="section-head section-head--zeile">
          <h2 className="h-sm">Zuletzt bestellt</h2>
          {bestellungen.docs.length > 0 ? (
            <Link href="/haendlerbereich/bestellungen" className="haendler-weiter">
              Alle Bestellungen <IconArrow size={16} />
            </Link>
          ) : null}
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
                      <td>{datumKurz(b.createdAt)}</td>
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
    </HaendlerRahmen>
  )
}
