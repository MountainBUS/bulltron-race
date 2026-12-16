'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { useFormFields } from '@payloadcms/ui'
import { enthalteneUst, positionRechnen, summenRechnen } from '../../lib/angebot-rechnen'

/**
 * Die Rechnung zum Angebot, während es geschrieben wird.
 *
 * WARUM. Einzelpreis, Listenpreis und Summe entstehen beim Speichern im
 * Haken der Sammlung — der Listenpreis kommt aus der Datenbank, nicht aus
 * dem Formular, damit niemand ihn im Browser verstellen kann. Vor dem
 * Speichern stehen diese Felder deshalb leer da, und wer ein Angebot
 * schreibt, sieht keine Preise. Diese Vorschau rechnet dieselbe Rechnung
 * noch einmal im Browser und zeigt sie an.
 *
 * Sie schreibt nichts ins Formular. Was hier steht, ist Anzeige; maßgeblich
 * bleibt, was der Server beim Speichern rechnet. Beide rechnen durch
 * dieselben Funktionen aus `lib/angebot-rechnen.ts`, damit sie nicht
 * auseinanderlaufen können.
 */

type RohPosition = {
  index: number
  produkt: string | number | null
  quantity: number | null
  discountPercent: number | null
  unitPriceOverride: number | null
  listPrice: number | null
  title: string | null
  sku: string | null
}

type Produkt = { id: string | number; title?: string; price?: number; sku?: string | null }

const geld = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })
const satzFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 })

const produktId = (wert: unknown): string | number | null => {
  if (wert === null || wert === undefined || wert === '') return null
  if (typeof wert === 'object') {
    const id = (wert as Record<string, any>).value ?? (wert as Record<string, any>).id
    return id === undefined ? null : id
  }
  return wert as string | number
}

