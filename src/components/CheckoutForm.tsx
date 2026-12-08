'use client'

import React, { useMemo, useState } from 'react'
import Link from 'next/link'
import { useCart } from './CartProvider'
import { formatPrice } from '../lib/format'
import { calculateShipping } from '../lib/shipping'
import {
  DROPSHIP_TITEL,
  abweichendeAnschrift,
  euroAusCent,
  haendlerSummen,
  istAusland,
  nettoCent,
  versandNetto,
  type HaendlerSicht,
} from '../lib/haendlerpreis'
import { AnschriftFelder, Feld, LAENDER, LEERE_ANSCHRIFT, Textfeld, type Anschrift } from './HaendlerFelder'
import { IconArrow, IconLock } from './Icons'

type Props = {
  shippingCost: number
  freeShippingFrom: number
  priceNote?: string | null
  termsUrl: string
  privacyUrl: string
  /** Gesetzt, wenn ein freigegebener Händler angemeldet ist. */
  haendler?: HaendlerSicht | null
  steuersatz: number
  /** Kauf auf Rechnung anbieten? Nur mit erlaubtem Konto und hinterlegter Bank. */
  aufRechnungMoeglich?: boolean
  zahlungszielTage?: number
  /** Zuschlag je Bestellung beim Dropshipping, netto in Euro. 0 schaltet ihn ab. */
  dropshipFee?: number
  /** Die Rechnungsanschrift des angemeldeten Händlers, für Anzeige und Vergleich. */
  rechnungsAnschrift?: Anschrift | null
}

/**
 * Die Kasse.
 *
 * DREI WEGE ENDEN HIER, und welcher es wird, entscheidet die Lieferanschrift:
 *
 *   1. Lieferung nach Deutschland, sofort zahlen — Stripe wie bisher.
 *   2. Lieferung nach Deutschland, Händler auf Rechnung — Bestellung entsteht
 *      sofort mit Status „Offen".
 *   3. Lieferung ins Ausland — ANFRAGE. Die Versandkosten hängen vom Land ab
 *      und stehen hier nicht fest; es wird nichts abgebucht und keine Rechnung
 *      erzeugt. Marco am 08.12.2026: „Versand ins Ausland auf Anfrage, da
 *      Kosten hier variieren."
 *
 * DROPSHIPPING ist keine eigene Auswahl, sondern eine Feststellung: Weicht die
 * Lieferanschrift von der Rechnungsanschrift ab, geht die Ware an den Kunden
 * des Händlers, und dafür fällt ein Zuschlag je Bestellung an. Nur bei
 * Händlern — Endverbraucher zahlen ihn nie.
 *
 * WAS HIER STEHT, IST ANZEIGE. Gerechnet wird noch einmal auf dem Server, mit
 * den Preisen aus der Datenbank und derselben Entscheidung über den Zuschlag.
 *
 * WIDERRUFSBELEHRUNG NUR FÜR VERBRAUCHER. Das Widerrufsrecht nach Paragraf 312g
 * BGB steht Verbrauchern zu, nicht Unternehmern. Ein Händler soll nicht
 * bestätigen müssen, eine Belehrung gelesen zu haben, die für ihn nicht gilt —
 * er bestätigt stattdessen, als Unternehmer zu bestellen.
 */
