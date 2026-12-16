'use client'

import React, { useState } from 'react'
import { useDocumentInfo } from '@payloadcms/ui'

/**
 * Knopf, der zu einer Jahresabrechnung die Gutschrift erzeugt.
 *
 * Der Knopf stößt nur an; gerechnet und geschrieben wird auf dem Server
 * (`/api/commission-statements/:id/gutschrift`). Was dort nicht erlaubt ist —
 * ein Entwurf, eine zweite Gutschrift, ein Händler im Ausland —, lehnt der
 * Server ab und sagt warum. Diese Datei entscheidet nichts davon selbst.
 */
export const GutschriftKnopf: React.FC = () => {
  const { id, savedDocumentData } = useDocumentInfo() as {
    id?: string | number
    savedDocumentData?: Record<string, any>
  }
  const [laeuft, setLaeuft] = useState(false)
  const [meldung, setMeldung] = useState<string | null>(null)

  if (!id) return null

  const vorhanden = savedDocumentData?.creditNumber
  const entwurf = savedDocumentData?.status === 'entwurf'

  if (vorhanden) {
    return (
      <p style={{ fontSize: '0.8rem', opacity: 0.7 }}>
        Gutschrift {String(vorhanden)} ist erzeugt. Sie liegt unter Shop → Rechnungen.
      </p>
    )
  }
  if (entwurf) {
    return (
      <p style={{ fontSize: '0.8rem', opacity: 0.7 }}>
        Erst festschreiben, dann lässt sich die Gutschrift erzeugen. Ein Entwurf wird bei jedem Lauf des
        Abrechnungsskripts neu gerechnet.
      </p>
    )
  }

  const erzeugen = async () => {
    setLaeuft(true)
    setMeldung(null)
    try {
      const antwort = await fetch(`/api/commission-statements/${id}/gutschrift`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      })
      const daten = await antwort.json()
      if (!antwort.ok) {
        setMeldung(typeof daten?.error === 'string' ? daten.error : 'Die Gutschrift ist fehlgeschlagen.')
        return
      }
      setMeldung(`Gutschrift ${daten.gutschrift} angelegt. Die Seite wird neu geladen.`)
      window.setTimeout(() => window.location.reload(), 1200)
    } catch {
      setMeldung('Die Gutschrift konnte nicht ausgelöst werden.')
    } finally {
      setLaeuft(false)
    }
  }

  return (
    <div style={{ display: 'grid', gap: '0.5rem' }}>
      <button type="button" className="btn btn--style-primary btn--size-small" disabled={laeuft} onClick={erzeugen}>
        {laeuft ? 'Wird erzeugt …' : 'Gutschrift erzeugen'}
      </button>
      {meldung ? <p style={{ fontSize: '0.8rem' }}>{meldung}</p> : null}
    </div>
  )
}