export const AngebotVorschau: React.FC = () => {
  /* Der Selektor gibt eine Zeichenkette zurück, nicht ein frisches Objekt:
     So rendert die Vorschau nur neu, wenn sich an den Zahlen wirklich etwas
     geändert hat, und nicht bei jeder Regung im Formular. */
  const roh = useFormFields(([fields]) => {
    const zeilen: Record<number, Record<string, any>> = {}
    for (const [pfad, feld] of Object.entries(fields ?? {})) {
      const treffer = /^items\.(\d+)\.([A-Za-z]+)$/.exec(pfad)
      if (!treffer) continue
      const nummer = Number(treffer[1])
      zeilen[nummer] = zeilen[nummer] ?? {}
      zeilen[nummer][treffer[2]] = (feld as Record<string, any>)?.value ?? null
    }

    const liste: RohPosition[] = Object.keys(zeilen)
      .map(Number)
      .sort((a, b) => a - b)
      .map((nummer) => {
        const z = zeilen[nummer]
        return {
          index: nummer,
          produkt: produktId(z.product),
          quantity: z.quantity ?? null,
          discountPercent: z.discountPercent ?? null,
          unitPriceOverride: z.unitPriceOverride ?? null,
          listPrice: z.listPrice ?? null,
          title: z.title ?? null,
          sku: z.sku ?? null,
        }
      })

    return JSON.stringify({ versand: (fields as any)?.shipping?.value ?? 0, zeilen: liste })
  })

  const { versand, zeilen } = useMemo(
    () => JSON.parse(roh) as { versand: number; zeilen: RohPosition[] },
    [roh],
  )

  const [produkte, setProdukte] = useState<Record<string, Produkt>>({})
  const [steuersatz, setSteuersatz] = useState<number | null>(null)
  const [fehler, setFehler] = useState<string | null>(null)

  const gesuchte = zeilen.map((z) => z.produkt).filter((id): id is string | number => id !== null)
  const schluessel = Array.from(new Set(gesuchte.map(String))).sort().join(',')

  useEffect(() => {
    let abgebrochen = false
    fetch('/api/globals/site-settings?depth=0', { credentials: 'include' })
      .then((a) => (a.ok ? a.json() : null))
      .then((d) => {
        if (!abgebrochen) setSteuersatz(Number(d?.taxRate ?? 19))
      })
      .catch(() => {
        if (!abgebrochen) setSteuersatz(19)
      })
    return () => {
      abgebrochen = true
    }
  }, [])

  useEffect(() => {
    if (!schluessel) return
    const fehlend = schluessel.split(',').filter((id) => !(id in produkte))
    if (fehlend.length === 0) return

    let abgebrochen = false
    const adresse =
      `/api/products?depth=0&limit=200&where[id][in]=${encodeURIComponent(fehlend.join(','))}` +
      '&select[title]=true&select[price]=true&select[sku]=true'

    fetch(adresse, { credentials: 'include' })
      .then((a) => (a.ok ? a.json() : Promise.reject(new Error('Produkte nicht abrufbar'))))
      .then((d) => {
        if (abgebrochen) return
        const neu: Record<string, Produkt> = {}
        for (const p of (d?.docs ?? []) as Produkt[]) neu[String(p.id)] = p
        setProdukte((alt) => ({ ...alt, ...neu }))
        setFehler(null)
      })
      .catch(() => {
        if (!abgebrochen) setFehler('Die Listenpreise konnten nicht geladen werden.')
      })

    return () => {
      abgebrochen = true
    }
    /* `produkte` steht bewusst nicht in der Liste: Der Effekt setzt es
       selbst, und mit ihm darin liefe er nach jedem Laden erneut. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schluessel])

  const gerechnet = zeilen.map((z) => {
    const produkt = z.produkt === null ? undefined : produkte[String(z.produkt)]
    const liste = produkt ? Number(produkt.price ?? 0) : null
    return {
      roh: z,
      produkt,
      geladen: z.produkt === null || produkt !== undefined,
      ergebnis: positionRechnen(z, liste),
    }
  })

  const summen = summenRechnen(
    gerechnet.map((g) => g.ergebnis),
    versand,
  )
  const ust = steuersatz === null ? null : enthalteneUst(summen.grossTotal, steuersatz)
  const laedt = gerechnet.some((g) => !g.geladen)

  const rahmen: React.CSSProperties = {
    border: '1px solid var(--theme-elevation-150)',
    borderRadius: '4px',
    padding: '1rem',
    background: 'var(--theme-elevation-50)',
  }
  const zelle: React.CSSProperties = {
    padding: '0.4rem 0.5rem',
    borderBottom: '1px solid var(--theme-elevation-100)',
    verticalAlign: 'top',
  }
  const rechts: React.CSSProperties = { ...zelle, textAlign: 'right', whiteSpace: 'nowrap' }
  const kopf: React.CSSProperties = {
    ...zelle,
    fontWeight: 600,
    fontSize: '0.75rem',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    opacity: 0.7,
  }

  return (
    <div className="field-type" style={{ marginTop: '1.5rem' }}>
      <div style={rahmen}>
        <h4 style={{ margin: '0 0 0.75rem', fontSize: '0.9rem' }}>Rechnung</h4>

        {zeilen.length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.85rem', opacity: 0.7 }}>Noch keine Position eingetragen.</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr>
                <th style={{ ...kopf, textAlign: 'left' }}>Position</th>
                <th style={{ ...kopf, textAlign: 'right' }}>Listenpreis</th>
                <th style={{ ...kopf, textAlign: 'right' }}>Menge</th>
                <th style={{ ...kopf, textAlign: 'right' }}>Einzelpreis</th>
                <th style={{ ...kopf, textAlign: 'right' }}>Summe</th>
              </tr>
            </thead>
            <tbody>
              {gerechnet.map((g) => {
                const name = g.produkt?.title ?? g.roh.title
                const nummer = g.produkt?.sku ?? g.roh.sku
                const e = g.ergebnis
                return (
                  <tr key={g.roh.index}>
                    <td style={zelle}>
                      {g.roh.produkt === null ? (
                        <span style={{ opacity: 0.6 }}>Kein Produkt gewählt</span>
                      ) : !g.geladen ? (
                        <span style={{ opacity: 0.6 }}>wird geladen …</span>
                      ) : (
                        <>
                          {name ?? `Produkt ${g.roh.produkt}`}
                          {nummer ? (
                            <span style={{ opacity: 0.6 }}> · {nummer}</span>
                          ) : null}
                        </>
                      )}
                    </td>
                    <td style={rechts}>{g.geladen && g.roh.produkt !== null ? geld.format(e.listPrice) : '–'}</td>
                    <td style={rechts}>{e.quantity}</td>
                    <td style={rechts}>
                      {g.geladen && g.roh.produkt !== null ? geld.format(e.unitPrice) : '–'}
                      <div style={{ fontSize: '0.72rem', opacity: 0.65 }}>
                        {e.herkunft === 'hand'
                          ? 'Preis von Hand'
                          : e.herkunft === 'rabatt'
                            ? `${satzFormat.format(e.discountPercent)} % Rabatt`
                            : 'Listenpreis'}
                      </div>
                    </td>
                    <td style={{ ...rechts, fontWeight: 600 }}>
                      {g.geladen && g.roh.produkt !== null ? geld.format(e.lineTotal) : '–'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}

        <div
          style={{
            display: 'grid',
            gap: '0.25rem',
            marginTop: '0.9rem',
            marginLeft: 'auto',
            width: 'fit-content',
            minWidth: '16rem',
            fontSize: '0.88rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '2rem' }}>
            <span>Warenwert</span>
            <strong>{geld.format(summen.itemsGross)}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '2rem' }}>
            <span>Versand</span>
            <strong>{geld.format(summen.shipping)}</strong>
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: '2rem',
              borderTop: '1px solid var(--theme-elevation-150)',
              paddingTop: '0.35rem',
              fontSize: '1rem',
            }}
          >
            <span>Gesamt</span>
            <strong>{geld.format(summen.grossTotal)}</strong>
          </div>
          {ust !== null ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '2rem', opacity: 0.7 }}>
              <span>darin {satzFormat.format(steuersatz as number)} % Umsatzsteuer</span>
              <span>{geld.format(ust)}</span>
            </div>
          ) : null}
        </div>

        <p style={{ margin: '0.9rem 0 0', fontSize: '0.78rem', opacity: 0.65 }}>
          Alle Beträge brutto. Der Listenpreis kommt aus dem Produkt, nicht aus diesem Formular; gerechnet wird beim
          Speichern noch einmal auf dem Server.
          {laedt ? ' Einzelne Listenpreise werden noch geladen.' : ''}
          {fehler ? ` ${fehler}` : ''}
        </p>
      </div>
    </div>
  )
}
