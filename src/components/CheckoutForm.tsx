'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { useCart } from './CartProvider'
import { formatPrice } from '../lib/format'
import { calculateShipping } from '../lib/shipping'
import { euroAusCent, haendlerSummen, nettoCent, versandNetto, type HaendlerSicht } from '../lib/haendlerpreis'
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
}

/**
 * Die Kasse.
 *
 * FÜR HÄNDLER STEHT HIER MEHR ALS EINE SUMME: Nettobeträge, die Steuer als
 * eigene Zeile, und — wenn es für das Konto freigeschaltet ist — die Wahl
 * zwischen sofortiger Zahlung über Stripe und Kauf auf Rechnung. Beide Wege
 * enden in einer Bestellung; nur bei Stripe läuft die Zahlung sofort.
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
}: Props) => {
  const { items, subtotal, ready, gutschein } = useCart()
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [acceptedWithdrawal, setAcceptedWithdrawal] = useState(false)
  const [zahlweg, setZahlweg] = useState<'stripe' | 'rechnung'>('stripe')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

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

  /* Gerechnet wie im Warenkorb. Verbindlich ist aber keine dieser Zahlen: Die
     Kassenroute prüft den Code beim Anlegen der Stripe-Sitzung noch einmal und
     rechnet mit den Preisen aus der Datenbank. */
  const rabatt = haendler ? 0 : (gutschein?.rabatt ?? 0)
  const shipping = gutschein?.versandfrei && !haendler ? 0 : calculateShipping(subtotal, { shippingCost, freeShippingFrom })
  const total = Math.max(subtotal - rabatt, 0) + shipping

  /* Händlersicht: Netto je Posten, Steuer einmal auf die Gesamtsumme — genau
     so rechnet auch die Kassenroute. */
  const netto = haendler
    ? items.map((item) => ({
        id: item.id,
        nettoCent: nettoCent(item.price, haendler.discountPercent, steuersatz),
        menge: item.quantity,
      }))
    : []
  const nettoJePosten = new Map(netto.map((p) => [p.id, p.nettoCent]))
  const warenNetto = netto.reduce((summe, p) => summe + p.nettoCent * p.menge, 0)
  const summen = haendler
    ? haendlerSummen(netto, versandNetto(warenNetto, { shippingCost, freeShippingFrom }, steuersatz), steuersatz)
    : null

  const canSubmit = acceptedTerms && acceptedWithdrawal && !loading

  const submit = async () => {
    setLoading(true)
    setError(null)

    /* Kauf auf Rechnung: eigene Route, keine Stripe-Sitzung. Die Bestellung
       entsteht dort sofort, deshalb geht es direkt zur Bestätigung. */
    if (haendler && zahlweg === 'rechnung') {
      try {
        const antwort = await fetch('/shop/api/haendler/bestellung', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: items.map((item) => ({ id: item.id, quantity: item.quantity })) }),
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

    try {
      const response = await fetch('/shop/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: items.map((item) => ({ id: item.id, quantity: item.quantity })),
          /* Nur der Code. Was er wert ist, entscheidet der Server. */
          gutschein: gutschein?.code ?? null,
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

        {haendler && zahlweg === 'rechnung' ? (
          <div className="notice notice--info" style={{ marginTop: '1.5rem' }}>
            Geliefert und abgerechnet wird an die Anschrift, die in deinem Händlerkonto hinterlegt ist. Die Rechnung mit
            Zahlungsziel bekommst du direkt per E-Mail.
          </div>
        ) : (
          <div className="notice notice--info" style={{ marginTop: '1.5rem' }}>
            Lieferadresse und Zahlungsart gibst du im nächsten Schritt auf der gesicherten Stripe-Seite ein. Bulltron
            Race speichert selbst keine Zahlungsdaten.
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
              <span className="mono-num">{euroAusCent(summen.warenNettoCent)}</span>
            </div>
            <div className="summary__row">
              <span>Versand netto</span>
              <span className="mono-num">
                {summen.versandNettoCent === 0 ? 'kostenfrei' : euroAusCent(summen.versandNettoCent)}
              </span>
            </div>
            <div className="summary__row">
              <span>zzgl. {steuersatz} % Umsatzsteuer</span>
              <span className="mono-num">{euroAusCent(summen.steuerCent)}</span>
            </div>
            <div className="summary__row summary__row--total">
              <span>Gesamt brutto</span>
              <span className="mono-num">{euroAusCent(summen.bruttoCent)}</span>
            </div>
            <p className="price-note" style={{ marginTop: '0.5rem' }}>
              Händlerpreise mit {haendler?.discountPercent} % auf die UVP.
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
              <span className="mono-num">{shipping === 0 ? 'kostenfrei' : formatPrice(shipping)}</span>
            </div>
            <div className="summary__row summary__row--total">
              <span>Gesamt</span>
              <span className="mono-num">{formatPrice(total)}</span>
            </div>
            <p className="price-note" style={{ marginTop: '0.5rem' }}>{priceNote}</p>
          </>
        )}

        {haendler && aufRechnungMoeglich ? (
          <fieldset
            style={{ border: 0, padding: 0, margin: '1.4rem 0 0', display: 'grid', gap: '0.7rem' }}
          >
            <legend className="formular__titel" style={{ marginBottom: '0.4rem' }}>
              Zahlweg
            </legend>
            <label className="checkbox">
              <input
                type="radio"
                name="zahlweg"
                checked={zahlweg === 'stripe'}
                onChange={() => setZahlweg('stripe')}
              />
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

        <button type="button" className="btn btn--block btn--lg" style={{ marginTop: '1.4rem' }} disabled={!canSubmit} onClick={submit}>
          {loading
            ? haendler && zahlweg === 'rechnung'
              ? 'Bestellung wird aufgegeben …'
              : 'Wird weitergeleitet …'
            : 'Zahlungspflichtig bestellen'}
        </button>

        <p className="price-note" style={{ marginTop: '0.9rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <IconLock size={15} />{' '}
          {haendler && zahlweg === 'rechnung'
            ? 'Rechnung per E-Mail, Zahlung per Überweisung'
            : 'SSL-verschlüsselt · Zahlung über Stripe'}
        </p>
      </aside>
    </div>
  )
}
