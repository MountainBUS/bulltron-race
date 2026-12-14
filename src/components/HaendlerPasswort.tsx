'use client'

import React, { useState } from 'react'
import { Feld } from './HaendlerFelder'

/**
 * Erstes Passwort setzen oder ein vergessenes ersetzen.
 *
 * Der Weg dahin ist derselbe: eine Mail mit einem Link, in dem ein Token
 * steckt. Payload nimmt es unter `POST /api/dealer-accounts/reset-password`
 * entgegen, prüft die Frist selbst und macht es danach unbrauchbar.
 *
 * DAS PASSWORT GEHT DIREKT AN PAYLOAD, nicht durch eine eigene Route. Eine
 * Zwischenstation wäre eine weitere Stelle, an der ein Passwort im Klartext
 * liegt — ohne dass sie etwas prüfen könnte, was Payload nicht ohnehin prüft.
 */
export const HaendlerPasswort = ({ token }: { token: string }) => {
  const [passwort, setPasswort] = useState('')
  const [wiederholung, setWiederholung] = useState('')
  const [fehler, setFehler] = useState<string | null>(null)
  const [fertig, setFertig] = useState(false)
  const [laeuft, setLaeuft] = useState(false)

  const senden = async (ereignis: React.FormEvent) => {
    ereignis.preventDefault()
    setFehler(null)

    if (passwort.length < 10) {
      setFehler('Das Passwort braucht mindestens zehn Zeichen.')
      return
    }
    if (passwort !== wiederholung) {
      setFehler('Die beiden Eingaben stimmen nicht überein.')
      return
    }

    setLaeuft(true)
    try {
      const antwort = await fetch('/api/dealer-accounts/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password: passwort }),
      })
      if (!antwort.ok) {
        throw new Error(
          'Der Link ist abgelaufen oder wurde schon benutzt. Fordere unten einen neuen an, dann bekommst du eine neue Mail.',
        )
      }
      setFertig(true)
    } catch (gefangen) {
      setFehler(gefangen instanceof Error ? gefangen.message : 'Unbekannter Fehler.')
    } finally {
      setLaeuft(false)
    }
  }

  if (fertig) {
    return (
      <div style={{ maxWidth: '34rem' }}>
        <div className="notice notice--info" role="status">
          Das Passwort steht. Du bist jetzt angemeldet.
        </div>
        <p style={{ marginTop: '1.4rem' }}>
          <a href="/haendlerbereich" className="btn">
            Zum Händlerbereich
          </a>
        </p>
      </div>
    )
  }

  return (
    <form className="formular" onSubmit={senden} style={{ maxWidth: '34rem' }}>
      <Feld id="pw-neu" label="Neues Passwort" pflicht hinweis="Mindestens zehn Zeichen.">
        <input
          id="pw-neu"
          type="password"
          value={passwort}
          required
          autoComplete="new-password"
          onChange={(ereignis) => setPasswort(ereignis.target.value)}
        />
      </Feld>
      <Feld id="pw-wdh" label="Noch einmal" pflicht>
        <input
          id="pw-wdh"
          type="password"
          value={wiederholung}
          required
          autoComplete="new-password"
          onChange={(ereignis) => setWiederholung(ereignis.target.value)}
        />
      </Feld>

      {fehler ? (
        <div className="notice" role="status">
          {fehler}
        </div>
      ) : null}

      <button type="submit" className="btn" disabled={laeuft} style={{ justifySelf: 'start' }}>
        {laeuft ? 'Wird gesetzt …' : 'Passwort setzen'}
      </button>
    </form>
  )
}

/**
 * „Ich habe mein Passwort vergessen."
 *
 * Die Antwort ist immer dieselbe, egal ob es die Adresse gibt oder nicht —
 * sonst verriete das Formular, welche Betriebe ein Konto haben.
 */
export const HaendlerPasswortVergessen = () => {
  const [email, setEmail] = useState('')
  const [gesendet, setGesendet] = useState(false)
  const [laeuft, setLaeuft] = useState(false)

  const senden = async (ereignis: React.FormEvent) => {
    ereignis.preventDefault()
    setLaeuft(true)
    try {
      await fetch('/shop/api/haendler/passwort-vergessen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
    } catch {
      /* Auch ein Netzfehler ändert die Antwort nicht — siehe oben. */
    } finally {
      setGesendet(true)
      setLaeuft(false)
    }
  }

  if (gesendet) {
    return (
      <div className="notice notice--info" role="status" style={{ maxWidth: '34rem' }}>
        Wenn zu dieser Adresse ein Zugang besteht, ist die Mail unterwegs. Der Link darin gilt sieben Tage.
      </div>
    )
  }

  return (
    <form className="formular" onSubmit={senden} style={{ maxWidth: '34rem' }}>
      <Feld id="pwv-mail" label="E-Mail-Adresse" pflicht>
        <input
          id="pwv-mail"
          type="email"
          value={email}
          required
          autoComplete="email"
          onChange={(ereignis) => setEmail(ereignis.target.value)}
        />
      </Feld>
      <button type="submit" className="btn btn--ghost" disabled={laeuft} style={{ justifySelf: 'start' }}>
        {laeuft ? 'Wird gesendet …' : 'Link anfordern'}
      </button>
    </form>
  )
}