export const CheckoutForm = ({
  shippingCost,
  freeShippingFrom,
  priceNote,
  termsUrl,
  privacyUrl,
  haendler,
  steuersatz,
  aufRechnungMoeglich,
  zahlungszielTage,
  dropshipFee = 0,
  rechnungsAnschrift,
}: Props) => {
  const { items, subtotal, ready, gutschein } = useCart()
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [acceptedWithdrawal, setAcceptedWithdrawal] = useState(false)
  const [zahlweg, setZahlweg] = useState<'stripe' | 'rechnung'>('stripe')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  /* Lieferung: hinterlegte Anschrift, eine andere, oder ins Ausland. Beim
     Endkunden gibt es nur zwei Fälle — Inland über Stripe wie bisher, oder
     Ausland als Anfrage. */
  const [lieferart, setLieferart] = useState<'standard' | 'abweichend'>('standard')
  /* Für Endkunden heisst die zweite Auswahl „ins Ausland". Deutschland stünde
     dort als Vorgabe und machte die Auswahl sinnlos — also beginnt die Adresse
     im ersten Nicht-DE-Land, und Deutschland fällt aus der Liste. */
  const auslandsLaender = LAENDER.filter((land) => land.wert !== 'DE')
  const [lieferung, setLieferung] = useState<Anschrift>(
    haendler ? LEERE_ANSCHRIFT : { ...LEERE_ANSCHRIFT, country: auslandsLaender[0]?.wert ?? 'AT' },
  )
  const [empfaenger, setEmpfaenger] = useState('')
  const [anfrageName, setAnfrageName] = useState('')
  const [anfrageMail, setAnfrageMail] = useState('')
  const [anfrageTelefon, setAnfrageTelefon] = useState('')
  const [anmerkung, setAnmerkung] = useState('')

  /* --- Was gilt für diese Bestellung? ------------------------------------ */
  const eigeneAnschrift = lieferart === 'abweichend'
  const ausland = eigeneAnschrift && istAusland(lieferung)
  const abweichend = Boolean(haendler) && eigeneAnschrift && abweichendeAnschrift(rechnungsAnschrift, lieferung)
  const zuschlagCent = abweichend && dropshipFee > 0 ? Math.round(dropshipFee * 100) : 0

  /* --- Beträge ------------------------------------------------------------ */
  const rabatt = haendler ? 0 : (gutschein?.rabatt ?? 0)
  const shipping =
    gutschein?.versandfrei && !haendler ? 0 : calculateShipping(subtotal, { shippingCost, freeShippingFrom })
  const total = Math.max(subtotal - rabatt, 0) + shipping

  const netto = useMemo(
    () =>
      haendler
        ? items.map((item) => ({
            id: item.id,
            nettoCent: nettoCent(item.price, haendler.discountPercent, steuersatz),
            menge: item.quantity,
          }))
        : [],
    [haendler, items, steuersatz],
  )
  const nettoJePosten = new Map(netto.map((p) => [p.id, p.nettoCent]))
  const warenNetto = netto.reduce((summe, p) => summe + p.nettoCent * p.menge, 0)

  /* Der Zuschlag zählt wie eine Position: Er geht in die Nettosumme ein und
     wird mitversteuert. Beim Auslandsversand steht der Versand auf null — er
     wird nachträglich berechnet. */
  const posten = zuschlagCent > 0 ? [...netto, { id: 'dropship', nettoCent: zuschlagCent, menge: 1 }] : netto
  const versandCent = ausland
    ? 0
    : versandNetto(warenNetto, { shippingCost, freeShippingFrom }, steuersatz)
  const summen = haendler ? haendlerSummen(posten, versandCent, steuersatz) : null

  if (!ready) return <p className="muted">Bestellung wird geladen …</p>

  if (items.length === 0) {
    return (
      <div className="empty-state">
        <h2>Kein Artikel im Warenkorb</h2>
        <p>Leg zuerst eine Batterie in den Warenkorb, dann geht es hier weiter.</p>
        <Link href="/produkte" className="btn">
          Zum Sortiment
          <IconArrow />
        </Link>
      </div>
    )
  }

  /* Bei einer Auslandsanfrage braucht es Name und E-Mail — ohne sie könnten
     wir das Angebot nicht zustellen. Beim Händler stehen beide im Konto. */
  const anfrageVollstaendig =
    !ausland ||
    Boolean(haendler) ||
    (anfrageName.trim().length > 1 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(anfrageMail.trim()))
  const adresseVollstaendig =
    !eigeneAnschrift || Boolean(lieferung.line1 && lieferung.postalCode && lieferung.city)

  const canSubmit = acceptedTerms && acceptedWithdrawal && adresseVollstaendig && anfrageVollstaendig && !loading

  const submit = async () => {
    setLoading(true)
    setError(null)

    const lieferDaten = eigeneAnschrift
      ? {
          lieferung: { ...lieferung, name: empfaenger.trim() || undefined },
        }
      : {}

    /* --- Auslandslieferung: Anfrage statt Zahlung ------------------------ */
    if (ausland) {
      try {
        const antwort = await fetch('/shop/api/anfrage', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: items.map((item) => ({ id: item.id, quantity: item.quantity })),
            ...lieferDaten,
            name: anfrageName,
            email: anfrageMail,
            phone: anfrageTelefon,
            note: anmerkung,
          }),
        })
        const daten = await antwort.json().catch(() => ({}))
        if (!antwort.ok || !daten.orderNumber) {
          throw new Error(daten.error || 'Die Anfrage konnte nicht gesendet werden.')
        }
        window.location.href = `/bestellung?bestellung=${encodeURIComponent(daten.orderNumber)}`
        return
      } catch (gefangen) {
        setError(gefangen instanceof Error ? gefangen.message : 'Unbekannter Fehler.')
        setLoading(false)
        return
      }
    }

    /* --- Kauf auf Rechnung ---------------------------------------------- */
    if (haendler && zahlweg === 'rechnung') {
      try {
        const antwort = await fetch('/shop/api/haendler/bestellung', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: items.map((item) => ({ id: item.id, quantity: item.quantity })),
            ...lieferDaten,
            note: anmerkung,
          }),
        })
        const daten = await antwort.json().catch(() => ({}))
        if (!antwort.ok || !daten.orderNumber) {
          throw new Error(daten.error || 'Die Bestellung konnte nicht aufgegeben werden.')
        }
        window.location.href = `/bestellung?bestellung=${encodeURIComponent(daten.orderNumber)}`
        return
      } catch (gefangen) {
        setError(gefangen instanceof Error ? gefangen.message : 'Unbekannter Fehler.')
        setLoading(false)
        return
      }
    }

    /* --- Stripe ----------------------------------------------------------- */
    try {
      const response = await fetch('/shop/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: items.map((item) => ({ id: item.id, quantity: item.quantity })),
          /* Nur der Code. Was er wert ist, entscheidet der Server. */
          gutschein: gutschein?.code ?? null,
          ...lieferDaten,
        }),
      })

      const data = await response.json()
      if (!response.ok || !data.url) {
        throw new Error(data.error || 'Die Zahlung konnte nicht gestartet werden.')
      }
      window.location.href = data.url as string
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unbekannter Fehler.')
      setLoading(false)
    }
  }

  const knopfText = loading
    ? ausland
      ? 'Anfrage wird gesendet …'
      : haendler && zahlweg === 'rechnung'
        ? 'Bestellung wird aufgegeben …'
        : 'Wird weitergeleitet …'
    : ausland
      ? 'Unverbindlich anfragen'
      : 'Zahlungspflichtig bestellen'

  return (
    <div className="cart-layout">
      <div>
        <h2 className="h-sm" style={{ marginBottom: '1.1rem' }}>Deine Bestellung</h2>

        {items.map((item) => (
          <article className="cart-item" key={item.id}>
            <div className="cart-item__media">{item.image ? <img src={item.image} alt="" /> : null}</div>
            <div>
              <h3 className="cart-item__title">{item.title}</h3>
              {item.sku ? <p className="muted" style={{ fontSize: '0.82rem' }}>Art.-Nr. {item.sku}</p> : null}
              <p className="muted" style={{ fontSize: '0.9rem', marginTop: '0.3rem' }}>
                {item.quantity} ×{' '}
                {haendler ? `${euroAusCent(nettoJePosten.get(item.id) ?? 0)} netto` : formatPrice(item.price)}
              </p>
            </div>
            <div className="cart-item__actions">
              <span className="price" style={{ fontSize: '1.3rem' }}>
                {haendler
                  ? euroAusCent((nettoJePosten.get(item.id) ?? 0) * item.quantity)
                  : formatPrice(item.price * item.quantity)}
              </span>
            </div>
          </article>
        ))}

        {/* --- Lieferanschrift ------------------------------------------- */}
        <section className="liefer-block">
          <h2 className="h-sm" style={{ marginBottom: '0.9rem' }}>Lieferung</h2>

          <div style={{ display: 'grid', gap: '0.7rem' }}>
            <label className="checkbox">
              <input
                type="radio"
                name="lieferart"
                checked={lieferart === 'standard'}
                onChange={() => setLieferart('standard')}
              />
              <span>
                {haendler ? (
                  <>
                    An meine hinterlegte Anschrift
                    {rechnungsAnschrift?.line1 ? (
                      <span className="liefer-block__adresse">
                        {[rechnungsAnschrift.line1, `${rechnungsAnschrift.postalCode ?? ''} ${rechnungsAnschrift.city ?? ''}`.trim()]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    ) : null}
                  </>
                ) : (
                  'Lieferung innerhalb Deutschlands — Adresse im nächsten Schritt bei Stripe'
                )}
              </span>
            </label>

            <label className="checkbox">
              <input
                type="radio"
                name="lieferart"
                checked={lieferart === 'abweichend'}
                onChange={() => setLieferart('abweichend')}
              />
              <span>
                {haendler
                  ? 'An eine andere Anschrift liefern'
                  : 'Ins Ausland liefern — Versandkosten auf Anfrage'}
                {haendler && dropshipFee > 0 ? (
                  <span className="liefer-block__adresse">
                    Dropshipping — Zuschlag {formatPrice(dropshipFee)} netto je Bestellung
                  </span>
                ) : null}
              </span>
            </label>
          </div>

          {eigeneAnschrift ? (
            <div style={{ marginTop: '1.2rem' }}>
              <div className="formular">
                <Textfeld
                  id="liefer-empfaenger"
                  label="Empfänger"
                  wert={empfaenger}
                  setzen={setEmpfaenger}
                  hinweis="Name oder Firma, wie er auf dem Paket stehen soll."
                />
              </div>
              <AnschriftFelder
                praefix="liefer"
                titel="Lieferanschrift"
                wert={lieferung}
                setzen={setLieferung}
                pflicht
                laender={haendler ? LAENDER : auslandsLaender}
              />
            </div>
          ) : null}

          {ausland ? (
            <div className="notice" style={{ marginTop: '1.2rem' }}>
              <strong>Versandkosten auf Anfrage.</strong> Ins Ausland hängen sie vom Land und vom Gewicht ab —
              Batterien sind Gefahrgut. Wir nehmen die Bestellung als Anfrage auf, rechnen den Versand aus und melden
              uns mit dem Gesamtpreis. Abgebucht wird jetzt nichts.
            </div>
          ) : null}

          {ausland && !haendler ? (
            <div className="formular" style={{ marginTop: '1.2rem' }}>
              <p className="formular__titel">Wohin dürfen wir antworten?</p>
              <Textfeld id="anfrage-name" label="Name" wert={anfrageName} setzen={setAnfrageName} pflicht />
              <div className="formular__reihe">
                <Textfeld
                  id="anfrage-mail"
                  label="E-Mail"
                  typ="email"
                  wert={anfrageMail}
                  setzen={setAnfrageMail}
                  pflicht
                />
                <Textfeld id="anfrage-telefon" label="Telefon" typ="tel" wert={anfrageTelefon} setzen={setAnfrageTelefon} />
              </div>
            </div>
          ) : null}

          {eigeneAnschrift || ausland ? (
            <div className="formular" style={{ marginTop: '1.2rem' }}>
              <Feld id="anmerkung" label="Anmerkung" hinweis="Optional. Wunschtermin, Hinweise zur Zustellung.">
                <textarea
                  id="anmerkung"
                  value={anmerkung}
                  onChange={(ereignis) => setAnmerkung(ereignis.target.value)}
                  maxLength={1000}
                />
              </Feld>
            </div>
          ) : null}
        </section>

        {ausland ? null : haendler && zahlweg === 'rechnung' ? (
          <div className="notice notice--info" style={{ marginTop: '1.5rem' }}>
            Die Rechnung mit Zahlungsziel bekommst du direkt per E-Mail.
          </div>
        ) : (
          <div className="notice notice--info" style={{ marginTop: '1.5rem' }}>
            {haendler
              ? 'Die Zahlungsart gibst du im nächsten Schritt auf der gesicherten Stripe-Seite ein. Bulltron Race speichert selbst keine Zahlungsdaten.'
              : 'Lieferadresse und Zahlungsart gibst du im nächsten Schritt auf der gesicherten Stripe-Seite ein. Bulltron Race speichert selbst keine Zahlungsdaten.'}
          </div>
        )}

        <Link href="/warenkorb" className="link-arrow" style={{ marginTop: '1.5rem', display: 'inline-flex' }}>
          Warenkorb ändern
        </Link>
      </div>

      <aside className="summary">
        <h2>Summe</h2>
        {summen ? (
          <>
            <div className="summary__row">
              <span>Zwischensumme netto</span>
              <span className="mono-num">{euroAusCent(warenNetto)}</span>
            </div>
            {zuschlagCent > 0 ? (
              <div className="summary__row">
                <span>{DROPSHIP_TITEL}</span>
                <span className="mono-num">{euroAusCent(zuschlagCent)}</span>
              </div>
            ) : null}
            <div className="summary__row">
              <span>Versand netto</span>
              <span className="mono-num">
                {ausland
                  ? 'auf Anfrage'
                  : summen.versandNettoCent === 0
                    ? 'kostenfrei'
                    : euroAusCent(summen.versandNettoCent)}
              </span>
            </div>
            <div className="summary__row">
              <span>zzgl. {steuersatz} % Umsatzsteuer</span>
              <span className="mono-num">{ausland ? '—' : euroAusCent(summen.steuerCent)}</span>
            </div>
            <div className="summary__row summary__row--total">
              <span>{ausland ? 'Zwischenstand' : 'Gesamt brutto'}</span>
              <span className="mono-num">{euroAusCent(summen.bruttoCent)}</span>
            </div>
            <p className="price-note" style={{ marginTop: '0.5rem' }}>
              {ausland
                ? 'Ohne Versand und ohne endgültige Besteuerung — beides klären wir mit dir.'
                : `Händlerpreise mit ${haendler?.discountPercent} % auf die UVP.`}
            </p>
          </>
        ) : (
          <>
            <div className="summary__row">
              <span>Zwischensumme</span>
              <span className="mono-num">{formatPrice(subtotal)}</span>
            </div>
            {gutschein && rabatt > 0 ? (
              <div className="summary__row summary__row--rabatt">
                <span>
                  Rabatt <span className="summary__code">{gutschein.code}</span>
                </span>
                <span className="mono-num">−{formatPrice(rabatt)}</span>
              </div>
            ) : null}
            <div className="summary__row">
              <span>Versand</span>
              {/* Dass der Versand durch den Gutschein entfällt, steht im Block
                  darunter mit Code und Beschriftung — hier genügt „kostenfrei". */}
              <span className="mono-num">
                {ausland ? 'auf Anfrage' : shipping === 0 ? 'kostenfrei' : formatPrice(shipping)}
              </span>
            </div>
            <div className="summary__row summary__row--total">
              <span>{ausland ? 'Zwischenstand' : 'Gesamt'}</span>
              <span className="mono-num">{formatPrice(ausland ? Math.max(subtotal - rabatt, 0) : total)}</span>
            </div>
            <p className="price-note" style={{ marginTop: '0.5rem' }}>
              {ausland ? 'Ohne Versandkosten — die rechnen wir aus und melden uns.' : priceNote}
            </p>
          </>
        )}

        {haendler && aufRechnungMoeglich && !ausland ? (
          <fieldset style={{ border: 0, padding: 0, margin: '1.4rem 0 0', display: 'grid', gap: '0.7rem' }}>
            <legend className="formular__titel" style={{ marginBottom: '0.4rem' }}>
              Zahlweg
            </legend>
            <label className="checkbox">
              <input type="radio" name="zahlweg" checked={zahlweg === 'stripe'} onChange={() => setZahlweg('stripe')} />
              <span>Sofort zahlen über Stripe</span>
            </label>
            <label className="checkbox">
              <input
                type="radio"
                name="zahlweg"
                checked={zahlweg === 'rechnung'}
                onChange={() => setZahlweg('rechnung')}
              />
              <span>
                Auf Rechnung
                {zahlungszielTage ? `, zahlbar innerhalb von ${zahlungszielTage} Tagen` : ''}
              </span>
            </label>
          </fieldset>
        ) : null}

        <div style={{ display: 'grid', gap: '0.9rem', marginTop: '1.5rem' }}>
          <label className="checkbox">
            <input type="checkbox" checked={acceptedTerms} onChange={(e) => setAcceptedTerms(e.target.checked)} />
            <span>
              Ich akzeptiere die <Link href={termsUrl}>AGB</Link> und habe die{' '}
              <Link href={privacyUrl}>Datenschutzerklärung</Link> zur Kenntnis genommen.
            </span>
          </label>

          <label className="checkbox">
            <input type="checkbox" checked={acceptedWithdrawal} onChange={(e) => setAcceptedWithdrawal(e.target.checked)} />
            <span>
              {haendler
                ? 'Ich bestelle als Unternehmer im Rahmen meiner gewerblichen Tätigkeit. Ein Widerrufsrecht besteht dabei nicht.'
                : 'Ich habe die Widerrufsbelehrung gelesen und verstanden.'}
            </span>
          </label>
        </div>

        {error ? (
          <div className="notice" style={{ marginTop: '1.2rem' }}>
            {error}
          </div>
        ) : null}

        <button
          type="button"
          className="btn btn--block btn--lg"
          style={{ marginTop: '1.4rem' }}
          disabled={!canSubmit}
          onClick={submit}
        >
          {knopfText}
        </button>

        {!adresseVollstaendig ? (
          <p className="price-note" style={{ marginTop: '0.6rem' }}>
            Bitte Straße, Postleitzahl und Ort der Lieferanschrift ausfüllen.
          </p>
        ) : !anfrageVollstaendig ? (
          <p className="price-note" style={{ marginTop: '0.6rem' }}>
            Bitte Name und E-Mail angeben, damit wir antworten können.
          </p>
        ) : null}

        <p className="price-note" style={{ marginTop: '0.9rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <IconLock size={15} />{' '}
          {ausland
            ? 'Unverbindlich — es wird nichts abgebucht'
            : haendler && zahlweg === 'rechnung'
              ? 'Rechnung per E-Mail, Zahlung per Überweisung'
              : 'SSL-verschlüsselt · Zahlung über Stripe'}
        </p>
      </aside>
    </div>
  )
}
