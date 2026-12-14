'use client'

import React, { useState } from 'react'
import { Feld, LAENDER, Textfeld } from './HaendlerFelder'

export type EintragDaten = {
  name: string
  contactPerson: string
  street: string
  postalCode: string
  city: string
  country: string
  phone: string
  email: string
  website: string
  openingHours: string
  instagram: string
  facebook: string
  youtube: string
  tiktok: string
  linkedin: string
}

/**
 * Der Händler pflegt seinen eigenen Eintrag auf der Händlerkarte.
 *
 * WAS NICHT DABEI IST, und warum: Status („Händler", „Einbaupartner"),
 * Leistungen vor Ort, Kurzbeschreibung, Logo und der Haken „auf der Website
 * anzeigen". Das sind Zusagen an Kunden und Aussagen über die Marke — die
 * setzt der Shop, nicht der Betrieb. Der Server übernimmt sie auch dann
 * nicht, wenn sie jemand mitschickt.
 *
 * ÄNDERUNGEN GEHEN SOFORT LIVE. So von Marco am 14.12.2026 entschieden. Der
 * Hinweis über dem Formular sagt das dem Händler auch, damit niemand glaubt,
 * er schicke einen Vorschlag.
 */
export const HaendlerEintrag = ({ start }: { start: EintragDaten }) => {
  const [daten, setDaten] = useState<EintragDaten>(start)
  const [meldung, setMeldung] = useState<string | null>(null)
  const [fehler, setFehler] = useState<string | null>(null)
  const [laeuft, setLaeuft] = useState(false)

  const setze = (feld: keyof EintragDaten) => (wert: string) => setDaten((alt) => ({ ...alt, [feld]: wert }))

  const speichern = async (ereignis: React.FormEvent) => {
    ereignis.preventDefault()
    setLaeuft(true)
    setFehler(null)
    setMeldung(null)
    try {
      const antwort = await fetch('/shop/api/haendler/eintrag', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(daten),
      })
      const ergebnis = await antwort.json().catch(() => ({}))
      if (!antwort.ok) throw new Error(ergebnis.error || 'Konnte nicht gespeichert werden.')
      setMeldung(ergebnis.hinweis || 'Gespeichert.')
      /* Der Server ergänzt fehlende Adressen („@werkstatt" wird zur vollen
         Adresse). Was er zurückgibt, ist der tatsächlich gespeicherte Stand —
         also wird das Formular darauf gesetzt, statt die Eingabe stehen zu
         lassen. */
      if (ergebnis.daten) setDaten(ergebnis.daten as EintragDaten)
    } catch (gefangen) {
      setFehler(gefangen instanceof Error ? gefangen.message : 'Unbekannter Fehler.')
    } finally {
      setLaeuft(false)
    }
  }

  return (
    <form className="formular" onSubmit={speichern} style={{ maxWidth: '44rem' }}>
      <div className="notice notice--info" role="note">
        Was du hier speicherst, steht unmittelbar danach auf der Händlerkarte.
      </div>

      <div className="formular__gruppe">
        <p className="formular__titel">Betrieb</p>
        <Textfeld id="he-name" label="Name des Betriebs" wert={daten.name} setzen={setze('name')} pflicht />
        <div className="formular__reihe">
          <Textfeld
            id="he-person"
            label="Ansprechpartner"
            wert={daten.contactPerson}
            setzen={setze('contactPerson')}
          />
          <Textfeld id="he-telefon" label="Telefon" typ="tel" wert={daten.phone} setzen={setze('phone')} />
        </div>
        <div className="formular__reihe">
          <Textfeld id="he-mail" label="E-Mail" typ="email" wert={daten.email} setzen={setze('email')} />
          <Textfeld
            id="he-website"
            label="Webseite"
            wert={daten.website}
            setzen={setze('website')}
            platzhalter="https://"
          />
        </div>
      </div>

      <div className="formular__gruppe">
        <p className="formular__titel">Anschrift</p>
        <Textfeld
          id="he-strasse"
          label="Straße und Hausnummer"
          wert={daten.street}
          setzen={setze('street')}
          pflicht
          autoComplete="street-address"
        />
        <div className="formular__reihe">
          <Textfeld
            id="he-plz"
            label="PLZ"
            wert={daten.postalCode}
            setzen={setze('postalCode')}
            pflicht
            autoComplete="postal-code"
          />
          <Textfeld
            id="he-ort"
            label="Ort"
            wert={daten.city}
            setzen={setze('city')}
            pflicht
            autoComplete="address-level2"
          />
          <Feld id="he-land" label="Land">
            <select
              id="he-land"
              value={daten.country}
              onChange={(ereignis) => setze('country')(ereignis.target.value)}
            >
              {LAENDER.map((land) => (
                <option key={land.wert} value={land.wert}>
                  {land.name}
                </option>
              ))}
            </select>
          </Feld>
        </div>
        <Feld
          id="he-zeiten"
          label="Öffnungszeiten"
          hinweis="Eine Zeile je Tag oder Zeitraum. Leer lassen, wenn keine angegeben werden sollen."
        >
          <textarea
            id="he-zeiten"
            rows={4}
            value={daten.openingHours}
            onChange={(ereignis) => setze('openingHours')(ereignis.target.value)}
          />
        </Feld>
      </div>

      <div className="formular__gruppe">
        <p className="formular__titel">Soziale Netzwerke</p>
        <p className="feld__hinweis" style={{ marginTop: '-0.4rem' }}>
          Der Benutzername genügt — „@werkstatt" oder „werkstatt" wird beim Speichern zur vollständigen Adresse
          ergänzt. Leere Felder erscheinen nicht.
        </p>
        <div className="formular__reihe">
          <Textfeld
            id="he-instagram"
            label="Instagram"
            wert={daten.instagram}
            setzen={setze('instagram')}
            platzhalter="@betrieb"
          />
          <Textfeld
            id="he-facebook"
            label="Facebook"
            wert={daten.facebook}
            setzen={setze('facebook')}
            platzhalter="betrieb"
          />
        </div>
        <div className="formular__reihe">
          <Textfeld
            id="he-youtube"
            label="YouTube"
            wert={daten.youtube}
            setzen={setze('youtube')}
            platzhalter="@betrieb"
          />
          <Textfeld
            id="he-tiktok"
            label="TikTok"
            wert={daten.tiktok}
            setzen={setze('tiktok')}
            platzhalter="@betrieb"
          />
        </div>
        <Textfeld
          id="he-linkedin"
          label="LinkedIn"
          wert={daten.linkedin}
          setzen={setze('linkedin')}
          platzhalter="betrieb"
        />
      </div>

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
