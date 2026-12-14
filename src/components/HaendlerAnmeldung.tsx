'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Textfeld } from './HaendlerFelder'

/**
 * Anmeldung am Händlerbereich.
 *
 * Angemeldet wird über die Schnittstelle von Payload. Die Prüfung, ob das Konto
 * freigegeben ist, steckt im beforeLogin-Haken der Sammlung — die Meldung von
 * dort wird hier unverändert angezeigt, damit ein wartender Betrieb erfährt,
 * woran er ist, statt „Anmeldung fehlgeschlagen" zu lesen.
 */
export const HaendlerAnmeldung = () => {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [passwort, setPasswort] = useState('')
  const [fehler, setFehler] = useState<string | null>(null)
  const [laeuft, setLaeuft] = useState(false)

  const absenden = async (ereignis: React.FormEvent) => {
    ereignis.preventDefault()
    setLaeuft(true)
    setFehler(null)
    try {
      const antwort = await fetch('/api/dealer-accounts/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password: passwort }),
      })
      const daten = await antwort.json().catch(() => ({}))
      if (!antwort.ok) {
        const meldung =
          daten?.errors?.[0]?.message ||
          daten?.message ||
          'Anmeldung nicht möglich. Bitte prüfe E-Mail und Passwort.'
        throw new Error(meldung)
      }
      /* Neu laden statt umleiten: Die Seite liest das Konto auf dem Server,
         und das geht erst mit dem frisch gesetzten Cookie. */
      router.refresh()
    } catch (gefangen) {
      setFehler(gefangen instanceof Error ? gefangen.message : 'Unbekannter Fehler.')
      setLaeuft(false)
    }
  }

  return (
    <form className="formular" onSubmit={absenden} style={{ maxWidth: '26rem' }}>
      <Textfeld
        id="anmeldung-email"
        label="E-Mail"
        typ="email"
        wert={email}
        setzen={setEmail}
        pflicht
        autoComplete="email"
      />
      <Textfeld
        id="anmeldung-passwort"
        label="Passwort"
        typ="password"
        wert={passwort}
        setzen={setPasswort}
        pflicht
        autoComplete="current-password"
      />

      {fehler ? (
        <div className="notice" role="status">
          {fehler}
        </div>
      ) : null}

      <button type="submit" className="btn btn--block" disabled={laeuft || !email || !passwort}>
        {laeuft ? 'Anmeldung läuft …' : 'Anmelden'}
      </button>

      <p className="feld__hinweis">
        Noch kein Zugang? <Link href="/haendlerbereich/registrieren">Als Händler registrieren</Link>
        <br />
        <Link href="/haendlerbereich/passwort">Passwort vergessen?</Link>
      </p>
    </form>
  )
}

/** Abmelden. Steht im Händlerbereich und in der Hinweisleiste. */
export const HaendlerAbmelden = ({ className = 'btn btn--sm btn--ghost' }: { className?: string }) => {
  const router = useRouter()
  const [laeuft, setLaeuft] = useState(false)

  const abmelden = async () => {
    setLaeuft(true)
    try {
      await fetch('/api/dealer-accounts/logout', { method: 'POST' })
    } finally {
      router.refresh()
      setLaeuft(false)
    }
  }

  return (
    <button type="button" className={className} onClick={abmelden} disabled={laeuft}>
      {laeuft ? 'Abmelden …' : 'Abmelden'}
    </button>
  )
}
