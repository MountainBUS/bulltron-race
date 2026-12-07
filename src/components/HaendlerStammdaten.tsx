'use client'

import React, { useState } from 'react'
import { AnschriftFelder, LEERE_ANSCHRIFT, Textfeld, type Anschrift } from './HaendlerFelder'

type Props = {
  start: {
    companyName: string
    contactPerson: string
    phone: string
    vatId: string
    website: string
    billingAddress: Anschrift
    shippingSameAsBilling: boolean
    shippingAddress: Anschrift
  }
}

/**
 * Der Händler pflegt seine Rechnungsdaten selbst.
 *
 * Nicht dabei: E-Mail und Passwort (die gehören zur Anmeldung und brauchen
 * einen eigenen, sicheren Weg), Rabattsatz, Freigabe und Zahlungsweg — die
 * setzt das Backend. Der Server würde sie ohnehin nicht übernehmen.
 */
export const HaendlerStammdaten = ({ start }: Props) => {
  const [companyName, setCompanyName] = useState(start.companyName)
  const [contactPerson, setContactPerson] = useState(start.contactPerson)
  const [phone, setPhone] = useState(start.phone)
  const [vatId, setVatId] = useState(start.vatId)
  const [website, setWebsite] = useState(start.website)
  const [rechnung, setRechnung] = useState<Anschrift>(start.billingAddress ?? LEERE_ANSCHRIFT)
  const [eigeneLieferanschrift, setEigeneLieferanschrift] = useState(!start.shippingSameAsBilling)
  const [lieferung, setLieferung] = useState<Anschrift>(start.shippingAddress ?? LEERE_ANSCHRIFT)

  const [meldung, setMeldung] = useState<string | null>(null)
  const [fehler, setFehler] = useState<string | null>(null)
  const [laeuft, setLaeuft] = useState(false)

  const speichern = async (ereignis: React.FormEvent) => {
    ereignis.preventDefault()
    setLaeuft(true)
    setFehler(null)
    setMeldung(null)
    try {
      const antwort = await fetch('/shop/api/haendler/konto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName,
          contactPerson,
          phone,
          vatId,
          website,
          billingAddress: rechnung,
          shippingSameAsBilling: !eigeneLieferanschrift,
          shippingAddress: eigeneLieferanschrift ? lieferung : undefined,
        }),
      })
      const daten = await antwort.json().catch(() => ({}))
      if (!antwort.ok) throw new Error(daten.error || 'Konnte nicht gespeichert werden.')
      setMeldung(daten.hinweis || 'Gespeichert.')
    } catch (gefangen) {
      setFehler(gefangen instanceof Error ? gefangen.message : 'Unbekannter Fehler.')
    } finally {
      setLaeuft(false)
    }
  }

  return (
    <form className="formular" onSubmit={speichern} style={{ maxWidth: '44rem' }}>
      <div className="formular__gruppe">
        <p className="formular__titel">Betrieb</p>
        <Textfeld id="st-firma" label="Firma" wert={companyName} setzen={setCompanyName} pflicht />
        <div className="formular__reihe">
          <Textfeld id="st-person" label="Ansprechpartner" wert={contactPerson} setzen={setContactPerson} />
          <Textfeld id="st-telefon" label="Telefon" typ="tel" wert={phone} setzen={setPhone} />
        </div>
        <div className="formular__reihe">
          <Textfeld
            id="st-ustid"
            label="USt-IdNr."
            wert={vatId}
            setzen={setVatId}
            hinweis="Steht auf der Rechnung, wenn sie hinterlegt ist."
          />
          <Textfeld id="st-website" label="Website" wert={website} setzen={setWebsite} platzhalter="https://" />
        </div>
      </div>

      <AnschriftFelder praefix="st-rechnung" titel="Rechnungsanschrift" wert={rechnung} setzen={setRechnung} pflicht />

      <div className="formular__gruppe">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={eigeneLieferanschrift}
            onChange={(ereignis) => setEigeneLieferanschrift(ereignis.target.checked)}
          />
          <span>Die Ware geht an eine andere Anschrift</span>
        </label>
      </div>

      {eigeneLieferanschrift ? (
        <AnschriftFelder praefix="st-lieferung" titel="Lieferanschrift" wert={lieferung} setzen={setLieferung} />
      ) : null}

      {fehler ? (
        <div className="notice" role="status">
          {fehler}
        </div>
      ) : null}
      {meldung ? (
        <div className="notice notice--info" role="status">
          {meldung}
        </div>
      ) : null}

      <button type="submit" className="btn" disabled={laeuft} style={{ justifySelf: 'start' }}>
        {laeuft ? 'Speichern …' : 'Speichern'}
      </button>
    </form>
  )
}
