import React from 'react'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { haendlerZugang } from '../../../../lib/haendler-zugang'
import { produktbilderSammeln } from '../../../../lib/produktbilder'
import { IconDownload } from '../../../../components/Icons'
import { HaendlerRahmen } from '../../../../components/HaendlerRahmen'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Produktbilder · Händlerbereich',
  robots: { index: false, follow: false },
}

export default async function ProduktbilderSeite() {
  const zugang = await haendlerZugang()
  if (zugang.art !== 'ok') redirect('/haendlerbereich')

  const { konto, payload, istUnterhaendler, cashbackSatz } = zugang

  /* Die Liste entsteht aus dem Sortiment, nicht aus abgelegten Dateien: Ein
     neues Produkt mit Bild steht sofort hier. Umgewandelt wird erst beim
     Herunterladen. */
  const produktbilder = await produktbilderSammeln(payload)

  return (
    <HaendlerRahmen
      aktiv="produktbilder"
      firma={String(konto.companyName ?? '')}
      kennung={String(konto.email ?? '')}
      titel="Produktbilder"
      lead="Jedes Bild als PNG mit freigestelltem Hintergrund — für eigene Hintergründe, Flyer und Messewände — und als JPEG auf Weiß für alles, was kein PNG mag."
      zeigeUnterhaendler={!istUnterhaendler && cashbackSatz > 0}
    >
      {produktbilder.length === 0 ? (
        <p className="muted">Sobald an den Produkten Bilder hinterlegt sind, stehen sie hier zum Laden bereit.</p>
      ) : (
        <>
          <p style={{ marginBottom: '1.4rem' }}>
            <a href="/shop/api/haendler/produktbilder-zip" className="btn btn--sm" download>
              Alle Bilder als ZIP
            </a>
          </p>
          <ul className="download-liste">
            {produktbilder.map((bild) => (
              <li key={String(bild.id)}>
                <div className="bildzeile">
                  <span className="download-zeile__symbol" aria-hidden="true">
                    <IconDownload />
                  </span>
                  <span className="download-zeile__text">
                    <span className="download-zeile__titel">{bild.name}</span>
                    <span className="download-zeile__sub">
                      {bild.produkte.join(' · ')}
                      {bild.breite && bild.hoehe ? ` — ${bild.breite} × ${bild.hoehe}` : ''}
                    </span>
                  </span>
                  <span className="bildzeile__formate">
                    <a
                      href={`/shop/api/haendler/produktbild?id=${encodeURIComponent(String(bild.id))}&format=png`}
                      download
                      className="bildzeile__format"
                    >
                      PNG
                    </a>
                    <a
                      href={`/shop/api/haendler/produktbild?id=${encodeURIComponent(String(bild.id))}&format=jpg`}
                      download
                      className="bildzeile__format"
                    >
                      JPEG
                    </a>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </HaendlerRahmen>
  )
}
