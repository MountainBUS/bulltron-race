'use client'

import React, { useState } from 'react'
import { useDocumentInfo } from '@payloadcms/ui'

/**
 * Knopf, der ein Angebot als PDF an den Kunden schickt.
 *
 * Der Knopf stößt nur an; erzeugt und verschickt wird auf dem Server
 * (`/api/quotes/:id/versenden`). Gibt es dort einen Grund, es nicht zu tun —
 * keine Position, keine Adresse, kein Mailversand eingerichtet —, sagt der
 * Server ihn, und er steht hier.
 *
 * Ein zweiter Versand ist erlaubt: Nach einer Korrektur soll sich dasselbe
 * Angebot erneut schicken lassen. Es behält seine Nummer, das Versanddatum
 * wird neu gesetzt, und die Erinnerungen fangen von vorn an.
 */
export const AngebotKnopf: React.FC = () => {
  const { id, savedDocumentData } = useDocumentInfo() as {
    id?: string | number
    savedDocumentData?: Record<string, any>
  }
  const [laeuft, setLaeuft] = useState(false)
  const [meldung, setMeldung] = useState<string | null>(null)

  if (!id) return <p style={{ fontSize: '0.8rem', opacity: 0.7 }}>Erst speichern, dann versenden.</p>

  const nummer = savedDocumentData?.quoteNumber
  const versendet = savedDocumentData?.sentAt

  const versenden = async () => {
    setLaeuft(true)
    setMeldung(null)
    try {
      const antwort = await fetch(`/api/quotes/${id}/versenden`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      })
      const daten = await antwort.json()
      if (!antwort.ok) {
        setMeldung(typeof daten?.error === 'string' ? daten.error : 'Der Versand ist fehlgeschlagen.')
        return
      }
      setMeldung(`Angebot ${daten.angebot} verschickt. Die Seite wird neu geladen.`)
      window.setTimeout(() => window.location.reload(), 1200)
    } catch {
      setMeldung('Der Versand konnte nicht ausgelöst werden.')
    } finally {
      setLaeuft(false)
    }
  }

  return (
    <div style={{ display: 'grid', gap: '0.5rem' }}>
      {versendet ? (
        <p style={{ fontSize: '0.8rem', opacity: 0.7, margin: 0 }}>
          {nummer ? `${nummer} ist verschickt.` : 'Verschickt.'} Ein erneuter Versand setzt die Frist zum Nachfassen
          zurück.
        </p>
      ) : null}
      <button type="button" className="btn btn--style-primary btn--size-small" disabled={laeuft} onClick={versenden}>
        {laeuft ? 'Wird verschickt …' : versendet ? 'Erneut verschicken' : 'Angebot verschicken'}
      </button>
      {meldung ? <p style={{ fontSize: '0.8rem' }}>{meldung}</p> : null}
    </div>
  )
}
