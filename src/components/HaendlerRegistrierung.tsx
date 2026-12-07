'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { AnschriftFelder, Feld, LEERE_ANSCHRIFT, Textfeld, type Anschrift } from './HaendlerFelder'

/**
 * Registrierung als Händler.
 *
 * Abgefragt wird alles, was später auf der Rechnung stehen muss — das war
 * Marcos Vorgabe: „Alle Daten für die Rechnungen hinterlegen." Was danach
 * passiert, steht gleich hier: Das Konto wird von Hand freigegeben.
 */
export const HaendlerRegistrierung = () => {
  const [email, setEmail] = useState('')
  const [passwort, setPasswort] = useState('')
  const [passwortWdh, setPasswortWdh] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [contactPerson, setContactPerson] = useState('')
  const [phone, setPhone] = useState('')
  const [vatId, setVatId] = useState('')
  const [website, setWebsite] = useState('')
  const [rechnung, setRechnung] = useState<Anschrift>(LEERE_ANSCHRIFT)
  const [eigeneLieferanschrift, setEigeneLieferanschrift] = useState(false)
  const [lieferung, setLieferung] = useState<Anschrift>(LEERE_ANSCHRIFT)
  const [nachricht, setNachricht] = useState('')

  const [fehler, setFehler] = useState<string | null>(null)
  const [fertig, setFertig] = useState<string | null>(null)
  const [laeuft, setLaeuft] = useState(false)

  const absenden = async (ereignis: React.FormEvent) => {
    ereignis.preventDefault()
    setFehler(null)

    if (passwort.length < 8) {
      setFehler('Das Passwort braucht mindestens 8 Zeichen.')
      return
    }
    if (passwort !== passwortWdh) {
      setFehler('Die beiden Passwörter stimmen nicht überein.')
      return
    }

    setLaeuft(true)
    try {
      const antwort = await fetch('/shop/api/haendler/registrieren', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password: passwort,
          companyName,
          contactPerson,
          phone,
          vatId,
          website,
          billingAddress: rechnung,
          shippingSameAsBilling: !eigeneLieferanschrift,
          shippingAddress: eigeneLieferanschrift ? lieferung : undefined,
          applicationNote: nachricht,
        }),
      })
      const daten = await antwort.json().catch(() => ({}))
      if (!antwort.ok) throw new Error(daten.error || 'Die Anmeldung konnte nicht abgeschickt werden.')
      setFertig(daten.hinweis || 'Danke, wir melden uns.')
    } catch (gefangen) {
      setFehler(gefangen instanceof Error ? gefangen.message : 'Unbekannter Fehler.')
      setLaeuft(false)
    }
  }

  if (fertig) {
    return (
      <div className="notice notice--info" role="status" style={{ maxWidth: '40rem' }}>
        <p style={{ margin: 0 }}>{fertig}</p>
        <p style={{ margin: '0.8rem 0 0' }}>
          <Link href="/haendlerbereich">Zurück zur Anmeldung</Link>
        </p>
      </div>
    )
  }

  return (
    <form className="formular" onSubmit={absenden} style={{ maxWidth: '44rem' }}>
      <div className="formular__gruppe">
        <p className="formular__titel">Zugang</p>
        <Textfeld
          id="reg-email"
          label="E-Mail"
          typ="email"
          wert={email}
          setzen={setEmail}
          pflicht
          autoComplete="email"
          hinweis="Damit meldest du dich an. An diese Adresse geht auch die Freigabe."
        />
        <div className="formular__reihe">
          <Textfeld
            id="reg-passwort"
            label="Passwort"
            typ="password"
            wert={passwort}
            setzen={setPasswort}
            pflicht
            autoComplete="new-password"
            hinweis="Mindestens 8 Zeichen."
          />
          <Textfeld
            id="reg-passwort-wdh"
            label="Passwort wiederholen"
            typ="password"
            wert={passwortWdh}
            setzen={setPasswortWdh}
            pflicht
            autoComplete="new-password"
          />
        </div>
      </div>

      <div className="formular__gruppe">
        <p className="formular__titel">Betrieb</p>
        <Textfeld
          id="reg-firma"
          label="Firma"
          wert={companyName}
          setzen={setCompanyName}
          pflicht
          autoComplete="organization"
          hinweis="So, wie es auf der Rechnung stehen soll."
        />
        <div className="formular__reihe">
          <Textfeld
            id="reg-person"
            label="Ansprechpartner"
            wert={contactPerson}
            setzen={setContactPerson}
            autoComplete="name"
          />
          <Textfeld id="reg-telefon" label="Telefon" typ="tel" wert={phone} setzen={setPhone} autoComplete="tel" />
        </div>
        <div className="formular__reihe">
          <Textfeld
            id="reg-ustid"
            label="USt-IdNr."
            wert={vatId}
            setzen={setVatId}
            hinweis="Freiwillig, hilft uns bei der Prüfung."
          />
          <Textfeld
            id="reg-website"
            label="Website"
            wert={website}
            setzen={setWebsite}
            platzhalter="https://"
            autoComplete="url"
          />
        </div>
      </div>

      <AnschriftFelder praefix="reg-rechnung" titel="Rechnungsanschrift" wert={rechnung} setzen={setRechnung} pflicht />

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
        <AnschriftFelder praefix="reg-lieferung" titel="Lieferanschrift" wert={lieferung} setzen={setLieferung} />
      ) : null}

      <div className="formular__gruppe">
        <p className="formular__titel">Noch etwas</p>
        <Feld
          id="reg-nachricht"
          label="Nachricht"
          hinweis="Womit ihr euch beschäftigt, welche Fahrzeuge ihr betreut — hilft uns bei der Freigabe."
        >
          <textarea
            id="reg-nachricht"
            value={nachricht}
            onChange={(ereignis) => setNachricht(ereignis.target.value)}
            maxLength={2000}
          />
        </Feld>
      </div>

      {fehler ? (
        <div className="notice" role="status">
          {fehler}
        </div>
      ) : null}

      <div className="notice notice--info">
        Der Zugang wird von Hand freigegeben. Bis dahin ist eine Anmeldung nicht möglich — wir melden uns per E-Mail.
      </div>

      <button type="submit" className="btn btn--lg" disabled={laeuft} style={{ justifySelf: 'start' }}>
        {laeuft ? 'Wird gesendet …' : 'Anmeldung abschicken'}
      </button>
    </form>
  )
}
